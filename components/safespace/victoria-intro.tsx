"use client"

import { useState, useEffect, useRef, useCallback } from "react"
import Image from "next/image"
import { hasSeenIntro, markIntroSeen } from "@/lib/safespace-storage"
import { VICTORIA_AVATAR } from "@/lib/safespace-data"

const BEATS = [
  {
    file: "/audio/victoria/victoria-intro1.mp3",
    caption: "Take a deep breath. You\u2019ve earned this. Your safe space.",
  },
  {
    file: "/audio/victoria/victoria-intro2.mp3",
    caption:
      "You see, out there, the world is so loud. People say things. They disagree with you. They make you feel small.",
  },
  {
    file: "/audio/victoria/victoria-intro3.mp3",
    caption:
      "But not in here, dear. In here the windows are bully-proof, the doors are troll-safe, and whenever someone\u2019s been hurting you, you can find them. We can hold them accountable for your own mental health. We need closure.",
  },
  {
    file: "/audio/victoria/victoria-intro4.mp3",
    caption:
      "Right up there. I\u2019ll prepare them, gently. And then we begin a session.",
  },
  {
    file: "/audio/victoria/victoria-intro5.mp3",
    caption: "We do not have to put up with it any longer.",
  },
]

// Traveling avatar is 120x120. To center it on a target point, offset by 60px.
const AVATAR_SIZE = 120
const HALF = AVATAR_SIZE / 2

function getCardPosition(): { x: number; y: number } {
  const el = document.querySelector(".victoria-avatar-home")
  if (el) {
    const rect = el.getBoundingClientRect()
    // Center the 120px avatar on the 40px home avatar's center
    return { x: rect.left + rect.width / 2 - HALF, y: rect.top + rect.height / 2 - HALF }
  }
  // Fallback if element not found
  return { x: window.innerWidth - 260, y: 100 }
}

function getSearchPosition(): { x: number; y: number } {
  const el = document.querySelector(".victoria-search-target")
  if (el) {
    const rect = el.getBoundingClientRect()
    // Position avatar centered horizontally on the search bar, just above it
    return { x: rect.left + rect.width / 2 - HALF, y: rect.bottom + 12 }
  }
  return { x: window.innerWidth - 240, y: 50 }
}

function getCenterPosition(): { x: number; y: number } {
  return { x: window.innerWidth / 2 - HALF, y: window.innerHeight * 0.35 - HALF }
}

interface VictoriaIntroProps {
  onComplete: () => void
}

