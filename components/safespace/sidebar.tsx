"use client"

import Image from "next/image"
import { Leaf, Heart, Shield, Bookmark, User, Bell, MoreHorizontal } from "lucide-react"
import { useUserAvatar } from "@/lib/user-avatar"

const NAV_ITEMS = [
  { id: "home", label: "Home", icon: Leaf },
  { id: "sessions", label: "Sessions", icon: Heart, hasNotification: true },
  { id: "notifications", label: "Notifications", icon: Bell },
  { id: "boundaries", label: "Boundaries", icon: Shield },
  { id: "saved", label: "Saved", icon: Bookmark },
  { id: "profile", label: "Profile", icon: User },
  { id: "more", label: "More", icon: MoreHorizontal },
]

interface SidebarProps {
  activeNav?: string
  onBeginSession?: () => void
  onNavClick?: (id: string) => void
}

export function Sidebar({ activeNav = "home", onBeginSession, onNavClick }: SidebarProps) {
  const userAvatar = useUserAvatar()
  return (
    <div className="h-full flex flex-col px-2 py-3">
      {/* Logo */}
      <div className="px-3 mb-2">
        <button onClick={() => onNavClick?.("home")} className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
          <Leaf className="w-5 h-5 text-primary" strokeWidth={1.5} />
        </button>
      </div>

      {/* Navigation - Twitter-style tight vertical rhythm */}
      <nav className="flex-1">
        {NAV_ITEMS.map((item) => {
          const isActive = item.id === activeNav
          return (
            <button
              key={item.label}
              onClick={() => onNavClick?.(item.id)}
              className={`
                w-full flex items-center gap-4 px-3 py-1.5 my-0.5
                rounded-full text-base
                transition-all duration-200
                ${isActive
                  ? "font-semibold text-foreground bg-pastel-cotton/60 btn-puffy"
                  : "font-normal text-foreground hover:bg-pastel-cotton/30"
                }
              `}
            >
              <div className="relative">
                <item.icon
                  className="w-[22px] h-[22px]"
                  strokeWidth={isActive ? 2 : 1.5}
                  fill={isActive ? "currentColor" : "none"}
                />
                {item.hasNotification && (
                  <div className="absolute -top-0.5 -right-0.5 w-2 h-2 bg-accent rounded-full border-2 border-background" />
                )}
              </div>
              <span className="hidden xl:inline">{item.label}</span>
            </button>
          )
        })}
      </nav>

      {/* Begin session CTA - Twitter compose button style */}
      <button
        onClick={onBeginSession}
        className="
          w-full h-[56px]
          bg-primary text-primary-foreground
          rounded-full font-semibold text-base
          btn-puffy
          flex items-center justify-center
        "
      >
        <span className="hidden xl:inline">find someone</span>
        <Leaf className="w-6 h-6 xl:hidden" strokeWidth={2} />
      </button>

      {/* User pill at bottom */}
      <div
        onClick={() => onNavClick?.("profile")}
        className="mt-2 px-2 py-2 rounded-full hover:bg-muted transition-colors cursor-pointer flex items-center gap-2"
      >
        <Image
          src={userAvatar}
          alt="You"
          width={32}
          height={32}
          className="w-8 h-8 rounded-full object-cover shrink-0"
          unoptimized
        />
        <div className="hidden xl:block flex-1 min-w-0">
          <p className="text-sm font-medium text-foreground truncate">You</p>
          <p className="text-xs text-muted-foreground truncate">@healing_journey</p>
        </div>
        <MoreHorizontal className="w-4 h-4 text-muted-foreground hidden xl:block" />
      </div>
    </div>
  )
}
