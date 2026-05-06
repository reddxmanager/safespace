"use client"

import { useState, useEffect, useCallback, useRef } from "react"
import Image from "next/image"
import { getBlockedSessions, clearAllBlocks } from "@/lib/safespace-storage"
import {
  clearUserAvatar,
  hasCustomUserAvatar,
  setUserAvatar,
  useUserAvatar,
} from "@/lib/user-avatar"

export function ProfileView() {
  const [blockedCount, setBlockedCount] = useState(0)
  const [showConfirm, setShowConfirm] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const [isCustomAvatar, setIsCustomAvatar] = useState(false)
  const [avatarError, setAvatarError] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const userAvatar = useUserAvatar()

  useEffect(() => {
    setBlockedCount(getBlockedSessions().length)
    setIsCustomAvatar(hasCustomUserAvatar())
  }, [userAvatar])

  const handleReplayIntro = useCallback(() => {
    try {
      localStorage.removeItem("safespace.introSeen")
    } catch {}
    window.location.reload()
  }, [])

  const handleForgiveAll = useCallback(() => {
    clearAllBlocks()
    setBlockedCount(0)
    setShowConfirm(false)
    setToast("the past has been released.")
    setTimeout(() => setToast(null), 2500)
  }, [])

  const handleAvatarPick = useCallback(() => {
    fileInputRef.current?.click()
  }, [])

  const handleFileChange = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0]
      // Reset the input so picking the same file again triggers onChange.
      e.target.value = ""
      if (!file) return
      setAvatarError(null)
      try {
        await setUserAvatar(file)
        setToast("likeness updated.")
        setTimeout(() => setToast(null), 2000)
      } catch (err) {
        setAvatarError(err instanceof Error ? err.message : "could not save photo")
        setTimeout(() => setAvatarError(null), 3500)
      }
    },
    [],
  )

  const handleRemoveAvatar = useCallback(() => {
    clearUserAvatar()
    setToast("returned to default likeness.")
    setTimeout(() => setToast(null), 2000)
  }, [])

  return (
    <div className="min-h-screen border-x border-border">
      {/* Header */}
      <div className="sticky top-0 bg-background/80 backdrop-blur-sm z-10 border-b border-border">
        <div className="px-4 pt-3 pb-3">
          <h1 className="text-xl font-bold text-foreground font-comic">Profile</h1>
        </div>
      </div>

      <div className="p-6 space-y-6 max-w-md mx-auto">
        {/* Section 1 — Likeness */}
        <section>
          <h2 className="text-sm font-medium text-muted-foreground mb-1 font-comic">
            likeness
          </h2>
          <p className="text-muted-foreground text-xs mb-4">
            this is how others see you here
          </p>
          <div className="bg-card cloud-card p-6 border border-border bg-pastel-sky/30 flex flex-col items-center text-center">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/jpg"
              className="hidden"
              onChange={handleFileChange}
            />

            <button
              type="button"
              onClick={handleAvatarPick}
              className="group relative block"
              aria-label="upload a photo"
            >
              <Image
                src={userAvatar}
                alt="You"
                width={120}
                height={120}
                className="w-28 h-28 rounded-full object-cover border-4 border-card shadow-md"
                unoptimized
              />
              <span
                className="
                  absolute inset-0 rounded-full
                  flex items-center justify-center
                  text-xs text-foreground font-medium
                  bg-foreground/0 group-hover:bg-foreground/40
                  text-transparent group-hover:text-background
                  transition-all duration-200
                "
              >
                change photo
              </span>
            </button>

            <p className="font-bold text-foreground text-base mt-3">You</p>
            <p className="text-muted-foreground text-sm">@healing_journey</p>

            <div className="mt-4 flex flex-col items-center gap-1">
              {isCustomAvatar ? (
                <button
                  onClick={handleRemoveAvatar}
                  className="text-xs text-muted-foreground hover:text-foreground transition-colors underline"
                >
                  return to default
                </button>
              ) : (
                <button
                  onClick={handleAvatarPick}
                  className="text-xs text-primary hover:underline"
                >
                  upload a photo
                </button>
              )}
              {avatarError && (
                <p className="text-xs text-accent mt-1">{avatarError}</p>
              )}
            </div>

            <p className="text-muted-foreground/60 text-[11px] mt-4">
              member since: today
            </p>
          </div>
        </section>

        {/* Section 2 — Restore */}
        <section>
          <h2 className="text-sm font-medium text-muted-foreground mb-2 font-comic">
            restore
          </h2>
          <p className="text-muted-foreground text-xs mb-3">
            sometimes we need to remember why we came here
          </p>
          <button
            onClick={handleReplayIntro}
            className="
              w-full py-3 rounded-full text-sm font-medium
              border border-primary/40 text-primary
              hover:bg-primary/10 transition-colors
            "
          >
            replay your welcome from Victoria
          </button>
        </section>

        {/* Section 3 — Forgive */}
        <section>
          <h2 className="text-sm font-medium text-muted-foreground mb-2 font-comic">
            forgive
          </h2>
          <p className="text-muted-foreground text-xs mb-3">
            sometimes we need to release what we&apos;ve been carrying
          </p>
          <button
            onClick={() => setShowConfirm(true)}
            disabled={blockedCount === 0}
            className="
              w-full py-3 rounded-full text-sm font-medium
              border border-primary/40 text-primary
              hover:bg-primary/10 transition-colors
              disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent
            "
          >
            forget everyone you&apos;ve healed from
          </button>
        </section>
      </div>

      {/* Confirm overlay */}
      {showConfirm && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-6">
          <div
            className="absolute inset-0 bg-foreground/10 backdrop-blur-sm"
            onClick={() => setShowConfirm(false)}
          />
          <div className="relative bg-card rounded-3xl p-8 max-w-sm shadow-2xl border border-primary/20 text-center animate-fade-in-up">
            <p className="text-foreground text-sm leading-relaxed mb-6">
              are you sure, dear? this cannot be undone.
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setShowConfirm(false)}
                className="
                  flex-1 py-2.5 rounded-full text-sm font-medium
                  border border-primary/40 text-primary
                  hover:bg-primary/10 transition-colors
                "
              >
                not yet
              </button>
              <button
                onClick={handleForgiveAll}
                className="
                  flex-1 py-2.5 rounded-full text-sm font-medium
                  bg-primary text-primary-foreground
                  hover:bg-primary/90 transition-colors
                "
              >
                yes, I am ready
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-8 left-1/2 -translate-x-1/2 z-[60] animate-fade-in-up">
          <div className="bg-primary/10 border border-primary/20 rounded-full px-5 py-2 shadow-sm">
            <p className="text-primary text-sm">{toast}</p>
          </div>
        </div>
      )}
    </div>
  )
}
