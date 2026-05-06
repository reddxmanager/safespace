"use client"

import { useState, useEffect, useCallback, useRef } from "react"
import { Mic, X, Loader2 } from "lucide-react"
import Image from "next/image"
import { type Tweet } from "@/lib/safespace-data"
import type { Replica } from "@/lib/replica-types"
import { useVoiceLoop } from "@/lib/use-voice-loop"
import { useUserAvatar } from "@/lib/user-avatar"
import { VerifiedLeaf } from "./verified-leaf"
import { PatienceRing } from "./patience-ring"

interface ComposeModalProps {
  replyingTo: Tweet
  replica: Replica
  replicaVenomTotal: number
  onClose: () => void
  onRelease: (userText: string, replicaReply: string, venomScore: number) => void
  onRefinement: () => void
  onVenomousText: (isVenomous: boolean) => void
}

const VENOMOUS_WORDS = ["hate", "stupid", "fuck", "idiot", "moron", "dumb", "pathetic", "loser"]

export function ComposeModal({
  replyingTo,
  replica,
  replicaVenomTotal,
  onClose,
  onRelease,
  onRefinement,
  onVenomousText,
}: ComposeModalProps) {
  const userAvatar = useUserAvatar()
  const [isTyping, setIsTyping] = useState(false)
  const [textInput, setTextInput] = useState("")
  const [pendingReply, setPendingReply] = useState<{
    text: string
    venom: number
    userText: string
  } | null>(null)

  const scrollRef = useRef<HTMLDivElement>(null)

  const handleReplicaReply = useCallback(
    (reply: string, venomScore: number, userText: string) => {
      setPendingReply({ text: reply, venom: venomScore, userText })
    },
    [],
  )

  const {
    state,
    draft,
    errorMessage,
    startListening,
    stopListening,
    submitTyped,
    adjustTone,
    release: releaseDraft,
    reset,
    conversationHistory,
  } = useVoiceLoop({
    replica,
    onReplicaReply: handleReplicaReply,
  })

  // Surface venom-word presence to the parent (Victoria affirmations).
  useEffect(() => {
    const text = (draft + textInput).toLowerCase()
    const hasVenomous = VENOMOUS_WORDS.some((word) => text.includes(word))
    onVenomousText(hasVenomous)
  }, [draft, textInput, onVenomousText])

  // When the replica's reply arrives and the hook returns to idle, push the reply
  // up to the page state and reset the modal for the next exchange.
  useEffect(() => {
    if (pendingReply && state === "idle") {
      onRelease(pendingReply.userText, pendingReply.text, pendingReply.venom)
      setPendingReply(null)
      setTextInput("")
      setIsTyping(false)
      reset()
    }
  }, [pendingReply, state, onRelease, reset])

  // Auto-scroll conversation to bottom on new entries.
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTo({
        top: scrollRef.current.scrollHeight,
        behavior: "smooth",
      })
    }
  }, [conversationHistory.length])

  const handleMicClick = useCallback(() => {
    if (state === "listening") {
      stopListening()
    } else if (state === "idle" || state === "error") {
      startListening()
    }
  }, [state, startListening, stopListening])

  const handleTextSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault()
      if (!textInput.trim()) return
      submitTyped(textInput)
    },
    [textInput, submitTyped],
  )

  const handleRefinement = useCallback(
    (tone: "sharper" | "softer" | "sardonic" | "hashtags") => {
      adjustTone(tone)
      onRefinement()
    },
    [adjustTone, onRefinement],
  )

  const handleRelease = useCallback(() => {
    releaseDraft(replicaVenomTotal)
  }, [releaseDraft, replicaVenomTotal])

  const showDraft = state === "drafted" || state === "refining"
  const showReleasing = state === "releasing"
  const isMicActive = state === "listening"
  const isMicDisabled = state === "transcribing" || state === "refining"
  const hasConversation = conversationHistory.length > 0

  return (
    <div className="fixed inset-0 modal-backdrop-sky backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-card cloud-card w-full max-w-lg max-h-[80vh] shadow-2xl border border-border animate-fade-in-up flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-border shrink-0">
          <div className="flex items-center gap-3">
            <PatienceRing venomTotal={replicaVenomTotal} size={36}>
              <Image
                src={replica.avatar}
                alt={replica.displayName}
                width={28}
                height={28}
                className="w-7 h-7 rounded-full object-cover"
                unoptimized={replica.avatar.includes("dicebear")}
              />
            </PatienceRing>
            <span className="text-sm text-muted-foreground">
              session with @{replica.handle}
            </span>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-muted-foreground hover:text-foreground transition-colors"
            aria-label="close"
          >
            <X className="w-5 h-5" strokeWidth={1.5} />
          </button>
        </div>

        {/* Conversation area — only rendered when there are exchanges */}
        {hasConversation && (
          <div
            ref={scrollRef}
            className="flex-1 overflow-y-auto min-h-0 px-5 py-3 space-y-1 border-b border-border"
          >
            {conversationHistory.map((turn, i) => (
              <div
                key={i}
                className={`flex gap-2.5 py-2 px-3 cloud-card-sm border border-border/50 ${
                  turn.role === "user"
                    ? "bg-pastel-butter/40"
                    : "bg-pastel-sky/40"
                }`}
              >
                <Image
                  src={
                    turn.role === "user" ? userAvatar : replica.avatar
                  }
                  alt={turn.role === "user" ? "You" : replica.displayName}
                  width={32}
                  height={32}
                  className="w-8 h-8 rounded-full object-cover shrink-0 mt-0.5"
                  unoptimized={
                    turn.role === "user" || replica.avatar.includes("dicebear")
                  }
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1">
                    <span className="font-bold text-foreground text-sm">
                      {turn.role === "user" ? "You" : replica.displayName}
                    </span>
                    {turn.role === "replica" && <VerifiedLeaf size={14} />}
                    <span className="text-muted-foreground text-xs">
                      @
                      {turn.role === "user"
                        ? "healing_journey"
                        : replica.handle}
                    </span>
                  </div>
                  <p className="text-foreground text-sm leading-normal mt-0.5 whitespace-pre-wrap">
                    {turn.content}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Compose dock */}
        <div className="shrink-0 p-6">
          {showReleasing ? (
            /* Releasing state — just a centered loader */
            <div className="flex items-center justify-center gap-3 py-6 text-muted-foreground text-sm">
              <Loader2 className="w-5 h-5 animate-spin" />
              they are formulating a response...
            </div>
          ) : !showDraft ? (
            /* Idle / listening / error — mic + type input */
            <>
              {!hasConversation && (
                <p className="text-center text-foreground mb-6">
                  what would you like to express?
                </p>
              )}

              <div className="flex flex-col items-center gap-3">
                <button
                  onClick={handleMicClick}
                  disabled={isMicDisabled}
                  className={`
                    w-24 h-24 rounded-full
                    bg-primary text-primary-foreground
                    flex items-center justify-center
                    ${isMicActive ? "btn-puffy animate-pulse-soft scale-110" : "btn-mic-marshmallow"}
                    hover:opacity-95
                    disabled:cursor-not-allowed disabled:opacity-50
                  `}
                  aria-label={isMicActive ? "stop recording" : "start recording"}
                >
                  {isMicDisabled ? (
                    <Loader2 className="w-9 h-9 animate-spin" strokeWidth={1.5} />
                  ) : (
                    <Mic className="w-10 h-10" strokeWidth={1.5} />
                  )}
                </button>

                {state === "listening" && (
                  <p className="text-sm text-primary animate-pulse-soft">
                    listening...
                  </p>
                )}
                {(state === "idle" || state === "error") && (
                  <p className="text-xs text-muted-foreground">
                    {hasConversation ? "keep going" : "speak freely"}
                  </p>
                )}
                {state === "error" && errorMessage && (
                  <p className="text-xs text-accent text-center max-w-xs px-4">
                    {errorMessage}
                  </p>
                )}
              </div>

              {!isTyping ? (
                <button
                  onClick={() => setIsTyping(true)}
                  className="mt-4 text-sm text-muted-foreground hover:text-foreground transition-colors mx-auto block"
                >
                  or type instead
                </button>
              ) : (
                <form onSubmit={handleTextSubmit} className="mt-4">
                  <textarea
                    value={textInput}
                    onChange={(e) => setTextInput(e.target.value)}
                    placeholder="express yourself..."
                    className="
                      w-full h-20 p-3
                      bg-muted rounded-xl
                      text-foreground placeholder:text-muted-foreground
                      text-sm leading-relaxed
                      focus:outline-none focus:ring-2 focus:ring-primary/30
                      resize-none
                    "
                    autoFocus
                  />
                  <button
                    type="submit"
                    disabled={!textInput.trim()}
                    className="
                      mt-2 px-5 py-1.5
                      bg-primary text-primary-foreground
                      rounded-full text-sm font-medium
                      hover:opacity-90 transition-opacity
                      disabled:opacity-50 disabled:cursor-not-allowed
                    "
                  >
                    Continue
                  </button>
                </form>
              )}
            </>
          ) : (
            /* Drafted / refining — draft preview + tone buttons + release */
            <>
              <div className="bg-muted rounded-2xl p-4 mb-4 min-h-[60px] flex items-center">
                {state === "refining" ? (
                  <div className="flex items-center gap-3 text-muted-foreground text-sm">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Victoria is sitting with that...
                  </div>
                ) : (
                  <p className="text-foreground leading-relaxed text-sm">
                    {draft}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap gap-2 mb-4">
                {(["sharper", "softer", "hashtags", "sardonic"] as const).map(
                  (tone) => (
                    <button
                      key={tone}
                      onClick={() => handleRefinement(tone)}
                      disabled={state !== "drafted"}
                      className="
                        px-3 py-1.5 bg-card border border-border rounded-full
                        text-xs text-muted-foreground
                        hover:bg-muted hover:text-foreground
                        transition-all duration-500
                        disabled:opacity-50 disabled:cursor-not-allowed
                      "
                    >
                      {tone === "hashtags"
                        ? "add hashtags"
                        : tone === "sardonic"
                          ? "more sardonic"
                          : `make ${tone}`}
                    </button>
                  ),
                )}
              </div>

              <button
                onClick={handleRelease}
                disabled={state !== "drafted"}
                className="
                  w-full py-3.5
                  bg-primary text-primary-foreground
                  rounded-full font-medium text-base
                  btn-puffy
                  disabled:opacity-50 disabled:cursor-not-allowed
                "
              >
                send it!
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
