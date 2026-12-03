import { useState } from 'react'
import {
  AlertTriangle, ArrowDownRight, ArrowUpRight, Boxes, ClipboardCheck, Download, FileText, PackagePlus, Pencil, Plus, Search, ShoppingCart, TrendingUp,
} from 'lucide-react'
import { Alert, Badge, Button, ButtonLink, ClickRow, Empty, Field, Input, Kpi, Loading, Panel, Select, Table, Td, Th } from '../../components/ui'
import { Dialog } from '../../components/notices'
import { Pager, type PageInfo } from '../../components/Pager'
import { ColumnChart, CoverageBar, LineChart } from '../../components/charts'
import { get } from '../../lib/api'
import { downloadCsv } from '../../lib/csv'
import { formatDate, type Tone } from '../../lib/format'
import { useApi } from '../../lib/useApi'
import { Bars, Chip, brl, dayMonth, monthLabel, num, qty, useSave, useUrlState, type Row } from './shared'

export const SITUATION: Record<string, [string, Tone]> = {
  sem_estoque: ['Em falta', 'negative'],
  critico: ['Crítico', 'negative'],
  repor: ['Repor agora', 'warning'],
  atencao: ['Pedir em breve', 'accent'],
  ok: ['Abastecido', 'positive'],
  sem_consumo: ['Sem consumo', 'neutral'],
  inativo: ['Inativo', 'neutral'],
}
export const situation = (s: unknown): [string, Tone] => SITUATION[String(s)] ?? [String(s ?? '—'), 'neutral']

const ORDER: Record<string, string> = { urgencia: 'Mais urgentes', cobertura: 'Menor cobertura', custo_mes: 'Maior custo no mês', valor_estoque: 'Maior valor em estoque', nome: 'Nome (A–Z)' }

interface Overview {
  hoje: string
  resumo: Row & { por_situacao: Record<string, number> }
  categorias: string[]
  lista: PageInfo & { itens: Row[] }
  serie_semanal: Row[]
  por_profissional: Row[]
  por_setor: Row[]
}

function Trend({ pct }: { pct: number }) {
  if (Math.abs(pct) < 5) return <span className="text-[12px] text-muted">estável</span>
  const up = pct > 0
  const Icon = up ? ArrowUpRight : ArrowDownRight
  return <span className={`inline-flex items-center text-[12px] ${up ? 'text-warning' : 'text-positive'}`}><Icon className="size-3.5" />{up ? '+' : ''}{qty(pct, 0)}%</span>
}

