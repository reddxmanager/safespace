"use client"

import { useState, useRef, useCallback, useEffect } from "react"
import type { Replica } from "./replica-types"

export type VoiceState =
  | "idle"
  | "listening"      // mic recording
  | "transcribing"   // STT in flight
  | "refining"       // Claude refine in flight
  | "drafted"        // refined draft ready for review
  | "releasing"      // user released, replica reply in flight
  | "error"

export interface ConversationTurn {
  role: "user" | "replica"
  content: string
}

interface UseVoiceLoopOptions {
  replica: Replica | null
  onReplicaReply?: (text: string, venomScore: number, userMessage: string) => void
  onUserDraft?: (text: string) => void
  onError?: (msg: string) => void
}

export function useVoiceLoop({
  replica,
  onReplicaReply,
  onUserDraft,
  onError,
}: UseVoiceLoopOptions) {
  const [state, setState] = useState<VoiceState>("idle")
  const [draft, setDraft] = useState<string>("")
  const [errorMessage, setErrorMessage] = useState<string>("")

  // historyRef is used internally for API calls (avoids stale closures).
  // history state is the reactive copy for UI rendering.
  const historyRef = useRef<ConversationTurn[]>([])
  const [history, setHistory] = useState<ConversationTurn[]>([])

  // Browser recognition refs.
  const recognitionRef = useRef<SpeechRecognition | null>(null)
  const transcriptBufferRef = useRef<string>("")

  // Reset history when replica changes (new session = clean slate).
  useEffect(() => {
    historyRef.current = []
    setHistory([])
    setDraft("")
    setState("idle")
  }, [replica?.handle])

  // Cleanup on unmount.
  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.abort()
      } catch {}
    }
  }, [])

  const reportError = useCallback((msg: string) => {
    console.error("[voice-loop]", msg)
    setErrorMessage(msg)
    setState("error")
    onError?.(msg)
  }, [onError])

  // Start mic listening using browser's native SpeechRecognition.
  // We chose browser STT for v1 to save credits; ElevenLabs STT can swap in later.
  const startListening = useCallback(() => {
    if (state === "listening" || state === "transcribing") return

    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
    if (!SR) {
      reportError("speech recognition not supported in this browser. try chrome.")
      return
    }

    const recognition: SpeechRecognition = new SR()
    recognition.lang = "en-US"
    recognition.continuous = false
    recognition.interimResults = true
    recognition.maxAlternatives = 1

    transcriptBufferRef.current = ""

    recognition.onresult = (event: SpeechRecognitionEvent) => {
      let buf = ""
      for (let i = 0; i < event.results.length; i++) {
        buf += event.results[i][0].transcript
      }
      transcriptBufferRef.current = buf
    }

    recognition.onerror = (event: SpeechRecognitionErrorEvent) => {
      // 'no-speech' and 'aborted' aren't fatal — user just didn't speak or cancelled.
      if (event.error === "no-speech" || event.error === "aborted") {
        setState("idle")
        return
      }
      reportError(`mic error: ${event.error}`)
    }

    recognition.onend = () => {
      const captured = transcriptBufferRef.current.trim()
      console.log("[voice-loop] captured transcript:", JSON.stringify(captured))
      if (!captured) {
        setState("idle")
        return
      }
      void refineDraft(captured)
    }

    recognitionRef.current = recognition
    setState("listening")
    try {
      recognition.start()
    } catch (err) {
      reportError("could not start mic")
    }
  }, [state, reportError])

  const stopListening = useCallback(() => {
    try {
      recognitionRef.current?.stop()
    } catch {}
  }, [])

  // Skip-mic path for typed input.
  const submitTyped = useCallback((typed: string) => {
    if (!typed.trim()) return
    void refineDraft(typed.trim())
  }, [])

  // Send raw text through the refinement endpoint, store the polished result.
  const refineDraft = useCallback(async (rawText: string, toneAdjustment?: string) => {
    setState("refining")
    console.log("[voice-loop] sending to refine:", { rawText, toneAdjustment })
    try {
      const res = await fetch("/api/refine", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rawText, toneAdjustment: toneAdjustment ?? null }),
      })
      if (!res.ok) {
        const errBody = await res.text()
        console.error("[voice-loop] refine response not ok:", res.status, errBody)
        reportError("refinement failed")
        return
      }
      const data = await res.json()
      const refined = data.refined as string
      setDraft(refined)
      onUserDraft?.(refined)
      setState("drafted")
    } catch (err) {
      reportError("network error during refinement")
    }
  }, [onUserDraft, reportError])

  // Re-refine the existing draft with a tone adjustment.
  const adjustTone = useCallback((tone: "sharper" | "softer" | "sardonic" | "hashtags") => {
    if (!draft) return
    void refineDraft(draft, tone)
  }, [draft, refineDraft])

  // Release the draft as a tweet, get the replica's reply.
  // TTS playback is handled at the page level so audio survives modal unmount.
  const release = useCallback(async (venomTotalSoFar?: number) => {
    if (!draft || !replica) return

    const userMessage = draft
    historyRef.current.push({ role: "user", content: userMessage })
    setHistory([...historyRef.current])

    setState("releasing")
    setDraft("")

    try {
      const replyRes = await fetch("/api/replica-reply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          replica,
          userMessage,
          conversationHistory: historyRef.current.slice(0, -1),
          venomTotalSoFar: venomTotalSoFar ?? 0,
        }),
      })
      if (!replyRes.ok) {
        reportError("replica generation failed")
        return
      }
      const { reply, venomScore } = await replyRes.json()

      historyRef.current.push({ role: "replica", content: reply })
      setHistory([...historyRef.current])
      onReplicaReply?.(reply, venomScore, userMessage)
      setState("idle")
    } catch (err) {
      reportError("network error during release")
    }
  }, [draft, replica, onReplicaReply, reportError])

  // Reset to idle, useful for cancelling a draft.
  const reset = useCallback(() => {
    setDraft("")
    setErrorMessage("")
    setState("idle")
    try {
      recognitionRef.current?.abort()
    } catch {}
  }, [])

  return {
    state,
    draft,
    errorMessage,
    startListening,
    stopListening,
    submitTyped,
    adjustTone,
    release,
    reset,
    conversationHistory: history,
  }
}

// Type augmentation for browsers' SpeechRecognition API which TS doesn't ship.
declare global {
  interface SpeechRecognitionErrorEvent extends Event {
    error: string
    message: string
  }
  interface SpeechRecognitionEvent extends Event {
    results: SpeechRecognitionResultList
  }
  interface SpeechRecognition extends EventTarget {
    lang: string
    continuous: boolean
    interimResults: boolean
    maxAlternatives: number
    start: () => void
    stop: () => void
    abort: () => void
    onresult: ((event: SpeechRecognitionEvent) => void) | null
    onerror: ((event: SpeechRecognitionErrorEvent) => void) | null
    onend: (() => void) | null
  }
}
