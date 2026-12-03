import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import {
  AlertTriangle, ArrowDownCircle, ArrowUpCircle, Banknote, Building2, CalendarClock, Package, Plus, Receipt, Scale, Users, Wallet,
} from 'lucide-react'
import {
  Alert, Badge, Button, ClickCard, ClickRow, Empty, Field, Input, Kpi, Loading, PageHeader, Panel, Select, Table, Tabs, Td, Th,
} from '../components/ui'
import { Dialog, ReasonDialog, useNotice } from '../components/notices'
import { ApiError, post } from '../lib/api'
import { formatDate, type Tone } from '../lib/format'
import { useApi } from '../lib/useApi'

type Row = Record<string, unknown>
type Tab = 'geral' | 'contas' | 'precos' | 'materiais' | 'folha'
type Errors = Record<string, string>

const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const brl = (v: unknown) => BRL.format(Number(v ?? 0))
const num = (v: unknown) => Number(v ?? 0)
const currentMonth = () => new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 7)
const monthLabel = (m: string) => {
  const [y, mo] = m.split('-').map(Number)
  return new Date(y, mo - 1, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
}
const shortMonth = (m: string) => {
  const [y, mo] = m.split('-').map(Number)
  return new Date(y, mo - 1, 1).toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '')
}

const CATEGORY: Record<string, string> = {
  consulta: 'Consultas', exame: 'Exames', vacina: 'Vacinas', convenio: 'Convênio', folha: 'Folha e repasses', material: 'Materiais',
  fornecedor: 'Fornecedores', imposto: 'Impostos', aluguel: 'Aluguel', servico: 'Serviços', outro: 'Outros',
}
const METHOD: Record<string, string> = { pix: 'Pix', cartao: 'Cartão', dinheiro: 'Dinheiro', boleto: 'Boleto', transferencia: 'Transferência' }
const PRICE_TYPE: Record<string, string> = { consulta: 'Consultas', exame: 'Exames', vacina: 'Vacinas' }

function entryStatus(e: Row): [string, Tone] {
  if (e.status === 'pago') return ['Pago', 'positive']
  if (e.status === 'cancelado') return ['Cancelado', 'neutral']
  if (e.vencido) return ['Vencido', 'negative']
  return ['Em aberto', 'warning']
}

