import { useState } from 'react'
import { ArrowDownRight, ArrowUpRight, Banknote, CalendarClock, Download, FileText, Landmark, Percent, Receipt, Search, Wallet } from 'lucide-react'
import { Alert, Badge, Button, ButtonLink, ClickRow, Empty, Field, Input, Kpi, Loading, Panel, Select, Table, Td, Th } from '../../components/ui'
import { Dialog } from '../../components/notices'
import { Pager, type PageInfo } from '../../components/Pager'
import { StackedColumns } from '../../components/charts'
import { get } from '../../lib/api'
import { downloadCsv } from '../../lib/csv'
import { formatDate } from '../../lib/format'
import { useApi } from '../../lib/useApi'
import { Bars, Chip, brl, currentMonth, monthLabel, num, qty, shortMonth, useSave, useUrlState, type Row } from './shared'

const ROLE: Record<string, string> = { medico: 'Médicos', enfermeiro: 'Enfermagem', recepcionista: 'Recepção', tecnico: 'Técnicos', administrativo: 'Administrativo', funcionario: 'Funcionários' }
const ORDER: Record<string, string> = { nome: 'Nome (A–Z)', liquido: 'Maior líquido', situacao: 'A pagar primeiro' }
const SERIES = [
  { key: 'clt', label: 'Salários CLT', color: '#2d5193' },
  { key: 'pj', label: 'Repasses PJ', color: '#8fb0e6' },
  { key: 'encargos', label: 'FGTS e provisões', color: '#d9a23a' },
]

interface Overview {
  competencia: string
  total: number
  abertas: number
  sem_folha: number
  resumo: Row
  por_funcao: Row[]
  serie: Row[]
  previsao: Row & { meses_base: string[] }
  lista: PageInfo & { itens: Row[] }
}

function Change({ pct }: { pct: unknown }) {
  if (pct === null || pct === undefined) return null
  const v = num(pct)
  const Icon = v >= 0 ? ArrowUpRight : ArrowDownRight
  return <span className={`inline-flex items-center ${v > 0 ? 'text-warning' : 'text-positive'}`}><Icon className="size-3.5" />{v > 0 ? '+' : ''}{qty(v)}%</span>
}