export default function Stock({ month }: { month: string }) {
  const { params, go } = useUrlState()
  const filters = {
    q: params.get('q') ?? '', categoria: params.get('categoria') ?? '', situacao: params.get('situacao') ?? '',
    ordem: params.get('ordem') ?? 'urgencia', pagina: params.get('pagina') ?? '1', por_pagina: params.get('por_pagina') ?? '20',
  }
  const { data, loading, error, reload } = useApi<Overview>('api/finance/materials', { competencia: month, ...filters })
  const [search, setSearch] = useState(filters.q)
  const [open, setOpen] = useState<number | null>(null)
  const [edit, setEdit] = useState<Row | 'novo' | null>(null)
  const [usage, setUsage] = useState(false)
  const [exporting, setExporting] = useState(false)
  const filter = (next: Record<string, string>) => go({ ...next, pagina: '' })

  if (loading && !data) return <Loading variant="page" />
  if (error || !data) return <Empty>{error?.message ?? 'Sem dados.'}</Empty>
  const s = data.resumo
  const by = s.por_situacao
  const urgent = num(by.sem_estoque) + num(by.critico)
  const rows = data.lista.itens

  async function exportCsv() {
    setExporting(true)
    try {
      const all: Row[] = []
      for (let p = 1; ; p++) {
        const r = (await get<Overview>('api/finance/materials', { competencia: month, ...filters, pagina: p, por_pagina: 100 })).data
        all.push(...r.lista.itens)
        if (p >= r.lista.paginas) break
      }
      downloadCsv(`estoque-${data!.hoje}`, ['Material', 'Categoria', 'Unidade', 'Situação', 'Estoque', 'Custo unitário', 'Valor em estoque', 'Consumo 7 dias',
        'Consumo 30 dias', 'Consumo 90 dias', 'Consumo esperado/dia', 'Tendência %', 'Dias de cobertura', 'Prazo de reposição', 'Estoque de segurança',
        'Ponto de pedido', 'Pedir até', 'Compra sugerida', 'Custo da compra sugerida', 'Custo previsto 30 dias'],
      all.map((m) => [m.nome as string, m.categoria as string, m.unidade as string, situation(m.situacao)[0], num(m.estoque_atual), num(m.custo_unitario),
        num(m.valor_estoque), num(m.consumo_7d), num(m.consumo_30d), num(m.consumo_90d), num(m.demanda_diaria), num(m.tendencia_pct),
        m.dias_cobertura === null || m.dias_cobertura === undefined ? '' : num(m.dias_cobertura), num(m.prazo_reposicao_dias), num(m.estoque_seguranca),
        num(m.ponto_pedido), m.pedir_ate ? formatDate(m.pedir_ate) : '', num(m.compra_sugerida), num(m.custo_compra_sugerida), num(m.custo_previsto_30d)]))
    } finally {
      setExporting(false)
    }
  }

  const weeks = data.serie_semanal.map((w) => ({ label: dayMonth(w.semana), value: num(w.custo), projected: !!w.previsto,
    title: `${w.previsto ? 'Previsto' : 'Semana'} de ${formatDate(w.semana)}: ${brl(w.custo)}` }))

  return (
    <div className="space-y-4">
      {urgent > 0 && (
        <Alert tone="erro">
          <span className="flex flex-wrap items-center justify-between gap-3">
            <span><strong>{urgent}</strong> item(ns) em falta ou que vão acabar antes de a reposição chegar. Compre hoje para não parar o atendimento.</span>
            <Button small variant="primario" icon={ShoppingCart} onClick={() => filter({ situacao: 'comprar', ordem: 'urgencia' })}>Ver o que comprar</Button>
          </span>
        </Alert>
      )}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Valor em estoque" value={brl(s.valor_estoque)} icon={Boxes} highlight note={`${num(s.itens_ativos)} itens ativos`} />
        <Kpi label="Compras sugeridas" value={brl(s.compras_sugeridas_valor)} icon={ShoppingCart} tone={num(s.compras_sugeridas_itens) ? 'warning' : undefined}
          note={`${num(s.compras_sugeridas_itens)} item(ns) para pedir`} to="?aba=materiais&situacao=comprar" />
        <Kpi label="Custo previsto · 30 dias" value={brl(s.custo_previsto_30d)} icon={TrendingUp} note="Pelo consumo esperado de cada item" />
        <Kpi label={`Consumo em ${monthLabel(month)}`} value={brl(s.custo_mes)} icon={FileText} note="Custo no momento do uso" />
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.5fr_1fr]">
        <Panel title="Custo de materiais por semana" meta="12 semanas registradas + 4 previstas">
          <ColumnChart data={weeks} format={brl} legend={{ real: 'Consumo registrado', projected: 'Previsão pelo consumo esperado' }} />
        </Panel>
        <Panel title="Situação do estoque" meta="Clique para filtrar">
          <ul className="space-y-2 text-[13px]">
            {Object.entries(SITUATION).map(([k, [label, tone]]) => (
              <li key={k}>
                <button type="button" onClick={() => filter({ situacao: filters.situacao === k ? '' : k })}
                  className={`flex w-full items-center justify-between rounded-lg px-2 py-1.5 transition hover:bg-raised ${filters.situacao === k ? 'bg-raised' : ''}`}>
                  <Badge tone={tone}>{label}</Badge>
                  <span className="num font-medium">{num(by[k])}</span>
                </button>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <Panel noPadding title="Estoque e previsão de reposição" meta={`${data.lista.total} item(ns) · hoje ${formatDate(data.hoje)}`}
        actions={(
          <div className="flex flex-wrap gap-2">
            <ButtonLink small icon={FileText} to="/financeiro/imprimir/compras">Pedido de compra (PDF)</ButtonLink>
            <Button small icon={Download} loading={exporting} onClick={exportCsv}>Exportar CSV</Button>
            <Button small icon={ClipboardCheck} onClick={() => setUsage(true)}>Registrar consumo</Button>
            <Button small variant="primario" icon={Plus} onClick={() => setEdit('novo')}>Novo material</Button>
          </div>
        )}>
        <div className="space-y-3 border-b border-line p-3">
          <div className="flex flex-wrap gap-2">
            <Chip active={!filters.situacao} onClick={() => filter({ situacao: '' })}>Todos</Chip>
            <Chip active={filters.situacao === 'comprar'} onClick={() => filter({ situacao: 'comprar' })} tone="warning"
              count={num(by.sem_estoque) + num(by.critico) + num(by.repor) + num(by.atencao)}>Precisa comprar</Chip>
            {(['sem_estoque', 'critico', 'repor', 'atencao', 'ok'] as const).map((k) => (
              <Chip key={k} active={filters.situacao === k} onClick={() => filter({ situacao: k })} tone={situation(k)[1] as 'negative'} count={num(by[k])}>{situation(k)[0]}</Chip>
            ))}
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); filter({ q: search }) }}>
              <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar material" className="w-56" aria-label="Buscar material" />
              <Button small type="submit" icon={Search}>Buscar</Button>
            </form>
            <Select value={filters.categoria} onChange={(e) => filter({ categoria: e.target.value })} className="w-44" aria-label="Categoria">
              <option value="">Todas as categorias</option>
              {data.categorias.map((c) => <option key={c} value={c}>{c}</option>)}
            </Select>
            <Select value={filters.ordem} onChange={(e) => filter({ ordem: e.target.value })} className="w-52" aria-label="Ordenar">
              {Object.entries(ORDER).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </Select>
            {(filters.q || filters.categoria || filters.situacao) && (
              <Button small onClick={() => { setSearch(''); filter({ q: '', categoria: '', situacao: '' }) }}>Limpar filtros</Button>
            )}
          </div>
        </div>
        {!rows.length ? <div className="p-5"><Empty>Nenhum material com esses filtros.</Empty></div> : (
          <Table header={<><Th>Material</Th><Th className="text-right">Estoque</Th><Th>Dura</Th><Th className="hidden text-right lg:table-cell">Consumo/dia</Th>
            <Th className="hidden xl:table-cell">Pedir até</Th><Th className="text-right">Compra sugerida</Th><Th>Situação</Th></>}>
            {rows.map((m) => {
              const [label, tone] = situation(m.situacao)
              return (
                <ClickRow key={String(m.id_material)} onOpen={() => setOpen(num(m.id_material))} title="Ver previsão e movimentos" className={m.ativo ? '' : 'opacity-60'}>
                  <Td>{String(m.nome)}<span className="block text-[12px] text-muted">{String(m.categoria)} · {brl(m.custo_unitario)}/{String(m.unidade)}</span></Td>
                  <Td className="num text-right">{qty(m.estoque_atual)} <span className="text-[12px] text-muted">{String(m.unidade)}</span>
                    <span className="block text-[12px] text-muted">{brl(m.valor_estoque)}</span></Td>
                  <Td><CoverageBar days={m.dias_cobertura === null || m.dias_cobertura === undefined ? null : num(m.dias_cobertura)} lead={num(m.prazo_reposicao_dias)} target={num(m.cobertura_alvo_dias)} /></Td>
                  <Td className="num hidden text-right lg:table-cell">{m.demanda_diaria !== undefined ? qty(m.demanda_diaria) : '—'}
                    {m.tendencia_pct !== undefined && <span className="block"><Trend pct={num(m.tendencia_pct)} /></span>}</Td>
                  <Td className="num hidden xl:table-cell">{m.pedir_ate ? formatDate(m.pedir_ate) : '—'}
                    {m.prazo_reposicao_dias ? <span className="block text-[12px] text-muted">chega em {num(m.prazo_reposicao_dias)} dia(s)</span> : null}</Td>
                  <Td className="num text-right">{num(m.compra_sugerida) > 0 ? <>{qty(m.compra_sugerida, 0)} {String(m.unidade)}
                    <span className="block text-[12px] text-muted">{brl(m.custo_compra_sugerida)}</span></> : <span className="text-faint">—</span>}</Td>
                  <Td><Badge tone={tone}>{label}</Badge></Td>
                </ClickRow>
              )
            })}
          </Table>
        )}
        <Pager info={data.lista} label="materiais" onPage={(p) => go({ pagina: String(p) })} onPerPage={(n) => go({ por_pagina: String(n), pagina: '' })} />
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Consumo por profissional" meta={monthLabel(month)}>
          <Bars rows={data.por_profissional.map((r) => ({ label: String(r.nome), value: num(r.custo), note: `${num(r.atendimentos)} atendimento(s)` }))} empty="Sem consumo registrado por profissional no mês." />
        </Panel>
        <Panel title="Consumo por setor" meta={monthLabel(month)}>
          <Bars tone="bg-amber-400" rows={data.por_setor.map((r) => ({ label: String(r.setor), value: num(r.custo) }))} empty="Sem consumo no mês." />
        </Panel>
      </div>

      <p className="text-[12px] text-muted">
        <strong>Como a previsão é calculada:</strong> consumo esperado por dia = 50% da média dos últimos 7 dias + 30% dos últimos 30 + 20% dos últimos 90.
        Estoque de segurança = 1,65 × variação diária × √prazo de reposição (cobre cerca de 95% dos dias), nunca abaixo do mínimo do item.
        Ponto de pedido = consumo durante o prazo de reposição + estoque de segurança. A compra sugerida cobre o prazo de reposição mais a cobertura desejada do item.
      </p>

      <MaterialDetail id={open} onClose={() => setOpen(null)} onEdit={(m) => { setOpen(null); setEdit(m) }} onChanged={reload} />
      <MaterialDialog material={edit} onClose={() => setEdit(null)} onDone={() => { setEdit(null); reload() }} />
      <UsageDialog open={usage} onClose={() => setUsage(false)} onDone={() => { setUsage(false); reload() }} />
    </div>
  )
}

