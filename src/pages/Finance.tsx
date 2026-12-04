import { useState } from 'react'
import { useSearchParams } from 'react-router'
import {
  AlertTriangle, ArrowDownCircle, ArrowUpCircle, Banknote, Building2, CalendarClock, Download, Plus, Receipt, Scale, Search, Users, Wallet,
} from 'lucide-react'
import {
  Alert, Badge, Button, ClickCard, ClickRow, Empty, Field, Input, Kpi, Loading, PageHeader, Panel, Select, Table, Tabs, Td, Th,
} from '../components/ui'
import { Dialog, ReasonDialog } from '../components/notices'
import { Pager, type PageInfo } from '../components/Pager'
import { get } from '../lib/api'
import { downloadCsv } from '../lib/csv'
import { formatDate, type Tone } from '../lib/format'
import { useApi } from '../lib/useApi'
import CashFlow from './finance/CashFlow'
import Payroll from './finance/Payroll'
import Purchasing from './finance/Purchasing'
import Stock from './finance/Stock'
import { Bars, CATEGORY, Chip, METHOD, brl, currentMonth, monthLabel, num, shortMonth, useSave, type Row } from './finance/shared'

type Tab = 'geral' | 'contas' | 'caixa' | 'precos' | 'materiais' | 'compras' | 'folha'
/** Filters and paging of every tab: cleared when the tab changes. */
const TAB_PARAMS = ['status', 'tipo', 'convenio', 'todas', 'q', 'categoria', 'situacao', 'vinculo', 'ordem', 'pagina', 'por_pagina', 'saldo', 'ver', 'urgencia']
const PRICE_TYPE: Record<string, string> = { consulta: 'Consultas', exame: 'Exames', vacina: 'Vacinas' }

