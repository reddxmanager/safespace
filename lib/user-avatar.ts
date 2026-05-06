"use client"

// User avatar helpers + React hook. The user can upload a photo on the profile page;
// it's stored as a base64 data URL in localStorage so any <img src> renders it directly.
// Consumers should subscribe via useUserAvatar() so an upload from the profile page
// updates the sidebar / tweet cards / modal in the same render.

import { useEffect, useState } from "react"
import { USER_AVATAR } from "./safespace-data"

const KEY = "safespace.userAvatar"
const MAX_BYTES = 2 * 1024 * 1024 // 2 MB
const CHANGED_EVENT = "safespace-user-avatar-changed"

export function getUserAvatar(): string {
  if (typeof window === "undefined") return USER_AVATAR
  try {
    return localStorage.getItem(KEY) || USER_AVATAR
  } catch {
    return USER_AVATAR
  }
}

export function hasCustomUserAvatar(): boolean {
  if (typeof window === "undefined") return false
  try {
    return !!localStorage.getItem(KEY)
  } catch {
    return false
  }
}

export async function setUserAvatar(file: File): Promise<void> {
  if (!file.type.startsWith("image/")) {
    throw new Error("file must be an image (jpg or png)")
  }
  if (file.size > MAX_BYTES) {
    throw new Error("file too large (max 2MB)")
  }
  const dataUrl = await fileToDataUrl(file)
  try {
    localStorage.setItem(KEY, dataUrl)
  } catch (err) {
    // Quota exceeded — most likely the file is too large after base64 expansion.
    throw new Error("could not save avatar (storage full)")
  }
  notifyChanged()
}

export function clearUserAvatar(): void {
  try {
    localStorage.removeItem(KEY)
  } catch {}
  notifyChanged()
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(new Error("failed to read file"))
    reader.readAsDataURL(file)
  })
}

function notifyChanged(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(CHANGED_EVENT))
  }
}

// Hook — re-renders subscribed components when the user avatar changes anywhere.
export function useUserAvatar(): string {
  const [avatar, setAvatar] = useState<string>(USER_AVATAR)
  useEffect(() => {
    setAvatar(getUserAvatar())
    const handler = () => setAvatar(getUserAvatar())
    window.addEventListener(CHANGED_EVENT, handler)
    // Also listen to storage events so changes from other tabs propagate.
    const storageHandler = (e: StorageEvent) => {
      if (e.key === KEY) setAvatar(getUserAvatar())
    }
    window.addEventListener("storage", storageHandler)
    return () => {
      window.removeEventListener(CHANGED_EVENT, handler)
      window.removeEventListener("storage", storageHandler)
    }
  }, [])
  return avatar
}
