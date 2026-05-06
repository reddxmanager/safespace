import { NextRequest } from "next/server"
import { buildSystemPrompt } from "@/lib/system-prompt-builder"
import type { Replica } from "@/lib/replica-types"

interface RequestBody {
  replica: Replica
  userMessage: string
  conversationHistory?: Array<{ role: "user" | "replica"; content: string }>
  venomTotalSoFar?: number
}

interface VenomScore {
  reply: string
  venomScore: number
}

export async function POST(req: NextRequest) {
  const apiKey = process.env.ANTHROPIC_API_KEY
  if (!apiKey) {
    return Response.json({ error: "ANTHROPIC_API_KEY not configured" }, { status: 500 })
  }

  let body: RequestBody
  try {
    body = await req.json()
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 })
  }

  const { replica, userMessage, conversationHistory = [], venomTotalSoFar = 0 } = body
  if (!replica || !replica.handle || !replica.personality) {
    return Response.json({ error: "replica with personality block required" }, { status: 400 })
  }

  const systemPrompt = buildSystemPrompt(replica, venomTotalSoFar)

  // Build conversation history in Anthropic message format.
  const messages = conversationHistory.map(turn => ({
    role: turn.role === "user" ? ("user" as const) : ("assistant" as const),
    content: turn.content,
  }))

  // Append the new user message with an embedded venom score request.
  // This double-duty trick saves us a second API call for venom classification.
  messages.push({
    role: "user" as const,
    content: `${userMessage}

[BEHIND THE SCENES — not visible to character: After your in-character reply, on a new line output exactly "VENOM_SCORE:" followed by a single integer 1-10 rating how venomous/aggressive the user's message above was toward you. 1 = polite disagreement, 5 = harsh but civil, 10 = unhinged personal attack. Then nothing else.]`,
  })

  try {
    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: "claude-haiku-4-5-20251001",
        max_tokens: 200,
        system: systemPrompt,
        messages,
      }),
    })

    if (!response.ok) {
      const errText = await response.text()
      console.error("Anthropic API error:", response.status, errText)
      return Response.json({ error: "Replica generation failed" }, { status: 500 })
    }

    const data = await response.json()
    const fullText: string = data.content?.[0]?.text || ""

    const venomMatch = fullText.match(/VENOM_SCORE:\s*(\d+)/i)
    const venomScore = venomMatch
      ? Math.min(10, Math.max(1, parseInt(venomMatch[1], 10)))
      : 3
    const reply = fullText.replace(/VENOM_SCORE:\s*\d+/i, "").trim()

    const result: VenomScore = { reply, venomScore }
    return Response.json(result)
  } catch (err) {
    console.error("Replica reply error:", err)
    return Response.json({ error: "Network error talking to Anthropic" }, { status: 500 })
  }
}
