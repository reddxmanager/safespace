export function ParodyBadge() {
  return (
    <div className="fixed bottom-4 right-4 z-40 lg:bottom-6 lg:right-6">
      <div 
        className="
          px-3 py-1.5
          bg-card/90 backdrop-blur-sm
          border border-border
          rounded-full
          shadow-sm
        "
      >
        <p className="text-xs text-muted-foreground tracking-wide font-comic">
          PARODY • SATIRE
        </p>
      </div>
    </div>
  )
}
