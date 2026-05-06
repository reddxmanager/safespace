// Runtime types and shared constants. Replica data has been moved to JSON corpus
// files under lib/replica-corpus/ and is loaded via lib/replica-registry.ts.

export interface Author {
  name: string
  handle: string
  initials: string
  color: "primary" | "secondary" | "accent"
  avatar?: string
}

export interface Tweet {
  id: string
  content: string
  author: Author
  isUser?: boolean
  isReplicaResponse?: boolean
}

export interface UserActivity {
  isIdle: boolean
  hasTypedVenomous: boolean
  replicaJustReplied: boolean
  sessionMinutes: number
  refinementCount: number
}

export const USER_AVATAR = "https://api.dicebear.com/7.x/avataaars/svg?seed=you-the-user"
export const VICTORIA_AVATAR = "/victoria.jpg"

export const USER_AUTHOR: Author = {
  name: "You",
  handle: "healing_journey",
  initials: "Y",
  color: "secondary",
  avatar: USER_AVATAR,
}

export const DIAGNOSTIC_LINES = [
  "listening to their recent thoughts...",
  "noticing patterns...",
  "identifying defensive structures...",
  "mapping vocabulary tics...",
  "tuning the resonance of their voice...",
  "they are ready for you, dear.",
]
