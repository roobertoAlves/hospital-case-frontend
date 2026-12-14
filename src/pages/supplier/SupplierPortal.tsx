import { useState } from 'react'
import { AlertTriangle, BadgeCheck, CheckCircle2, HandCoins, Inbox, Percent, ShoppingCart, XCircle } from 'lucide-react'
import { Alert, Badge, Button, ClickRow, Empty, Field, Input, Kpi, Loading, PageHeader, Panel, Table, Td, TextArea, Th } from '../../components/ui'
import { Dialog, ReasonDialog, useNotice } from '../../components/notices'
import { Pager, type PageInfo } from '../../components/Pager'
import { ApiError, post } from '../../lib/api'
import { formatDate } from '../../lib/format'
import { useApi } from '../../lib/useApi'
import { OrderChat, OrderItems, orderStatus, supplierStatus } from '../finance/OrderParts'
import { Chip, brl, num, qty, useSave, useUrlState, type Row } from '../finance/shared'

interface Summary { fornecedor: Row & { ultima_vistoria: Row | null }; totais: Row; por_status: Record<string, number> }
interface Orders { lista: PageInfo & { itens: Row[] }; por_status: Record<string, number>; totais: Row }

/** Supplier portal: orders received from the clinic, with accept, refuse, counter-offer and chat. */
export default function SupplierPortal() {
  const { params, go } = useUrlState()
  const status = params.get('status') ?? ''
  const summary = useApi<Summary>('api/supplier/summary')
  const orders = useApi<Orders>('api/supplier/orders', { status, pagina: params.get('pagina') ?? '1', por_pagina: params.get('por_pagina') ?? '20' })
  const [open, setOpen] = useState<number | null>(null)

  if (!summary.data || !orders.data) {
    const err = summary.error ?? orders.error
    return err ? <Empty>{err.message}</Empty> : <Loading variant="page" />
  }
  const s = summary.data.fornecedor
  const c = orders.data.por_status
  const t = orders.data.totais
  const [label] = supplierStatus(s)
  const waiting = num(c.enviado) + num(c.em_negociacao)
  const rows = orders.data.lista.itens
  const inspection = s.ultima_vistoria

  return (
    <>
      <PageHeader title={String(s.nome_fantasia ?? s.razao_social)} subtitle={`${String(s.razao_social)} · pedidos de compra da clínica`} />
      {!s.apto && (
        <div className="mb-4"><Alert tone="erro"><span className="flex gap-2"><AlertTriangle className="mt-0.5 size-4 shrink-0" />
          Seu cadastro está como “{label}”. Enquanto não houver vistoria aprovada e válida, você não recebe pedidos novos nem pode aceitar pedidos. Fale com o financeiro da clínica.</span></Alert></div>
      )}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Aguardando sua resposta" value={String(waiting)} icon={Inbox} highlight tone={waiting ? 'warning' : undefined} note="Pedidos enviados ou em negociação" />
        <Kpi label="Em aberto" value={brl(t.em_aberto)} icon={ShoppingCart} note={`${num(c.aceito)} pedido(s) aceito(s) a entregar`} />
        <Kpi label="Taxa da plataforma" value={`${qty(s.taxa_plataforma_pct, 2)}%`} icon={Percent} note={`Sobre pedidos fechados · ${brl(t.taxas_mes)} neste mês`} />
        <Kpi label="Situação do cadastro" value={label} icon={BadgeCheck} tone={s.apto ? 'positive' : 'warning'}
          note={inspection ? `Vistoria de ${formatDate(inspection.realizada_em)} · nota ${num(inspection.nota)}/100${s.habilitado_ate ? ` · válida até ${formatDate(s.habilitado_ate)}` : ''}` : 'Sem vistoria registrada'} />
      </div>

      <Panel noPadding className="mt-4" title="Pedidos recebidos" meta={`Pagamento ${num(s.prazo_pagamento_dias)} dias após a entrega · prazo de entrega padrão ${num(s.prazo_entrega_dias)} dias`}>
        <div className="flex flex-wrap gap-2 border-b border-line p-3">
          <Chip active={!status} onClick={() => go({ status: '', pagina: '' })}>Todos</Chip>
          <Chip active={status === 'enviado'} onClick={() => go({ status: 'enviado', pagina: '' })} tone="warning" count={num(c.enviado)}>Novos</Chip>
          <Chip active={status === 'em_negociacao'} onClick={() => go({ status: 'em_negociacao', pagina: '' })} tone="accent" count={num(c.em_negociacao)}>Em negociação</Chip>
          <Chip active={status === 'aceito'} onClick={() => go({ status: 'aceito', pagina: '' })} tone="positive" count={num(c.aceito)}>A entregar</Chip>
          <Chip active={status === 'recebido'} onClick={() => go({ status: 'recebido', pagina: '' })} count={num(c.recebido)}>Entregues</Chip>
        </div>
        {!rows.length ? <div className="p-5"><Empty icon={Inbox}>Nenhum pedido aqui.</Empty></div> : (
          <Table header={<><Th>Pedido</Th><Th className="text-right">Itens</Th><Th className="text-right">Valor</Th><Th>Situação</Th><Th className="hidden md:table-cell">Entrega</Th></>}>
            {rows.map((p) => {
              const [l, tn] = orderStatus(p.status)
              const news = p.ultima_mensagem_de === 'clinica' && ['enviado', 'em_negociacao', 'aceito'].includes(String(p.status))
              return (
                <ClickRow key={String(p.id_pedido)} onOpen={() => setOpen(num(p.id_pedido))} title="Abrir pedido">
                  <Td className="num">#{String(p.id_pedido)}<span className="block text-[12px] text-muted">{formatDate(p.enviado_em ?? p.criado_em)}</span>
                    {news && <span className="block text-[12px] text-brand-700">Nova mensagem da clínica</span>}</Td>
                  <Td className="num text-right">{num(p.itens)}</Td>
                  <Td className="num text-right font-medium">{brl(p.valor_total)}</Td>
                  <Td><Badge tone={l === 'Aguardando fornecedor' ? 'warning' : tn}>{p.status === 'enviado' ? 'Aguardando sua resposta' : l}</Badge></Td>
                  <Td className="hidden text-[13px] text-muted md:table-cell">{p.entrega_prevista ? formatDate(p.entrega_prevista) : `${num(p.prazo_entrega_dias)} dia(s) após aceite`}</Td>
                </ClickRow>
              )
            })}
          </Table>
        )}
        <Pager info={orders.data.lista} label="pedidos" onPage={(n) => go({ pagina: String(n) })} onPerPage={(n) => go({ por_pagina: String(n), pagina: '' })} />
      </Panel>
      <p className="mt-3 text-[12px] text-muted">
        Ao aceitar um pedido, a plataforma registra a taxa de intermediação de {qty(s.taxa_plataforma_pct, 2)}% sobre o valor fechado, cobrada do fornecedor. A clínica paga o valor dos
        materiais no prazo combinado após receber a mercadoria.
      </p>

      <PortalOrder id={open} active={!!s.apto} fee={num(s.taxa_plataforma_pct)} onClose={() => setOpen(null)} onChanged={() => { orders.reload(); summary.reload() }} />
    </>
  )
}

