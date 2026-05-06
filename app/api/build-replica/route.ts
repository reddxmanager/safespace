import { NextRequest } from "next/server"
import { getReplicaByHandle } from "@/lib/replica-registry"
import type { Replica, ReplicaPersonality } from "@/lib/replica-types"

const PERSONALITY_SYSTEM_PROMPT = `You generate parody character profiles for SafeSpace, a satirical app where users argue with fictional versions of public figures. The user gives you an X (Twitter) handle. You generate a parody profile in the style of how this public figure posts publicly on X.

Stay in parody/satire territory — no real quotes, no defamation, no slurs, no real political opinions attributed to them as fact. Capture vibe, vocabulary, posting cadence, and worldview, not specific positions on real events.

If you don't recognize this user well enough to write 50 distinctive tweets in their voice, return EXACTLY this JSON and nothing else:
{ "unknown": true }

Otherwise return EXACTLY this JSON shape — no markdown, no code fences, no preamble, just the JSON object:

{
  "displayName": string (the public name they go by),
  "bio": string (~20 words, in their voice),
  "archetype": string (one short phrase categorizing them, e.g. "tech-bro grindset poster"),
  "voicePersona": string (description for ElevenLabs Voice Design — physical voice characteristics, age, gender, accent, cadence, vocal quirks, recording quality. 2-4 sentences. This is what an ElevenLabs voice generator will read.),
  "profileSnippet": string (one short paragraph in the form: "tone: X. patterns: Y. vocabulary: Z. voice signature: W." — used as a profile blurb in the UI),
  "personality": {
    "core": string (one paragraph describing how they argue, what they believe, how they handle pushback),
    "tone_modifiers": string[] (5-10 specific behavioral notes — recurring patterns, escalation behavior, vocal/textual tics),
    "vocabulary": string[] (recurring words and phrases they actually use),
    "avoid": string[] (things this character would never say or do, including "Never names specific real political figures by name")
  },
  "tweets": string[] (EXACTLY 50 representative tweets in their voice — distinctive, characteristic, opinionated, varied in topic, written as they would actually post. Each tweet is its own complete post. No quote marks around them.)
}`

interface PersonalityShape {
  unknown?: boolean
  displayName?: string
  bio?: string
  archetype?: string
  voicePersona?: string
  profileSnippet?: string
  personality?: ReplicaPersonality
  tweets?: string[]
}

interface RequestBody {
  handle: string
}

function loreleiAvatarFor(handle: string): string {
  return `https://api.dicebear.com/7.x/lorelei/svg?seed=${encodeURIComponent(handle)}`
}

// Retry transient upstream failures (5xx + 429). Other statuses pass through to the
// existing error handling so 4xx auth/validation errors still fail immediately.
async function fetchWithRetry(
  label: string,
  doFetch: () => Promise<Response>,
): Promise<Response> {
  const delaysMs = [1000, 3000]
  let res: Response = await doFetch()
  for (let attempt = 1; attempt <= 3; attempt++) {
    const retryable = res.status === 429 || (res.status >= 500 && res.status < 600)
    if (!retryable) return res
    console.warn(
      `[build-replica] ${label} attempt ${attempt}/3 failed: ${res.status}`,
    )
    if (attempt === 3) return res
    try {
      await res.text()
    } catch {}
    await new Promise((r) => setTimeout(r, delaysMs[attempt - 1]))
    res = await doFetch()
  }
  return res
}