function useSave(onDone: () => void) {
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

export default function Finance() {
  const [params, setParams] = useSearchParams()
  const tab = (params.get('aba') as Tab) || 'geral'
  const month = params.get('competencia') || currentMonth()
  const go = (next: Record<string, string>) => setParams((p) => {
    const n = new URLSearchParams(p)
    Object.entries(next).forEach(([k, v]) => (v ? n.set(k, v) : n.delete(k)))
    return n
  })

  return (
    <>
      <PageHeader title="Financeiro"
        subtitle="Faturamento, contas a receber e a pagar, preços por convênio, custo de materiais e folha. Sem acesso a dados clínicos."
        actions={tab !== 'precos' && (
          <label className="flex items-center gap-2 text-[13px] text-muted">Competência
            <Input type="month" value={month} max={currentMonth()} onChange={(e) => e.target.value && go({ competencia: e.target.value })} className="w-48" />
          </label>
        )} />
      <Tabs<Tab> current={tab} onChange={(t) => go({ aba: t === 'geral' ? '' : t, status: '', tipo: '' })} tabs={[
        { id: 'geral', label: 'Visão geral' }, { id: 'contas', label: 'Contas a receber e a pagar' }, { id: 'precos', label: 'Preços e convênios' },
        { id: 'materiais', label: 'Materiais e custos' }, { id: 'folha', label: 'Folha e repasses' },
      ]} />
      <div className="mt-4">
        {tab === 'geral' && <Overview month={month} go={go} />}
        {tab === 'contas' && <Entries month={month} params={params} go={go} />}
        {tab === 'precos' && <Prices />}
        {tab === 'materiais' && <Materials month={month} />}
        {tab === 'folha' && <Payroll month={month} />}
      </div>
    </>
  )
}

// ---- Visão geral -------------------------------------------------------------------------

function Overview({ month, go }: { month: string; go: (p: Record<string, string>) => void }) {
  const { data: d, loading, error, reload } = useApi<Row>('api/finance/dashboard', { competencia: month })
  const { saving, run } = useSave(reload)
  if (loading && !d) return <Loading variant="page" />
  if (error || !d) return <Empty>{error?.message ?? 'Sem dados.'}</Empty>
  const overdueIn = d.receber_vencido as Row
  const overdueOut = d.pagar_vencido as Row
  const next7 = d.pagar_7_dias as Row
  const insurers = d.receber_convenios as Row
  const payroll = d.folha as Row
  const series = d.serie as Row[]
  const unbilled = num(d.a_faturar)
  const result = num(d.resultado)

  return (
    <div className="space-y-4">
      {unbilled > 0 && (
        <Alert tone="nota">
          <span className="flex flex-wrap items-center justify-between gap-3">
            <span><strong>{unbilled}</strong> atendimento(s) realizados em {monthLabel(month)} ainda sem cobrança gerada.</span>
            <Button small variant="primario" loading={saving} icon={Receipt} onClick={() => run('api/finance/billing', { competencia: month })}>Faturar agora</Button>
          </span>
        </Alert>
      )}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Faturado na competência" value={brl(d.faturado)} icon={ArrowUpCircle} highlight note="Consultas, exames e vacinas" to={`?aba=contas&tipo=receber&competencia=${month}`} />
        <Kpi label="Recebido no mês" value={brl(d.recebido)} icon={Wallet} tone="positive" note="Entradas de caixa" to={`?aba=contas&tipo=receber&status=pago&competencia=${month}`} />
        <Kpi label="Despesas da competência" value={brl(d.despesas)} icon={ArrowDownCircle} note={`Pago no mês: ${brl(d.pago)}`} to={`?aba=contas&tipo=pagar&competencia=${month}`} />
        <Kpi label="Resultado" value={brl(result)} icon={Scale} tone={result >= 0 ? 'positive' : 'negative'} note={`Margem ${num(d.margem_pct).toLocaleString('pt-BR')}%`} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="A receber vencido" value={brl(overdueIn.total)} icon={AlertTriangle} tone={num(overdueIn.qtd) ? 'negative' : undefined}
          note={`${num(overdueIn.qtd)} cobrança(s) em atraso`} to="?aba=contas&tipo=receber&status=vencido" />
        <Kpi label="A pagar em 7 dias" value={brl(next7.total)} icon={CalendarClock} tone={num(next7.qtd) ? 'warning' : undefined}
          note={`${num(next7.qtd)} conta(s) · vencidas: ${num(overdueOut.qtd)}`} to="?aba=contas&tipo=pagar&status=aberto" />
        <Kpi label="Convênios a repassar" value={brl(insurers.total)} icon={Building2} note={`${num(insurers.qtd)} guia(s) em aberto`} to="?aba=contas&tipo=receber&status=aberto" />
        <Kpi label="Folha da competência" value={brl(payroll.total)} icon={Users} note={num(payroll.qtd) ? `${num(payroll.pagas)} de ${num(payroll.qtd)} pagos` : 'Ainda não gerada'} to={`?aba=folha&competencia=${month}`} />
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
        <Panel title="Receita e despesa · 6 meses" meta="por competência">
          <SeriesChart series={series} current={month} onPick={(m) => go({ competencia: m })} />
        </Panel>
        <Panel title="Receita por fonte" meta={monthLabel(month)}>
          <Bars rows={(d.por_fonte as Row[]).map((r) => ({ label: String(r.fonte), value: num(r.total), note: `${num(r.qtd)} lanç. · recebido ${brl(r.recebido)}` }))} />
        </Panel>
      </div>
      <div className="grid gap-4 xl:grid-cols-3">
        <Panel title="Despesas por categoria">
          <Bars tone="bg-red-400" rows={(d.despesa_por_categoria as Row[]).map((r) => ({ label: CATEGORY[String(r.categoria)] ?? String(r.categoria), value: num(r.total) }))} />
        </Panel>
        <Panel title="Receita por serviço">
          <Bars rows={(d.receita_por_categoria as Row[]).map((r) => ({ label: CATEGORY[String(r.categoria)] ?? String(r.categoria), value: num(r.total) }))} />
        </Panel>
        <Panel title="Produção por médico" meta="consultas faturadas">
          {!(d.producao_medicos as Row[]).length ? <Empty>Sem consultas faturadas.</Empty> : (
            <ul className="divide-y divide-line">
              {(d.producao_medicos as Row[]).map((r) => (
                <li key={String(r.id_profissional)} className="flex items-center justify-between gap-2 py-2 text-[13px]">
                  <span>{String(r.nome)} <Badge tone={r.vinculo === 'pj' ? 'accent' : 'neutral'}>{String(r.vinculo).toUpperCase()}</Badge>
                    <span className="block text-[12px] text-muted">{num(r.consultas)} consulta(s)</span></span>
                  <span className="num font-medium">{brl(r.faturado)}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 border-t border-line pt-3 text-[12px] text-muted">Custo de materiais no mês: <strong className="num text-ink">{brl(d.custo_materiais)}</strong></p>
        </Panel>
      </div>
    </div>
  )
}

function SeriesChart({ series, current, onPick }: { series: Row[]; current: string; onPick: (m: string) => void }) {
  const max = Math.max(1, ...series.flatMap((s) => [num(s.receita), num(s.despesa)]))
  return (
    <div>
      <div className="flex h-48 items-end gap-3">
        {series.map((s) => {
          const m = String(s.competencia)
          return (
            <button key={m} type="button" onClick={() => onPick(m)} title={`${monthLabel(m)}: receita ${brl(s.receita)}, despesa ${brl(s.despesa)}`}
              className={`group flex h-full flex-1 flex-col justify-end rounded-lg px-1 pt-2 transition hover:bg-raised ${m === current ? 'bg-raised' : ''}`}>
              <div className="flex h-full items-end justify-center gap-1">
                <span className="w-1/3 rounded-t bg-brand-500 transition group-hover:bg-brand-600" style={{ height: `${(num(s.receita) / max) * 100}%` }} />
                <span className="w-1/3 rounded-t bg-red-300 transition group-hover:bg-red-400" style={{ height: `${(num(s.despesa) / max) * 100}%` }} />
              </div>
              <span className={`mt-1.5 block text-center text-[12px] capitalize ${m === current ? 'font-semibold text-ink' : 'text-muted'}`}>{shortMonth(m)}</span>
            </button>
          )
        })}
      </div>
      <p className="mt-3 flex gap-4 text-[12px] text-muted">
        <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-brand-500" />Receita</span>
        <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-red-300" />Despesa</span>
        <span className="ml-auto">Clique num mês para abrir a competência</span>
      </p>
    </div>
  )
}

function Bars({ rows, tone = 'bg-brand-500' }: { rows: { label: string; value: number; note?: string }[]; tone?: string }) {
  if (!rows.length) return <Empty>Sem lançamentos na competência.</Empty>
  const max = Math.max(1, ...rows.map((r) => r.value))
  return (
    <ul className="space-y-3">
      {rows.map((r) => (
        <li key={r.label} className="text-[13px]">
          <div className="flex justify-between gap-2"><span>{r.label}</span><span className="num font-medium">{brl(r.value)}</span></div>
          <div className="mt-1 h-2 rounded-full bg-raised"><div className={`h-2 rounded-full ${tone}`} style={{ width: `${(r.value / max) * 100}%` }} /></div>
          {r.note && <p className="mt-0.5 text-[12px] text-muted">{r.note}</p>}
        </li>
      ))}
    </ul>
  )
}

// ---- Contas ------------------------------------------------------------------------------

function Entries({ month, params, go }: { month: string; params: URLSearchParams; go: (p: Record<string, string>) => void }) {
  const type = params.get('tipo') ?? ''
  const status = params.get('status') ?? ''
  const insurer = params.get('convenio') ?? ''
  const allMonths = status === 'vencido' || params.get('todas') === '1'
  const [q, setQ] = useState('')
  const [search, setSearch] = useState('')
  const query = { tipo: type, status, competencia: allMonths ? '' : month, id_convenio: insurer, q: search }
  const { data, loading, error, reload } = useApi<{ lancamentos: Row[] }>('api/finance/entries', query)
  const { data: ins } = useApi<{ convenios: Row[] }>('api/finance/insurers')
  const [open, setOpen] = useState<Row | null>(null)
  const [creating, setCreating] = useState(false)
  const rows = data?.lancamentos ?? []
  const totals = useMemo(() => {
    let inn = 0, out = 0
    rows.filter((r) => r.status !== 'cancelado').forEach((r) => (r.tipo === 'receber' ? (inn += num(r.valor)) : (out += num(r.valor))))
    return { inn, out }
  }, [rows])

  return (
    <>
      <Panel noPadding title={allMonths ? 'Todas as competências' : `Lançamentos de ${monthLabel(month)}`}
        meta={`${rows.length} lançamento(s) · a receber ${brl(totals.inn)} · a pagar ${brl(totals.out)}`}
        actions={<Button small variant="primario" icon={Plus} onClick={() => setCreating(true)}>Novo lançamento</Button>}>
        <div className="flex flex-wrap items-end gap-2 border-b border-line p-3">
          <Select value={type} onChange={(e) => go({ tipo: e.target.value })} className="w-40" aria-label="Tipo">
            <option value="">Receber e pagar</option><option value="receber">A receber</option><option value="pagar">A pagar</option>
          </Select>
          <Select value={status} onChange={(e) => go({ status: e.target.value })} className="w-40" aria-label="Situação">
            <option value="">Todas as situações</option><option value="aberto">Em aberto</option><option value="vencido">Vencidos</option>
            <option value="pago">Pagos</option><option value="cancelado">Cancelados</option>
          </Select>
          <Select value={insurer} onChange={(e) => go({ convenio: e.target.value })} className="w-48" aria-label="Convênio">
            <option value="">Todas as fontes</option>
            {(ins?.convenios ?? []).map((c) => <option key={String(c.id_convenio)} value={String(c.id_convenio)}>{String(c.nome)}</option>)}
          </Select>
          <label className="flex items-center gap-1.5 text-[13px] text-muted">
            <input type="checkbox" checked={allMonths} disabled={status === 'vencido'} onChange={(e) => go({ todas: e.target.checked ? '1' : '' })} />Todas as competências
          </label>
          <form className="ml-auto flex gap-2" onSubmit={(e) => { e.preventDefault(); setSearch(q) }}>
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Descrição ou paciente" className="w-56" />
            <Button small type="submit">Buscar</Button>
          </form>
        </div>
        {loading && !data ? <Loading variant="table" /> : error ? <div className="p-5"><Empty>{error.message}</Empty></div> : !rows.length ? (
          <div className="p-5"><Empty>Nenhum lançamento com esses filtros.</Empty></div>
        ) : (
          <Table header={<><Th>Vencimento</Th><Th>Descrição</Th><Th className="hidden lg:table-cell">Fonte</Th><Th className="text-right">Valor</Th><Th>Situação</Th></>}>
            {rows.map((r) => {
              const [label, tone] = entryStatus(r)
              return (
                <ClickRow key={String(r.id_lancamento)} onOpen={() => setOpen(r)} title="Ver lançamento">
                  <Td className="num whitespace-nowrap">{formatDate(r.vencimento)}</Td>
                  <Td>
                    <span className="flex items-center gap-2">
                      {r.tipo === 'receber' ? <ArrowUpCircle className="size-4 shrink-0 text-positive" /> : <ArrowDownCircle className="size-4 shrink-0 text-negative" />}
                      <span>{String(r.descricao)}<span className="block text-[12px] text-muted">{CATEGORY[String(r.categoria)] ?? String(r.categoria)}{r.paciente ? ` · ${String(r.paciente)}` : ''}</span></span>
                    </span>
                  </Td>
                  <Td className="hidden lg:table-cell">{r.convenio ? String(r.convenio) : r.tipo === 'receber' ? 'Paciente' : '—'}</Td>
                  <Td className={`num text-right font-medium ${r.tipo === 'pagar' ? 'text-negative' : ''}`}>{r.tipo === 'pagar' ? '−' : ''}{brl(r.valor)}</Td>
                  <Td><Badge tone={tone}>{label}</Badge></Td>
                </ClickRow>
              )
            })}
          </Table>
        )}
      </Panel>
      <EntryDialog entry={open} onClose={() => setOpen(null)} onDone={() => { setOpen(null); reload() }} />
      <NewEntryDialog open={creating} insurers={ins?.convenios ?? []} onClose={() => setCreating(false)} onDone={() => { setCreating(false); reload() }} />
    </>
  )
}

function EntryDialog({ entry, onClose, onDone }: { entry: Row | null; onClose: () => void; onDone: () => void }) {
  const { errors, saving, run } = useSave(onDone)
  const [paidOn, setPaidOn] = useState('')
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState('pix')
  const [cancelling, setCancelling] = useState(false)
  if (!entry) return null
  const [label, tone] = entryStatus(entry)
  const open = entry.status === 'aberto'
  const payroll = entry.origem === 'folha'
  return (
    <>
      <Dialog open={!!entry && !cancelling} onClose={onClose} title={entry.tipo === 'receber' ? 'Conta a receber' : 'Conta a pagar'} width="max-w-lg">
        <div className="space-y-3 text-[13px]">
          <div className="flex items-start justify-between gap-3">
            <div><p className="font-medium text-ink">{String(entry.descricao)}</p>
              <p className="text-muted">{CATEGORY[String(entry.categoria)] ?? String(entry.categoria)} · competência {String(entry.competencia)}</p></div>
            <Badge tone={tone}>{label}</Badge>
          </div>
          <dl className="grid grid-cols-2 gap-2 rounded-lg bg-raised p-3">
            <dt className="text-muted">Valor</dt><dd className="num text-right font-semibold">{brl(entry.valor)}</dd>
            <dt className="text-muted">Vencimento</dt><dd className="num text-right">{formatDate(entry.vencimento)}</dd>
            {entry.convenio ? <><dt className="text-muted">Convênio</dt><dd className="text-right">{String(entry.convenio)}</dd></> : null}
            {entry.paciente ? <><dt className="text-muted">Paciente</dt><dd className="text-right">{String(entry.paciente)}</dd></> : null}
            {entry.status === 'pago' && <><dt className="text-muted">Pago em</dt><dd className="num text-right">{formatDate(entry.pago_em)} · {METHOD[String(entry.forma_pagamento)] ?? ''}</dd>
              <dt className="text-muted">Valor pago</dt><dd className="num text-right">{brl(entry.valor_pago)}</dd></>}
            {entry.status === 'cancelado' && <><dt className="text-muted">Motivo</dt><dd className="text-right">{String(entry.motivo_cancelamento ?? '')}</dd></>}
          </dl>
          {open && (
            <form className="space-y-3 border-t border-line pt-3" onSubmit={(e) => {
              e.preventDefault()
              run(`api/finance/entries/${entry.id_lancamento}/pay`, { pago_em: paidOn, valor_pago: amount, forma_pagamento: payroll ? 'transferencia' : method })
            }}>
              <p className="font-medium text-ink">{entry.tipo === 'receber' ? 'Registrar recebimento' : 'Registrar pagamento'}</p>
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="Data" name="pago_em" error={errors.pago_em}><Input type="date" value={paidOn} onChange={(e) => setPaidOn(e.target.value)} /></Field>
                <Field label="Valor" name="valor_pago" error={errors.valor_pago} help="Vazio = valor total">
                  <Input inputMode="decimal" value={amount} placeholder={String(entry.valor)} onChange={(e) => setAmount(e.target.value)} disabled={payroll} /></Field>
                <Field label="Forma" name="forma_pagamento" error={errors.forma_pagamento}>
                  <Select value={payroll ? 'transferencia' : method} onChange={(e) => setMethod(e.target.value)} disabled={payroll}>
                    {Object.entries(METHOD).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </Select></Field>
              </div>
              <div className="flex justify-between gap-2">
                {!payroll ? <Button type="button" variant="perigo" onClick={() => setCancelling(true)}>Cancelar lançamento</Button> : <span className="text-[12px] text-muted">Ajustes da folha ficam na aba Folha.</span>}
                <Button type="submit" variant="primario" loading={saving} icon={Banknote}>Dar baixa</Button>
              </div>
            </form>
          )}
          {!open && <p className="text-[12px] text-muted">Lançamentos pagos ou cancelados não mudam. Para corrigir, crie um novo lançamento.</p>}
        </div>
      </Dialog>
      <ReasonDialog open={cancelling} title="Cancelar lançamento" help="O motivo fica registrado na auditoria." buttonLabel="Cancelar lançamento"
        onClose={() => setCancelling(false)}
        onConfirm={async (motivo) => { if (await run(`api/finance/entries/${entry.id_lancamento}/cancel`, { motivo })) setCancelling(false) }} />
    </>
  )
}

function NewEntryDialog({ open, insurers, onClose, onDone }: { open: boolean; insurers: Row[]; onClose: () => void; onDone: () => void }) {
  const { errors, saving, run } = useSave(onDone)
  const [f, setF] = useState({ tipo: 'pagar', categoria: 'servico', descricao: '', valor: '', vencimento: '', id_convenio: '' })
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  return (
    <Dialog open={open} onClose={onClose} title="Novo lançamento" width="max-w-lg">
      <form className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); run('api/finance/entries', f) }}>
        <Field label="Tipo" name="tipo" error={errors.tipo}><Select value={f.tipo} onChange={set('tipo')}><option value="pagar">A pagar</option><option value="receber">A receber</option></Select></Field>
        <Field label="Categoria" name="categoria" error={errors.categoria}><Select value={f.categoria} onChange={set('categoria')}>
          {Object.entries(CATEGORY).filter(([k]) => k !== 'folha').map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
        <Field label="Descrição" name="descricao" required error={errors.descricao} className="sm:col-span-2"><Input value={f.descricao} onChange={set('descricao')} maxLength={200} /></Field>
        <Field label="Valor (R$)" name="valor" required error={errors.valor}><Input inputMode="decimal" value={f.valor} onChange={set('valor')} placeholder="0,00" /></Field>
        <Field label="Vencimento" name="vencimento" required error={errors.vencimento}><Input type="date" value={f.vencimento} onChange={set('vencimento')} /></Field>
        {f.tipo === 'receber' && (
          <Field label="Convênio (opcional)" name="id_convenio" error={errors.id_convenio} className="sm:col-span-2">
            <Select value={f.id_convenio} onChange={set('id_convenio')}><option value="">Nenhum</option>
              {insurers.map((c) => <option key={String(c.id_convenio)} value={String(c.id_convenio)}>{String(c.nome)}</option>)}</Select></Field>
        )}
        <div className="flex justify-end gap-2 sm:col-span-2"><Button type="button" onClick={onClose}>Voltar</Button><Button type="submit" variant="primario" loading={saving}>Lançar</Button></div>
      </form>
    </Dialog>
  )
}

// ---- Preços e convênios ------------------------------------------------------------------

interface PriceCell { valor: number | string; coparticipacao_pct: number | string }
type PriceTarget = { item: Row; insurer: Row | null; current?: PriceCell }

function Prices() {
  const { data, loading, error, reload } = useApi<{ itens: Row[]; convenios: Row[] }>('api/finance/prices')
  const { data: ins, reload: reloadIns } = useApi<{ convenios: Row[] }>('api/finance/insurers')
  const [type, setType] = useState('consulta')
  const [filter, setFilter] = useState('')
  const [target, setTarget] = useState<PriceTarget | null>(null)
  const [insurer, setInsurer] = useState<Row | 'novo' | null>(null)
  const active = (data?.convenios ?? []).filter((c) => c.ativo)
  const items = (data?.itens ?? []).filter((i) => i.tipo === type && String(i.nome).toLowerCase().includes(filter.toLowerCase()))

  return (
    <div className="space-y-4">
      <Panel title="Convênios" meta="Clique para editar prazo, registro e situação"
        actions={<Button small variant="primario" icon={Plus} onClick={() => setInsurer('novo')}>Novo convênio</Button>}>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {(ins?.convenios ?? []).map((c) => (
            <ClickCard key={String(c.id_convenio)} onOpen={() => setInsurer(c)} title={`Editar ${String(c.nome)}`}
              className={`rounded-[var(--radius-card)] border border-line p-4 ${c.ativo ? 'bg-surface' : 'bg-raised opacity-70'}`}>
              <div className="flex items-start justify-between gap-2">
                <p className="font-medium text-ink">{String(c.nome)}</p>
                {!c.ativo && <Badge>Inativo</Badge>}
              </div>
              <p className="text-[12px] text-muted">ANS {String(c.registro_ans ?? '—')} · repasse em {String(c.prazo_pagamento_dias)} dias</p>
              <dl className="mt-3 grid grid-cols-3 gap-1 text-[12px]">
                <div><dt className="text-muted">Pacientes</dt><dd className="num font-medium">{num(c.pacientes)}</dd></div>
                <div><dt className="text-muted">Preços</dt><dd className="num font-medium">{num(c.precos)}</dd></div>
                <div><dt className="text-muted">A receber</dt><dd className="num font-medium">{brl(c.a_receber)}</dd></div>
              </dl>
            </ClickCard>
          ))}
        </div>
      </Panel>

      <Panel noPadding title="Tabela de preços" meta="Particular e valor pago por convênio · % = coparticipação do paciente">
        <div className="flex flex-wrap items-center gap-2 border-b border-line p-3">
          {Object.entries(PRICE_TYPE).map(([k, v]) => (
            <Button key={k} small variant={type === k ? 'primario' : 'secundario'} onClick={() => setType(k)}>{v}</Button>
          ))}
          <Input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filtrar item" className="ml-auto w-56" />
        </div>
        {loading && !data ? <Loading variant="table" /> : error ? <div className="p-5"><Empty>{error.message}</Empty></div> : !items.length ? (
          <div className="p-5"><Empty>Nenhum item.</Empty></div>
        ) : (
          <Table header={<><Th>Item</Th><Th className="text-right">Particular</Th>{active.map((c) => <Th key={String(c.id_convenio)} className="text-right">{String(c.nome)}</Th>)}</>}>
            {items.map((it) => {
              const prices = it.precos as Record<string, PriceCell>
              return (
                <tr key={`${it.tipo}:${it.id_referencia}`} className="border-t border-line">
                  <Td>{String(it.nome)}{type === 'exame' && <span className="block text-[12px] text-muted">{String(it.grupo)}</span>}</Td>
                  <PriceTd cell={prices['0']} onClick={() => setTarget({ item: it, insurer: null, current: prices['0'] })} />
                  {active.map((c) => (
                    <PriceTd key={String(c.id_convenio)} cell={prices[String(c.id_convenio)]} insurer
                      onClick={() => setTarget({ item: it, insurer: c, current: prices[String(c.id_convenio)] })} />
                  ))}
                </tr>
              )
            })}
          </Table>
        )}
      </Panel>
      <PriceDialog target={target} onClose={() => setTarget(null)} onDone={() => { setTarget(null); reload() }} />
      <InsurerDialog insurer={insurer} onClose={() => setInsurer(null)} onDone={() => { setInsurer(null); reloadIns(); reload() }} />
    </div>
  )
}

function PriceTd({ cell, insurer, onClick }: { cell?: PriceCell; insurer?: boolean; onClick: () => void }) {
  return (
    <td className="p-0 text-right">
      <button type="button" onClick={onClick} className="block w-full px-3 py-3 text-right transition hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-brand-500" title="Editar preço">
        {cell ? <span className="num">{brl(cell.valor)}{insurer && num(cell.coparticipacao_pct) > 0 && <span className="block text-[12px] text-muted">copart. {num(cell.coparticipacao_pct)}%</span>}</span>
          : <span className="text-[12px] text-faint">{insurer ? 'não cobre' : 'sem preço'}</span>}
      </button>
    </td>
  )
}

function PriceDialog({ target, onClose, onDone }: { target: PriceTarget | null; onClose: () => void; onDone: () => void }) {
  const { errors, saving, run } = useSave(onDone)
  const [value, setValue] = useState('')
  const [copay, setCopay] = useState('')
  const [key, setKey] = useState('')
  const k = target ? `${target.item.tipo}:${target.item.id_referencia}:${target.insurer?.id_convenio ?? 0}` : ''
  if (target && k !== key) {
    setKey(k)
    setValue(target.current ? String(target.current.valor) : '')
    setCopay(target.current ? String(target.current.coparticipacao_pct) : '0')
  }
  if (!target) return null
  const body = { tipo: target.item.tipo, id_referencia: target.item.id_referencia, id_convenio: target.insurer?.id_convenio ?? '', coparticipacao_pct: target.insurer ? copay : '0' }
  const patient = target.insurer && value ? (num(value.replace(',', '.')) * num(copay.replace(',', '.'))) / 100 : null
  return (
    <Dialog open onClose={onClose} title={`${String(target.item.nome)} · ${target.insurer ? String(target.insurer.nome) : 'Particular'}`}>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); run('api/finance/prices', { ...body, valor: value }) }}>
        <Field label={target.insurer ? 'Valor pago pelo convênio + paciente (R$)' : 'Preço particular (R$)'} name="valor" error={errors.valor}>
          <Input inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} autoFocus /></Field>
        {target.insurer && (
          <Field label="Coparticipação do paciente (%)" name="coparticipacao_pct" error={errors.coparticipacao_pct}>
            <Input inputMode="decimal" value={copay} onChange={(e) => setCopay(e.target.value)} /></Field>
        )}
        {patient !== null && <p className="text-[12px] text-muted">Paciente paga <strong className="num text-ink">{brl(patient)}</strong>; convênio repassa <strong className="num text-ink">{brl(num(value.replace(',', '.')) - patient)}</strong>.</p>}
        <div className="flex justify-between gap-2">
          {target.insurer && target.current ? <Button type="button" variant="perigo" loading={saving} onClick={() => run('api/finance/prices', { ...body, valor: '' })}>Não cobre</Button> : <span />}
          <Button type="submit" variant="primario" loading={saving}>Salvar preço</Button>
        </div>
      </form>
    </Dialog>
  )
}

function InsurerDialog({ insurer, onClose, onDone }: { insurer: Row | 'novo' | null; onClose: () => void; onDone: () => void }) {
  const { errors, saving, run } = useSave(onDone)
  const [f, setF] = useState<Record<string, string | boolean>>({})
  const [key, setKey] = useState<unknown>(null)
  if (insurer !== key) {
    setKey(insurer)
    const c = insurer && insurer !== 'novo' ? insurer : null
    setF({ nome: String(c?.nome ?? ''), registro_ans: String(c?.registro_ans ?? ''), cnpj: String(c?.cnpj ?? ''), prazo_pagamento_dias: String(c?.prazo_pagamento_dias ?? 30), ativo: c ? !!c.ativo : true })
  }
  if (!insurer) return null
  const isNew = insurer === 'novo'
  const set = (k: string) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  return (
    <Dialog open onClose={onClose} title={isNew ? 'Novo convênio' : String(insurer.nome)}>
      <form className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); run(isNew ? 'api/finance/insurers' : `api/finance/insurers/${insurer.id_convenio}`, f) }}>
        <Field label="Nome" name="nome" required error={errors.nome} className="sm:col-span-2"><Input value={String(f.nome)} onChange={set('nome')} /></Field>
        <Field label="Registro ANS" name="registro_ans" error={errors.registro_ans}><Input value={String(f.registro_ans)} onChange={set('registro_ans')} inputMode="numeric" /></Field>
        <Field label="CNPJ" name="cnpj" error={errors.cnpj}><Input value={String(f.cnpj)} onChange={set('cnpj')} inputMode="numeric" /></Field>
        <Field label="Prazo de repasse (dias)" name="prazo_pagamento_dias" error={errors.prazo_pagamento_dias}><Input value={String(f.prazo_pagamento_dias)} onChange={set('prazo_pagamento_dias')} inputMode="numeric" /></Field>
        <label className="flex items-center gap-2 self-end pb-2 text-[13px]"><input type="checkbox" checked={!!f.ativo} onChange={(e) => setF({ ...f, ativo: e.target.checked })} />Ativo (aceito em novos atendimentos)</label>
        <div className="flex justify-end gap-2 sm:col-span-2"><Button type="button" onClick={onClose}>Voltar</Button><Button type="submit" variant="primario" loading={saving}>Salvar</Button></div>
      </form>
    </Dialog>
  )
}

