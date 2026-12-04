import type { ReactNode } from 'react'
import { ArrowLeft, Printer } from 'lucide-react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { LogoMark } from '../components/Logo'
import { Button, Empty, Loading } from '../components/ui'
import { formatDate } from '../lib/format'
import { useApi } from '../lib/useApi'
import { orderStatus } from './finance/OrderParts'
import { cnpj } from './finance/Purchasing'
import { situation } from './finance/Stock'
import { brl, monthLabel, num, qty, type Row } from './finance/shared'

/**
 * Printable finance documents (the browser saves them as PDF): suggested purchase order, payroll
 * report of a month and the pay statement of one professional. Same layout as prescriptions.
 */
export default function FinancePrint() {
  const { doc, id } = useParams()
  const [params] = useSearchParams()
  if (doc === 'compras') return <PurchaseOrder />
  if (doc === 'folha') return <PayrollReport month={params.get('competencia') ?? ''} />
  if (doc === 'holerite' && id) return <PayStatement id={id} />
  if (doc === 'pedido' && id) return <SupplierOrder id={id} />
  return <div className="p-8"><Empty>Documento não encontrado.</Empty></div>
}

export function Sheet({ title, subtitle, number, children, ready = true }: { title: string; subtitle?: string; number?: string; children: ReactNode; ready?: boolean }) {
  const navigate = useNavigate()
  return (
    <div className="min-h-screen bg-frame py-8 print:bg-white print:py-0">
      <div className="no-print mx-auto mb-4 flex max-w-[900px] items-center justify-between gap-3 px-4">
        <Button icon={ArrowLeft} onClick={() => navigate(-1)}>Voltar</Button>
        <span className="text-[12px] text-muted">Use “Salvar como PDF” na janela de impressão para gerar o arquivo.</span>
        <Button variant="primario" icon={Printer} onClick={() => window.print()} disabled={!ready}>Imprimir / PDF</Button>
      </div>
      <article className="mx-auto max-w-[900px] bg-white p-10 text-[13px] shadow-[var(--shadow-card)] print:max-w-none print:p-0 print:shadow-none">
        <header className="flex items-start justify-between border-b-2 border-ink pb-4">
          <div className="flex items-center gap-3">
            <LogoMark className="size-10" />
            <div>
              <p className="text-[18px] font-semibold">Asklep · Clínica unidade central</p>
              <p className="text-[12px] text-muted">Financeiro · documento de demonstração</p>
            </div>
          </div>
          <div className="text-right">
            <p className="font-semibold">{title}</p>
            {number && <p className="text-muted">{number}</p>}
            <p className="text-muted">Emitido em {new Date().toLocaleDateString('pt-BR')} às {new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</p>
          </div>
        </header>
        {subtitle && <p className="mt-4 text-[14px]">{subtitle}</p>}
        <div className="mt-5">{children}</div>
      </article>
    </div>
  )
}

export function PrintTable({ head, rows, foot }: { head: ReactNode[]; rows: ReactNode[][]; foot?: ReactNode[] }) {
  return (
    <table className="w-full border-collapse text-[12px]">
      <thead><tr className="border-b-2 border-ink text-left">{head.map((h, i) => <th key={i} className="px-1.5 py-1.5 font-semibold">{h}</th>)}</tr></thead>
      <tbody>{rows.map((r, i) => <tr key={i} className="border-b border-line break-inside-avoid">{r.map((c, j) => <td key={j} className="px-1.5 py-1.5 align-top">{c}</td>)}</tr>)}</tbody>
      {foot && <tfoot><tr className="border-t-2 border-ink font-semibold">{foot.map((c, i) => <td key={i} className="px-1.5 py-1.5">{c}</td>)}</tr></tfoot>}
    </table>
  )
}

export function Signatures({ left, right }: { left: string; right: string }) {
  return (
    <footer className="mt-20 grid grid-cols-2 gap-16 text-center text-[12px] break-inside-avoid">
      <div className="border-t border-ink pt-2">{left}</div>
      <div className="border-t border-ink pt-2">{right}</div>
    </footer>
  )
}

function PurchaseOrder() {
  const { data, loading, error } = useApi<{ hoje: string; lista: { itens: Row[] }; resumo: Row }>('api/finance/materials', { situacao: 'comprar', ordem: 'urgencia', por_pagina: 100 })
  if (loading && !data) return <div className="p-8"><Loading variant="document" /></div>
  if (error || !data) return <div className="p-8"><Empty>{error?.message ?? 'Sem dados.'}</Empty></div>
  const items = data.lista.itens
  const total = items.reduce((s, m) => s + num(m.custo_compra_sugerida), 0)
  return (
    <Sheet title="Pedido de compra sugerido" number={`Referência ${String(data.hoje).replaceAll('-', '')}`}
      subtitle={`Itens que estão em falta, críticos ou que passaram do ponto de pedido em ${formatDate(data.hoje)}, com a quantidade sugerida pela previsão de consumo.`}>
      {!items.length ? <p>Nenhum item precisa de compra hoje.</p> : (
        <PrintTable head={['Material', 'Situação', 'Saldo', 'Consumo/dia', 'Dura', 'Prazo', 'Quantidade', 'Custo unit.', 'Total']}
          rows={items.map((m) => [
            <>{String(m.nome)}<span className="block text-muted">{String(m.categoria)}</span></>,
            situation(m.situacao)[0],
            `${qty(m.estoque_atual)} ${String(m.unidade)}`,
            qty(m.demanda_diaria),
            m.dias_cobertura === null || m.dias_cobertura === undefined ? '—' : `${qty(m.dias_cobertura, 0)} d`,
            `${num(m.prazo_reposicao_dias)} d`,
            <strong>{qty(m.compra_sugerida, 0)} {String(m.unidade)}</strong>,
            brl(m.custo_unitario),
            brl(m.custo_compra_sugerida),
          ])}
          foot={['Total', '', '', '', '', '', `${items.length} item(ns)`, '', brl(total)]} />
      )}
      <p className="mt-4 text-[11px] text-muted">Quantidade = consumo esperado durante o prazo de reposição e a cobertura desejada do item, mais o estoque de segurança, menos o saldo atual. Valores pelo custo médio atual; o preço final depende da negociação com o fornecedor.</p>
      <Signatures left="Solicitado por (Financeiro)" right="Aprovado por" />
    </Sheet>
  )
}

function PayrollReport({ month }: { month: string }) {
  const { data, loading, error } = useApi<Row>('api/finance/payroll', { competencia: month, por_pagina: 100 })
  if (loading && !data) return <div className="p-8"><Loading variant="document" /></div>
  if (error || !data) return <div className="p-8"><Empty>{error?.message ?? 'Sem dados.'}</Empty></div>
  const list = data.lista as { itens: Row[] } | undefined
  const items = list?.itens ?? []
  const sum = (k: string) => items.reduce((s, f) => s + num(f[k]), 0)
  const r = (data.resumo ?? {}) as Row
  return (
    <Sheet title="Relatório da folha e repasses" number={`Competência ${monthLabel(String(data.competencia))}`}
      subtitle={`${items.length} profissional(is) · CLT ${num(r.clt_qtd)} · PJ ${num(r.pj_qtd)} · líquido total ${brl(data.total)}`}>
      <PrintTable head={['Profissional', 'Vínculo', 'Salário base', 'Repasse', 'Adicionais', 'Descontos', 'Líquido', 'Situação']}
        rows={items.map((f) => [
          <>{String(f.profissional)}<span className="block text-muted">{ROLE[String(f.tipo_profissional)] ?? String(f.tipo_profissional)}</span></>,
          String(f.vinculo).toUpperCase(), brl(f.salario_base), brl(f.repasse), brl(f.adicionais), brl(f.descontos), <strong>{brl(f.liquido)}</strong>,
          f.status === 'paga' ? `Pago ${formatDate(f.pago_em)}` : 'A pagar',
        ])}
        foot={['Total', '', brl(sum('salario_base')), brl(sum('repasse')), brl(sum('adicionais')), brl(sum('descontos')), brl(sum('liquido')), '']} />
      {r.encargos_estimados !== undefined && (
        <div className="mt-6 grid grid-cols-2 gap-4 break-inside-avoid sm:grid-cols-4">
          <Box label="Custo total para a clínica" value={brl(r.custo_empresa)} />
          <Box label="FGTS (8%)" value={brl(r.fgts)} />
          <Box label="Provisão de 13º e férias" value={brl(r.provisoes)} />
          <Box label="Folha sobre o faturamento" value={`${qty(r.folha_sobre_faturamento_pct)}%`} />
        </div>
      )}
      <p className="mt-4 text-[11px] text-muted">CLT: salário com desconto simplificado de 11% (INSS). PJ: repasse sobre as consultas faturadas do médico. Encargos e provisões são estimativas para planejamento; não incluem INSS patronal, que depende do regime tributário.</p>
      <Signatures left="Responsável pelo Financeiro" right="Direção" />
    </Sheet>
  )
}

function Box({ label, value }: { label: string; value: string }) {
  return <div className="rounded border border-line p-2"><p className="text-[11px] text-muted">{label}</p><p className="num font-semibold">{value}</p></div>
}

const ROLE: Record<string, string> = { medico: 'Médico', enfermeiro: 'Enfermeiro', recepcionista: 'Recepcionista', tecnico: 'Técnico', administrativo: 'Administrativo', funcionario: 'Funcionário' }

function PayStatement({ id }: { id: string }) {
  const { data, loading, error } = useApi<Row>(`api/finance/payroll/${id}`)
  if (loading && !data) return <div className="p-8"><Loading variant="document" /></div>
  if (error || !data) return <div className="p-8"><Empty>{error?.message ?? 'Item da folha não encontrado.'}</Empty></div>
  const f = data.item as Row
  const lines = (data.linhas as Row[]) ?? []
  const production = (data.producao as Row[]) ?? []
  return (
    <Sheet title={f.vinculo === 'pj' ? 'Demonstrativo de repasse' : 'Demonstrativo de pagamento'} number={`Competência ${monthLabel(String(f.competencia))}`}>
      <section className="grid grid-cols-2 gap-2 rounded border border-line p-3">
        <p><span className="text-muted">Profissional:</span> <strong>{String(f.profissional)}</strong></p>
        <p><span className="text-muted">Função:</span> {ROLE[String(f.tipo_profissional)] ?? String(f.tipo_profissional)}</p>
        <p><span className="text-muted">Vínculo:</span> {String(f.vinculo).toUpperCase()}</p>
        <p><span className="text-muted">Situação:</span> {f.status === 'paga' ? `Pago em ${formatDate(f.pago_em)}` : `A pagar até ${formatDate(data.vencimento)}`}</p>
      </section>
      <div className="mt-5">
        <PrintTable head={['Descrição', 'Referência', 'Proventos', 'Descontos']}
          rows={lines.map((l) => [String(l.descricao), String(l.referencia ?? ''), num(l.provento) ? brl(l.provento) : '', num(l.desconto) ? brl(l.desconto) : ''])}
          foot={['Totais', '', brl(lines.reduce((s, l) => s + num(l.provento), 0)), brl(lines.reduce((s, l) => s + num(l.desconto), 0))]} />
        <p className="mt-3 flex justify-end gap-6 rounded border border-ink px-3 py-2 text-[14px]">
          <span>Líquido a receber</span><strong className="num">{brl(f.liquido)}</strong>
        </p>
      </div>
      {production.length > 0 && (
        <div className="mt-6 break-inside-avoid">
          <p className="mb-2 font-semibold">Produção da competência (base do repasse)</p>
          <PrintTable head={['Data', 'Especialidade', 'Atendimentos', 'Faturado', 'Repasse']}
            rows={production.map((p) => [formatDate(p.dia), String(p.especialidade), num(p.consultas), brl(p.faturado), brl(p.repasse)])} />
        </div>
      )}
      {data.fgts !== undefined && num(data.fgts) > 0 && <p className="mt-4 text-[12px] text-muted">FGTS do mês (depositado pela clínica, não descontado): <strong>{brl(data.fgts)}</strong></p>}
      <Signatures left="Asklep · Financeiro" right={`${String(f.profissional)} · ciente`} />
    </Sheet>
  )
}

/** Purchase order sent to a supplier, with the negotiated prices. */
function SupplierOrder({ id }: { id: string }) {
  const { data, loading, error } = useApi<Row>(`api/purchasing/orders/${id}`)
  if (loading && !data) return <div className="p-8"><Loading variant="document" /></div>
  if (error || !data) return <div className="p-8"><Empty>{error?.message ?? 'Sem dados.'}</Empty></div>
  const items = (data.itens_lista as Row[]) ?? []
  return (
    <Sheet title="Pedido de compra" number={`Nº ${id} · ${orderStatus(data.status)[0]}`}
      subtitle={`Fornecedor: ${String(data.razao_social)} · CNPJ ${cnpj(data.cnpj)} · ${String(data.fornecedor_email)}`}>
      <dl className="mb-4 grid grid-cols-3 gap-2 text-[12px]">
        <div><dt className="text-muted">Emitido</dt><dd>{formatDate(data.criado_em)}{data.criado_por ? ` por ${String(data.criado_por)}` : ''}</dd></div>
        <div><dt className="text-muted">Entrega</dt><dd>{num(data.prazo_entrega_dias)} dia(s){data.entrega_prevista ? ` · previsão ${formatDate(data.entrega_prevista)}` : ' após o aceite'}</dd></div>
        <div><dt className="text-muted">Pagamento</dt><dd>{num(data.prazo_pagamento_dias)} dias após o recebimento</dd></div>
      </dl>
      <PrintTable head={['Material', 'Categoria', 'Quantidade', 'Preço unit.', 'Total']}
        rows={items.map((i) => [String(i.nome), String(i.categoria ?? ''), `${qty(i.quantidade, 2)} ${String(i.unidade)}`, brl(i.preco_unitario), brl(i.subtotal)])}
        foot={['Total', '', `${items.length} item(ns)`, '', brl(data.valor_total)]} />
      {data.observacoes ? <p className="mt-4">Observações: {String(data.observacoes)}</p> : null}
      <p className="mt-4 text-[11px] text-muted">Pedido intermediado pela plataforma Asklep. A taxa de intermediação ({qty(data.taxa_pct, 2)}%) é cobrada do fornecedor e não altera o valor a pagar pela clínica.
        Entrega com nota fiscal, lote e validade de cada item.</p>
      <Signatures left="Comprador (Financeiro)" right="Fornecedor" />
    </Sheet>
  )
}
