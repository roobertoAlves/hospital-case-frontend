import { ChevronLeft, ChevronRight } from 'lucide-react'

export interface PageInfo { pagina: number; por_pagina: number; total: number; paginas: number }

/** Compact list of page numbers: 1 … 4 5 6 … 12 */
function numbers(page: number, pages: number): (number | '…')[] {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1)
  const out: (number | '…')[] = [1]
  const from = Math.max(2, page - 1)
  const to = Math.min(pages - 1, page + 1)
  if (from > 2) out.push('…')
  for (let i = from; i <= to; i++) out.push(i)
  if (to < pages - 1) out.push('…')
  out.push(pages)
  return out
}

/**
 * Paging bar used by every long list: "Mostrando 21–40 de 57", page numbers and items per page.
 * The page lives in the URL (or state) of the screen; this only reports the choice.
 */
export function Pager({ info, onPage, onPerPage, label = 'itens' }: {
  info: PageInfo | null | undefined
  onPage: (page: number) => void
  onPerPage?: (size: number) => void
  label?: string
}) {
  if (!info || info.total === 0) return null
  const first = (info.pagina - 1) * info.por_pagina + 1
  const last = Math.min(info.total, info.pagina * info.por_pagina)
  const btn = 'inline-flex h-8 min-w-8 items-center justify-center rounded-[var(--radius-control)] px-2 text-[13px] transition disabled:opacity-40'
  return (
    <nav aria-label="Paginação" className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-3 py-2.5 text-[13px] text-muted">
      <span className="num">Mostrando <strong className="text-ink">{first}–{last}</strong> de <strong className="text-ink">{info.total}</strong> {label}</span>
      <div className="flex items-center gap-1">
        <button type="button" className={`${btn} hover:bg-raised`} disabled={info.pagina <= 1} onClick={() => onPage(info.pagina - 1)} aria-label="Página anterior">
          <ChevronLeft className="size-4" />
        </button>
        {numbers(info.pagina, info.paginas).map((n, i) => n === '…'
          ? <span key={`e${i}`} className="px-1 text-faint">…</span>
          : (
            <button key={n} type="button" onClick={() => onPage(n)} aria-current={n === info.pagina ? 'page' : undefined}
              className={`${btn} num ${n === info.pagina ? 'bg-brand-600 font-semibold text-white' : 'hover:bg-raised'}`}>{n}</button>
          ))}
        <button type="button" className={`${btn} hover:bg-raised`} disabled={info.pagina >= info.paginas} onClick={() => onPage(info.pagina + 1)} aria-label="Próxima página">
          <ChevronRight className="size-4" />
        </button>
        {onPerPage && (
          <select aria-label="Itens por página" value={info.por_pagina} onChange={(e) => onPerPage(Number(e.target.value))}
            className="field-input ml-2 h-8 w-auto py-0 text-[13px]">
            {[10, 20, 50, 100].map((n) => <option key={n} value={n}>{n} por página</option>)}
          </select>
        )}
      </div>
    </nav>
  )
}