function PortalOrder({ id, active, fee, onClose, onChanged }: { id: number | null; active: boolean; fee: number; onClose: () => void; onChanged: () => void }) {
  const { data, reload } = useApi<Row>(id ? `api/supplier/orders/${id}` : null)
  const notify = useNotice()
  const done = () => { reload(); onChanged() }
  const { errors, saving, run } = useSave(done)
  const [proposing, setProposing] = useState(false)
  const [prices, setPrices] = useState<Record<string, string>>({})
  const [lead, setLead] = useState('')
  const [note, setNote] = useState('')
  const [refusing, setRefusing] = useState(false)
  if (!id) return null
  const o = data && num(data.id_pedido) === id ? data : null
  const [label, tone] = orderStatus(o?.status)
  const answering = o && ['enviado', 'em_negociacao'].includes(String(o.status))
  async function send(text: string) {
    try {
      await post(`api/supplier/orders/${id}/messages`, { texto: text })
      reload()
      return true
    } catch (e) {
      notify(e instanceof ApiError ? e.message : 'Falha ao enviar.', false)
      return false
    }
  }
  function propose() {
    const itens = Object.entries(prices).filter(([, v]) => v.trim()).map(([k, v]) => ({ id_item: k, preco_proposto: v.replace(',', '.') }))
    run(`api/supplier/orders/${id}/propose`, { itens, mensagem: note, prazo_entrega_dias: lead }).then((ok) => { if (ok) { setProposing(false); setPrices({}); setNote(''); setLead('') } })
  }
  return (
    <Dialog open onClose={onClose} width="max-w-3xl" title={`Pedido #${id}`}>
      {!o ? <Loading /> : (
        <div className="space-y-4 text-[13px]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-muted">Enviado em {formatDate(o.enviado_em)} · entrega em {num(o.prazo_entrega_dias)} dia(s){o.entrega_prevista ? ` (previsão ${formatDate(o.entrega_prevista)})` : ''}</span>
            <Badge tone={tone}>{o.status === 'enviado' ? 'Aguardando sua resposta' : label}</Badge>
          </div>
          {o.status === 'em_negociacao' && <Alert>Contraproposta enviada: total de {brl(o.valor_proposto)}. Aguarde a clínica ou aceite o pedido pelos preços originais.</Alert>}
          {o.motivo ? <Alert tone="erro">Motivo: {String(o.motivo)}</Alert> : null}
          <div className="overflow-hidden rounded-lg border border-line">
            <OrderItems order={o} editable={proposing} prices={prices} onPrice={(k, v) => setPrices({ ...prices, [k]: v })} />
          </div>
          {o.observacoes ? <p className="text-muted">Observações da clínica: {String(o.observacoes)}</p> : null}
          {num(o.valor_taxa) > 0 && <p className="text-muted">Taxa da plataforma ({qty(o.taxa_pct, 2)}%): {brl(o.valor_taxa)}</p>}

          {answering && active && !proposing && (
            <div className="flex flex-wrap gap-2 border-t border-line pt-3">
              <Button variant="primario" icon={CheckCircle2} loading={saving} onClick={() => run(`api/supplier/orders/${id}/accept`, {})}>
                Aceitar por {brl(o.valor_total)} (taxa {brl((num(o.valor_total) * fee) / 100)})
              </Button>
              <Button icon={HandCoins} onClick={() => { setPrices(Object.fromEntries(((o.itens_lista as Row[]) ?? []).filter((i) => i.preco_proposto != null).map((i) => [String(i.id_item), String(i.preco_proposto)]))); setProposing(true) }}>Fazer contraproposta</Button>
              <Button variant="perigo" icon={XCircle} className="ml-auto" onClick={() => setRefusing(true)}>Recusar</Button>
            </div>
          )}
          {proposing && (
            <div className="space-y-3 rounded-lg border border-line p-3">
              <p>Preencha o novo preço unitário só nos itens que mudam. A clínica decide se aceita.</p>
              {errors.itens && <p className="text-negative">{errors.itens}</p>}
              <div className="grid gap-3 sm:grid-cols-[160px_1fr]">
                <Field label="Prazo de entrega (dias)" name="prazo_entrega_dias" error={errors.prazo_entrega_dias}><Input inputMode="numeric" value={lead} placeholder={String(o.prazo_entrega_dias)} onChange={(e) => setLead(e.target.value)} /></Field>
                <Field label="Mensagem à clínica" name="mensagem" error={errors.mensagem}><TextArea rows={2} value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} placeholder="Ex.: reajuste do fabricante neste mês" /></Field>
              </div>
              <div className="flex justify-end gap-2"><Button onClick={() => setProposing(false)}>Voltar</Button><Button variant="primario" loading={saving} onClick={propose}>Enviar contraproposta</Button></div>
            </div>
          )}

          <div>
            <h3 className="mb-2 font-medium">Conversa com a clínica</h3>
            <OrderChat messages={(o.mensagens as Row[]) ?? []} me="fornecedor" canWrite={!['cancelado', 'recusado'].includes(String(o.status))} onSend={send} />
          </div>
        </div>
      )}
      <ReasonDialog open={refusing} title={`Recusar o pedido #${id}`} help="A clínica verá o motivo." buttonLabel="Recusar pedido"
        onClose={() => setRefusing(false)} onConfirm={async (reason) => { if (await run(`api/supplier/orders/${id}/refuse`, { motivo: reason })) setRefusing(false) }} />
    </Dialog>
  )
}
