// Single source of truth for replica lookups. Built-ins are loaded from JSON corpus files
// at module init and augmented with env-var voice IDs. Built replicas (created at runtime
// via /api/build-replica) are persisted in localStorage with a 7-day TTL.
//
// Anywhere else in the codebase that needs to find a replica by handle should call
// getReplicaByHandle — never look at the corpus files or localStorage directly.

import type { Replica } from "./replica-types"

import grindsetApex from "./replica-corpus/grindset_apex.json"
import softTruth from "./replica-corpus/soft_truth.json"
import lastDecade from "./replica-corpus/last_decade.json"
import daytondoes from "./replica-corpus/daytondoes.json"
import stephenking from "./replica-corpus/stephenking.json"
import loganpaul from "./replica-corpus/loganpaul.json"

// Voice IDs by handle, following the NEXT_PUBLIC_{HANDLE_UPPERCASE}_VOICE_ID convention.
// We do literal env reads (rather than `process.env[dynamic]`) so Next.js inlines them
// for the client bundle.
const BUILTIN_VOICE_IDS: Record<string, string | undefined> = {
  grindset_apex: process.env.NEXT_PUBLIC_GRINDSET_APEX_VOICE_ID,
  soft_truth: process.env.NEXT_PUBLIC_SOFT_TRUTH_VOICE_ID,
  last_decade: process.env.NEXT_PUBLIC_LAST_DECADE_VOICE_ID,
  daytondoes: process.env.NEXT_PUBLIC_DAYTONDOES_VOICE_ID,
  stephenking: process.env.NEXT_PUBLIC_STEPHENKING_VOICE_ID,
  loganpaul: process.env.NEXT_PUBLIC_LOGANPAUL_VOICE_ID,
}

// Cast each JSON corpus to the Replica fields it provides (everything except voiceId/source).
// JSON imports are typed loosely, so we use a structural cast rather than chasing exact types.
type CorpusEntry = Omit<Replica, "voiceId" | "source" | "builtAt">

function makeBuiltin(corpus: unknown): Replica {
  const c = corpus as CorpusEntry
  return {
    ...c,
    voiceId: BUILTIN_VOICE_IDS[c.handle] || "",
    source: "builtin",
  }
}

const BUILTINS: Replica[] = [
  makeBuiltin(grindsetApex),
  makeBuiltin(softTruth),
  makeBuiltin(lastDecade),
  makeBuiltin(daytondoes),
  makeBuiltin(stephenking),
  makeBuiltin(loganpaul),
]

const BUILTIN_BY_HANDLE: Record<string, Replica> = Object.fromEntries(
  BUILTINS.map(r => [r.handle.toLowerCase(), r]),
)

// ===== localStorage layer for runtime-built replicas =====

const STORAGE_KEY = "safespace.builtReplicas"
const BUILT_TTL_MS = 7 * 24 * 60 * 60 * 1000 // 7 days

// Memory fallback for environments without localStorage (SSR, disabled storage).
let memoryStore: Record<string, Replica> = {}

function readBuiltMap(): Record<string, Replica> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return {}
    const map = JSON.parse(raw) as Record<string, Replica>
    return map ?? {}
  } catch {
    return memoryStore
  }
}

function writeBuiltMap(map: Record<string, Replica>): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map))
  } catch {
    memoryStore = map
  }
}

export function cleanupOldBuiltReplicas(maxAgeDays: number = 7): void {
  const cutoff = Date.now() - maxAgeDays * 24 * 60 * 60 * 1000
  const map = readBuiltMap()
  let pruned = false
  for (const handle of Object.keys(map)) {
    const r = map[handle]
    if (!r?.builtAt || r.builtAt < cutoff) {
      delete map[handle]
      pruned = true
    }
  }
  if (pruned) writeBuiltMap(map)
}

export function getAllBuiltinReplicas(): Replica[] {
  return BUILTINS
}

export function getAllBuiltReplicas(): Replica[] {
  cleanupOldBuiltReplicas()
  return Object.values(readBuiltMap()).sort(
    (a, b) => (b.builtAt ?? 0) - (a.builtAt ?? 0),
  )
}

export function getReplicaByHandle(handle: string): Replica | null {
  const key = handle.trim().replace(/^@/, "").toLowerCase()
  if (!key) return null
  const builtin = BUILTIN_BY_HANDLE[key]
  if (builtin) return builtin
  cleanupOldBuiltReplicas()
  return readBuiltMap()[key] ?? null
}

export function saveBuiltReplica(replica: Replica): void {
  const map = readBuiltMap()
  const stamped: Replica = {
    ...replica,
    source: "built",
    builtAt: replica.builtAt ?? Date.now(),
  }
  map[replica.handle.toLowerCase()] = stamped
  writeBuiltMap(map)
}