// ---- Materiais ---------------------------------------------------------------------------

function Materials({ month }: { month: string }) {
  const { data, loading, error, reload } = useApi<Row>('api/finance/materials', { competencia: month })
  const [edit, setEdit] = useState<Row | 'novo' | null>(null)
  const [usage, setUsage] = useState(false)
  if (loading && !data) return <Loading variant="page" />
  if (error || !data) return <Empty>{error?.message ?? 'Sem dados.'}</Empty>
  const materials = data.materiais as Row[]
  const total = materials.reduce((s, m) => s + num(m.custo_usado), 0)
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <Kpi label="Custo de materiais no mês" value={brl(total)} icon={Package} highlight />
        <Kpi label="Itens cadastrados" value={materials.filter((m) => m.ativo).length} note={`${materials.filter((m) => !m.ativo).length} inativo(s)`} />
        <Kpi label="Profissionais com consumo" value={(data.por_profissional as Row[]).length} />
      </div>
      <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
        <Panel noPadding title="Materiais" meta={`uso em ${monthLabel(month)}`}
          actions={<div className="flex gap-2"><Button small onClick={() => setUsage(true)}>Registrar consumo</Button><Button small variant="primario" icon={Plus} onClick={() => setEdit('novo')}>Novo material</Button></div>}>
          <Table header={<><Th>Material</Th><Th className="text-right">Custo unit.</Th><Th className="text-right">Usado</Th><Th className="text-right">Custo no mês</Th></>}>
            {materials.map((m) => (
              <ClickRow key={String(m.id_material)} onOpen={() => setEdit(m)} title="Editar material" className={m.ativo ? '' : 'opacity-60'}>
                <Td>{String(m.nome)}<span className="block text-[12px] text-muted">{String(m.categoria)} · {String(m.unidade)}{!m.ativo && ' · inativo'}</span></Td>
                <Td className="num text-right">{brl(m.custo_unitario)}</Td>
                <Td className="num text-right">{num(m.quantidade_usada).toLocaleString('pt-BR')}</Td>
                <Td className="num text-right font-medium">{brl(m.custo_usado)}</Td>
              </ClickRow>
            ))}
          </Table>
        </Panel>
        <div className="space-y-4">
          <Panel title="Custo por profissional">
            {!(data.por_profissional as Row[]).length ? <Empty>Sem consumo no mês.</Empty> : (
              <Bars rows={(data.por_profissional as Row[]).map((r) => ({ label: String(r.nome), value: num(r.custo), note: `${num(r.atendimentos)} atendimento(s)` }))} />
            )}
          </Panel>
          <Panel title="Custo por setor">
            <Bars tone="bg-amber-400" rows={(data.por_setor as Row[]).map((r) => ({ label: String(r.setor), value: num(r.custo) }))} />
          </Panel>
        </div>
      </div>
      <MaterialDialog material={edit} onClose={() => setEdit(null)} onDone={() => { setEdit(null); reload() }} />
      <UsageDialog open={usage} materials={materials.filter((m) => m.ativo)} onClose={() => setUsage(false)} onDone={() => { setUsage(false); reload() }} />
    </div>
  )
}

