// Persistence for blocked-session conversations and the first-visit intro flag.
// Built replicas (created at runtime via /api/build-replica) live in
// lib/replica-registry.ts — this file is only the blocked-sessions / intro layer.

import type { Tweet } from "./safespace-data"

export interface BlockedSession {
  replicaHandle: string
  blockedAt: number
  conversation: Tweet[]
  finalVenomTotal: number
}

const STORAGE_PREFIX = "safespace."
const BLOCKED_KEY = `${STORAGE_PREFIX}blocked`
const INTRO_KEY = `${STORAGE_PREFIX}introSeen`

// In-memory fallback for environments where localStorage isn't available.
let memoryStore: Record<string, string> = {}

function getItem(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return memoryStore[key] ?? null
  }
}

function setItem(key: string, value: string): void {
  try {
    localStorage.setItem(key, value)
  } catch {
    memoryStore[key] = value
  }
}

function removeItem(key: string): void {
  try {
    localStorage.removeItem(key)
  } catch {
    delete memoryStore[key]
  }
}

function getBlockedMap(): Record<string, BlockedSession> {
  const raw = getItem(BLOCKED_KEY)
  if (!raw) return {}
  try {
    return JSON.parse(raw)
  } catch {
    return {}
  }
}

function saveBlockedMap(map: Record<string, BlockedSession>): void {
  setItem(BLOCKED_KEY, JSON.stringify(map))
}

export function getBlockedSessions(): BlockedSession[] {
  return Object.values(getBlockedMap()).sort((a, b) => b.blockedAt - a.blockedAt)
}

export function getBlockedSession(handle: string): BlockedSession | null {
  return getBlockedMap()[handle] ?? null
}

export function addBlock(
  handle: string,
  conversation: Tweet[],
  finalVenomTotal: number,
): void {
  const map = getBlockedMap()
  map[handle] = {
    replicaHandle: handle,
    blockedAt: Date.now(),
    conversation,
    finalVenomTotal,
  }
  saveBlockedMap(map)
}

export function clearBlock(handle: string): void {
  const map = getBlockedMap()
  delete map[handle]
  saveBlockedMap(map)
}

export function clearAllBlocks(): void {
  removeItem(BLOCKED_KEY)
}

export function hasSeenIntro(): boolean {
  return getItem(INTRO_KEY) === "true"
}

export function markIntroSeen(): void {
  setItem(INTRO_KEY, "true")
}
