"use client"

import { useState, useCallback, useEffect, useRef } from "react"
import { Mic, ArrowLeft, Shield } from "lucide-react"
import Image from "next/image"
import { DiagnosticReadout } from "./diagnostic-readout"
import { TweetCard } from "./tweet-card"
import { VerifiedLeaf } from "./verified-leaf"
import { PatienceRing } from "./patience-ring"
import { type Tweet } from "@/lib/safespace-data"
import { type Replica, seedTweetsAsFeedItems } from "@/lib/replica-types"
import { getReplicaByHandle } from "@/lib/replica-registry"
import {
  getBlockedSessions,
  getBlockedSession,
  type BlockedSession,
} from "@/lib/safespace-storage"

// Hand-curated prompt + subtext for empty-state suggestions, keyed by handle.
// Avatar/name resolve from the registry at render time.
const SUGGESTED_SESSION_COPY: Record<string, { prompt: string; subtext: string }> = {
  grindset_apex: {
    prompt: "@grindset_apex has been posting again",
    subtext: "something about cold plunges and weak men",
  },
  soft_truth: {
    prompt: "@soft_truth's recent thoughts may upset you",
    subtext: "mentions of karmic signs and aura readings",
  },
  last_decade: {
    prompt: "@last_decade is having a difficult week",
    subtext: "existential despair, chain restaurants",
  },
}

