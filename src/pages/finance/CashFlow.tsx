import { useState } from 'react'
import { AlertTriangle, ArrowDownCircle, ArrowUpCircle, Download, Info, TrendingDown, Wallet } from 'lucide-react'
import { Alert, Badge, Button, Empty, Input, Loading, Panel, Table, Td, Th } from '../../components/ui'
import { LineChart } from '../../components/charts'
import { downloadCsv } from '../../lib/csv'
import { formatDate } from '../../lib/format'
import { useApi } from '../../lib/useApi'
import { brl, dayMonth, num, qty, useUrlState, type Row } from './shared'

interface Forecast {
  hoje: string
  saldo_inicial: number
  saldo_informado: boolean
  taxas_inadimplencia: { paciente: number; convenio: number }
  receber_vencido: Row
  horizontes: Row[]
  componentes: Row[]
  semanas: Row[]
  diario: Row[]
  premissas: string[]
  alertas: string[]
}

/** Cash forecast for 30, 60 and 90 days, from what is registered plus the estimates of each area. */
export default function CashFlow() {
  const { params, go } = useUrlState()
  const opening = params.get('saldo') ?? ''
  const [typed, setTyped] = useState(opening)
  const { data, loading, error } = useApi<Forecast>('api/finance/cashflow', { saldo_inicial: opening })

  if (loading && !data) return <Loading variant="page" />
  if (error || !data) return <Empty>{error?.message ?? 'Sem dados.'}</Empty>
  const label = data.saldo_informado ? 'Saldo previsto' : 'Variação prevista'
  const points = data.diario.map((d) => ({ label: dayMonth(d.dia), value: num(d.saldo) }))

  function exportCsv() {
    downloadCsv(`previsao-caixa-${data!.hoje}`, ['Semana (início)', 'Semana (fim)', 'Entradas', 'Saídas', label],
      data!.semanas.map((w) => [formatDate(w.inicio), formatDate(w.fim), num(w.entradas), num(w.saidas), num(w.saldo)]))
  }

  return (
    <div className="space-y-4">
      {data.alertas.map((a, i) => (
        <Alert key={i} tone={i === 0 && a.startsWith('O caixa') ? 'erro' : undefined}>
          <span className="flex items-start gap-2"><AlertTriangle className="mt-0.5 size-4 shrink-0" />{a}</span>
        </Alert>
      ))}

      <Panel title="Saldo de partida" meta="Opcional: o saldo atual em conta deixa a previsão em valores reais">
        <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); go({ saldo: typed.trim() }) }}>
          <label className="text-[13px] text-muted">Saldo em conta hoje (R$)
            <Input inputMode="decimal" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Ex.: 25.000,00" className="mt-1 w-48" />
          </label>
          <Button small type="submit" icon={Wallet}>Aplicar</Button>
          {opening && <Button small onClick={() => { setTyped(''); go({ saldo: '' }) }}>Remover saldo</Button>}
          <span className="text-[12px] text-muted">{data.saldo_informado ? `Partindo de ${brl(data.saldo_inicial)}.` : 'Sem saldo informado: os valores mostram a variação a partir de zero.'}</span>
        </form>
      </Panel>

      <div className="grid gap-3 md:grid-cols-3">
        {data.horizontes.map((h) => {
          const negative = num(h.saldo_final) < 0
          return (
            <div key={String(h.dias)} className={`rounded-xl border p-4 ${negative ? 'border-negative/40 bg-negative/5' : 'border-line bg-surface'}`}>
              <div className="flex items-center justify-between">
                <p className="text-[13px] text-muted">Próximos {String(h.dias)} dias</p>
                <Badge tone={negative ? 'negative' : 'positive'}>{negative ? 'Negativo' : 'Positivo'}</Badge>
              </div>
              <p className={`num mt-1 text-[24px] font-semibold ${negative ? 'text-negative' : ''}`}>{brl(h.saldo_final)}</p>
              <p className="text-[12px] text-muted">{label} até {formatDate(h.ate)}</p>
              <dl className="mt-3 grid grid-cols-2 gap-1 text-[13px]">
                <dt className="flex items-center gap-1 text-muted"><ArrowUpCircle className="size-3.5 text-positive" />Entradas</dt><dd className="num text-right">{brl(h.entradas)}</dd>
                <dt className="flex items-center gap-1 text-muted"><ArrowDownCircle className="size-3.5 text-negative" />Saídas</dt><dd className="num text-right">{brl(h.saidas)}</dd>
                <dt className="flex items-center gap-1 text-muted"><TrendingDown className="size-3.5" />Menor saldo</dt>
                <dd className="num text-right">{brl(h.menor_saldo)}<span className="block text-[11px] text-muted">em {formatDate(h.menor_saldo_em)}</span></dd>
              </dl>
            </div>
          )
        })}
      </div>

      <Panel title={`${label} dia a dia`} meta={`De ${formatDate(data.hoje)} a ${formatDate(data.diario[data.diario.length - 1]?.dia)}`}>
        <LineChart wide points={points} format={(v) => `${(v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 0 })} mil`}
          refs={points.some((p) => p.value < 0) ? [{ value: 0, label: 'zero', color: 'var(--color-negative)' }] : []} />
      </Panel>

      <div className="grid gap-4 xl:grid-cols-[1.2fr_1fr]">
        <Panel noPadding title="De onde vem e para onde vai" meta="Acumulado em cada horizonte">
          <Table header={<><Th>Componente</Th><Th className="text-right">30 dias</Th><Th className="text-right">60 dias</Th><Th className="text-right">90 dias</Th></>}>
            {data.componentes.map((c) => (
              <tr key={String(c.chave)} className="border-t border-line">
                <Td><span className="flex items-center gap-2">{c.entrada ? <ArrowUpCircle className="size-4 text-positive" /> : <ArrowDownCircle className="size-4 text-negative" />}{String(c.rotulo)}</span></Td>
                {(['d30', 'd60', 'd90'] as const).map((k) => (
                  <Td key={k} className={`num text-right ${!c.entrada && num(c[k]) ? 'text-negative' : ''}`}>{num(c[k]) ? `${c.entrada ? '' : '−'}${brl(c[k])}` : '—'}</Td>
                ))}
              </tr>
            ))}
          </Table>
        </Panel>
        <Panel title="Premissas da previsão" meta={`Inadimplência: pacientes ${qty(data.taxas_inadimplencia.paciente)}% · convênios ${qty(data.taxas_inadimplencia.convenio)}%`}>
          <ul className="space-y-2 text-[13px] text-muted">
            {data.premissas.map((p, i) => <li key={i} className="flex gap-2"><Info className="mt-0.5 size-3.5 shrink-0" />{p}</li>)}
          </ul>
          {num(data.receber_vencido.total) > 0 && (
            <p className="mt-3 rounded-lg bg-raised p-2 text-[12px]">
              {num(data.receber_vencido.qtd)} recebível(is) vencido(s) somam {brl(data.receber_vencido.total)}: cobrar esses valores melhora a previsão.
            </p>
          )}
        </Panel>
      </div>

      <Panel noPadding title="Semana a semana" meta="13 semanas" actions={<Button small icon={Download} onClick={exportCsv}>Exportar CSV</Button>}>
        <Table header={<><Th>Semana</Th><Th className="text-right">Entradas</Th><Th className="text-right">Saídas</Th><Th className="text-right">Resultado</Th><Th className="text-right">{label}</Th></>}>
          {data.semanas.map((w) => {
            const result = num(w.entradas) - num(w.saidas)
            return (
              <tr key={String(w.inicio)} className="border-t border-line">
                <Td className="num">{dayMonth(w.inicio)} a {dayMonth(w.fim)}</Td>
                <Td className="num text-right">{brl(w.entradas)}</Td>
                <Td className="num text-right text-negative">−{brl(w.saidas)}</Td>
                <Td className={`num text-right ${result < 0 ? 'text-negative' : 'text-positive'}`}>{brl(result)}</Td>
                <Td className={`num text-right font-medium ${num(w.saldo) < 0 ? 'text-negative' : ''}`}>{brl(w.saldo)}</Td>
              </tr>
            )
          })}
        </Table>
      </Panel>
    </div>
  )
}
