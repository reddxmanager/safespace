"use client"

import { Leaf } from "lucide-react"

interface VerifiedLeafProps {
  size?: number
  className?: string
}

export function VerifiedLeaf({ size = 18, className = "" }: VerifiedLeafProps) {
  return (
    <span
      className={`inline-flex items-center justify-center relative shrink-0 ${className}`}
      style={{ width: size, height: size }}
      aria-label="Verified"
    >
      <svg
        viewBox="0 0 24 24"
        className="absolute inset-0 w-full h-full"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M12 1 L15.44 3.69 L19.78 4.22 L20.31 8.56 L23 12 L20.31 15.44 L19.78 19.78 L15.44 20.31 L12 23 L8.56 20.31 L4.22 19.78 L3.69 15.44 L1 12 L3.69 8.56 L4.22 4.22 L8.56 3.69 Z"
          fill="hsl(var(--primary))"
        />
      </svg>
      <Leaf
        className="relative text-white"
        strokeWidth={2.5}
        style={{ width: size * 0.55, height: size * 0.55 }}
      />
    </span>
  )
}