function MaterialDialog({ material, onClose, onDone }: { material: Row | 'novo' | null; onClose: () => void; onDone: () => void }) {
  const { errors, saving, run } = useSave(onDone)
  const [f, setF] = useState<Record<string, string | boolean>>({})
  const [key, setKey] = useState<unknown>(null)
  if (material !== key) {
    setKey(material)
    const m = material && material !== 'novo' ? material : null
    setF({ nome: String(m?.nome ?? ''), categoria: String(m?.categoria ?? 'Consumo'), unidade: String(m?.unidade ?? 'un'), custo_unitario: String(m?.custo_unitario ?? ''), ativo: m ? !!m.ativo : true })
  }
  if (!material) return null
  const isNew = material === 'novo'
  const set = (k: string) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  return (
    <Dialog open onClose={onClose} title={isNew ? 'Novo material' : String(material.nome)}>
      <form className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); run(isNew ? 'api/finance/materials' : `api/finance/materials/${material.id_material}`, f) }}>
        <Field label="Nome" name="nome" required error={errors.nome} className="sm:col-span-2"><Input value={String(f.nome)} onChange={set('nome')} /></Field>
        <Field label="Categoria" name="categoria" error={errors.categoria}><Input value={String(f.categoria)} onChange={set('categoria')} list="mat-cat" />
          <datalist id="mat-cat">{['Consumo', 'Curativo', 'Medicamento', 'EPI', 'Exame', 'Cirúrgico'].map((c) => <option key={c} value={c} />)}</datalist></Field>
        <Field label="Unidade" name="unidade" error={errors.unidade}><Input value={String(f.unidade)} onChange={set('unidade')} /></Field>
        <Field label="Custo unitário (R$)" name="custo_unitario" required error={errors.custo_unitario} help="Novo custo vale para os próximos usos"><Input inputMode="decimal" value={String(f.custo_unitario)} onChange={set('custo_unitario')} /></Field>
        <label className="flex items-center gap-2 self-end pb-2 text-[13px]"><input type="checkbox" checked={!!f.ativo} onChange={(e) => setF({ ...f, ativo: e.target.checked })} />Ativo</label>
        <div className="flex justify-end gap-2 sm:col-span-2"><Button type="button" onClick={onClose}>Voltar</Button><Button type="submit" variant="primario" loading={saving}>Salvar</Button></div>
      </form>
    </Dialog>
  )
}

