import type { ReactNode } from "react"

const DEFAULT_MAX = 25

function getColor(pct: number): string {
  // Pastel progression — sage → butter → pink → terracotta as patience drains.
  if (pct < 0.35) return "#7BA87B" // sage
  if (pct < 0.65) return "#E8C77A" // butter
  if (pct < 0.9) return "#D89A9A"  // pink
  return "#C45C3E" // terracotta
}

interface PatienceRingProps {
  venomTotal: number
  maxVenom?: number
  /** Outer dimension in px — the SVG viewBox scales to this */
  size: number
  children: ReactNode
}

export function PatienceRing({
  venomTotal,
  maxVenom = DEFAULT_MAX,
  size,
  children,
}: PatienceRingProps) {
  const pct = Math.min(venomTotal / maxVenom, 1)
  const half = size / 2
  const strokeWidth = Math.max(2, size * 0.08)
  const radius = half - strokeWidth / 2
  const circumference = 2 * Math.PI * radius
  const dashOffset = circumference * pct // 0 = full, circumference = empty
  const color = getColor(pct)

  return (
    <div className="relative inline-flex" style={{ width: size, height: size }}>
      {/* Avatar (centered inside the ring) */}
      <div className="absolute inset-0 flex items-center justify-center">
        {children}
      </div>
      {/* Ring overlay */}
      <svg
        className="absolute inset-0"
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
      >
        <circle
          cx={half}
          cy={half}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          strokeLinecap="round"
          transform={`rotate(-90 ${half} ${half})`}
          style={{ transition: "stroke-dashoffset 0.6s ease, stroke 0.6s ease" }}
        />
      </svg>
    </div>
  )
}
