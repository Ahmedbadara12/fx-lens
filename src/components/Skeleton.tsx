interface SkeletonProps {
  height?: number | string
  width?: number | string
  className?: string
}

export function SkeletonBlock({ height = 16, width = '100%', className }: SkeletonProps) {
  return (
    <div
      className={`skeleton ${className ?? ''}`}
      style={{ height, width }}
      aria-hidden="true"
    />
  )
}

export function TableSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="stack" aria-hidden="true">
      {Array.from({ length: rows }).map((_, index) => (
        <SkeletonBlock key={index} height={18} width={`${100 - index * 6}%`} />
      ))}
    </div>
  )
}
