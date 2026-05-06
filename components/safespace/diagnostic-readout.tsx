"use client"

import { useState, useEffect } from "react"
import { Check, Loader2, X } from "lucide-react"
import Image from "next/image"
import { DIAGNOSTIC_LINES } from "@/lib/safespace-data"
import {
  colorForReplica,
  initialsForReplica,
  type Replica,
} from "@/lib/replica-types"

// DIAGNOSTIC_LINES is 6 entries: 5 preparation ticks + the final "they are ready" reveal.
// In build mode we hold on the 5th tick (index 4: "tuning the resonance...") with a soft
// pulse until the API returns, then advance to the final reveal.
const PREP_TICK_COUNT = DIAGNOSTIC_LINES.length - 1

// Cycling reassurance messages shown on the held tick during a long build (Voice Design
// can take 20-40s). Replaces the static "tuning the resonance..." line after a brief delay
// so the user sees motion while the API is in flight.
const CYCLING_BUILD_MESSAGES = [
  "this one is taking a moment, dear...",
  "some people have a lot to unpack...",
  "i'm being especially careful with their voice...",
  "they're complicated. that's okay.",
  "almost ready...",
  "this is normal. don't worry, dear.",
  "some souls take longer to map...",
  "you're doing so well, just waiting...",
]
const CYCLE_INTERVAL_MS = 4000
const CYCLE_START_DELAY_MS = 1500

interface DiagnosticReadoutProps {
  replica: Replica
  onComplete: () => void
  // For built replicas: pause on the last preparation tick until ready=true.
  building?: boolean
  // Required when `building` — true once the build has resolved.
  ready?: boolean
  // When set, halt on the current line and render the message + Go Back button.
  errorMessage?: string | null
  onBack?: () => void
}

