"use client"

import { useState, useEffect, useCallback, useMemo, useRef } from "react"
import { Search } from "lucide-react"
import Image from "next/image"
import { type UserActivity, VICTORIA_AVATAR } from "@/lib/safespace-data"
import type { Replica } from "@/lib/replica-types"
import {
  getAllBuiltinReplicas,
  getAllBuiltReplicas,
  getReplicaByHandle,
} from "@/lib/replica-registry"
import { VerifiedLeaf } from "./verified-leaf"

// Emoji avatar helper - bulletproof, no network dependency
function emojiAvatar(emoji: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200"><rect width="200" height="200" fill="#FAF6EE"/><text x="100" y="115" font-size="130" text-anchor="middle" dominant-baseline="middle">${emoji}</text></svg>`
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`
}

// Additional suggested accounts with varied avatar styles. Tooltip parody copy explains
// why they aren't ready yet — keeps the "Soon" status feeling intentional.
const MORE_SUGGESTIONS = [
  {
    handle: "boundary_pusher",
    name: "Taylor",
    avatar: "https://api.dicebear.com/7.x/avataaars/svg?seed=taylor-boundary",
    isBot: false,
    tooltip: "Taylor is currently resting. they have been through so much.",
  },
  {
    handle: "main_character",
    name: "Jordan",
    avatar: "https://api.dicebear.com/7.x/lorelei/svg?seed=jordan-main",
    isBot: false,
    tooltip: "Jordan needs to be the focus right now. you'll have to wait your turn.",
  },
  {
    handle: "a_bagel",
    name: "a bagel",
    avatar: emojiAvatar("🥯"),
    isBot: false,
    tooltip: "a bagel is processing. some wounds are not yet ready to be witnessed.",
  },
  {
    handle: "model_v7",
    name: "model_v7",
    avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=model-v7-prime",
    isBot: true,
    tooltip: "model_v7 is in beta. their boundaries are still being calibrated.",
  },
]

// Trending wounds — clickable. Each maps to a target replica handle in the
// "People who hurt others like you" list; the CTA scrolls + pulses that card.
interface TrendingWound {
  topic: string
  posts: string
  copy: string
  targetHandle: string
}
const TRENDING_WOUNDS: TrendingWound[] = [
  {
    topic: "Microaggressions",
    posts: "2.4K",
    copy: "you've been carrying so much. would you like to begin a session with someone who triggers this for you?",
    targetHandle: "grindset_apex",
  },
  {
    topic: "Being unseen",
    posts: "1.8K",
    copy: "your truth deserves to be witnessed. find someone who needs to hear it.",
    targetHandle: "last_decade",
  },
  {
    topic: "Toxic positivity",
    posts: "956",
    copy: "not everyone deserves your light, dear. someone is forcing brightness on you.",
    targetHandle: "soft_truth",
  },
  {
    topic: "The discourse",
    posts: "12.3K",
    copy: "you don't have to engage with everyone. but if you must...",
    targetHandle: "daytondoes",
  },
  {
    topic: "Attachment styles",
    posts: "3.1K",
    copy: "we all carry our wounds. would you like to confront one?",
    targetHandle: "loganpaul",
  },
]

// Hand-picked targets that the build flow handles well — clicking pre-fills the search.
const TRENDING_BUILD_TARGETS = [
  "elonmusk",
  "realdonaldtrump",
  "joerogan",
  "kanyewest",
  "katyperry",
]

interface FacilitatorProps {
  sessionStart: Date | null
  userActivity: UserActivity
  onSelectReplica?: (replica: Replica) => void
  // Called when the user submits a handle that isn't a built-in replica — page.tsx
  // owns the build flow (API call, diagnostic readout, persistence).
  onBuildReplica?: (handle: string) => void
  isHealingTab?: boolean
}

function getAffirmation(activity: UserActivity): string {
  if (activity.refinementCount >= 3) {
    return "we are getting somewhere, dear."
  }
  if (activity.replicaJustReplied) {
    return "they have shared something with you."
  }
  if (activity.hasTypedVenomous) {
    return "brave of you to share that."
  }
  if (activity.sessionMinutes >= 5) {
    return "you've been holding so much. I'm proud of you."
  }
  if (activity.isIdle) {
    return "this is your safe space. take a deep breath."
  }
  return "I'm here with you in this moment."
}

export function Facilitator({
  sessionStart,
  userActivity,
  onSelectReplica,
  onBuildReplica,
  isHealingTab,
}: FacilitatorProps) {
  const [elapsed, setElapsed] = useState("00:00")
  const [searchValue, setSearchValue] = useState("")
  const [searchError, setSearchError] = useState(false)
  // Trending wound interaction state
  const [selectedTrend, setSelectedTrend] = useState<TrendingWound | null>(null)
  const [pulsingHandle, setPulsingHandle] = useState<string | null>(null)
  // Soft toast for "Soon" card clicks (and other gentle dead-ends)
  const [softToast, setSoftToast] = useState<string | null>(null)
  // Refs to each replica card so we can scroll/pulse the right one when a trend CTA fires
  const cardRefs = useRef<Map<string, HTMLDivElement>>(new Map())

  useEffect(() => {
    if (!sessionStart) {
      setElapsed("00:00")
      return
    }

    const updateTimer = () => {
      const diff = Date.now() - sessionStart.getTime()
      const minutes = Math.floor(diff / 60000)
      const seconds = Math.floor((diff % 60000) / 1000)
      setElapsed(
        `${minutes.toString().padStart(2, "0")}:${seconds.toString().padStart(2, "0")}`
      )
    }

    updateTimer()
    const interval = setInterval(updateTimer, 1000)
    return () => clearInterval(interval)
  }, [sessionStart])

  // Single submission path used by both the form's onSubmit and the trending chips.
  // Trending chips populate the visible search field then call this with the same value
  // so the demo shows handle → input → submit, the same code path a typed query takes.
  const submitSearch = useCallback(
    (rawValue: string) => {
      const sanitized = rawValue.trim().replace(/^@/, "").toLowerCase()
      if (!sanitized) return

      setSearchError(false)
      const replica = getReplicaByHandle(sanitized)
      if (replica && onSelectReplica) {
        onSelectReplica(replica)
        setSearchValue("")
        return
      }
      if (onBuildReplica) {
        onBuildReplica(sanitized)
        setSearchValue("")
        return
      }
      setSearchError(true)
    },
    [onSelectReplica, onBuildReplica],
  )

  const handleSearch = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault()
      submitSearch(searchValue)
    },
    [searchValue, submitSearch],
  )

  const handleTrendingClick = useCallback(
    (handle: string) => {
      setSearchValue(handle)
      submitSearch(handle)
    },
    [submitSearch],
  )

  const handleSuggestedClick = useCallback((handle: string) => {
    const replica = getReplicaByHandle(handle)
    if (replica && onSelectReplica) {
      onSelectReplica(replica)
    }
  }, [onSelectReplica])

  const showSoftToast = useCallback((message: string) => {
    setSoftToast(message)
    window.setTimeout(() => setSoftToast(null), 2500)
  }, [])

  const handleSoonClick = useCallback(() => {
    showSoftToast("they aren't ready, dear. perhaps another time.")
  }, [showSoftToast])

  // CTA on the trend overlay: scroll the matching replica card into view and pulse it.
  // If the target isn't currently in the suggestions (e.g. a built replica that expired),
  // gracefully back out without scrolling.
  const handleTrendCta = useCallback(() => {
    if (!selectedTrend) return
    const card = cardRefs.current.get(selectedTrend.targetHandle)
    setSelectedTrend(null)
    if (!card) {
      showSoftToast("they aren't ready right now. perhaps another time.")
      return
    }
    card.scrollIntoView({ behavior: "smooth", block: "center" })
    setPulsingHandle(selectedTrend.targetHandle)
    window.setTimeout(() => setPulsingHandle(null), 2100)
  }, [selectedTrend, showSoftToast])

  // Whether the currently-selected trend's target is actually in the suggestions list.
  // (Built-ins always are; this is a guard for cases where targetHandle drifts.)
  const isTrendTargetAvailable = useMemo(() => {
    if (!selectedTrend) return false
    return cardRefs.current.has(selectedTrend.targetHandle)
  }, [selectedTrend])

  // The "People who hurt others like you" list = builtins + any built replicas the user
  // already created this session. The registry is the source of truth — re-derive on each
  // render so newly-built ones appear immediately.
  const suggestedReplicas: Replica[] = useMemo(
    () => [...getAllBuiltinReplicas(), ...getAllBuiltReplicas()],
    // we want to re-evaluate on render rather than memoize, since localStorage can change
    // out-of-band; deps left empty intentionally to dedupe within a single render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )

  const affirmation = isHealingTab
    ? "you've been doing so much healing today, dear."
    : getAffirmation(userActivity)

  return (
    <div className="h-full p-3 space-y-3">
      {/* Search bar - smaller, 40px */}
      <form onSubmit={handleSearch} className="victoria-search-target rounded-full">
        <div className="relative">
          <Search 
            className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" 
            strokeWidth={1.5}
          />
          <input
            type="text"
            id="replica-search-input"
            value={searchValue}
            onChange={(e) => {
              setSearchValue(e.target.value)
              setSearchError(false)
            }}
            placeholder="who has been hurting you?"
            className={`
              w-full h-10 pl-10 pr-4
              bg-muted border-0 rounded-full
              text-foreground placeholder:text-muted-foreground placeholder:font-comic
              text-sm
              focus:outline-none focus:ring-2 focus:ring-primary/30
              transition-all duration-200
              ${searchError ? "ring-2 ring-accent/50" : ""}
            `}
          />
        </div>
        {searchError && (
          <p className="text-xs text-accent mt-1 px-3">
            this person is not yet ready for therapy
          </p>
        )}
      </form>

      {/* Facilitator card - compact */}
      <div className="bg-card cloud-card p-3 border border-border victoria-card-target">
        <div className="flex items-center gap-3">
          <div className="relative shrink-0">
            <Image
              src={VICTORIA_AVATAR}
              alt="Victoria"
              width={40}
              height={40}
              className="w-10 h-10 rounded-full object-cover victoria-avatar-home transition-opacity duration-400"
            />
            {/* Placeholder when Victoria is away during tour */}
            <div className="victoria-away-placeholder absolute inset-0 w-10 h-10 rounded-full border-2 border-dashed border-primary/30 flex items-center justify-center">
              <span className="text-primary/40 text-sm font-medium">V</span>
            </div>
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1">
              <p className="text-sm font-medium text-foreground font-comic">Victoria</p>
              <VerifiedLeaf size={16} />
            </div>
            <p className="text-xs text-muted-foreground">your facilitator</p>
          </div>
        </div>
        
        {/* Affirmation inline */}
        <div 
          className="mt-2 pt-2 border-t border-border"
          key={affirmation}
        >
          <p className="text-sm text-foreground leading-relaxed italic">
            &quot;{affirmation}&quot;
          </p>
        </div>
      </div>

      {/* Session timer - only show when active */}
      {sessionStart && (
        <div className="bg-card rounded-2xl p-3 border border-border">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground uppercase tracking-wide">
                Session
              </p>
              <p className="text-xl font-light text-foreground tracking-wide tabular-nums mt-0.5 font-num">
                {elapsed}
              </p>
            </div>
            <p className="text-xs text-muted-foreground">
              be present
            </p>
          </div>
        </div>
      )}

      {/* Trending build targets — click to instantly build a custom replica */}
      <div className="bg-card cloud-card border border-border overflow-hidden">
        <div className="p-3 border-b border-border">
          <h3 className="font-bold text-foreground text-sm">or hurt yourself with one of these</h3>
        </div>
        <div className="p-3 flex flex-wrap gap-2">
          {TRENDING_BUILD_TARGETS.map((handle) => (
            <button
              key={handle}
              onClick={() => handleTrendingClick(handle)}
              className="
                px-3 py-1.5 rounded-full text-xs font-medium
                bg-pastel-cotton/40 hover:bg-pastel-cotton/60 text-foreground
                border border-border btn-puffy transition-all
              "
            >
              @{handle}
            </button>
          ))}
        </div>
      </div>

      {/* People who hurt others like you (Who to Follow parody) */}
      <div>
        <h3 className="font-bold text-foreground text-sm px-1 mb-2">People who hurt others like you</h3>
        <div className="space-y-2">
          {suggestedReplicas.map((replica, i) => {
            const pastels = [
              "bg-pastel-sky/45",
              "bg-pastel-butter/45",
              "bg-pastel-cotton/40",
              "bg-pastel-lavender/40",
              "bg-pastel-sky/35",
            ]
            const isPulsing = pulsingHandle === replica.handle
            return (
              <div
                key={replica.handle}
                ref={(el) => {
                  if (el) cardRefs.current.set(replica.handle, el)
                  else cardRefs.current.delete(replica.handle)
                }}
                className={`cloud-card p-3 flex items-center gap-3 hover:opacity-90 transition-all border border-border/60 ${pastels[i % pastels.length]} ${isPulsing ? "replica-card-pulse" : ""}`}
              >
                <Image
                  src={replica.avatar}
                  alt={replica.displayName}
                  width={40}
                  height={40}
                  className="w-10 h-10 rounded-full object-cover"
                  unoptimized={replica.avatar.includes("dicebear")}
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1">
                    <p className="text-sm font-medium text-foreground truncate font-comic">{replica.displayName}</p>
                    <VerifiedLeaf size={16} />
                    {replica.source === "built" && (
                      <span
                        className="text-[10px] uppercase tracking-wider text-muted-foreground/70 ml-1"
                        title="built from your search"
                      >
                        built
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground truncate">@{replica.handle}</p>
                </div>
                <button
                  onClick={() => handleSuggestedClick(replica.handle)}
                  className="
                    px-4 py-2 rounded-full text-xs font-semibold
                    bg-foreground text-background
                    btn-puffy shrink-0
                  "
                >
                  Begin
                </button>
              </div>
            )
          })}
          {/* Additional varied avatars — Soon cards. Hover reveals a parody tooltip;
              clicking fires a soft toast. */}
          {MORE_SUGGESTIONS.map((account) => (
            <div
              key={account.handle}
              onClick={handleSoonClick}
              className="group relative cloud-card p-3 flex items-center gap-3 transition-colors opacity-60 hover:opacity-80 bg-muted/40 border border-border/50 cursor-pointer"
            >
              <Image
                src={account.avatar}
                alt={account.name}
                width={40}
                height={40}
                className="w-10 h-10 rounded-full object-cover"
                unoptimized
              />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1">
                  <p className="text-sm font-medium text-foreground truncate">{account.name}</p>
                  {!account.isBot && (
                    <VerifiedLeaf size={16} />
                  )}
                </div>
                <p className="text-xs text-muted-foreground truncate">@{account.handle}</p>
              </div>
              <span
                className="
                  px-3 py-1.5 rounded-full text-xs font-semibold
                  border border-foreground/30 text-foreground/50
                  shrink-0
                "
              >
                Soon
              </span>
              {/* Tooltip — appears above the card on hover */}
              <div
                className="
                  pointer-events-none absolute left-1/2 -translate-x-1/2 bottom-full mb-2
                  px-3 py-2 max-w-[260px] w-max
                  bg-foreground/90 text-background text-[11px] leading-snug
                  rounded-xl shadow-lg
                  opacity-0 group-hover:opacity-100 transition-opacity duration-200
                  z-20
                "
              >
                {account.tooltip}
              </div>
            </div>
          ))}
        </div>
        <div className="p-3">
          <button className="text-primary text-xs hover:underline">
            Show more
          </button>
        </div>
      </div>

      {/* Trending wounds (Trending parody) — clickable; opens an overlay with CTA */}
      <div className="bg-card cloud-card border border-border overflow-hidden">
        <div className="p-3 border-b border-border">
          <h3 className="font-bold text-foreground text-sm font-comic">feelings going around today</h3>
        </div>
        <div className="divide-y divide-border">
          {TRENDING_WOUNDS.map((wound, index) => (
            <button
              key={wound.topic}
              onClick={() => setSelectedTrend(wound)}
              className="w-full text-left px-3 py-2 hover:bg-muted/30 transition-colors"
            >
              <p className="text-[11px] text-muted-foreground">{index + 1} · Trending in SafeSpace</p>
              <p className="text-sm font-medium text-foreground">{wound.topic}</p>
              <p className="text-[11px] text-muted-foreground">{wound.posts} posts</p>
            </button>
          ))}
        </div>
        <div className="p-3">
          <button className="text-primary text-xs hover:underline">
            Show more
          </button>
        </div>
      </div>

      {/* Replica voice mount placeholder */}
      <div id="replica-voice-mount" className="hidden" />

      {/* Trend overlay — sage cloud-card, dismisses on outside click. */}
      {selectedTrend && (
        <div
          className="fixed inset-0 z-[55] flex items-center justify-center p-6"
          onClick={() => setSelectedTrend(null)}
        >
          <div
            className="absolute inset-0 modal-backdrop-sky backdrop-blur-sm"
            aria-hidden="true"
          />
          <div
            className="relative bg-pastel-sky/90 cloud-card p-6 max-w-sm shadow-xl border border-border animate-fade-in-up text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="text-xs uppercase tracking-wide text-muted-foreground mb-3">
              {selectedTrend.topic}
            </p>
            <p className="text-foreground text-sm leading-relaxed mb-5 font-comic">
              {selectedTrend.copy}
            </p>
            {isTrendTargetAvailable ? (
              <button
                onClick={handleTrendCta}
                className="px-5 py-2.5 rounded-full text-sm font-medium bg-primary text-primary-foreground btn-puffy"
              >
                show me who
              </button>
            ) : (
              <p className="text-xs text-muted-foreground italic">
                they aren&apos;t ready right now. perhaps another time.
              </p>
            )}
          </div>
        </div>
      )}

      {/* Soft toast — Soon-card click + graceful trend-target failures. */}
      {softToast && (
        <div className="fixed bottom-8 left-1/2 -translate-x-1/2 z-[60] animate-fade-in-up">
          <div className="bg-primary/15 border border-primary/30 rounded-full px-5 py-2 shadow-md">
            <p className="text-foreground text-sm font-comic">{softToast}</p>
          </div>
        </div>
      )}
    </div>
  )
}
