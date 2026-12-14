import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { Empty } from '../../components/ui'
import { useNotice } from '../../components/notices'
import { ApiError, post } from '../../lib/api'

export type Row = Record<string, unknown>
export type Errors = Record<string, string>

const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
export const brl = (v: unknown) => BRL.format(Number(v ?? 0))
export const num = (v: unknown) => Number(v ?? 0)
export const qty = (v: unknown, digits = 1) => Number(v ?? 0).toLocaleString('pt-BR', { maximumFractionDigits: digits })
export const currentMonth = () => new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 7)
export const monthLabel = (m: string) => {
  const [y, mo] = m.split('-').map(Number)
  return new Date(y, mo - 1, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
}
export const shortMonth = (m: string) => {
  const [y, mo] = m.split('-').map(Number)
  return new Date(y, mo - 1, 1).toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '')
}
/** "2026-12-07" -> "07/12" */
export const dayMonth = (v: unknown) => {
  const m = String(v ?? '').match(/^\d{4}-(\d{2})-(\d{2})/)
  return m ? `${m[2]}/${m[1]}` : '—'
}

export const CATEGORY: Record<string, string> = {
  consulta: 'Consultas', exame: 'Exames', vacina: 'Vacinas', convenio: 'Convênio', folha: 'Folha e repasses', material: 'Materiais',
  fornecedor: 'Fornecedores', imposto: 'Impostos', aluguel: 'Aluguel', servico: 'Serviços', outro: 'Outros',
}
export const METHOD: Record<string, string> = { pix: 'Pix', cartao: 'Cartão', dinheiro: 'Dinheiro', boleto: 'Boleto', transferencia: 'Transferência' }

/** Query-string state of a finance tab (filters and page live in the URL so links and "back" keep them). */
export function useUrlState() {
  const [params, setParams] = useSearchParams()
  const go = (next: Record<string, string>) => setParams((p) => {
    const n = new URLSearchParams(p)
    Object.entries(next).forEach(([k, v]) => (v ? n.set(k, v) : n.delete(k)))
    return n
  }, { replace: true })
  return { params, go }
}

export function useSave(onDone: () => void) {
  const notify = useNotice()
  const [errors, setErrors] = useState<Errors>({})
  const [saving, setSaving] = useState(false)
  async function run(path: string, body: Record<string, unknown>) {
    setSaving(true)
    setErrors({})
    try {
      const r = await post<{ id: number }>(path, body)
      notify(r.message ?? 'Salvo.')
      onDone()
      return true
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.details) setErrors(err.details as Errors)
        notify(err.message, false)
      }
      return false
    } finally {
      setSaving(false)
    }
  }
  return { errors, saving, run, setErrors }
}

export function Bars({ rows, tone = 'bg-brand-500', format = brl, empty = 'Sem lançamentos na competência.' }: {
  rows: { label: string; value: number; note?: string }[]; tone?: string; format?: (v: number) => string; empty?: string
}) {
  if (!rows.length) return <Empty>{empty}</Empty>
  const max = Math.max(1, ...rows.map((r) => r.value))
  return (
    <ul className="space-y-3">
      {rows.map((r) => (
        <li key={r.label} className="text-[13px]">
          <div className="flex justify-between gap-2"><span>{r.label}</span><span className="num font-medium">{format(r.value)}</span></div>
          <div className="mt-1 h-2 rounded-full bg-raised"><div className={`h-2 rounded-full ${tone}`} style={{ width: `${(r.value / max) * 100}%` }} /></div>
          {r.note && <p className="mt-0.5 text-[12px] text-muted">{r.note}</p>}
        </li>
      ))}
    </ul>
  )
}

/** Clickable filter chip with a count, used for situations and statuses. */
export function Chip({ active, onClick, children, count, tone }: {
  active: boolean; onClick: () => void; children: React.ReactNode; count?: number; tone?: 'negative' | 'warning' | 'positive' | 'neutral' | 'accent'
}) {
  const dot = tone === 'negative' ? 'bg-negative' : tone === 'warning' ? 'bg-amber-500' : tone === 'positive' ? 'bg-positive' : tone === 'accent' ? 'bg-brand-500' : 'bg-faint'
  return (
    <button type="button" onClick={onClick} aria-pressed={active}
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[13px] transition ${active
        ? 'border-brand-600 bg-brand-600 text-white' : 'border-line bg-surface text-ink hover:border-brand-200 hover:bg-brand-50'}`}>
      {tone && <span className={`size-2 rounded-full ${active ? 'bg-white' : dot}`} />}
      {children}
      {count !== undefined && <span className={`num rounded-full px-1.5 text-[11px] ${active ? 'bg-white/20' : 'bg-raised text-muted'}`}>{count}</span>}
    </button>
  )
}