export function DiagnosticReadout({
  replica,
  onComplete,
  building = false,
  ready = false,
  errorMessage = null,
  onBack,
}: DiagnosticReadoutProps) {
  const [visibleLines, setVisibleLines] = useState(0)
  const [showProfile, setShowProfile] = useState(false)
  // -1 = haven't started cycling yet (still showing the static "tuning..." line).
  // 0..N-1 = current index into CYCLING_BUILD_MESSAGES.
  const [cyclingIndex, setCyclingIndex] = useState(-1)

  // True while the readout is paused on the last prep tick waiting for the build API.
  const isPausedOnPrep =
    building && !ready && visibleLines === PREP_TICK_COUNT

  useEffect(() => {
    if (errorMessage) return

    if (visibleLines >= DIAGNOSTIC_LINES.length) {
      setShowProfile(true)
      const t = setTimeout(onComplete, 1500)
      return () => clearTimeout(t)
    }

    // After the 5 prep ticks are shown, pause if the build isn't done yet.
    if (isPausedOnPrep) return

    const t = setTimeout(() => setVisibleLines(v => v + 1), 500)
    return () => clearTimeout(t)
  }, [visibleLines, isPausedOnPrep, errorMessage, onComplete])

  // While paused waiting on a build, after a brief delay start cycling reassurance
  // messages so the readout doesn't look frozen during long Voice Design builds.
  useEffect(() => {
    if (!isPausedOnPrep) {
      setCyclingIndex(-1)
      return
    }
    let intervalId: ReturnType<typeof setInterval> | null = null
    const startId = setTimeout(() => {
      setCyclingIndex(0)
      intervalId = setInterval(() => {
        setCyclingIndex(i => (i + 1) % CYCLING_BUILD_MESSAGES.length)
      }, CYCLE_INTERVAL_MS)
    }, CYCLE_START_DELAY_MS)
    return () => {
      clearTimeout(startId)
      if (intervalId) clearInterval(intervalId)
    }
  }, [isPausedOnPrep])

  return (
    <div className="mt-8 space-y-6">
      {/* Preparing panel */}
      <div className="bg-card cloud-card p-6 border border-border shadow-sm">
        <p className="text-xs text-muted-foreground uppercase tracking-wide mb-4 font-comic">
          preparing your new friend
        </p>

        <div className="space-y-3">
          {DIAGNOSTIC_LINES.slice(0, visibleLines).map((line, index) => {
            // The currently-pending prep tick (when paused waiting on the build) gets a
            // spinner instead of a checkmark and a soft pulse on the icon container.
            const isPendingTick =
              isPausedOnPrep && index === visibleLines - 1
            // Once cycling kicks in, swap the static line for the current cycling message.
            const showCycling = isPendingTick && cyclingIndex >= 0
            const lineText = showCycling
              ? CYCLING_BUILD_MESSAGES[cyclingIndex]
              : line
            // Re-key the <p> when the cycled message changes so React fades it in.
            const lineKey = showCycling ? `cycle-${cyclingIndex}` : `line-${index}`
            return (
              <div
                key={index}
                className="flex items-center gap-3 animate-fade-in-up"
                style={{ animationDelay: `${index * 100}ms` }}
              >
                <div
                  className={`w-5 h-5 rounded-full bg-primary/20 flex items-center justify-center shrink-0 ${
                    isPendingTick ? "animate-pulse" : ""
                  }`}
                >
                  {isPendingTick ? (
                    <Loader2
                      className="w-3 h-3 text-primary animate-spin"
                      strokeWidth={2}
                    />
                  ) : (
                    <Check
                      className="w-3 h-3 text-primary animate-fade-in-up"
                      strokeWidth={2}
                      style={{ animationDelay: "200ms", animationFillMode: "both" }}
                    />
                  )}
                </div>
                <p
                  key={lineKey}
                  className={`text-sm text-foreground ${
                    showCycling
                      ? "animate-fade-in-up italic"
                      : isPendingTick
                        ? "animate-pulse"
                        : ""
                  }`}
                >
                  {lineText}
                </p>
              </div>
            )
          })}

          {/* Error halt — replaces what would've been the final reveal */}
          {errorMessage && (
            <div className="flex items-center gap-3 animate-fade-in-up pt-1">
              <div className="w-5 h-5 rounded-full bg-accent/20 flex items-center justify-center shrink-0">
                <X className="w-3 h-3 text-accent" strokeWidth={2} />
              </div>
              <p className="text-sm text-foreground">{errorMessage}</p>
            </div>
          )}
        </div>

        {errorMessage && onBack && (
          <button
            onClick={onBack}
            className="mt-5 px-4 py-2 rounded-full text-xs font-semibold border border-foreground/30 text-foreground hover:bg-muted/50 transition-colors"
          >
            go back
          </button>
        )}
      </div>

      {/* Profile snippet — only on successful completion */}
      {showProfile && !errorMessage && (
        <div className="bg-pastel-cotton/40 cloud-card p-6 animate-fade-in-up border border-border/60">
          <div className="flex items-center gap-3 mb-4">
            {replica.avatar ? (
              <Image
                src={replica.avatar}
                alt={replica.displayName}
                width={48}
                height={48}
                className="w-12 h-12 rounded-full object-cover"
                unoptimized={replica.avatar.includes("dicebear")}
              />
            ) : (
              <div
                className={`
                  w-12 h-12 rounded-full flex items-center justify-center
                  ${colorForReplica(replica.handle) === "primary" ? "bg-primary text-primary-foreground" : ""}
                  ${colorForReplica(replica.handle) === "secondary" ? "bg-secondary text-secondary-foreground" : ""}
                  ${colorForReplica(replica.handle) === "accent" ? "bg-accent text-accent-foreground" : ""}
                `}
              >
                <span className="text-lg font-medium">{initialsForReplica(replica)}</span>
              </div>
            )}
            <div>
              <p className="font-medium text-foreground">{replica.displayName}</p>
              <p className="text-sm text-muted-foreground">@{replica.handle}</p>
            </div>
          </div>
          <p className="text-xs text-muted-foreground leading-relaxed italic">
            {replica.profileSnippet}
          </p>
        </div>
      )}
    </div>
  )
}