function UsageDialog({ open, materials, onClose, onDone }: { open: boolean; materials: Row[]; onClose: () => void; onDone: () => void }) {
  const { errors, saving, run } = useSave(onDone)
  const { data: staff } = useApi<{ profissionais: Row[] }>(open ? 'api/finance/staff' : null)
  const [f, setF] = useState({ id_material: '', quantidade: '1', id_profissional: '', setor: 'Ambulatório' })
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  return (
    <Dialog open={open} onClose={onClose} title="Registrar consumo de material">
      <form className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); run('api/finance/materials/usage', f) }}>
        <Field label="Material" name="id_material" required error={errors.id_material} className="sm:col-span-2">
          <Select value={f.id_material} onChange={set('id_material')}><option value="">Escolha…</option>
            {materials.map((m) => <option key={String(m.id_material)} value={String(m.id_material)}>{String(m.nome)} · {brl(m.custo_unitario)}/{String(m.unidade)}</option>)}</Select></Field>
        <Field label="Quantidade" name="quantidade" required error={errors.quantidade}><Input inputMode="decimal" value={f.quantidade} onChange={set('quantidade')} /></Field>
        <Field label="Setor" name="setor" error={errors.setor}><Input value={f.setor} onChange={set('setor')} /></Field>
        <Field label="Profissional (opcional)" name="id_profissional" error={errors.id_profissional} className="sm:col-span-2">
          <Select value={f.id_profissional} onChange={set('id_profissional')}><option value="">Não informado</option>
            {(staff?.profissionais ?? []).filter((p) => p.ativo).map((p) => <option key={String(p.id_profissional)} value={String(p.id_profissional)}>{String(p.nome)}</option>)}</Select></Field>
        <div className="flex justify-end gap-2 sm:col-span-2"><Button type="button" onClick={onClose}>Voltar</Button><Button type="submit" variant="primario" loading={saving}>Registrar</Button></div>
      </form>
    </Dialog>
  )
}