function timeAgo(timestamp: number): string {
  const seconds = Math.floor((Date.now() - timestamp) / 1000)
  if (seconds < 60) return "just now"
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? "" : "s"} ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`
  const days = Math.floor(hours / 24)
  return `${days} day${days === 1 ? "" : "s"} ago`
}

interface SessionSpaceProps {
  selectedReplica: Replica | null
  isLoading: boolean
  userTweets: Tweet[]
  replicaResponses: Tweet[]
  replicaVenomTotal: number
  activeTab: "active" | "healing"
  onTabChange: (tab: "active" | "healing") => void
  onSelectReplica: (replica: Replica) => void
  onLoadingComplete: () => void
  onContinueSession: (tweet: Tweet) => void
  onBack: () => void
  // When the diagnostic is animating during a built-replica build, these flags
  // make the readout pause on "preparing voice..." until the build resolves.
  isBuildingReplica?: boolean
  buildReady?: boolean
  buildError?: string | null
}

export function SessionSpace({
  selectedReplica,
  isLoading,
  userTweets,
  replicaResponses,
  replicaVenomTotal,
  activeTab,
  onTabChange,
  onSelectReplica,
  onLoadingComplete,
  onContinueSession,
  onBack,
  isBuildingReplica = false,
  buildReady = false,
  buildError = null,
}: SessionSpaceProps) {
  const [viewingBlockedHandle, setViewingBlockedHandle] = useState<
    string | null
  >(null)
  const [blockedSessions, setBlockedSessions] = useState<BlockedSession[]>([])
  const feedEndRef = useRef<HTMLDivElement>(null)

  // Refresh blocked sessions when switching to healing tab
  useEffect(() => {
    if (activeTab === "healing") {
      setBlockedSessions(getBlockedSessions())
      setViewingBlockedHandle(null)
    }
  }, [activeTab])

  // Debug: log venom changes (not every render)
  useEffect(() => {
    if (selectedReplica) {
      console.log("[ring] venom:", replicaVenomTotal, "pct:", (replicaVenomTotal / 25).toFixed(2))
    }
  }, [replicaVenomTotal, selectedReplica])

  // Auto-scroll feed to bottom when new tweets are added
  useEffect(() => {
    if (userTweets.length > 0 || replicaResponses.length > 0) {
      feedEndRef.current?.scrollIntoView({ behavior: "smooth" })
    }
  }, [userTweets.length, replicaResponses.length])

  const handleSuggestionClick = useCallback(
    (handle: string) => {
      const replica = getReplicaByHandle(handle)
      if (replica) {
        onSelectReplica(replica)
      }
    },
    [onSelectReplica],
  )

  // Page feed: most recent user tweet + most recent replica reply at top, then seed tweets.
  // Full conversation history lives in the modal.
  const recentExchange: Tweet[] = []
  if (userTweets.length > 0) {
    recentExchange.push(userTweets[userTweets.length - 1])
  }
  if (replicaResponses.length > 0) {
    recentExchange.push(replicaResponses[replicaResponses.length - 1])
  }
  const allTweets: Tweet[] = [
    ...recentExchange,
    ...(selectedReplica ? seedTweetsAsFeedItems(selectedReplica) : []),
  ]

  // Healing detail view
  const viewingBlocked = viewingBlockedHandle
    ? getBlockedSession(viewingBlockedHandle)
    : null
  const viewingBlockedReplica = viewingBlockedHandle
    ? getReplicaByHandle(viewingBlockedHandle)
    : null

  return (
    <div className="min-h-screen border-x border-border">
      {/* Twitter-style header with tabs */}
      <div className="sticky top-0 bg-background/80 backdrop-blur-sm z-10 border-b border-border">
        <div className="px-4 pt-3 pb-0">
          {selectedReplica && activeTab === "active" ? (
            <div className="flex items-center gap-3 mb-3">
              <button
                onClick={onBack}
                aria-label="end session"
                className="-ml-2 p-2 rounded-full hover:bg-muted/60 transition-colors"
              >
                <ArrowLeft
                  className="w-5 h-5 text-foreground"
                  strokeWidth={2}
                />
              </button>
              <h1 className="text-xl font-bold text-foreground font-comic">
                Session with @{selectedReplica.handle}
              </h1>
            </div>
          ) : viewingBlocked && activeTab === "healing" ? (
            <div className="flex items-center gap-3 mb-3">
              <button
                onClick={() => setViewingBlockedHandle(null)}
                aria-label="back to healing"
                className="-ml-2 p-2 rounded-full hover:bg-muted/60 transition-colors"
              >
                <ArrowLeft
                  className="w-5 h-5 text-foreground"
                  strokeWidth={2}
                />
              </button>
              <h1 className="text-xl font-bold text-foreground font-comic">
                Preserved session
              </h1>
            </div>
          ) : (
            <h1 className="text-xl font-bold text-foreground mb-3 font-comic">Home</h1>
          )}
        </div>

        {/* Tab bar — active tab is a sage pill chip; inactive is plain text */}
        <div className="flex justify-center gap-3 py-3">
          <button
            onClick={() => onTabChange("active")}
            className={`
              px-5 py-1.5 text-sm font-medium transition-all
              ${
                activeTab === "active"
                  ? "tab-pill-active"
                  : "text-muted-foreground hover:text-foreground"
              }
            `}
          >
            Active
          </button>
          <button
            onClick={() => onTabChange("healing")}
            className={`
              px-5 py-1.5 text-sm font-medium transition-all
              ${
                activeTab === "healing"
                  ? "tab-pill-active"
                  : "text-muted-foreground hover:text-foreground"
              }
            `}
          >
            Healing
          </button>
        </div>
      </div>

      {/* ===== ACTIVE TAB ===== */}
      {activeTab === "active" && (
        <>
          {/* Compose card - always visible at top of feed */}
          {!selectedReplica && (
            <div className="p-4 border-b border-border">
              <div className="flex gap-3">
                <div className="w-10 h-10 rounded-full bg-secondary flex items-center justify-center shrink-0">
                  <span className="text-sm font-medium text-secondary-foreground">
                    Y
                  </span>
                </div>
                <div className="flex-1">
                  <div className="bg-muted/30 border border-primary/20 rounded-2xl px-4 py-3 min-h-[60px] flex items-center justify-between cursor-pointer hover:bg-muted/50 transition-colors">
                    <span className="text-muted-foreground text-base">
                      what&apos;s weighing on you today?
                    </span>
                    <div className="w-9 h-9 rounded-full bg-primary/10 flex items-center justify-center">
                      <Mic
                        className="w-4 h-4 text-primary"
                        strokeWidth={1.5}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Selected replica header chip with patience ring */}
          {selectedReplica && !isLoading && (
            <div className="px-4 py-3 border-b border-border">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-muted rounded-full">
                <PatienceRing venomTotal={replicaVenomTotal} size={32}>
                  <Image
                    src={selectedReplica.avatar}
                    alt={selectedReplica.displayName}
                    width={24}
                    height={24}
                    className="w-6 h-6 rounded-full object-cover"
                    unoptimized={selectedReplica.avatar.includes("dicebear")}
                  />
                </PatienceRing>
                <span className="text-sm font-medium text-foreground">
                  {selectedReplica.displayName}
                </span>
                <VerifiedLeaf size={16} />
                <span className="text-sm text-muted-foreground">
                  @{selectedReplica.handle}
                </span>
              </div>
            </div>
          )}

          {/* Loading diagnostic readout */}
          {isLoading && selectedReplica && (
            <div className="p-4">
              <DiagnosticReadout
                replica={selectedReplica}
                onComplete={onLoadingComplete}
                building={isBuildingReplica}
                ready={buildReady}
                errorMessage={buildError}
                onBack={onBack}
              />
            </div>
          )}

          {/* Feed - either suggested sessions or actual tweets */}
          {!isLoading && !selectedReplica && (
            <div className="divide-y divide-border">
              {Object.entries(SUGGESTED_SESSION_COPY).map(([handle, copy]) => {
                const replica = getReplicaByHandle(handle)
                if (!replica) return null
                return (
                  <button
                    key={handle}
                    onClick={() => handleSuggestionClick(handle)}
                    className="w-full p-4 text-left hover:bg-muted/30 transition-colors"
                  >
                    <div className="flex gap-3">
                      <Image
                        src={replica.avatar}
                        alt={replica.displayName}
                        width={40}
                        height={40}
                        className="w-10 h-10 rounded-full object-cover shrink-0"
                        unoptimized={replica.avatar.includes("dicebear")}
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1">
                          <span className="font-bold text-foreground text-[15px]">
                            {replica.displayName}
                          </span>
                          <VerifiedLeaf size={18} />
                          <span className="text-muted-foreground text-[15px]">
                            @{replica.handle}
                          </span>
                        </div>
                        <p className="text-foreground text-[15px] mt-1">
                          {copy.prompt}
                        </p>
                        <p className="text-muted-foreground text-sm mt-0.5">
                          {copy.subtext}
                        </p>
                        <div className="mt-2 flex items-center gap-4 text-muted-foreground text-xs">
                          <span>suggested for you</span>
                          <span className="text-primary">begin session</span>
                        </div>
                      </div>
                    </div>
                  </button>
                )
              })}
            </div>
          )}

          {/* Active session feed */}
          {!isLoading && selectedReplica && (
            <div className="py-2">
              {allTweets.map((tweet, index) => (
                <TweetCard
                  key={tweet.id}
                  tweet={tweet}
                  onContinueSession={onContinueSession}
                  style={{ animationDelay: `${index * 100}ms` }}
                  tintIndex={index}
                />
              ))}
              <div ref={feedEndRef} />
            </div>
          )}
        </>
      )}

      {/* ===== HEALING TAB ===== */}
      {activeTab === "healing" && !viewingBlocked && (
        <>
          {blockedSessions.length === 0 ? (
            <div className="p-8 text-center">
              <Shield
                className="w-10 h-10 text-primary/40 mx-auto mb-4"
                strokeWidth={1.5}
              />
              <p className="text-foreground text-sm leading-relaxed font-comic">
                no one has been a meanie yet.
              </p>
              <p className="text-muted-foreground text-sm mt-1 font-comic">
                great job.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-border">
              {blockedSessions.map((session) => {
                const replica = getReplicaByHandle(session.replicaHandle)
                if (!replica) return null
                return (
                  <div
                    key={session.replicaHandle}
                    className="p-4 flex items-center gap-3"
                  >
                    {/* Desaturated avatar */}
                    <div className="relative">
                      <Image
                        src={replica.avatar}
                        alt={replica.displayName}
                        width={48}
                        height={48}
                        className="w-12 h-12 rounded-full object-cover grayscale-[40%] opacity-80"
                        unoptimized={replica.avatar.includes("dicebear")}
                      />
                      <div className="absolute inset-0 rounded-full bg-primary/10" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1">
                        <span className="font-bold text-foreground text-sm">
                          {replica.displayName}
                        </span>
                        <VerifiedLeaf size={16} />
                        <span className="text-muted-foreground text-sm">
                          @{replica.handle}
                        </span>
                      </div>
                      <p className="text-muted-foreground text-xs mt-0.5">
                        you set a boundary {timeAgo(session.blockedAt)}
                      </p>
                    </div>
                    <button
                      onClick={() =>
                        setViewingBlockedHandle(session.replicaHandle)
                      }
                      className="
                        px-3 py-1.5 rounded-full text-xs font-semibold
                        border border-primary/30 text-primary
                        hover:bg-primary/10 transition-colors shrink-0
                      "
                    >
                      sit with this
                    </button>
                  </div>
                )
              })}
            </div>
          )}
        </>
      )}

      {/* ===== HEALING DETAIL — frozen conversation ===== */}
      {activeTab === "healing" && viewingBlocked && viewingBlockedReplica && (
        <>
          {/* Frozen conversation header */}
          <div className="p-4 border-b border-border bg-primary/5">
            <p className="text-sm text-foreground leading-relaxed">
              this session has been preserved. @{viewingBlockedReplica.handle}{" "}
              has set a boundary.
            </p>
          </div>

          {/* Frozen tweets — read only */}
          <div className="py-2">
            {viewingBlocked.conversation.map((tweet, index) => (
              <TweetCard
                key={tweet.id || `frozen-${index}`}
                tweet={tweet}
                readOnly
                style={{ animationDelay: `${index * 50}ms` }}
                tintIndex={index}
              />
            ))}
          </div>
        </>
      )}
    </div>
  )
}