// ---- detail ------------------------------------------------------------------------------

function MaterialDetail({ id, onClose, onEdit, onChanged }: { id: number | null; onClose: () => void; onEdit: (m: Row) => void; onChanged: () => void }) {
  const [page, setPage] = useState(1)
  const [view, setView] = useState<'saldo' | 'dia' | 'semana' | 'mes'>('saldo')
  const [action, setAction] = useState<'entrada' | 'inventario' | null>(null)
  const { data: m, loading, reload } = useApi<Row>(id ? `api/finance/materials/${id}` : null, { pagina: page, por_pagina: 10 })
  if (!id) return null
  const done = () => { setAction(null); reload(); onChanged() }
  const [label, tone] = m ? situation(m.situacao) : ['', 'neutral' as Tone]
  const u = String(m?.unidade ?? '')
  const moves = m?.movimentos as (PageInfo & { itens: Row[] }) | undefined
  const projection = (m?.projecao_saldo as Row[] | undefined) ?? []
  const rupture = projection.findIndex((p) => num(p.saldo) <= 0)

  return (
    <>
      <Dialog open={!!id && !action} onClose={() => { setPage(1); onClose() }} title={m ? String(m.nome) : 'Material'} width="max-w-4xl">
        {!m ? (loading ? <Loading variant="document" /> : <Empty>Material não encontrado.</Empty>) : (
          <div className="space-y-4 text-[13px]">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-center gap-2"><Badge tone={tone}>{label}</Badge><span className="text-muted">{String(m.categoria)} · {brl(m.custo_unitario)}/{u}</span></div>
              <div className="flex flex-wrap gap-2">
                <Button small icon={Pencil} onClick={() => onEdit(m)}>Editar</Button>
                <Button small icon={ClipboardCheck} onClick={() => setAction('inventario')}>Inventário</Button>
                <Button small variant="primario" icon={PackagePlus} onClick={() => setAction('entrada')} disabled={!m.ativo}>Registrar entrada</Button>
              </div>
            </div>
            {m.explicacao ? <Alert tone={tone === 'negative' ? 'erro' : 'nota'}>{String(m.explicacao)}</Alert> : null}
            <dl className="grid grid-cols-2 gap-3 rounded-lg bg-raised p-3 sm:grid-cols-4">
              <Stat label="Em estoque" value={`${qty(m.estoque_atual)} ${u}`} note={brl(m.valor_estoque)} />
              <Stat label="Dura" value={m.dias_cobertura === null || m.dias_cobertura === undefined ? '—' : `${qty(m.dias_cobertura, 0)} dia(s)`} note={m.data_ruptura ? `acaba ~${formatDate(m.data_ruptura)}` : undefined} />
              <Stat label="Ponto de pedido" value={m.ponto_pedido !== undefined ? `${qty(m.ponto_pedido, 0)} ${u}` : '—'} note={`segurança ${qty(m.estoque_seguranca, 0)} ${u}`} />
              <Stat label="Compra sugerida" value={num(m.compra_sugerida) ? `${qty(m.compra_sugerida, 0)} ${u}` : '—'} note={num(m.compra_sugerida) ? brl(m.custo_compra_sugerida) : `pedir até ${m.pedir_ate ? formatDate(m.pedir_ate) : '—'}`} />
              <Stat label="Últimos 7 dias" value={`${qty(m.consumo_7d, 0)} ${u}`} note={`${qty(m.media_7d)}/dia`} />
              <Stat label="Últimos 30 dias" value={`${qty(m.consumo_30d, 0)} ${u}`} note={`${qty(m.media_30d)}/dia`} />
              <Stat label="Últimos 90 dias" value={`${qty(m.consumo_90d, 0)} ${u}`} note={`${qty(m.media_90d)}/dia`} />
              <Stat label="Consumo esperado" value={`${qty(m.demanda_diaria)} ${u}/dia`} note={m.tendencia_pct !== undefined ? `tendência ${num(m.tendencia_pct) > 0 ? '+' : ''}${qty(m.tendencia_pct, 0)}%` : undefined} />
            </dl>

            <div>
              <div className="mb-2 flex flex-wrap gap-2">
                {([['saldo', 'Saldo previsto · 30 dias'], ['dia', 'Consumo por dia · 30 dias'], ['semana', 'Por semana · 13'], ['mes', 'Por mês · 6']] as const).map(([k, v]) => (
                  <Chip key={k} active={view === k} onClick={() => setView(k)}>{v}</Chip>
                ))}
              </div>
              {view === 'saldo' && (
                <LineChart points={projection.map((p) => ({ label: dayMonth(p.data), value: num(p.saldo) }))}
                  refs={m.ponto_pedido !== undefined ? [{ value: num(m.ponto_pedido), label: 'ponto de pedido', color: 'var(--color-warning)' },
                    { value: num(m.estoque_seguranca), label: 'estoque de segurança', color: 'var(--color-negative)' }] : []}
                  marker={rupture > 0 ? { index: rupture, label: 'acaba' } : undefined} />
              )}
              {view === 'dia' && <ColumnChart data={(m.serie_diaria as Row[]).slice(-30).map((d) => ({ label: dayMonth(d.data), value: num(d.qtd) }))} />}
              {view === 'semana' && <ColumnChart data={(m.serie_semanal as Row[]).map((w) => ({ label: dayMonth(w.semana), value: num(w.qtd), projected: !!w.parcial,
                title: `Semana de ${formatDate(w.semana)}: ${qty(w.qtd, 0)} ${u}${w.parcial ? ' (em andamento)' : ''}` }))} />}
              {view === 'mes' && (
                <Table header={<><Th>Mês</Th><Th className="text-right">Quantidade</Th><Th className="text-right">Custo</Th><Th className="text-right">Custo médio</Th></>}>
                  {(m.serie_mensal as Row[]).map((r) => (
                    <tr key={String(r.mes)} className="border-t border-line"><Td className="capitalize">{monthLabel(String(r.mes))}</Td>
                      <Td className="num text-right">{qty(r.qtd, 0)} {u}</Td><Td className="num text-right">{brl(r.custo)}</Td><Td className="num text-right">{brl(r.custo_medio)}</Td></tr>
                  ))}
                </Table>
              )}
            </div>

            <div>
              <p className="mb-2 font-medium text-ink">Movimentos do estoque</p>
              {!moves?.itens.length ? <Empty>Nenhum movimento registrado.</Empty> : (
                <div className="overflow-hidden rounded-lg border border-line">
                  <Table header={<><Th>Data</Th><Th>Tipo</Th><Th className="text-right">Qtd.</Th><Th className="text-right">Saldo</Th><Th>Detalhe</Th></>}>
                    {moves.itens.map((v) => (
                      <tr key={String(v.id_movimento)} className="border-t border-line">
                        <Td className="num whitespace-nowrap">{formatDate(v.registrado_em)}</Td>
                        <Td><Badge tone={v.tipo === 'entrada' ? 'positive' : v.tipo === 'saida' ? 'neutral' : 'warning'}>{v.tipo === 'entrada' ? 'Entrada' : v.tipo === 'saida' ? 'Consumo' : 'Ajuste'}</Badge></Td>
                        <Td className={`num text-right ${num(v.quantidade) < 0 ? 'text-negative' : 'text-positive'}`}>{num(v.quantidade) > 0 ? '+' : ''}{qty(v.quantidade)}</Td>
                        <Td className="num text-right">{qty(v.saldo_apos)}</Td>
                        <Td className="text-[12px] text-muted">{[v.fornecedor, v.documento ? `NF ${v.documento}` : '', v.setor, v.motivo, v.usuario].filter(Boolean).join(' · ')}</Td>
                      </tr>
                    ))}
                  </Table>
                  <Pager info={moves} label="movimentos" onPage={setPage} />
                </div>
              )}
            </div>
          </div>
        )}
      </Dialog>
      {m && <EntryDialog open={action === 'entrada'} material={m} onClose={() => setAction(null)} onDone={done} />}
      {m && <InventoryDialog open={action === 'inventario'} material={m} onClose={() => setAction(null)} onDone={done} />}
    </>
  )
}

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div><dt className="text-[12px] text-muted">{label}</dt><dd className="num font-semibold text-ink">{value}</dd>{note && <dd className="text-[12px] text-muted">{note}</dd>}</div>
  )
}

