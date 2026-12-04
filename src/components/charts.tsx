/** Small dependency-free charts (SVG and CSS) used by the finance screens. */

export interface Column { label: string; value: number; projected?: boolean; title?: string }

/** Vertical bars; projected bars are hatched so a forecast never looks like recorded data. */
export function ColumnChart({ data, height = 'h-44', format = (v: number) => v.toLocaleString('pt-BR'), legend }: {
  data: Column[]; height?: string; format?: (v: number) => string; legend?: { real: string; projected?: string }
}) {
  const max = Math.max(1, ...data.map((d) => d.value))
  return (
    <div>
      <div className={`flex ${height} items-end gap-1.5`}>
        {data.map((d, i) => (
          <div key={i} className="group relative flex h-full flex-1 flex-col justify-end" title={d.title ?? `${d.label}: ${format(d.value)}`}>
            <span
              className={`w-full rounded-t transition ${d.projected
                ? 'border border-dashed border-brand-500 bg-[repeating-linear-gradient(135deg,var(--color-brand-100)_0_4px,transparent_4px_8px)]'
                : 'bg-brand-500 group-hover:bg-brand-600'}`}
              style={{ height: `${Math.max(2, (d.value / max) * 100)}%` }} />
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex gap-1.5">
        {data.map((d, i) => (
          <span key={i} className={`flex-1 truncate text-center text-[11px] ${d.projected ? 'text-brand-600' : 'text-muted'}`}>{d.label}</span>
        ))}
      </div>
      {legend && (
        <p className="mt-3 flex flex-wrap gap-4 text-[12px] text-muted">
          <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-brand-500" />{legend.real}</span>
          {legend.projected && <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm border border-dashed border-brand-500 bg-brand-100" />{legend.projected}</span>}
        </p>
      )}
    </div>
  )
}

export interface StackSeries { key: string; label: string; color: string }
export interface StackColumn { label: string; values: Record<string, number>; projected?: boolean; note?: string }

/** Stacked vertical bars (e.g. CLT, PJ and charges per month); projected columns are hatched. */
export function StackedColumns({ data, series, height = 'h-48', format = (v: number) => v.toLocaleString('pt-BR') }: {
  data: StackColumn[]; series: StackSeries[]; height?: string; format?: (v: number) => string
}) {
  const total = (d: StackColumn) => series.reduce((s, k) => s + (d.values[k.key] ?? 0), 0)
  const max = Math.max(1, ...data.map(total))
  return (
    <div>
      <div className={`flex ${height} items-end gap-3`}>
        {data.map((d, i) => {
          const t = total(d)
          const title = [`${d.label}${d.projected ? ' (previsão)' : ''}: ${format(t)}`, ...series.map((k) => `${k.label}: ${format(d.values[k.key] ?? 0)}`), d.note]
            .filter(Boolean).join('\n')
          return (
            <div key={i} className="flex h-full flex-1 flex-col items-center justify-end" title={title}>
              <span className="num mb-1 text-[11px] text-muted">{t ? format(t) : ''}</span>
              <div className={`flex w-full max-w-14 flex-col-reverse overflow-hidden rounded-t ${d.projected ? 'border border-dashed border-ink/40 opacity-60' : ''}`}
                style={{ height: `${t ? Math.max(2, (t / max) * 85) : 0}%` }}>
                {series.map((k) => (
                  <span key={k.key} className="w-full" style={{ height: `${t ? ((d.values[k.key] ?? 0) / t) * 100 : 0}%`, background: k.color }} />
                ))}
              </div>
            </div>
          )
        })}
      </div>
      <div className="mt-1.5 flex gap-3">
        {data.map((d, i) => <span key={i} className={`flex-1 truncate text-center text-[11px] ${d.projected ? 'font-medium text-brand-600' : 'text-muted'}`}>{d.label}</span>)}
      </div>
      <p className="mt-3 flex flex-wrap gap-4 text-[12px] text-muted">
        {series.map((k) => <span key={k.key} className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm" style={{ background: k.color }} />{k.label}</span>)}
        {data.some((d) => d.projected) && <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm border border-dashed border-ink/40" />Previsão</span>}
      </p>
    </div>
  )
}

export interface RefLine { value: number; label: string; color: string }

/** Line over time with horizontal reference lines (e.g. reorder point, safety stock). */
export function LineChart({ points, refs = [], format = (v: number) => v.toLocaleString('pt-BR'), marker, wide = false }: {
  points: { label: string; value: number }[]; refs?: RefLine[]; format?: (v: number) => string; marker?: { index: number; label: string }
  /** Full-width panels: a wider drawing keeps the text at a normal size. */
  wide?: boolean
}) {
  const W = wide ? 1300 : 600
  const H = wide ? 260 : 180
  const pad = { l: 44, r: 12, t: 12, b: 24 }
  const top = Math.max(1, ...points.map((p) => p.value), ...refs.map((r) => r.value))
  const bottom = Math.min(0, ...points.map((p) => p.value), ...refs.map((r) => r.value))
  const span = (top - bottom) * 1.08 || 1
  const x = (i: number) => pad.l + (i / Math.max(1, points.length - 1)) * (W - pad.l - pad.r)
  const y = (v: number) => pad.t + (1 - (v - bottom) / span) * (H - pad.t - pad.b)
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ')
  const area = `${path} L${x(points.length - 1).toFixed(1)},${y(0)} L${x(0).toFixed(1)},${y(0)} Z`
  const ticks = bottom < 0 ? [bottom, 0, top] : [0, top / 2, top]
  const step = Math.max(1, Math.ceil(points.length / 6))
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Gráfico">
      {ticks.map((t, i) => (
        <g key={i}>
          <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke="var(--color-rule)" />
          <text x={pad.l - 6} y={y(t) + 4} textAnchor="end" fontSize="10" fill="var(--color-faint)">{format(t)}</text>
        </g>
      ))}
      <path d={area} fill="var(--color-brand-100)" opacity="0.6" />
      <path d={path} fill="none" stroke="var(--color-brand-500)" strokeWidth="2" />
      {refs.map((r) => (
        <g key={r.label}>
          <line x1={pad.l} x2={W - pad.r} y1={y(r.value)} y2={y(r.value)} stroke={r.color} strokeDasharray="5 4" strokeWidth="1.5" />
          <text x={W - pad.r} y={y(r.value) - 4} textAnchor="end" fontSize="10" fill={r.color}>{r.label}</text>
        </g>
      ))}
      {marker && marker.index >= 0 && marker.index < points.length && (
        <g>
          <line x1={x(marker.index)} x2={x(marker.index)} y1={pad.t} y2={H - pad.b} stroke="var(--color-negative)" strokeWidth="1.5" />
          <text x={x(marker.index) + 4} y={pad.t + 10} fontSize="10" fill="var(--color-negative)">{marker.label}</text>
        </g>
      )}
      {points.map((p, i) => i % step === 0 || i === points.length - 1 ? (
        <text key={i} x={x(i)} y={H - 6} textAnchor="middle" fontSize="10" fill="var(--color-faint)">{p.label}</text>
      ) : null)}
    </svg>
  )
}

/** Horizontal fill showing how many days the stock lasts against the replenishment lead time. */
export function CoverageBar({ days, lead, target }: { days: number | null; lead: number; target: number }) {
  if (days === null) return <span className="text-[12px] text-faint">sem consumo</span>
  const scale = Math.max(target + lead, 1)
  const pct = Math.min(100, (days / scale) * 100)
  const leadPct = Math.min(100, (lead / scale) * 100)
  const tone = days < lead ? 'bg-negative' : days < lead + 7 ? 'bg-amber-500' : 'bg-positive'
  return (
    <div className="w-28">
      <div className="relative h-1.5 rounded-full bg-raised">
        <div className={`h-1.5 rounded-full ${tone}`} style={{ width: `${pct}%` }} />
        <span className="absolute -top-0.5 h-2.5 w-px bg-ink/50" style={{ left: `${leadPct}%` }} title={`Prazo de reposição: ${lead} dias`} />
      </div>
      <span className="num mt-0.5 block text-[12px] text-muted">{days >= 999 ? '999+' : Math.floor(days)} dia(s)</span>
    </div>
  )
}
