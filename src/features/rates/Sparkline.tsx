import { sparklinePath } from '../../lib/series'

interface Props {
  values: number[]
  trend: number | null
}

/** Hand-drawn SVG sparkline: 40 rows of chart library would be overkill. */
export default function Sparkline({ values, trend }: Props) {
  if (values.length < 2) return <span className="num">—</span>
  const stroke = trend === null || trend === 0 ? 'var(--muted)' : trend > 0 ? 'var(--accent)' : 'var(--danger)'
  return (
    <svg width="84" height="24" viewBox="0 0 84 24" aria-hidden="true" focusable="false">
      <path d={sparklinePath(values)} fill="none" stroke={stroke} strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  )
}
