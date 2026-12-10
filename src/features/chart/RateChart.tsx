import { useMemo } from 'react'
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { CHART_COLORS } from '../../lib/constants'
import { formatDate, formatDateShort } from '../../lib/format'
import type { ChartRow } from '../../lib/series'
import type { ChartMode } from '../../lib/types'

interface Props {
  rows: ChartRow[]
  codes: string[]
  mode: ChartMode
  base: string
}

interface TooltipPayloadEntry {
  dataKey?: string | number
  value?: number | string
  color?: string
}

function ChartTooltip({
  active,
  label,
  payload,
  mode,
}: {
  active?: boolean
  label?: string | number
  payload?: TooltipPayloadEntry[]
  mode: ChartMode
}) {
  if (!active || !payload?.length) return null
  return (
    <div className="tooltip">
      <strong>{formatDate(String(label ?? ''))}</strong>
      <dl>
        {payload.map((entry) => (
          <div key={String(entry.dataKey)} style={{ display: 'contents' }}>
            <dt style={{ color: entry.color }}>{String(entry.dataKey)}</dt>
            <dd>
              {mode === 'indexed' ? Number(entry.value).toFixed(1) : `${Number(entry.value).toFixed(2)}%`}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

export default function RateChart({ rows, codes, mode, base }: Props) {
  const summary = useMemo(() => {
    const last = rows[rows.length - 1]
    if (!last) return ''
    return codes
      .map(
        (code) =>
          `${code} ${mode === 'indexed' ? Number(last[code]).toFixed(1) : `${Number(last[code]).toFixed(2)}%`}`,
      )
      .join(', ')
  }, [rows, codes, mode])

  return (
    <div
      role="img"
      aria-label={`Line chart of ${codes.join(', ')} against ${base}. Latest values: ${summary}`}
      style={{ width: '100%', height: 340 }}
    >
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={rows} margin={{ top: 8, right: 12, bottom: 4, left: 0 }}>
          <CartesianGrid stroke="var(--border)" strokeDasharray="3 4" vertical={false} />
          <XAxis
            dataKey="date"
            tickFormatter={formatDateShort}
            stroke="var(--muted)"
            tick={{ fontSize: 11 }}
            minTickGap={28}
          />
          <YAxis
            stroke="var(--muted)"
            tick={{ fontSize: 11 }}
            width={58}
            domain={['auto', 'auto']}
            tickFormatter={(value: number) => (mode === 'indexed' ? value.toFixed(0) : `${value.toFixed(0)}%`)}
          />
          <Tooltip content={<ChartTooltip mode={mode} />} />
          {codes.map((code, index) => (
            <Line
              key={code}
              type="monotone"
              dataKey={code}
              stroke={CHART_COLORS[index % CHART_COLORS.length]}
              strokeWidth={2}
              dot={false}
              isAnimationActive={false}
              connectNulls
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
      <div className="legend" style={{ marginTop: '0.5rem' }}>
        {codes.map((code, index) => (
          <span key={code}>
            <i style={{ background: CHART_COLORS[index % CHART_COLORS.length] }} aria-hidden="true" />
            {code}
          </span>
        ))}
        <span style={{ marginInlineStart: 'auto' }}>
          {mode === 'indexed' ? 'Indexed to 100 at range start' : `Percent change against ${base} since the range start`}
        </span>
      </div>
    </div>
  )
}
