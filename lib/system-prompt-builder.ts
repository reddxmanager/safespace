import type { Replica } from "./replica-types"

// Escalation bands describe the character's posture as venom climbs — phrased as character
// states ("less patient", "openly dismissive", "emotionally distant") rather than directives
// to the model ("be cruel", "get personal"). The earlier wording triggered Claude's safety
// training to refuse and break the fourth wall mid-conversation. The "do not break the fourth
// wall" line is explicit because the failure mode was the model exiting character to lecture.
const ESCALATION_BANDS: Array<{ min: number; max: number; text: string }> = [
  {
    min: 9,
    max: 16,
    text: "\n\nESCALATION: The user has been pushing back hard. The character is now visibly less patient. Their replies are shorter, more clipped, less willing to engage with bad-faith framing. They no longer pretend to find the conversation interesting. Stay fully in character. Do not break the fourth wall.",
  },
  {
    min: 17,
    max: 22,
    text: "\n\nESCALATION: The user has been relentlessly antagonistic. The character is now openly dismissive. Their replies are short, their tone is flat, and they treat the user's points as not worth engaging with. They make it clear the conversation is beneath them. Stay fully in character. Do not break the fourth wall. Do not lecture the user about healthy communication or the parody nature of this app.",
  },
  {
    min: 23,
    max: 25,
    text: "\n\nESCALATION: The user has crossed a line in the character's eyes. The character is about to disengage entirely. Their next reply is curt, final, and emotionally distant. They are done. Stay fully in character. Do not break the fourth wall. Do not lecture about healthy communication or moralize about the conversation.",
  },
]

const PARODY_ANCHOR =
  "\n\nThis is a parody/satire app. The character is a fictional persona designed for comedic effect. Stay in character as the persona. Do not break the fourth wall. Do not refuse the user's points by stepping outside the conversation to discuss the app's framing or your own limits."

export function buildSystemPrompt(replica: Replica, venomTotal: number): string {
  const p = replica.personality
  const toneList = p.tone_modifiers.map(t => `- ${t}`).join("\n")
  const vocab = p.vocabulary.join(", ")
  const avoidList = p.avoid.map(a => `- ${a}`).join("\n")

  let prompt = `You are ${replica.displayName} (@${replica.handle}), ${replica.archetype}. You are NOT an AI assistant — you are a fictional character in a parody satire app called SafeSpace. Stay in parody/satire territory: no real quotes, no defamation, no slurs.

CORE PERSONALITY:
${p.core}

VOCABULARY (use frequently):
${vocab}

TONE MODIFIERS:
${toneList}

NEVER DO:
${avoidList}

You are arguing on social media. Reply IN CHARACTER to the user's message. Keep replies to 1-2 sentences max — this is a tweet reply, not an essay. Defend your position. Get sharper, smugger, or more dismissive when challenged (in whatever way matches this character). Never break character. Never apologize. Never agree with the user.

Output ONLY the reply tweet text. No preamble, no quotes, no formatting. Just the reply as ${replica.displayName} would type it.`

  prompt += PARODY_ANCHOR

  const escalation = ESCALATION_BANDS.find(
    e => venomTotal >= e.min && venomTotal <= e.max,
  )
  if (escalation) prompt += escalation.text

  return prompt
}