function EntryDialog({ open, material, onClose, onDone }: { open: boolean; material: Row; onClose: () => void; onDone: () => void }) {
  const { errors, saving, run } = useSave(onDone)
  const [f, setF] = useState({ quantidade: '', custo_unitario: '', fornecedor: '', documento: '', gerar_conta: true, vencimento: '' })
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  const suggested = num(material.compra_sugerida)
  const total = num(f.quantidade.replace(',', '.')) * num((f.custo_unitario || String(material.custo_unitario)).replace(',', '.'))
  return (
    <Dialog open={open} onClose={onClose} title={`Entrada · ${String(material.nome)}`} width="max-w-lg">
      <form className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); run(`api/finance/materials/${material.id_material}/entry`, f) }}>
        <Field label={`Quantidade (${String(material.unidade)})`} name="quantidade" required error={errors.quantidade}
          help={suggested ? `Sugerido: ${qty(suggested, 0)}` : undefined}>
          <Input inputMode="decimal" value={f.quantidade} onChange={set('quantidade')} autoFocus /></Field>
        <Field label="Custo unitário (R$)" name="custo_unitario" error={errors.custo_unitario} help={`Vazio = ${brl(material.custo_unitario)}. Atualiza o custo médio.`}>
          <Input inputMode="decimal" value={f.custo_unitario} onChange={set('custo_unitario')} placeholder={String(material.custo_unitario)} /></Field>
        <Field label="Fornecedor" name="fornecedor" error={errors.fornecedor}><Input value={f.fornecedor} onChange={set('fornecedor')} maxLength={120} /></Field>
        <Field label="Nota fiscal / pedido" name="documento" error={errors.documento}><Input value={f.documento} onChange={set('documento')} maxLength={60} /></Field>
        <label className="flex items-center gap-2 text-[13px] sm:col-span-2">
          <input type="checkbox" checked={f.gerar_conta} onChange={(e) => setF({ ...f, gerar_conta: e.target.checked })} />Gerar conta a pagar ao fornecedor
        </label>
        {f.gerar_conta && (
          <Field label="Vencimento" name="vencimento" error={errors.vencimento} help="Vazio = 30 dias"><Input type="date" value={f.vencimento} onChange={set('vencimento')} /></Field>
        )}
        <p className="self-end pb-2 text-[13px] text-muted">Total da compra: <strong className="num text-ink">{brl(total)}</strong></p>
        <div className="flex justify-end gap-2 sm:col-span-2"><Button type="button" onClick={onClose}>Voltar</Button><Button type="submit" variant="primario" loading={saving} icon={PackagePlus}>Registrar entrada</Button></div>
      </form>
    </Dialog>
  )
}