// ---- Folha -------------------------------------------------------------------------------

function Payroll({ month }: { month: string }) {
  const { data, loading, error, reload } = useApi<Row>('api/finance/payroll', { competencia: month })
  const { data: staff, reload: reloadStaff } = useApi<{ profissionais: Row[] }>('api/finance/staff')
  const { saving, run } = useSave(reload)
  const [item, setItem] = useState<Row | null>(null)
  const [person, setPerson] = useState<Row | null>(null)
  const items = (data?.itens as Row[]) ?? []
  const future = month > currentMonth()

  return (
    <div className="space-y-4">
      <Panel noPadding title={`Folha de ${monthLabel(month)}`} meta={data ? `${items.length} item(ns) · total líquido ${brl(data.total)} · ${num(data.abertas)} a pagar` : undefined}
        actions={<Button small variant="primario" icon={Receipt} loading={saving} disabled={future}
          onClick={() => run('api/finance/payroll', { competencia: month })}>{items.length ? 'Gerar itens faltantes' : 'Gerar folha'}</Button>}>
        {data && num(data.sem_folha) > 0 && items.length > 0 && <div className="p-3"><Alert>{num(data.sem_folha)} profissional(is) ativo(s) ainda sem item nesta competência.</Alert></div>}
        {loading && !data ? <Loading variant="table" /> : error ? <div className="p-5"><Empty>{error.message}</Empty></div> : !items.length ? (
          <div className="p-5"><Empty icon={Receipt}>Folha não gerada. Ao gerar, o sistema fatura o mês, calcula o repasse dos médicos PJ sobre as consultas faturadas e o salário CLT com desconto de 11%.</Empty></div>
        ) : (
          <Table header={<><Th>Profissional</Th><Th>Vínculo</Th><Th className="text-right">Salário</Th><Th className="text-right">Repasse</Th><Th className="hidden lg:table-cell text-right">+ / −</Th><Th className="text-right">Líquido</Th><Th>Situação</Th></>}>
            {items.map((f) => (
              <ClickRow key={String(f.id_folha)} onOpen={() => setItem(f)} title="Ajustar ou pagar">
                <Td>{String(f.profissional)}<span className="block text-[12px] capitalize text-muted">{String(f.tipo_profissional)}</span></Td>
                <Td><Badge tone={f.vinculo === 'pj' ? 'accent' : 'neutral'}>{String(f.vinculo).toUpperCase()}</Badge></Td>
                <Td className="num text-right">{brl(f.salario_base)}</Td>
                <Td className="num text-right">{brl(f.repasse)}</Td>
                <Td className="num hidden text-right text-[12px] text-muted lg:table-cell">+{brl(f.adicionais)} / −{brl(f.descontos)}</Td>
                <Td className="num text-right font-medium">{brl(f.liquido)}</Td>
                <Td><Badge tone={f.status === 'paga' ? 'positive' : 'warning'}>{f.status === 'paga' ? `Pago ${formatDate(f.pago_em)}` : 'A pagar'}</Badge></Td>
              </ClickRow>
            ))}
          </Table>
        )}
      </Panel>

      <Panel noPadding title="Remuneração da equipe" meta="CLT: salário com desconto de 11% · PJ: % das consultas faturadas pelo médico">
        <Table header={<><Th>Profissional</Th><Th>Vínculo</Th><Th className="text-right">Salário base</Th><Th className="text-right">Repasse</Th></>}>
          {(staff?.profissionais ?? []).map((p) => (
            <ClickRow key={String(p.id_profissional)} onOpen={() => setPerson(p)} title="Editar remuneração" className={p.ativo ? '' : 'opacity-60'}>
              <Td>{String(p.nome)}<span className="block text-[12px] capitalize text-muted">{String(p.tipo)}{!p.ativo && ' · inativo'}</span></Td>
              <Td><Badge tone={p.vinculo === 'pj' ? 'accent' : 'neutral'}>{String(p.vinculo).toUpperCase()}</Badge></Td>
              <Td className="num text-right">{num(p.salario_base) ? brl(p.salario_base) : '—'}</Td>
              <Td className="num text-right">{num(p.repasse_pct) ? `${num(p.repasse_pct)}%` : '—'}</Td>
            </ClickRow>
          ))}
        </Table>
      </Panel>
      <PayrollDialog item={item} onClose={() => setItem(null)} onDone={() => { setItem(null); reload() }} />
      <CompensationDialog person={person} onClose={() => setPerson(null)} onDone={() => { setPerson(null); reloadStaff() }} />
    </div>
  )
}

