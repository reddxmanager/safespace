"use client"

import { useState, useEffect, useCallback, useRef } from "react"
import { Sidebar } from "@/components/safespace/sidebar"
import { SessionSpace } from "@/components/safespace/session-space"
import { Facilitator } from "@/components/safespace/facilitator"
import { ComposeModal } from "@/components/safespace/compose-modal"
import { ParodyBadge } from "@/components/safespace/parody-badge"
import { VictoriaIntro } from "@/components/safespace/victoria-intro"
import { ProfileView } from "@/components/safespace/profile-view"
import {
  SessionsStub,
  NotificationsStub,
  BoundariesStub,
  SavedStub,
} from "@/components/safespace/stubs/nav-stubs"

type NavView = "home" | "profile" | "sessions" | "notifications" | "boundaries" | "saved"
import {
  USER_AUTHOR,
  type Tweet,
  type UserActivity,
} from "@/lib/safespace-data"
import {
  authorFromReplica,
  type Replica,
} from "@/lib/replica-types"
import { getReplicaByHandle, saveBuiltReplica } from "@/lib/replica-registry"
import { addBlock } from "@/lib/safespace-storage"

const VENOM_THRESHOLD = 25

export default function SafeSpace() {
  const [selectedReplica, setSelectedReplica] = useState<Replica | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [sessionStart, setSessionStart] = useState<Date | null>(null)
  const [composingTweet, setComposingTweet] = useState<Tweet | null>(null)
  const [userTweets, setUserTweets] = useState<Tweet[]>([])
  const [replicaResponses, setReplicaResponses] = useState<Tweet[]>([])
  const [activeTab, setActiveTab] = useState<"active" | "healing">("active")
  const [replicaVenomTotal, setReplicaVenomTotal] = useState(0)
  const [blockNotification, setBlockNotification] = useState<string | null>(null)
  const [blockNotificationFading, setBlockNotificationFading] = useState(false)
  // Which view is showing in the center column. "home" = SessionSpace; everything else
  // is a separate page or stub. Session state (selectedReplica, composingTweet, etc.)
  // intentionally persists across nav switches so the user can pop back into the session.
  const [activeView, setActiveView] = useState<NavView>("home")
  // Build flow state — set when the user enters a non-registry handle and we kick off
  // /api/build-replica. The diagnostic readout pauses on "preparing voice..." until
  // buildReady flips true (or buildError is set).
  const [isBuildingReplica, setIsBuildingReplica] = useState(false)
  const [buildReady, setBuildReady] = useState(false)
  const [buildError, setBuildError] = useState<string | null>(null)
  const [userActivity, setUserActivity] = useState<UserActivity>({
    isIdle: true,
    hasTypedVenomous: false,
    replicaJustReplied: false,
    sessionMinutes: 0,
    refinementCount: 0,
  })

  // Page-level audio ref — survives modal unmount.
  const currentAudioRef = useRef<HTMLAudioElement | null>(null)

  // Ref to prevent double-triggering block
  const blockTriggeredRef = useRef(false)

  // Ref for venom total to avoid stale closures in setTimeout
  const venomTotalRef = useRef(0)

  // Refs for tweet arrays — used by block check inside setTimeout
  const userTweetsRef = useRef<Tweet[]>([])
  const replicaResponsesRef = useRef<Tweet[]>([])

  // Reads voiceId directly from the replica — registry sets this from env vars for
  // built-ins and from the ElevenLabs build flow for runtime-built replicas.
  const playReplicaVoice = useCallback((replyText: string, replica: Replica) => {
    if (!replica.voiceId) {
      console.warn("[audio] no voice ID set for replica:", replica.handle)
      return
    }

    if (currentAudioRef.current) {
      currentAudioRef.current.pause()
      currentAudioRef.current = null
    }

    fetch("/api/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: replyText, voiceId: replica.voiceId }),
    })
      .then(res => {
        if (!res.ok) {
          console.error("[audio] tts response not ok:", res.status)
          return
        }
        return res.blob()
      })
      .then(blob => {
        if (!blob) return
        const url = URL.createObjectURL(blob)
        const audio = new Audio(url)
        currentAudioRef.current = audio
        audio.onended = () => {
          URL.revokeObjectURL(url)
          currentAudioRef.current = null
        }
        audio.onerror = () => {
          URL.revokeObjectURL(url)
          currentAudioRef.current = null
        }
        void audio.play()
      })
      .catch(err => {
        console.error("[audio] tts fetch failed:", err)
      })
  }, [])

  // Start session timer when replica is selected
  useEffect(() => {
    if (selectedReplica && !sessionStart) {
      setSessionStart(new Date())
    }
  }, [selectedReplica, sessionStart])

  // Update session minutes
  useEffect(() => {
    if (!sessionStart) return
    const interval = setInterval(() => {
      const minutes = Math.floor((Date.now() - sessionStart.getTime()) / 60000)
      setUserActivity(prev => ({ ...prev, sessionMinutes: minutes }))
    }, 1000)
    return () => clearInterval(interval)
  }, [sessionStart])

  // Reset venom when replica changes
  useEffect(() => {
    if (venomTotalRef.current !== 0) {
      venomTotalRef.current = 0
      setReplicaVenomTotal(0)
    }
    blockTriggeredRef.current = false
  }, [selectedReplica])

  const handleNavClick = useCallback((id: string) => {
    // Map sidebar nav ids to view enum. Unknown ids fall through to home.
    const view = (
      id === "home" ||
      id === "profile" ||
      id === "sessions" ||
      id === "notifications" ||
      id === "boundaries" ||
      id === "saved"
        ? id
        : "home"
    ) as NavView
    setActiveView(view)
  }, [])

  const handleGoToHealing = useCallback(() => {
    setActiveView("home")
    setActiveTab("healing")
  }, [])

  // Sidebar "find someone" CTA — drop the user into the right-column search input.
  // Defers a tick so any view-switch settle happens first.
  const handleFindSomeone = useCallback(() => {
    setActiveView("home")
    requestAnimationFrame(() => {
      const input = document.getElementById("replica-search-input")
      if (input instanceof HTMLInputElement) {
        input.focus()
        input.scrollIntoView({ behavior: "smooth", block: "center" })
      }
    })
  }, [])

  const handleSelectReplica = useCallback((replica: Replica) => {
    setActiveView("home")
    setActiveTab("active")
    setIsBuildingReplica(false)
    setBuildReady(false)
    setBuildError(null)
    setIsLoading(true)
    setSelectedReplica(replica)
    setUserActivity(prev => ({ ...prev, isIdle: false }))
  }, [])

  // Centerpiece feature: user enters an arbitrary X handle, we generate a parody
  // personality + ElevenLabs voice and drop them into a session. While the API is
  // in flight (~10-30s) we render the diagnostic readout against a stub Replica;
  // when the build resolves, we swap in the real one and let the readout finish.
  const handleBuildReplica = useCallback(async (rawHandle: string) => {
    const handle = rawHandle.trim().replace(/^@/, "").toLowerCase()
    if (!handle) return

    // Already in the registry (builtin or previously-built)? Just open a session.
    const existing = getReplicaByHandle(handle)
    if (existing) {
      handleSelectReplica(existing)
      return
    }

    // Net new build — render the diagnostic with a stub replica, fire the API.
    setActiveView("home")
    setActiveTab("active")
    setBuildError(null)
    setBuildReady(false)
    setIsBuildingReplica(true)
    setIsLoading(true)
    setUserActivity(prev => ({ ...prev, isIdle: false }))

    const stub: Replica = {
      handle,
      displayName: handle,
      bio: "",
      avatar: "",
      archetype: "",
      voicePersona: "",
      voiceId: "",
      profileSnippet: "",
      personality: { core: "", tone_modifiers: [], vocabulary: [], avoid: [] },
      tweets: [],
      source: "built",
    }
    setSelectedReplica(stub)

    try {
      const res = await fetch("/api/build-replica", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ handle }),
      })
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}))
        const msg =
          errBody.error ||
          "this person isn't ready for therapy yet, dear. perhaps try someone else."
        setBuildError(
          res.status === 404 ? `${msg}. perhaps try someone else.` : msg,
        )
        return
      }
      // Route returns the full Replica object — server has already filled source,
      // builtAt, voiceId, avatar. Just persist and select.
      const built = (await res.json()) as Replica
      saveBuiltReplica(built)
      setSelectedReplica(built)
      setBuildReady(true)
    } catch (err) {
      console.error("[build-replica] client error:", err)
      setBuildError(
        "something went wrong building this replica. please try again.",
      )
    }
  }, [handleSelectReplica])

  const handleLoadingComplete = useCallback(() => {
    setIsLoading(false)
    setIsBuildingReplica(false)
    setBuildReady(false)
  }, [])

  const handleContinueSession = useCallback((tweet: Tweet) => {
    setComposingTweet(tweet)
    setUserActivity(prev => ({ ...prev, isIdle: false }))
  }, [])

  const handleBackToHome = useCallback(() => {
    setActiveView("home")
    setSelectedReplica(null)
    setUserTweets([])
    setReplicaResponses([])
    userTweetsRef.current = []
    replicaResponsesRef.current = []
    setComposingTweet(null)
    setSessionStart(null)
    setIsLoading(false)
    setIsBuildingReplica(false)
    setBuildReady(false)
    setBuildError(null)
    venomTotalRef.current = 0
    setReplicaVenomTotal(0)
    blockTriggeredRef.current = false
    setUserActivity({
      isIdle: true,
      hasTypedVenomous: false,
      replicaJustReplied: false,
      sessionMinutes: 0,
      refinementCount: 0,
    })
  }, [])

  const handleReleaseTweet = useCallback(
    (userText: string, replicaReply: string, venomScore: number) => {
      if (!selectedReplica) return

      console.log("[handleReleaseTweet] called:", {
        userText: userText.slice(0, 60),
        replicaReply: replicaReply.slice(0, 60),
        venomScore,
        replicaHandle: selectedReplica.handle,
      })

      const userTweet: Tweet = {
        id: `user-${Date.now()}`,
        content: userText,
        author: USER_AUTHOR,
        isUser: true,
      }

      setUserTweets(prev => {
        const updated = [...prev, userTweet]
        userTweetsRef.current = updated
        return updated
      })
      setUserActivity(prev => ({
        ...prev,
        isIdle: false,
        refinementCount: 0,
      }))

      // The replica reply text was already generated by the modal via /api/replica-reply.
      // Add a small delay before showing it in the feed so it feels like the reply is composing.
      setTimeout(() => {
        setUserActivity(prev => ({ ...prev, replicaJustReplied: true }))

        const replicaResponse: Tweet = {
          id: `replica-${Date.now()}`,
          content: replicaReply,
          author: authorFromReplica(selectedReplica),
          isReplicaResponse: true,
        }

        setReplicaResponses(prev => {
          const updated = [...prev, replicaResponse]
          replicaResponsesRef.current = updated
          return updated
        })

        // Accumulate venom
        const newTotal = venomTotalRef.current + venomScore
        venomTotalRef.current = newTotal
        setReplicaVenomTotal(newTotal)

        console.log(
          `[venom] reply to "${userText.slice(0, 40)}..." rated ${venomScore}/10 (total: ${newTotal}/${VENOM_THRESHOLD})`,
        )

        // Block check — inline, not an effect, so no dep cycle
        if (newTotal >= VENOM_THRESHOLD && !blockTriggeredRef.current) {
          blockTriggeredRef.current = true

          // Persist only the actual back-and-forth from this session, sorted chronologically
          // by the timestamp embedded in each tweet id (user-{ts} / replica-{ts}). Seed
          // tweets are NOT included — the healing tab should show the conversation that
          // crossed the line, not the corpus the replica started with.
          const conversation = [
            ...userTweetsRef.current,
            ...replicaResponsesRef.current,
          ].sort((a, b) => {
            const aTime = parseInt(a.id.split("-")[1] || "0")
            const bTime = parseInt(b.id.split("-")[1] || "0")
            return aTime - bTime
          })

          addBlock(selectedReplica.handle, conversation, newTotal)

          // Close modal immediately
          setComposingTweet(null)

          // Show notification
          setBlockNotification(
            `@${selectedReplica.handle} needs some quiet time. you're so brave.`,
          )

          // Fade out after 3s, then navigate home
          setTimeout(() => setBlockNotificationFading(true), 3000)
          setTimeout(() => {
            setBlockNotification(null)
            setBlockNotificationFading(false)
            handleBackToHome()
          }, 3500)
        } else {
          // Only play audio if not blocking (block notification takes precedence)
          setTimeout(() => {
            if (selectedReplica) {
              playReplicaVoice(replicaReply, selectedReplica)
            }
          }, 250)
        }

        setTimeout(() => {
          setUserActivity(prev => ({ ...prev, replicaJustReplied: false }))
        }, 3000)
      }, 800)
    },
    [selectedReplica, playReplicaVoice, handleBackToHome],
  )

  const handleRefinement = useCallback(() => {
    setUserActivity(prev => ({
      ...prev,
      refinementCount: prev.refinementCount + 1,
    }))
  }, [])

  const handleVenomousText = useCallback((isVenomous: boolean) => {
    setUserActivity(prev => ({ ...prev, hasTypedVenomous: isVenomous }))
  }, [])

  const handleTabChange = useCallback(
    (tab: "active" | "healing") => {
      if (tab === "active" && selectedReplica) {
        // Don't leave active session — just switch tab view
      }
      setActiveTab(tab)
    },
    [selectedReplica],
  )

  return (
    <div className="min-h-screen flex flex-col">
      {/* Main layout - Twitter-style: left sidebar, center feed (600px), right sidebar adjacent */}
      <div className="flex-1 flex justify-center">
        {/* Left sidebar - butter-tinted panel */}
        <aside className="hidden lg:block w-[68px] xl:w-[220px] shrink-0 border-r border-border sticky top-0 h-screen bg-pastel-butter/40 backdrop-blur-sm">
          <Sidebar
            activeNav={activeView}
            onNavClick={handleNavClick}
            onBeginSession={handleFindSomeone}
          />
        </aside>

        {/* Center - routed based on activeView. Session state persists across nav switches. */}
        <main className="w-full max-w-[600px] shrink-0 bg-card/60 backdrop-blur-sm">
          {activeView === "profile" && <ProfileView />}
          {activeView === "sessions" && <SessionsStub />}
          {activeView === "notifications" && <NotificationsStub />}
          {activeView === "boundaries" && (
            <BoundariesStub onGoToHealing={handleGoToHealing} />
          )}
          {activeView === "saved" && <SavedStub />}
          {activeView === "home" && (
            <SessionSpace
              selectedReplica={selectedReplica}
              isLoading={isLoading}
              userTweets={userTweets}
              replicaResponses={replicaResponses}
              replicaVenomTotal={replicaVenomTotal}
              activeTab={activeTab}
              onTabChange={handleTabChange}
              onSelectReplica={handleSelectReplica}
              onLoadingComplete={handleLoadingComplete}
              onContinueSession={handleContinueSession}
              onBack={handleBackToHome}
              isBuildingReplica={isBuildingReplica}
              buildReady={buildReady}
              buildError={buildError}
            />
          )}
        </main>

        {/* Right column - lavender-tinted panel */}
        <aside className="hidden lg:block w-[350px] shrink-0 sticky top-0 h-screen overflow-y-auto bg-pastel-lavender/35 backdrop-blur-sm">
          <Facilitator
            sessionStart={sessionStart}
            userActivity={userActivity}
            onSelectReplica={handleSelectReplica}
            onBuildReplica={handleBuildReplica}
            isHealingTab={activeTab === "healing"}
          />
        </aside>
      </div>

      {/* Mobile bottom nav */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 bg-card border-t border-border p-4">
        <div className="flex justify-around items-center">
          <button className="text-muted-foreground text-sm">Sessions</button>
          <button className="text-muted-foreground text-sm">Self</button>
        </div>
      </nav>

      {/* Compose modal */}
      {composingTweet && selectedReplica && (
        <ComposeModal
          replyingTo={composingTweet}
          replica={selectedReplica}
          replicaVenomTotal={replicaVenomTotal}
          onClose={() => setComposingTweet(null)}
          onRelease={handleReleaseTweet}
          onRefinement={handleRefinement}
          onVenomousText={handleVenomousText}
        />
      )}

      {/* Block notification overlay */}
      {blockNotification && (
        <div
          className={`
            fixed inset-0 z-[60] flex items-center justify-center p-6
            ${blockNotificationFading ? "animate-fade-out" : "animate-fade-in-up"}
          `}
        >
          <div className="bg-card cloud-card p-8 max-w-sm shadow-2xl border border-primary/20 text-center">
            <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-4">
              <span className="text-2xl">🌿</span>
            </div>
            <p className="text-foreground text-sm leading-relaxed font-comic">
              {blockNotification}
            </p>
            <p className="text-muted-foreground text-xs mt-3">
              this boundary has been preserved in your healing tab.
            </p>
          </div>
        </div>
      )}

      {/* Victoria intro tour — first visit only */}
      <VictoriaIntro onComplete={() => {}} />

      {/* Parody badge - always visible */}
      <ParodyBadge />
    </div>
  )
}