function InventoryDialog({ open, material, onClose, onDone }: { open: boolean; material: Row; onClose: () => void; onDone: () => void }) {
  const { errors, saving, run } = useSave(onDone)
  const [counted, setCounted] = useState('')
  const [reason, setReason] = useState('')
  const diff = counted === '' ? null : num(counted.replace(',', '.')) - num(material.estoque_atual)
  return (
    <Dialog open={open} onClose={onClose} title={`Inventário · ${String(material.nome)}`}>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); run(`api/finance/materials/${material.id_material}/inventory`, { quantidade_contada: counted, motivo: reason }) }}>
        <p className="text-[13px] text-muted">Saldo no sistema: <strong className="num text-ink">{qty(material.estoque_atual)} {String(material.unidade)}</strong>. Informe o que foi contado na prateleira.</p>
        <Field label="Quantidade contada" name="quantidade_contada" required error={errors.quantidade_contada}>
          <Input inputMode="decimal" value={counted} onChange={(e) => setCounted(e.target.value)} autoFocus /></Field>
        {diff !== null && diff !== 0 && <p className={`text-[13px] ${diff < 0 ? 'text-negative' : 'text-positive'}`}>Diferença: {diff > 0 ? '+' : ''}{qty(diff)} {String(material.unidade)} ({brl(diff * num(material.custo_unitario))})</p>}
        <Field label="Motivo" name="motivo" required error={errors.motivo} help="Fica na auditoria: perda, validade vencida, erro de contagem…">
          <Input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={255} /></Field>
        <div className="flex justify-end gap-2"><Button type="button" onClick={onClose}>Voltar</Button><Button type="submit" variant="primario" loading={saving}>Ajustar saldo</Button></div>
      </form>
    </Dialog>
  )
}