function entryStatus(e: Row): [string, Tone] {
  if (e.status === 'pago') return ['Pago', 'positive']
  if (e.status === 'cancelado') return ['Cancelado', 'neutral']
  if (e.vencido) return ['Vencido', 'negative']
  return ['Em aberto', 'warning']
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
        actions={tab !== 'precos' && tab !== 'caixa' && tab !== 'compras' && (
          <label className="flex items-center gap-2 text-[13px] text-muted">Competência
            <Input type="month" value={month} max={currentMonth()} onChange={(e) => e.target.value && go({ competencia: e.target.value })} className="w-48" />
          </label>
        )} />
      <Tabs<Tab> current={tab} onChange={(t) => go({ aba: t === 'geral' ? '' : t, ...Object.fromEntries(TAB_PARAMS.map((k) => [k, ''])) })} tabs={[
        { id: 'geral', label: 'Visão geral' }, { id: 'contas', label: 'Contas a receber e a pagar' }, { id: 'caixa', label: 'Previsão de caixa' }, { id: 'precos', label: 'Preços e convênios' },
        { id: 'materiais', label: 'Estoque e materiais' }, { id: 'compras', label: 'Compras e fornecedores' }, { id: 'folha', label: 'Folha e repasses' },
      ]} />
      <div className="mt-4">
        {tab === 'geral' && <Overview month={month} go={go} />}
        {tab === 'contas' && <Entries month={month} params={params} go={go} />}
        {tab === 'caixa' && <CashFlow />}
        {tab === 'precos' && <Prices />}
        {tab === 'materiais' && <Stock month={month} />}
        {tab === 'compras' && <Purchasing />}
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

// ---- Contas ------------------------------------------------------------------------------

function Entries({ month, params, go }: { month: string; params: URLSearchParams; go: (p: Record<string, string>) => void }) {
  const type = params.get('tipo') ?? ''
  const status = params.get('status') ?? ''
  const insurer = params.get('convenio') ?? ''
  const allMonths = status === 'vencido' || params.get('todas') === '1'
  const search = params.get('q') ?? ''
  const [q, setQ] = useState(search)
  const query = { tipo: type, status, competencia: allMonths ? '' : month, id_convenio: insurer, q: search }
  const paging = { pagina: params.get('pagina') ?? '1', por_pagina: params.get('por_pagina') ?? '20' }
  const { data, loading, error, reload } = useApi<{ lista: PageInfo & { itens: Row[] }; totais: Row }>('api/finance/entries', { ...query, ...paging })
  const { data: ins } = useApi<{ convenios: Row[] }>('api/finance/insurers')
  const [open, setOpen] = useState<Row | null>(null)
  const [creating, setCreating] = useState(false)
  const [exporting, setExporting] = useState(false)
  const rows = data?.lista.itens ?? []
  const t = data?.totais ?? {}
  const filter = (next: Record<string, string>) => go({ ...next, pagina: '' })

  async function exportCsv() {
    setExporting(true)
    try {
      const all: Row[] = []
      for (let p = 1; ; p++) {
        const r = (await get<{ lista: PageInfo & { itens: Row[] } }>('api/finance/entries', { ...query, pagina: p, por_pagina: 100 })).data
        all.push(...r.lista.itens)
        if (p >= r.lista.paginas) break
      }
      downloadCsv(`lancamentos-${allMonths ? 'todos' : month}`, ['Tipo', 'Vencimento', 'Descrição', 'Categoria', 'Paciente', 'Convênio', 'Competência', 'Valor', 'Situação', 'Pago em', 'Valor pago', 'Forma'],
        all.map((r) => [r.tipo === 'receber' ? 'Receber' : 'Pagar', formatDate(r.vencimento), String(r.descricao), CATEGORY[String(r.categoria)] ?? String(r.categoria),
          r.paciente ? String(r.paciente) : '', r.convenio ? String(r.convenio) : '', String(r.competencia), num(r.valor), entryStatus(r)[0],
          r.pago_em ? formatDate(r.pago_em) : '', r.valor_pago === null || r.valor_pago === undefined ? '' : num(r.valor_pago), METHOD[String(r.forma_pagamento)] ?? '']))
    } finally {
      setExporting(false)
    }
  }

  return (
    <>
      <Panel noPadding title={allMonths ? 'Todas as competências' : `Lançamentos de ${monthLabel(month)}`}
        meta={data ? `${data.lista.total} lançamento(s) · a receber ${brl(t.receber)} · a pagar ${brl(t.pagar)} · saldo em aberto ${brl(t.saldo_aberto)}` : undefined}
        actions={(
          <div className="flex flex-wrap gap-2">
            <Button small icon={Download} loading={exporting} onClick={exportCsv}>Exportar CSV</Button>
            <Button small variant="primario" icon={Plus} onClick={() => setCreating(true)}>Novo lançamento</Button>
          </div>
        )}>
        <div className="space-y-3 border-b border-line p-3">
          <div className="flex flex-wrap gap-2">
            <Chip active={!status} onClick={() => filter({ status: '' })}>Todas</Chip>
            <Chip active={status === 'aberto'} onClick={() => filter({ status: 'aberto' })} tone="warning">Em aberto</Chip>
            <Chip active={status === 'vencido'} onClick={() => filter({ status: 'vencido' })} tone="negative">Vencidos</Chip>
            <Chip active={status === 'pago'} onClick={() => filter({ status: 'pago' })} tone="positive">Pagos</Chip>
            <Chip active={status === 'cancelado'} onClick={() => filter({ status: 'cancelado' })} tone="neutral">Cancelados</Chip>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <Select value={type} onChange={(e) => filter({ tipo: e.target.value })} className="w-40" aria-label="Tipo">
              <option value="">Receber e pagar</option><option value="receber">A receber</option><option value="pagar">A pagar</option>
            </Select>
            <Select value={insurer} onChange={(e) => filter({ convenio: e.target.value })} className="w-48" aria-label="Convênio">
              <option value="">Todas as fontes</option>
              {(ins?.convenios ?? []).map((c) => <option key={String(c.id_convenio)} value={String(c.id_convenio)}>{String(c.nome)}</option>)}
            </Select>
            <label className="flex items-center gap-1.5 text-[13px] text-muted">
              <input type="checkbox" checked={allMonths} disabled={status === 'vencido'} onChange={(e) => filter({ todas: e.target.checked ? '1' : '' })} />Todas as competências
            </label>
            <form className="ml-auto flex gap-2" onSubmit={(e) => { e.preventDefault(); filter({ q }) }}>
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Descrição ou paciente" className="w-56" aria-label="Buscar lançamento" />
              <Button small type="submit" icon={Search}>Buscar</Button>
            </form>
          </div>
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
        {data && <Pager info={data.lista} label="lançamentos" onPage={(p) => go({ pagina: String(p) })} onPerPage={(n) => go({ por_pagina: String(n), pagina: '' })} />}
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
                <Field label="Valor" name="valor_pago" error={errors.valor_pago} help={payroll ? 'Valor total' : 'Vazio = total; menor = parcial, o resto fica em aberto'}>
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
