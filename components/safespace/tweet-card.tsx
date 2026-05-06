"use client"

import { useState } from "react"
import { Heart, Bookmark, MessageCircle, Repeat2, Share } from "lucide-react"
import Image from "next/image"
import type { Tweet } from "@/lib/safespace-data"
import type { CSSProperties } from "react"
import { useUserAvatar } from "@/lib/user-avatar"
import { VerifiedLeaf } from "./verified-leaf"

interface TweetCardProps {
  tweet: Tweet
  onContinueSession?: (tweet: Tweet) => void
  style?: CSSProperties
  readOnly?: boolean
  // Used by feed-level renderers to rotate pastel tints across stacked cards.
  // User and replica-response tweets ignore this and use their own tint.
  tintIndex?: number
}

const PASTEL_ROTATION = [
  "bg-pastel-sky/45",
  "bg-pastel-butter/45",
  "bg-pastel-cotton/40",
  "bg-pastel-lavender/40",
  "bg-pastel-sky/30",
]

export function TweetCard({ tweet, onContinueSession, style, readOnly, tintIndex }: TweetCardProps) {
  const { author, content, isUser, isReplicaResponse } = tweet
  const [liked, setLiked] = useState(false)
  const [bookmarked, setBookmarked] = useState(false)
  const userAvatar = useUserAvatar()
  // For user-authored tweets, swap the stored author avatar for the live one so the
  // feed reflects the user's current photo even on previously-released tweets.
  const avatarSrc = isUser ? userAvatar : author.avatar

  const tint = isUser
    ? "bg-muted/30"
    : isReplicaResponse
      ? "bg-primary/10"
      : tintIndex !== undefined
        ? PASTEL_ROTATION[tintIndex % PASTEL_ROTATION.length]
        : "bg-card"

  return (
    <article
      className={`
        cloud-card p-4 mx-3 my-2 border border-border/60
        transition-colors duration-200
        ${tint}
      `}
      style={style}
    >
      <div className="flex gap-3">
        {/* Avatar - image or fallback */}
        {avatarSrc ? (
          <Image
            src={avatarSrc}
            alt={author.name}
            width={40}
            height={40}
            className="w-10 h-10 rounded-full object-cover shrink-0"
            unoptimized={avatarSrc.includes("dicebear") || avatarSrc.startsWith("data:")}
          />
        ) : (
          <div
            className={`
              w-10 h-10 rounded-full flex items-center justify-center shrink-0
              ${author.color === "primary" ? "bg-primary text-primary-foreground" : ""}
              ${author.color === "secondary" ? "bg-secondary text-secondary-foreground" : ""}
              ${author.color === "accent" ? "bg-accent text-accent-foreground" : ""}
            `}
          >
            <span className="text-sm font-medium">{author.initials}</span>
          </div>
        )}

        <div className="flex-1 min-w-0">
          {/* Author line with verification leaf */}
          <div className="flex items-center gap-1 flex-wrap">
            <span className="font-bold text-foreground text-[15px]">{author.name}</span>
            {!isUser && (
              <VerifiedLeaf size={18} />
            )}
            <span className="text-muted-foreground text-[15px]">@{author.handle}</span>
            <span className="text-muted-foreground text-[15px]">·</span>
            <span className="text-muted-foreground text-[15px]">now</span>
            {isReplicaResponse && (
              <span className="ml-auto text-xs text-primary font-medium">responded</span>
            )}
          </div>

          {/* Content */}
          <p className="text-foreground text-[15px] leading-normal mt-1 whitespace-pre-wrap">
            {content}
          </p>

          {/* Twitter-style action bar */}
          {!readOnly && (
            <div className="flex items-center justify-between mt-3 max-w-md -ml-2">
              {/* Reply / Continue session */}
              <button
                onClick={() => onContinueSession?.(tweet)}
                disabled={isUser}
                className={`
                  flex items-center gap-1 p-2 group transition-colors
                  ${isUser
                    ? "text-muted-foreground/40 cursor-default"
                    : "text-muted-foreground hover:text-primary"
                  }
                `}
              >
                <div className={`p-1.5 rounded-full transition-colors ${!isUser ? "group-hover:bg-primary/10" : ""}`}>
                  <MessageCircle className="w-[18px] h-[18px]" strokeWidth={1.5} />
                </div>
                <span className="text-xs">respond</span>
              </button>

              {/* Repost equivalent */}
              <button
                className="flex items-center gap-1 p-2 text-muted-foreground hover:text-green-600 group transition-colors"
              >
                <div className="p-1.5 rounded-full group-hover:bg-green-600/10 transition-colors">
                  <Repeat2 className="w-[18px] h-[18px]" strokeWidth={1.5} />
                </div>
              </button>

              {/* Like */}
              <button
                onClick={() => setLiked(!liked)}
                className={`flex items-center gap-1 p-2 group transition-colors ${liked ? "text-secondary" : "text-muted-foreground hover:text-secondary"}`}
              >
                <div className="p-1.5 rounded-full group-hover:bg-secondary/10 transition-colors">
                  <Heart
                    className="w-[18px] h-[18px]"
                    strokeWidth={1.5}
                    fill={liked ? "currentColor" : "none"}
                  />
                </div>
              </button>

              {/* Bookmark */}
              <button
                onClick={() => setBookmarked(!bookmarked)}
                className={`flex items-center gap-1 p-2 group transition-colors ${bookmarked ? "text-primary" : "text-muted-foreground hover:text-primary"}`}
              >
                <div className="p-1.5 rounded-full group-hover:bg-primary/10 transition-colors">
                  <Bookmark
                    className="w-[18px] h-[18px]"
                    strokeWidth={1.5}
                    fill={bookmarked ? "currentColor" : "none"}
                  />
                </div>
              </button>

              {/* Share */}
              <button
                className="flex items-center gap-1 p-2 text-muted-foreground hover:text-primary group transition-colors"
              >
                <div className="p-1.5 rounded-full group-hover:bg-primary/10 transition-colors">
                  <Share className="w-[18px] h-[18px]" strokeWidth={1.5} />
                </div>
              </button>
            </div>
          )}
        </div>
      </div>
    </article>
  )
}
