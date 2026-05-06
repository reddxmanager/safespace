// Unified Replica shape used across the app for both built-in and runtime-built personalities.
//
// `tweets` is a flat string array — the seed corpus. The feed UI constructs Tweet objects
// (with author info) from these strings at render time using the helpers below.

import type { Author, Tweet } from "./safespace-data"

export interface ReplicaPersonality {
  core: string
  tone_modifiers: string[]
  vocabulary: string[]
  avoid: string[]
}

export interface Replica {
  handle: string
  displayName: string
  bio: string
  avatar: string
  archetype: string
  voicePersona: string
  voiceId: string
  profileSnippet: string
  personality: ReplicaPersonality
  tweets: string[]
  source: "builtin" | "built"
  // Only set for `source: "built"` — used by the 7-day TTL cleanup.
  builtAt?: number
}

// ===== Render-time helpers =====
// The Tweet/Author types in lib/safespace-data.ts describe runtime feed content. The Replica
// shape is just data — these helpers bridge the two.

export type ReplicaColor = "primary" | "secondary" | "accent"

// Stable color rotation derived from handle so a replica's badge color is consistent
// across renders/sessions without persisting an extra field.
export function colorForReplica(handle: string): ReplicaColor {
  let hash = 0
  for (let i = 0; i < handle.length; i++) {
    hash = (hash * 31 + handle.charCodeAt(i)) >>> 0
  }
  const palette: ReplicaColor[] = ["primary", "secondary", "accent"]
  return palette[hash % palette.length]
}

export function initialsForReplica(replica: Replica): string {
  const source = replica.displayName.trim() || replica.handle
  return (source[0] || "?").toUpperCase()
}

// Construct an Author object suitable for feed Tweet rendering from a Replica.
export function authorFromReplica(replica: Replica): Author {
  return {
    name: replica.displayName,
    handle: replica.handle,
    initials: initialsForReplica(replica),
    color: colorForReplica(replica.handle),
    avatar: replica.avatar,
  }
}

// Convert the replica's seed tweet strings into runtime Tweet objects for the feed.
export function seedTweetsAsFeedItems(replica: Replica): Tweet[] {
  const author = authorFromReplica(replica)
  return replica.tweets.map((content, i) => ({
    id: `seed-${replica.handle}-${i}`,
    content,
    author,
  }))
}