function MaterialDialog({ material, onClose, onDone }: { material: Row | 'novo' | null; onClose: () => void; onDone: () => void }) {
  const { errors, saving, run } = useSave(onDone)
  const [f, setF] = useState<Record<string, string | boolean>>({})
  const [key, setKey] = useState<unknown>(null)
  if (material !== key) {
    setKey(material)
    const m = material && material !== 'novo' ? material : null
    setF({ nome: String(m?.nome ?? ''), categoria: String(m?.categoria ?? 'Consumo'), unidade: String(m?.unidade ?? 'un'), custo_unitario: String(m?.custo_unitario ?? ''),
      estoque_minimo: String(m?.estoque_minimo ?? '0'), prazo_reposicao_dias: String(m?.prazo_reposicao_dias ?? '7'), cobertura_alvo_dias: String(m?.cobertura_alvo_dias ?? '30'),
      ativo: m ? !!m.ativo : true })
  }
  if (!material) return null
  const isNew = material === 'novo'
  const set = (k: string) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  return (
    <Dialog open onClose={onClose} title={isNew ? 'Novo material' : String(material.nome)} width="max-w-lg">
      <form className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); run(isNew ? 'api/finance/materials' : `api/finance/materials/${material.id_material}`, f) }}>
        <Field label="Nome" name="nome" required error={errors.nome} className="sm:col-span-2"><Input value={String(f.nome)} onChange={set('nome')} /></Field>
        <Field label="Categoria" name="categoria" error={errors.categoria}><Input value={String(f.categoria)} onChange={set('categoria')} list="mat-cat" />
          <datalist id="mat-cat">{['Consumo', 'Curativo', 'Medicamento', 'EPI', 'Exame', 'Cirúrgico'].map((c) => <option key={c} value={c} />)}</datalist></Field>
        <Field label="Unidade" name="unidade" error={errors.unidade}><Input value={String(f.unidade)} onChange={set('unidade')} /></Field>
        <Field label="Custo unitário (R$)" name="custo_unitario" required error={errors.custo_unitario} help="As entradas recalculam o custo médio"><Input inputMode="decimal" value={String(f.custo_unitario)} onChange={set('custo_unitario')} /></Field>
        <Field label="Estoque mínimo" name="estoque_minimo" error={errors.estoque_minimo} help="Piso do estoque de segurança"><Input inputMode="decimal" value={String(f.estoque_minimo)} onChange={set('estoque_minimo')} /></Field>
        <Field label="Prazo de reposição (dias)" name="prazo_reposicao_dias" error={errors.prazo_reposicao_dias} help="Do pedido até a chegada"><Input inputMode="numeric" value={String(f.prazo_reposicao_dias)} onChange={set('prazo_reposicao_dias')} /></Field>
        <Field label="Cobertura desejada (dias)" name="cobertura_alvo_dias" error={errors.cobertura_alvo_dias} help="Quanto cada compra deve durar"><Input inputMode="numeric" value={String(f.cobertura_alvo_dias)} onChange={set('cobertura_alvo_dias')} /></Field>
        <label className="flex items-center gap-2 text-[13px] sm:col-span-2"><input type="checkbox" checked={!!f.ativo} onChange={(e) => setF({ ...f, ativo: e.target.checked })} />Ativo (entra na previsão e nas compras)</label>
        {isNew && <p className="text-[12px] text-muted sm:col-span-2">O saldo começa em zero. Depois de salvar, registre a entrada da compra ou o inventário.</p>}
        <div className="flex justify-end gap-2 sm:col-span-2"><Button type="button" onClick={onClose}>Voltar</Button><Button type="submit" variant="primario" loading={saving}>Salvar</Button></div>
      </form>
    </Dialog>
  )
}