export default function Payroll({ month }: { month: string }) {
  const { params, go } = useUrlState()
  const filters = {
    q: params.get('q') ?? '', vinculo: params.get('vinculo') ?? '', status: params.get('status') ?? '',
    ordem: params.get('ordem') ?? 'nome', pagina: params.get('pagina') ?? '1', por_pagina: params.get('por_pagina') ?? '20',
  }
  const { data, loading, error, reload } = useApi<Overview>('api/finance/payroll', { competencia: month, ...filters })
  const { data: staff, reload: reloadStaff } = useApi<{ profissionais: Row[] }>('api/finance/staff')
  const { saving, run } = useSave(reload)
  const [search, setSearch] = useState(filters.q)
  const [item, setItem] = useState<Row | null>(null)
  const [person, setPerson] = useState<Row | null>(null)
  const [exporting, setExporting] = useState(false)
  const [showStaff, setShowStaff] = useState(false)
  const filter = (next: Record<string, string>) => go({ ...next, pagina: '' })
  const future = month > currentMonth()

  if (loading && !data) return <Loading variant="page" />
  if (error || !data) return <Empty>{error?.message ?? 'Sem dados.'}</Empty>
  const r = data.resumo
  const next = data.previsao
  const rows = data.lista.itens
  const generated = num(r.qtd) > 0

  async function exportCsv() {
    setExporting(true)
    try {
      const all: Row[] = []
      for (let p = 1; ; p++) {
        const res = (await get<Overview>('api/finance/payroll', { competencia: month, ...filters, pagina: p, por_pagina: 100 })).data
        all.push(...res.lista.itens)
        if (p >= res.lista.paginas) break
      }
      downloadCsv(`folha-${month}`, ['Profissional', 'Função', 'Vínculo', 'Salário base', 'Repasse', 'Adicionais', 'Descontos', 'Líquido', 'Situação', 'Pago em'],
        all.map((f) => [f.profissional as string, f.tipo_profissional as string, String(f.vinculo).toUpperCase(), num(f.salario_base), num(f.repasse),
          num(f.adicionais), num(f.descontos), num(f.liquido), f.status === 'paga' ? 'Pago' : 'A pagar', f.pago_em ? formatDate(f.pago_em) : '']))
    } finally {
      setExporting(false)
    }
  }

  const chart = [
    ...data.serie.map((s) => ({ label: shortMonth(String(s.competencia)), values: { clt: num(s.clt), pj: num(s.pj), encargos: num(s.encargos) },
      note: s.gerada ? `${num(s.qtd)} item(ns) · faturamento ${brl(s.faturamento)}` : 'Folha não gerada' })),
    { label: `${shortMonth(String(next.competencia))}*`, projected: true,
      values: { clt: num(next.bruto_clt), pj: num(next.bruto_pj), encargos: num(next.encargos_estimados) } },
  ]

  return (
    <div className="space-y-4">
      {generated && num(data.sem_folha) > 0 && (
        <Alert>
          <span className="flex flex-wrap items-center justify-between gap-3">
            <span>{num(data.sem_folha)} profissional(is) ativo(s) ainda sem item nesta competência.</span>
            <Button small icon={Receipt} loading={saving} onClick={() => run('api/finance/payroll', { competencia: month })}>Gerar itens faltantes</Button>
          </span>
        </Alert>
      )}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Custo total para a clínica" value={brl(r.custo_empresa)} icon={Landmark} highlight
          note={r.variacao_custo_pct !== undefined ? <>vs. mês anterior <Change pct={r.variacao_custo_pct} /></> : 'Bruto + FGTS + provisões'} />
        <Kpi label="Líquido a pagar" value={brl(r.a_pagar)} icon={Wallet} tone={num(r.abertas) ? 'warning' : undefined}
          note={generated ? `${num(r.qtd) - num(r.abertas)} de ${num(r.qtd)} pagos · ${brl(r.pago)} já pago` : 'Folha não gerada'} />
        <Kpi label="Encargos estimados" value={brl(r.encargos_estimados)} icon={Banknote} note={`FGTS ${brl(r.fgts)} · 13º e férias ${brl(r.provisoes)}`} />
        <Kpi label="Folha sobre o faturamento" value={r.folha_sobre_faturamento_pct === null ? '—' : `${qty(r.folha_sobre_faturamento_pct)}%`} icon={Percent}
          note={`Faturado no mês: ${brl(r.faturamento)}`} />
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
        <Panel title="Custo da folha por mês" meta="Últimos 6 meses e previsão do próximo (*)">
          <StackedColumns data={chart} series={SERIES} format={brl} />
        </Panel>
        <Panel title={`Previsão para ${monthLabel(String(next.competencia))}`} meta={`Pagamento até ${formatDate(next.vencimento)}`}>
          <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-[13px]">
            <dt className="text-muted">Salários CLT ({num(next.clt_qtd)})</dt><dd className="num text-right">{brl(next.bruto_clt)}</dd>
            <dt className="text-muted">Repasses PJ ({num(next.pj_qtd)} médico(s))</dt><dd className="num text-right">{brl(next.bruto_pj)}</dd>
            <dt className="text-muted">FGTS e provisões</dt><dd className="num text-right">{brl(next.encargos_estimados)}</dd>
            <dt className="border-t border-line pt-2 font-medium">Custo previsto</dt><dd className="num border-t border-line pt-2 text-right font-semibold">{brl(next.custo_empresa)}</dd>
            <dt className="text-muted">Líquido previsto</dt><dd className="num text-right">{brl(next.liquido)}</dd>
            <dt className="text-muted">Sobre o faturamento médio</dt><dd className="num text-right">{next.folha_sobre_faturamento_pct === null ? '—' : `${qty(next.folha_sobre_faturamento_pct)}%`}</dd>
          </dl>
          <p className="mt-3 flex gap-2 text-[12px] text-muted"><CalendarClock className="mt-0.5 size-3.5 shrink-0" />{String(next.explicacao)}</p>
        </Panel>
      </div>

      <Panel noPadding title={`Folha de ${monthLabel(month)}`}
        meta={generated ? `${num(r.qtd)} item(ns) · CLT ${num(r.clt_qtd)} · PJ ${num(r.pj_qtd)} · líquido ${brl(r.liquido)}` : undefined}
        actions={(
          <div className="flex flex-wrap gap-2">
            {generated && <ButtonLink small icon={FileText} to={`/financeiro/imprimir/folha?competencia=${month}`}>Relatório (PDF)</ButtonLink>}
            {generated && <Button small icon={Download} loading={exporting} onClick={exportCsv}>Exportar CSV</Button>}
            {!generated && <Button small variant="primario" icon={Receipt} loading={saving} disabled={future}
              onClick={() => run('api/finance/payroll', { competencia: month })}>Gerar folha</Button>}
          </div>
        )}>
        {!generated ? (
          <div className="p-5"><Empty icon={Receipt}>Folha não gerada. Ao gerar, o sistema fatura o mês, calcula o repasse dos médicos PJ sobre as consultas faturadas e o salário CLT com desconto de 11%.</Empty></div>
        ) : (
          <>
            <div className="flex flex-wrap items-end gap-2 border-b border-line p-3">
              <div className="flex flex-wrap gap-2">
                <Chip active={!filters.status} onClick={() => filter({ status: '' })} count={num(r.qtd)}>Todos</Chip>
                <Chip active={filters.status === 'aberta'} onClick={() => filter({ status: 'aberta' })} tone="warning" count={num(r.abertas)}>A pagar</Chip>
                <Chip active={filters.status === 'paga'} onClick={() => filter({ status: 'paga' })} tone="positive" count={num(r.qtd) - num(r.abertas)}>Pagos</Chip>
              </div>
              <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); filter({ q: search }) }}>
                <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar profissional" className="w-52" aria-label="Buscar profissional" />
                <Button small type="submit" icon={Search}>Buscar</Button>
              </form>
              <Select value={filters.vinculo} onChange={(e) => filter({ vinculo: e.target.value })} className="w-36" aria-label="Vínculo">
                <option value="">CLT e PJ</option><option value="clt">Só CLT</option><option value="pj">Só PJ</option>
              </Select>
              <Select value={filters.ordem} onChange={(e) => filter({ ordem: e.target.value })} className="w-44" aria-label="Ordenar">
                {Object.entries(ORDER).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </Select>
              {(filters.q || filters.vinculo || filters.status) && <Button small onClick={() => { setSearch(''); filter({ q: '', vinculo: '', status: '' }) }}>Limpar filtros</Button>}
            </div>
            {!rows.length ? <div className="p-5"><Empty>Ninguém com esses filtros.</Empty></div> : (
              <Table header={<><Th>Profissional</Th><Th>Vínculo</Th><Th className="text-right">Salário</Th><Th className="text-right">Repasse</Th>
                <Th className="hidden text-right lg:table-cell">+ / −</Th><Th className="text-right">Líquido</Th><Th>Situação</Th></>}>
                {rows.map((f) => (
                  <ClickRow key={String(f.id_folha)} onOpen={() => setItem(f)} title="Ver, ajustar ou pagar">
                    <Td>{String(f.profissional)}<span className="block text-[12px] capitalize text-muted">{String(f.tipo_profissional)}</span></Td>
                    <Td><Badge tone={f.vinculo === 'pj' ? 'accent' : 'neutral'}>{String(f.vinculo).toUpperCase()}</Badge></Td>
                    <Td className="num text-right">{num(f.salario_base) ? brl(f.salario_base) : '—'}</Td>
                    <Td className="num text-right">{num(f.repasse) ? brl(f.repasse) : '—'}</Td>
                    <Td className="num hidden text-right text-[12px] text-muted lg:table-cell">+{brl(f.adicionais)} / −{brl(f.descontos)}</Td>
                    <Td className="num text-right font-medium">{brl(f.liquido)}</Td>
                    <Td><Badge tone={f.status === 'paga' ? 'positive' : 'warning'}>{f.status === 'paga' ? `Pago ${formatDate(f.pago_em)}` : 'A pagar'}</Badge></Td>
                  </ClickRow>
                ))}
              </Table>
            )}
            <Pager info={data.lista} label="itens" onPage={(p) => go({ pagina: String(p) })} onPerPage={(n) => go({ por_pagina: String(n), pagina: '' })} />
          </>
        )}
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Custo bruto por função" meta={monthLabel(month)}>
          <Bars rows={data.por_funcao.map((p) => ({ label: ROLE[String(p.funcao)] ?? String(p.funcao), value: num(p.bruto), note: `${num(p.qtd)} pessoa(s)` }))}
            empty="Folha não gerada nesta competência." />
        </Panel>
        <Panel title="Composição do mês" meta="Do bruto ao líquido">
          <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-[13px]">
            <dt className="text-muted">Salários</dt><dd className="num text-right">{brl(r.salarios)}</dd>
            <dt className="text-muted">Repasses por produção</dt><dd className="num text-right">{brl(r.repasses)}</dd>
            <dt className="text-muted">Adicionais</dt><dd className="num text-right">{brl(r.adicionais)}</dd>
            <dt className="border-t border-line pt-2 font-medium">Bruto</dt><dd className="num border-t border-line pt-2 text-right font-medium">{brl(r.bruto)}</dd>
            <dt className="text-muted">Descontos (INSS e outros)</dt><dd className="num text-right text-negative">−{brl(r.descontos)}</dd>
            <dt className="font-medium">Líquido</dt><dd className="num text-right font-semibold">{brl(r.liquido)}</dd>
            <dt className="text-muted">+ FGTS (8% do bruto CLT)</dt><dd className="num text-right">{brl(r.fgts)}</dd>
            <dt className="text-muted">+ Provisão de 13º e férias</dt><dd className="num text-right">{brl(r.provisoes)}</dd>
          </dl>
        </Panel>
      </div>

      <Panel noPadding title="Remuneração da equipe" meta="CLT: salário com desconto de 11% · PJ: % das consultas faturadas pelo médico"
        actions={<Button small onClick={() => setShowStaff(!showStaff)}>{showStaff ? 'Ocultar' : `Ver ${staff?.profissionais.length ?? ''} profissionais`}</Button>}>
        {showStaff && (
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
        )}
      </Panel>

      <p className="text-[12px] text-muted">
        <strong>Como o custo é calculado:</strong> custo para a clínica = bruto (salários, repasses e adicionais) + FGTS de 8% sobre o bruto CLT + provisão de 13º (1/12)
        e de férias com 1/3 (1/12 × 4/3). São estimativas para planejamento e não incluem INSS patronal, que depende do regime tributário. A previsão usa a remuneração
        cadastrada hoje e a média de faturamento de cada médico nos últimos meses fechados.
      </p>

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
    <Dialog open onClose={onClose} title={`${String(item.profissional)} · ${monthLabel(String(item.competencia))}`}>
      <div className="space-y-3 text-[13px]">
        <dl className="grid grid-cols-2 gap-2 rounded-lg bg-raised p-3">
          <dt className="text-muted">Vínculo</dt><dd className="text-right">{String(item.vinculo).toUpperCase()}</dd>
          <dt className="text-muted">Salário base</dt><dd className="num text-right">{brl(item.salario_base)}</dd>
          <dt className="text-muted">Repasse por produção</dt><dd className="num text-right">{brl(item.repasse)}</dd>
          <dt className="text-muted">Adicionais / descontos</dt><dd className="num text-right">+{brl(item.adicionais)} / −{brl(item.descontos)}</dd>
          <dt className="text-muted">Líquido</dt><dd className="num text-right font-semibold">{brl(item.liquido)}</dd>
        </dl>
        <ButtonLink small icon={FileText} to={`/financeiro/imprimir/holerite/${item.id_folha}`}>
          {item.vinculo === 'pj' ? 'Demonstrativo de repasse (PDF)' : 'Holerite (PDF)'}
        </ButtonLink>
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