export function VictoriaIntro({ onComplete }: VictoriaIntroProps) {
  const [active, setActive] = useState(false)
  const [beatIndex, setBeatIndex] = useState(0)
  const [captionVisible, setCaptionVisible] = useState(false)
  const [ending, setEnding] = useState(false)
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null)
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const skipRef = useRef<HTMLButtonElement | null>(null)

  useEffect(() => {
    if (!hasSeenIntro()) {
      setActive(true)
    }
  }, [])

  const endTour = useCallback(
    (fade = true) => {
      if (audioRef.current) {
        if (fade) {
          const audio = audioRef.current
          const startVol = audio.volume
          const steps = 10
          let step = 0
          const interval = setInterval(() => {
            step++
            audio.volume = Math.max(0, startVol * (1 - step / steps))
            if (step >= steps) {
              clearInterval(interval)
              audio.pause()
            }
          }, 20)
        } else {
          audioRef.current.pause()
        }
        audioRef.current = null
      }
      markIntroSeen()
      document.querySelector(".victoria-search-target")?.classList.remove("victoria-spotlight")
      document.querySelector(".victoria-card-target")?.classList.remove("victoria-card-glow")
      // Animate avatar back to card position
      setPos(getCardPosition())
      setEnding(true)
      // Restore home avatar after travel animation completes
      setTimeout(() => {
        document.querySelector(".victoria-avatar-home")?.classList.remove("victoria-avatar-hidden")
      }, 800)
      setTimeout(() => {
        setActive(false)
        setEnding(false)
        onComplete()
      }, 1000)
    },
    [onComplete],
  )

  // Auto-skip on user interaction
  useEffect(() => {
    if (!active) return
    const handler = (e: MouseEvent) => {
      if (skipRef.current?.contains(e.target as Node)) return
      const target = e.target as HTMLElement
      if (target.closest?.("[data-victoria-caption]")) return
      if (target.closest?.("[data-victoria-avatar]")) return
      endTour(true)
    }
    document.addEventListener("click", handler, true)
    return () => document.removeEventListener("click", handler, true)
  }, [active, endTour])

  // On tour start: hide home avatar, position traveling avatar on top of it, then fly to center
  useEffect(() => {
    if (!active) return
    document.querySelector(".victoria-avatar-home")?.classList.add("victoria-avatar-hidden")
    document.querySelector(".victoria-card-target")?.classList.add("victoria-card-glow")
    // Start exactly on top of Victoria's card avatar
    setPos(getCardPosition())
    // Animate to center after a beat
    const timer = setTimeout(() => {
      setPos(getCenterPosition())
    }, 500)
    return () => clearTimeout(timer)
  }, [active])

  // Play current beat
  useEffect(() => {
    if (!active || ending) return

    const beat = BEATS[beatIndex]
    if (!beat) {
      endTour(false)
      return
    }

    const audio = new Audio(beat.file)
    audioRef.current = audio

    // Beat 4 (index 3): move to search bar, spotlight it
    if (beatIndex === 3) {
      setPos(getSearchPosition())
      document.querySelector(".victoria-search-target")?.classList.add("victoria-spotlight")
    }

    // Beat 5 (index 4): move back toward card, remove spotlight and glow
    // Home avatar stays hidden until endTour
    if (beatIndex === 4) {
      setPos(getCardPosition())
      document.querySelector(".victoria-search-target")?.classList.remove("victoria-spotlight")
      document.querySelector(".victoria-card-target")?.classList.remove("victoria-card-glow")
    }

    audio.oncanplaythrough = () => {
      setCaptionVisible(true)
      void audio.play().catch(() => {
        markIntroSeen()
        setActive(false)
        onComplete()
      })
    }

    audio.onerror = () => {
      markIntroSeen()
      setActive(false)
      onComplete()
    }

    audio.onended = () => {
      setCaptionVisible(false)
      setTimeout(() => {
        setBeatIndex(prev => prev + 1)
      }, 400)
    }

    audio.load()

    return () => {
      audio.pause()
      audio.oncanplaythrough = null
      audio.onerror = null
      audio.onended = null
      audioRef.current = null
    }
  }, [active, beatIndex, ending, onComplete, endTour])

  // Cleanup on full deactivation
  useEffect(() => {
    if (!active && !ending) {
      document.querySelector(".victoria-avatar-home")?.classList.remove("victoria-avatar-hidden")
      document.querySelector(".victoria-search-target")?.classList.remove("victoria-spotlight")
      document.querySelector(".victoria-card-target")?.classList.remove("victoria-card-glow")
    }
  }, [active, ending])

  if (!active || !pos) return null

  return (
    <>
      {/* Sage overlay */}
      <div
        className="fixed inset-0 z-[40] pointer-events-none"
        style={{
          backgroundColor: ending ? "transparent" : "oklch(0.72 0.08 145 / 0.25)",
          transition: "background-color 0.6s ease",
        }}
      />

      {/* Traveling avatar — positioned via translate for smooth animation */}
      <div
        data-victoria-avatar
        className="fixed top-0 left-0 z-[50] pointer-events-none"
        style={{
          transform: `translate(${pos.x}px, ${pos.y}px)`,
          transition: "transform 800ms cubic-bezier(0.4, 0, 0.2, 1), opacity 0.6s ease",
          opacity: ending ? 0 : 1,
          willChange: "transform",
        }}
      >
        <div className="victoria-avatar-container">
          <Image
            src={VICTORIA_AVATAR}
            alt="Victoria"
            width={120}
            height={120}
            className="w-full h-full rounded-full object-cover"
          />
        </div>
      </div>

      {/* Caption card */}
      <div
        className="fixed z-[50] pointer-events-none"
        data-victoria-caption
        style={{
          bottom: "80px",
          left: "50%",
          transform: "translateX(-50%)",
          width: "calc(100% - 48px)",
          maxWidth: "600px",
        }}
      >
        <div
          className="victoria-caption-card"
          style={{
            opacity: captionVisible ? 1 : 0,
            transition: "opacity 0.5s ease",
          }}
        >
          <p className="text-foreground text-[17px] leading-[1.55] text-center">
            {BEATS[beatIndex]?.caption}
          </p>
        </div>
      </div>

      {/* Skip link */}
      <button
        ref={skipRef}
        onClick={() => endTour(true)}
        className="fixed top-6 right-6 z-[80] text-muted-foreground text-xs opacity-60 hover:opacity-100 transition-opacity"
      >
        skip Victoria
      </button>
    </>
  )
}