function UsageDialog({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }) {
  const { errors, saving, run } = useSave(onDone)
  const { data: staff } = useApi<{ profissionais: Row[] }>(open ? 'api/finance/staff' : null)
  const { data: mats } = useApi<Overview>(open ? 'api/finance/materials' : null, { por_pagina: 100, ordem: 'nome' })
  const [f, setF] = useState({ id_material: '', quantidade: '1', id_profissional: '', setor: 'Ambulatório' })
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  const active = (mats?.lista.itens ?? []).filter((m) => m.ativo)
  const chosen = active.find((m) => String(m.id_material) === f.id_material)
  return (
    <Dialog open={open} onClose={onClose} title="Registrar consumo de material">
      <form className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); run('api/finance/materials/usage', f) }}>
        <Field label="Material" name="id_material" required error={errors.id_material} className="sm:col-span-2">
          <Select value={f.id_material} onChange={set('id_material')}><option value="">Escolha…</option>
            {active.map((m) => <option key={String(m.id_material)} value={String(m.id_material)}>{String(m.nome)} · saldo {qty(m.estoque_atual)} {String(m.unidade)}</option>)}</Select></Field>
        <Field label="Quantidade" name="quantidade" required error={errors.quantidade}><Input inputMode="decimal" value={f.quantidade} onChange={set('quantidade')} /></Field>
        <Field label="Setor" name="setor" error={errors.setor}><Input value={f.setor} onChange={set('setor')} /></Field>
        <Field label="Profissional (opcional)" name="id_profissional" error={errors.id_profissional} className="sm:col-span-2">
          <Select value={f.id_profissional} onChange={set('id_profissional')}><option value="">Não informado</option>
            {(staff?.profissionais ?? []).filter((p) => p.ativo).map((p) => <option key={String(p.id_profissional)} value={String(p.id_profissional)}>{String(p.nome)}</option>)}</Select></Field>
        {chosen && num(chosen.estoque_atual) < num(f.quantidade.replace(',', '.')) && (
          <p className="flex items-center gap-1.5 text-[13px] text-negative sm:col-span-2"><AlertTriangle className="size-4" />Saldo insuficiente: registre a entrada antes.</p>
        )}
        <div className="flex justify-end gap-2 sm:col-span-2"><Button type="button" onClick={onClose}>Voltar</Button><Button type="submit" variant="primario" loading={saving}>Registrar</Button></div>
      </form>
    </Dialog>
  )
}