export async function POST(req: NextRequest) {
  const anthropicKey = process.env.ANTHROPIC_API_KEY
  const elevenKey = process.env.ELEVENLABS_API_KEY
  if (!anthropicKey) {
    return Response.json({ error: "ANTHROPIC_API_KEY not configured" }, { status: 500 })
  }
  if (!elevenKey) {
    return Response.json({ error: "ELEVENLABS_API_KEY not configured" }, { status: 500 })
  }

  let body: RequestBody
  try {
    body = await req.json()
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 })
  }

  const handle = (body.handle || "").trim().replace(/^@/, "").toLowerCase()
  if (!handle) {
    return Response.json({ error: "handle required" }, { status: 400 })
  }

  // Server-side dedup: catches builtins instantly so a user typing @marcus doesn't burn
  // any API spend. Built replicas live in the user's localStorage so they're caught
  // client-side; this server check only sees builtins.
  const existing = getReplicaByHandle(handle)
  if (existing) {
    console.log(`[build-replica] returning existing replica for @${handle} (no API spend)`)
    return Response.json(existing)
  }

  // 1) Generate personality via Claude.
  let personality: PersonalityShape
  try {
    console.log(`[build-replica] generating personality for @${handle} via Claude`)
    const claudeRes = await fetchWithRetry("Claude", () =>
      fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": anthropicKey,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model: "claude-haiku-4-5-20251001",
          max_tokens: 6000,
          system: PERSONALITY_SYSTEM_PROMPT,
          messages: [{ role: "user", content: `X handle: @${handle}` }],
        }),
      }),
    )
    if (!claudeRes.ok) {
      const errText = await claudeRes.text()
      console.error("[build-replica] Claude error:", claudeRes.status, errText)
      return Response.json({ error: "personality generation failed" }, { status: 500 })
    }
    const data = await claudeRes.json()
    const text: string = data.content?.[0]?.text || ""
    const cleaned = text.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/i, "").trim()
    const match = cleaned.match(/\{[\s\S]*\}/)
    if (!match) {
      console.error("[build-replica] could not find JSON in response:", text.slice(0, 500))
      return Response.json({ error: "personality parse failed" }, { status: 500 })
    }
    personality = JSON.parse(match[0])
  } catch (err) {
    console.error("[build-replica] personality fetch failed:", err)
    return Response.json({ error: "personality fetch failed" }, { status: 500 })
  }

  if (personality.unknown) {
    console.log(`[build-replica] Claude returned unknown=true for @${handle}`)
    return Response.json(
      { error: "this person isn't ready for therapy yet, dear" },
      { status: 404 },
    )
  }

  if (
    !personality.displayName ||
    !personality.voicePersona ||
    !personality.personality ||
    !Array.isArray(personality.tweets) ||
    personality.tweets.length === 0
  ) {
    console.error("[build-replica] incomplete personality returned:", personality)
    return Response.json({ error: "incomplete personality returned" }, { status: 500 })
  }

  // 2) Generate ElevenLabs voice. The preview endpoint requires 100-1000 chars of sample text.
  // ===== ElevenLabs Voice Design — billable; logging clearly so credit usage is visible. =====
  const sampleText = personality.tweets.slice(0, 6).join(" ").slice(0, 800)
  if (sampleText.length < 100) {
    return Response.json({ error: "sample text too short for voice design" }, { status: 500 })
  }

  let voiceId: string
  try {
    console.log(
      `[build-replica] 💸 firing ElevenLabs Voice Design for @${handle} (this consumes credits)`,
    )
    const previewRes = await fetchWithRetry("ElevenLabs preview", () =>
      fetch("https://api.elevenlabs.io/v1/text-to-voice/create-previews", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "xi-api-key": elevenKey,
        },
        body: JSON.stringify({
          voice_description: personality.voicePersona,
          text: sampleText,
        }),
      }),
    )
    if (!previewRes.ok) {
      const errText = await previewRes.text()
      console.error("[build-replica] voice preview failed:", previewRes.status, errText)
      return Response.json({ error: "voice generation failed" }, { status: 500 })
    }
    const previewData = await previewRes.json()
    const generatedVoiceId: string | undefined =
      previewData.previews?.[0]?.generated_voice_id
    if (!generatedVoiceId) {
      console.error("[build-replica] no preview returned:", previewData)
      return Response.json({ error: "no voice preview returned" }, { status: 500 })
    }

    console.log(`[build-replica] 💸 promoting preview to permanent voice for @${handle}`)
    const createRes = await fetchWithRetry("ElevenLabs create", () =>
      fetch("https://api.elevenlabs.io/v1/text-to-voice/create-voice-from-preview", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "xi-api-key": elevenKey,
        },
        body: JSON.stringify({
          voice_name: `safespace-${handle}-${Date.now()}`,
          voice_description: personality.voicePersona,
          generated_voice_id: generatedVoiceId,
        }),
      }),
    )
    if (!createRes.ok) {
      const errText = await createRes.text()
      console.error("[build-replica] voice creation failed:", createRes.status, errText)
      return Response.json({ error: "voice creation failed" }, { status: 500 })
    }
    const created = await createRes.json()
    voiceId = created.voice_id
    if (!voiceId) {
      return Response.json({ error: "no voice id returned" }, { status: 500 })
    }
    console.log(`[build-replica] ✅ voice id ${voiceId} created for @${handle}`)
  } catch (err) {
    console.error("[build-replica] voice flow failed:", err)
    return Response.json({ error: "voice fetch failed" }, { status: 500 })
  }

  const replica: Replica = {
    handle,
    displayName: personality.displayName,
    bio: personality.bio || "",
    archetype: personality.archetype || "",
    voicePersona: personality.voicePersona,
    profileSnippet:
      personality.profileSnippet ||
      `archetype: ${personality.archetype}. ${personality.voicePersona}`,
    avatar: loreleiAvatarFor(handle),
    personality: personality.personality,
    tweets: personality.tweets,
    voiceId,
    source: "built",
    builtAt: Date.now(),
  }

  return Response.json(replica)
}