function PayrollDialog({ item, onClose, onDone }: { item: Row | null; onClose: () => void; onDone: () => void }) {
  const { errors, saving, run } = useSave(onDone)
  const [add, setAdd] = useState('')
  const [ded, setDed] = useState('')
  const [key, setKey] = useState<unknown>(null)
  if (item !== key) {
    setKey(item)
    setAdd(String(item?.adicionais ?? '0'))
    setDed(String(item?.descontos ?? '0'))
  }
  if (!item) return null
  const paid = item.status === 'paga'
  return (
    <Dialog open onClose={onClose} title={`${String(item.profissional)} · ${String(item.competencia)}`}>
      <div className="space-y-3 text-[13px]">
        <dl className="grid grid-cols-2 gap-2 rounded-lg bg-raised p-3">
          <dt className="text-muted">Vínculo</dt><dd className="text-right">{String(item.vinculo).toUpperCase()}</dd>
          <dt className="text-muted">Salário base</dt><dd className="num text-right">{brl(item.salario_base)}</dd>
          <dt className="text-muted">Repasse por produção</dt><dd className="num text-right">{brl(item.repasse)}</dd>
          <dt className="text-muted">Líquido</dt><dd className="num text-right font-semibold">{brl(item.liquido)}</dd>
        </dl>
        {paid ? <p className="text-muted">Pago em {formatDate(item.pago_em)}. Itens pagos não mudam.</p> : (
          <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); run(`api/finance/payroll/${item.id_folha}`, { adicionais: add, descontos: ded }) }}>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Adicionais (R$)" name="adicionais" error={errors.adicionais} help="Plantões, horas extras"><Input inputMode="decimal" value={add} onChange={(e) => setAdd(e.target.value)} /></Field>
              <Field label="Descontos (R$)" name="descontos" error={errors.descontos} help="INSS, faltas, adiantamentos"><Input inputMode="decimal" value={ded} onChange={(e) => setDed(e.target.value)} /></Field>
            </div>
            <div className="flex justify-between gap-2">
              <Button type="submit" loading={saving}>Salvar ajuste</Button>
              <Button type="button" variant="primario" icon={Banknote} loading={saving} onClick={() => run(`api/finance/payroll/${item.id_folha}/pay`, {})}>Registrar pagamento</Button>
            </div>
          </form>
        )}
      </div>
    </Dialog>
  )
}

