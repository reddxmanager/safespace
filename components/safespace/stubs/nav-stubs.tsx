"use client"

// Soft "this isn't ready yet" stubs for nav items that don't have full pages yet.
// Each renders centered in the main column with a cloud-card and parody microcopy.

import type { ReactNode } from "react"

interface StubShellProps {
  heading: string
  children: ReactNode
}

function StubShell({ heading, children }: StubShellProps) {
  return (
    <div className="min-h-screen border-x border-border flex items-center justify-center px-6 py-16">
      <div className="bg-card cloud-card border border-border bg-pastel-sky/25 p-8 max-w-md text-center shadow-md animate-fade-in-up">
        <h2 className="text-2xl font-bold text-foreground mb-4 font-comic">
          {heading}
        </h2>
        <div className="text-sm text-foreground leading-relaxed space-y-3">
          {children}
        </div>
      </div>
    </div>
  )
}

export function SessionsStub() {
  return (
    <StubShell heading="sessions">
      <p>
        your session history will appear here as you grow. for now, focus on the
        present moment, dear.
      </p>
    </StubShell>
  )
}

export function NotificationsStub() {
  return (
    <StubShell heading="notifications">
      <p>
        we will only notify you about things that affirm you. you have no
        affirmations waiting today. that&apos;s okay.
      </p>
    </StubShell>
  )
}

interface BoundariesStubProps {
  onGoToHealing: () => void
}

export function BoundariesStub({ onGoToHealing }: BoundariesStubProps) {
  return (
    <StubShell heading="boundaries">
      <p>
        this is where you&apos;ll see who has been protected from you. visit your
        healing tab to see those you&apos;ve already released.
      </p>
      <div className="pt-2">
        <button
          onClick={onGoToHealing}
          className="
            px-5 py-2 rounded-full text-sm font-medium
            bg-primary text-primary-foreground
            btn-puffy
          "
        >
          go to healing
        </button>
      </div>
    </StubShell>
  )
}

export function SavedStub() {
  return (
    <StubShell heading="saved">
      <p>
        posts you bookmark will appear here. you have not yet preserved any
        wisdom. that&apos;s okay, dear. it will come.
      </p>
    </StubShell>
  )
}
