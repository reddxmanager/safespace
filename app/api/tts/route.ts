import { NextRequest } from "next/server"

interface RequestBody {
  text: string
  voiceId: string
  // Optional voice settings to inject character into delivery
  stability?: number
  similarityBoost?: number
  style?: number
}

export async function POST(req: NextRequest) {
  const apiKey = process.env.ELEVENLABS_API_KEY
  if (!apiKey) {
    return Response.json({ error: "ELEVENLABS_API_KEY not configured" }, { status: 500 })
  }

  let body: RequestBody
  try {
    body = await req.json()
  } catch {
    console.error("[tts] invalid JSON body")
    return Response.json({ error: "Invalid JSON body" }, { status: 400 })
  }

  const { text, voiceId, stability = 0.5, similarityBoost = 0.75, style = 0.4 } = body
  console.log("[tts] received:", { voiceId, voiceIdLength: voiceId?.length, textLength: text?.length, textPreview: text?.slice(0, 60) })
  if (!text || !voiceId) {
    console.error("[tts] missing text or voiceId")
    return Response.json({ error: "text and voiceId required" }, { status: 400 })
  }

  // Use the streaming endpoint so audio starts playing before generation finishes.
  // eleven_turbo_v2_5 is the lowest-latency model — ~400ms first byte.
  const url = `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}/stream`

  try {
    const elevenResponse = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "xi-api-key": apiKey,
        "Accept": "audio/mpeg",
      },
      body: JSON.stringify({
        text,
        model_id: "eleven_turbo_v2_5",
        voice_settings: {
          stability,
          similarity_boost: similarityBoost,
          style,
          use_speaker_boost: true,
        },
      }),
    })

    if (!elevenResponse.ok || !elevenResponse.body) {
      const errText = await elevenResponse.text()
      console.error("ElevenLabs error:", elevenResponse.status, errText)
      return Response.json({ error: "TTS failed" }, { status: 500 })
    }

    // Stream audio bytes straight through to the browser.
    return new Response(elevenResponse.body, {
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "no-store",
      },
    })
  } catch (err) {
    console.error("TTS proxy error:", err)
    return Response.json({ error: "Network error talking to ElevenLabs" }, { status: 500 })
  }
}