function CompensationDialog({ person, onClose, onDone }: { person: Row | null; onClose: () => void; onDone: () => void }) {
  const { errors, saving, run } = useSave(onDone)
  const [f, setF] = useState({ vinculo: 'clt', salario_base: '', repasse_pct: '' })
  const [key, setKey] = useState<unknown>(null)
  if (person !== key) {
    setKey(person)
    setF({ vinculo: String(person?.vinculo ?? 'clt'), salario_base: String(person?.salario_base ?? '0'), repasse_pct: String(person?.repasse_pct ?? '0') })
  }
  if (!person) return null
  const doctor = person.tipo === 'medico'
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  return (
    <Dialog open onClose={onClose} title={`Remuneração · ${String(person.nome)}`}>
      <form className="grid gap-3 sm:grid-cols-3" onSubmit={(e) => { e.preventDefault(); run(`api/finance/staff/${person.id_profissional}`, f) }}>
        <Field label="Vínculo" name="vinculo" error={errors.vinculo}><Select value={f.vinculo} onChange={set('vinculo')}><option value="clt">CLT</option><option value="pj">PJ</option></Select></Field>
        <Field label="Salário base (R$)" name="salario_base" error={errors.salario_base}><Input inputMode="decimal" value={f.salario_base} onChange={set('salario_base')} /></Field>
        <Field label="Repasse (%)" name="repasse_pct" error={errors.repasse_pct} help={doctor ? 'Sobre consultas faturadas' : 'Só médicos'}>
          <Input inputMode="decimal" value={f.repasse_pct} onChange={set('repasse_pct')} disabled={!doctor} /></Field>
        <p className="text-[12px] text-muted sm:col-span-3">A mudança vale para a próxima folha gerada; folhas já geradas não mudam.</p>
        <div className="flex justify-end gap-2 sm:col-span-3"><Button type="button" onClick={onClose}>Voltar</Button><Button type="submit" variant="primario" loading={saving}>Salvar</Button></div>
      </form>
    </Dialog>
  )
}
