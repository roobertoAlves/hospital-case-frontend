import { useState } from 'react'
import {
  BadgeCheck, Ban, CheckCircle2, ClipboardCheck, FileText, KeyRound, PackageCheck, PackagePlus, Plus, Search, Send, ShieldCheck, ShoppingCart, Store, Trash2, Truck, Wand2, XCircle,
} from 'lucide-react'
import { Alert, Badge, Button, ButtonLink, ClickRow, Empty, Field, Input, Kpi, Loading, Panel, Select, Table, Td, TextArea, Th } from '../../components/ui'
import { Dialog, ReasonDialog, useNotice } from '../../components/notices'
import { Pager, type PageInfo } from '../../components/Pager'
import { ApiError, get, post } from '../../lib/api'
import { formatDate, formatDateTime, todayIso } from '../../lib/format'
import { useApi } from '../../lib/useApi'
import { OrderChat, OrderItems, REQUEST_STATUS, SUPPLIER_STATUS, URGENCY, orderStatus, supplierStatus } from './OrderParts'
import { Chip, brl, num, qty, useSave, useUrlState, type Row } from './shared'

type View = 'pedidos' | 'fornecedores' | 'solicitacoes'
type Listing = { lista: PageInfo & { itens: Row[] }; por_status: Record<string, number> }
type Orders = Listing & { totais: Row }
type Suppliers = Listing & { checklist: Row[] }
type Requests = Listing & { urgentes_abertas: number }

const SMALL = { pagina: 1, por_pagina: 10 }

/** Purchasing: orders to qualified suppliers (with negotiation), suppliers and their inspections, and the staff requests. */
export default function Purchasing() {
  const { params, go } = useUrlState()
  const view = (params.get('ver') as View) || 'pedidos'
  const filters = { status: params.get('status') ?? '', q: params.get('q') ?? '', urgencia: params.get('urgencia') ?? '', pagina: params.get('pagina') ?? '1', por_pagina: params.get('por_pagina') ?? '20' }
  const orders = useApi<Orders>('api/purchasing/orders', view === 'pedidos' ? { status: filters.status, pagina: filters.pagina, por_pagina: filters.por_pagina } : SMALL)
  const suppliers = useApi<Suppliers>('api/purchasing/suppliers', view === 'fornecedores' ? { status: filters.status, q: filters.q, pagina: filters.pagina, por_pagina: filters.por_pagina } : SMALL)
  const requests = useApi<Requests>('api/purchasing/requests', view === 'solicitacoes' ? { status: filters.status, urgencia: filters.urgencia, pagina: filters.pagina, por_pagina: filters.por_pagina } : SMALL)
  const [orderId, setOrderId] = useState<number | null>(null)
  const [supplierId, setSupplierId] = useState<number | null>(null)
  const [newOrder, setNewOrder] = useState<{ requests: Row[] } | null>(null)
  const [newSupplier, setNewSupplier] = useState(false)
  const [request, setRequest] = useState<Row | null>(null)
  const reloadAll = () => { orders.reload(); suppliers.reload(); requests.reload() }

  if (!orders.data || !suppliers.data || !requests.data) {
    const err = orders.error ?? suppliers.error ?? requests.error
    return err ? <Empty>{err.message}</Empty> : <Loading variant="page" />
  }
  const o = orders.data
  const s = suppliers.data
  const r = requests.data
  const pending = num(r.por_status.aberta) + num(r.por_status.aprovada)
  const setView = (v: View) => go({ ver: v === 'pedidos' ? '' : v, status: '', q: '', urgencia: '', pagina: '' })

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Pedidos em aberto" value={brl(o.totais.em_aberto)} icon={ShoppingCart} highlight
          note={`${num(o.por_status.enviado) + num(o.por_status.em_negociacao)} aguardando fornecedor · ${num(o.por_status.aceito)} a receber`} />
        <Kpi label="Recebido no mês" value={brl(o.totais.recebido_mes)} icon={PackageCheck} note="Entrou no estoque e virou conta a pagar" />
        <Kpi label="Solicitações pendentes" value={String(pending)} icon={ClipboardCheck} tone={num(r.urgentes_abertas) ? 'warning' : undefined}
          note={num(r.urgentes_abertas) ? `${num(r.urgentes_abertas)} urgente(s) ou para cirurgia` : 'Pedidos de médicos e enfermagem'} />
        <Kpi label="Fornecedores habilitados" value={String(num(s.por_status.habilitado) - num(s.por_status.vencida))} icon={BadgeCheck}
          note={`${num(s.por_status.pendente) + num(s.por_status.em_vistoria)} aguardando vistoria · taxa da plataforma ${brl(o.totais.taxas_mes)} no mês`} />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Chip active={view === 'pedidos'} onClick={() => setView('pedidos')} count={num(o.lista.total)}>Pedidos de compra</Chip>
        <Chip active={view === 'solicitacoes'} onClick={() => setView('solicitacoes')} count={pending} tone={pending ? 'warning' : undefined}>Solicitações da equipe</Chip>
        <Chip active={view === 'fornecedores'} onClick={() => setView('fornecedores')} count={num(s.lista.total)}>Fornecedores</Chip>
        <div className="ml-auto flex gap-2">
          <Button small icon={Store} onClick={() => setNewSupplier(true)}>Novo fornecedor</Button>
          <Button small variant="primario" icon={Plus} onClick={() => setNewOrder({ requests: [] })}>Novo pedido</Button>
        </div>
      </div>

      {view === 'pedidos' && <OrderList data={o} status={filters.status} go={go} onOpen={setOrderId} />}
      {view === 'fornecedores' && <SupplierList data={s} status={filters.status} q={filters.q} go={go} onOpen={setSupplierId} />}
      {view === 'solicitacoes' && <RequestList data={r} status={filters.status} urgency={filters.urgencia} go={go} onOpen={setRequest}
        onBuy={(rows) => setNewOrder({ requests: rows })} />}

      <p className="text-[12px] text-muted">
        <strong>Como funciona:</strong> só fornecedores com vistoria aprovada e válida (12 meses) recebem pedidos. O fornecedor responde pelo portal: aceita, recusa ou faz uma
        contraproposta, e as duas partes conversam no próprio pedido. A plataforma cobra do fornecedor 1% do valor dos pedidos fechados; a clínica paga só o valor dos materiais.
        No recebimento, os itens entram no estoque pelo preço do pedido (custo médio) e é criada a conta a pagar com o prazo do fornecedor.
      </p>

      <OrderDialog id={orderId} onClose={() => setOrderId(null)} onChanged={reloadAll} />
      <SupplierDialog id={supplierId} checklist={s.checklist} onClose={() => setSupplierId(null)} onChanged={reloadAll} />
      <SupplierForm open={newSupplier} onClose={() => setNewSupplier(false)} onDone={(id) => { setNewSupplier(false); reloadAll(); setSupplierId(id) }} />
      <NewOrder open={!!newOrder} requests={newOrder?.requests ?? []} onClose={() => setNewOrder(null)}
        onDone={(id) => { setNewOrder(null); reloadAll(); go({ ver: '', status: '', pagina: '' }); setOrderId(id) }} />
      <RequestDialog item={request} onClose={() => setRequest(null)} onDone={() => { setRequest(null); reloadAll() }}
        onBuy={(row) => { setRequest(null); setNewOrder({ requests: [row] }) }} />
    </div>
  )
}

type Go = (next: Record<string, string>) => void

function OrderList({ data, status, go, onOpen }: { data: Orders; status: string; go: Go; onOpen: (id: number) => void }) {
  const c = data.por_status
  const open = num(c.rascunho) + num(c.enviado) + num(c.em_negociacao) + num(c.aceito)
  const rows = data.lista.itens
  return (
    <Panel noPadding title="Pedidos de compra" meta={`Taxa da plataforma acumulada: ${brl(data.totais.taxas)} (paga pelos fornecedores)`}>
      <div className="flex flex-wrap gap-2 border-b border-line p-3">
        <Chip active={!status} onClick={() => go({ status: '', pagina: '' })}>Todos</Chip>
        <Chip active={status === 'abertos'} onClick={() => go({ status: 'abertos', pagina: '' })} count={open}>Em andamento</Chip>
        <Chip active={status === 'em_negociacao'} onClick={() => go({ status: 'em_negociacao', pagina: '' })} tone="accent" count={num(c.em_negociacao)}>Em negociação</Chip>
        <Chip active={status === 'aceito'} onClick={() => go({ status: 'aceito', pagina: '' })} tone="positive" count={num(c.aceito)}>A receber</Chip>
        <Chip active={status === 'rascunho'} onClick={() => go({ status: 'rascunho', pagina: '' })} count={num(c.rascunho)}>Rascunhos</Chip>
        <Chip active={status === 'recebido'} onClick={() => go({ status: 'recebido', pagina: '' })} count={num(c.recebido)}>Recebidos</Chip>
      </div>
      {!rows.length ? <div className="p-5"><Empty icon={ShoppingCart}>Nenhum pedido com esse filtro.</Empty></div> : (
        <Table header={<><Th>Pedido</Th><Th>Fornecedor</Th><Th className="text-right">Itens</Th><Th className="text-right">Valor</Th><Th>Situação</Th><Th className="hidden lg:table-cell">Previsão</Th></>}>
          {rows.map((p) => {
            const [label, tone] = orderStatus(p.status)
            const waiting = p.ultima_mensagem_de === 'fornecedor' && ['enviado', 'em_negociacao', 'aceito'].includes(String(p.status))
            return (
              <ClickRow key={String(p.id_pedido)} onOpen={() => onOpen(num(p.id_pedido))} title="Abrir pedido">
                <Td className="num">#{String(p.id_pedido)}<span className="block text-[12px] text-muted">{formatDate(p.criado_em)}</span></Td>
                <Td>{String(p.fornecedor)}{waiting && <span className="block text-[12px] text-brand-700">Nova mensagem do fornecedor</span>}</Td>
                <Td className="num text-right">{num(p.itens)}</Td>
                <Td className="num text-right font-medium">{brl(p.valor_total)}</Td>
                <Td><Badge tone={tone}>{label}</Badge></Td>
                <Td className="hidden text-[13px] text-muted lg:table-cell">{p.entrega_prevista ? `Entrega ${formatDate(p.entrega_prevista)}` : p.recebido_em ? `Recebido ${formatDate(p.recebido_em)}` : '—'}</Td>
              </ClickRow>
            )
          })}
        </Table>
      )}
      <Pager info={data.lista} label="pedidos" onPage={(n) => go({ pagina: String(n) })} onPerPage={(n) => go({ por_pagina: String(n), pagina: '' })} />
    </Panel>
  )
}

function SupplierList({ data, status, q, go, onOpen }: { data: Suppliers; status: string; q: string; go: Go; onOpen: (id: number) => void }) {
  const [search, setSearch] = useState(q)
  const c = data.por_status
  const rows = data.lista.itens
  return (
    <Panel noPadding title="Fornecedores" meta="Habilitação por vistoria, válida por 12 meses">
      <div className="flex flex-wrap items-end gap-2 border-b border-line p-3">
        <div className="flex flex-wrap gap-2">
          <Chip active={!status} onClick={() => go({ status: '', pagina: '' })}>Todos</Chip>
          {Object.entries(SUPPLIER_STATUS).map(([k, [label, tone]]) => (
            <Chip key={k} active={status === k} onClick={() => go({ status: k, pagina: '' })} tone={tone === 'neutral' ? undefined : tone} count={num(c[k])}>{label}</Chip>
          ))}
          {num(c.vencida) > 0 && <Chip active={status === 'vencida'} onClick={() => go({ status: 'vencida', pagina: '' })} tone="warning" count={num(c.vencida)}>Vistoria vencida</Chip>}
        </div>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); go({ q: search, pagina: '' }) }}>
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Nome, CNPJ ou categoria" className="w-56" aria-label="Buscar fornecedor" />
          <Button small type="submit" icon={Search}>Buscar</Button>
        </form>
      </div>
      {!rows.length ? <div className="p-5"><Empty icon={Store}>Nenhum fornecedor com esse filtro.</Empty></div> : (
        <Table header={<><Th>Fornecedor</Th><Th className="hidden md:table-cell">Categorias</Th><Th>Situação</Th><Th className="text-right">Vistoria</Th><Th className="hidden text-right lg:table-cell">Comprado</Th></>}>
          {rows.map((f) => {
            const [label, tone] = supplierStatus(f)
            return (
              <ClickRow key={String(f.id_fornecedor)} onOpen={() => onOpen(num(f.id_fornecedor))} title="Abrir fornecedor">
                <Td>{String(f.nome_fantasia ?? f.razao_social)}<span className="block text-[12px] text-muted">{cnpj(f.cnpj)} · {String(f.cidade ?? '')}{f.uf ? `/${String(f.uf)}` : ''}</span></Td>
                <Td className="hidden text-[13px] text-muted md:table-cell">{String(f.categorias ?? '—')}</Td>
                <Td><Badge tone={tone}>{label}</Badge>{f.id_usuario ? <span className="block text-[11px] text-muted">Usa o portal</span> : null}</Td>
                <Td className="num text-right">{f.ultima_nota === null || f.ultima_nota === undefined ? '—' : `${num(f.ultima_nota)}/100`}
                  {f.habilitado_ate ? <span className="block text-[11px] text-muted">até {formatDate(f.habilitado_ate)}</span> : null}</Td>
                <Td className="num hidden text-right lg:table-cell">{brl(f.total_comprado)}</Td>
              </ClickRow>
            )
          })}
        </Table>
      )}
      <Pager info={data.lista} label="fornecedores" onPage={(n) => go({ pagina: String(n) })} onPerPage={(n) => go({ por_pagina: String(n), pagina: '' })} />
    </Panel>
  )
}

function RequestList({ data, status, urgency, go, onOpen, onBuy }: {
  data: Requests; status: string; urgency: string; go: Go; onOpen: (r: Row) => void; onBuy: (rows: Row[]) => void
}) {
  const c = data.por_status
  const rows = data.lista.itens
  const buyable = rows.filter((x) => ['aberta', 'aprovada'].includes(String(x.status)) && x.id_material)
  return (
    <Panel noPadding title="Solicitações de materiais" meta="Feitas por médicos e enfermagem: itens em falta ou para cirurgias"
      actions={buyable.length > 0 && <Button small icon={ShoppingCart} onClick={() => onBuy(buyable)}>Comprar as {buyable.length} pendentes desta página</Button>}>
      <div className="flex flex-wrap items-center gap-2 border-b border-line p-3">
        <Chip active={!status} onClick={() => go({ status: '', pagina: '' })}>Todas</Chip>
        <Chip active={status === 'pendentes'} onClick={() => go({ status: 'pendentes', pagina: '' })} tone="warning" count={num(c.aberta) + num(c.aprovada)}>Pendentes</Chip>
        {Object.entries(REQUEST_STATUS).map(([k, [label, tone]]) => (
          <Chip key={k} active={status === k} onClick={() => go({ status: k, pagina: '' })} tone={tone === 'neutral' ? undefined : tone} count={num(c[k])}>{label}</Chip>
        ))}
        <Select value={urgency} onChange={(e) => go({ urgencia: e.target.value, pagina: '' })} className="ml-auto w-44" aria-label="Urgência">
          <option value="">Qualquer urgência</option>
          {Object.entries(URGENCY).map(([k, [label]]) => <option key={k} value={k}>{label}</option>)}
        </Select>
      </div>
      {!rows.length ? <div className="p-5"><Empty icon={ClipboardCheck}>Nenhuma solicitação com esse filtro.</Empty></div> : (
        <Table header={<><Th>Item</Th><Th className="text-right">Qtd.</Th><Th>Urgência</Th><Th className="hidden md:table-cell">Solicitante</Th><Th>Situação</Th></>}>
          {rows.map((x) => {
            const [ul, ut] = URGENCY[String(x.urgencia)] ?? ['—', 'neutral']
            const [sl, st] = REQUEST_STATUS[String(x.status)] ?? ['—', 'neutral']
            return (
              <ClickRow key={String(x.id_solicitacao)} onOpen={() => onOpen(x)} title="Analisar solicitação">
                <Td>{String(x.descricao)}<span className="block text-[12px] text-muted">{x.id_material ? `Em estoque: ${qty(x.estoque_atual)} ${String(x.unidade)}` : 'Fora do cadastro de materiais'}</span></Td>
                <Td className="num text-right">{qty(x.quantidade, 2)} {String(x.unidade)}</Td>
                <Td><Badge tone={ut}>{ul}</Badge>{x.necessario_ate ? <span className="block text-[11px] text-muted">até {formatDate(x.necessario_ate)}</span> : null}</Td>
                <Td className="hidden text-[13px] md:table-cell">{String(x.solicitante)}<span className="block text-[11px] text-muted">{formatDateTime(x.solicitado_em)}</span></Td>
                <Td><Badge tone={st}>{sl}</Badge>{x.id_pedido ? <span className="block text-[11px] text-muted">Pedido #{String(x.id_pedido)}</span> : null}</Td>
              </ClickRow>
            )
          })}
        </Table>
      )}
      <Pager info={data.lista} label="solicitações" onPage={(n) => go({ pagina: String(n) })} onPerPage={(n) => go({ por_pagina: String(n), pagina: '' })} />
    </Panel>
  )
}

export const cnpj = (v: unknown) => String(v ?? '').replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5')

// ---- order detail ----

function OrderDialog({ id, onClose, onChanged }: { id: number | null; onClose: () => void; onChanged: () => void }) {
  const { data, reload } = useApi<Row>(id ? `api/purchasing/orders/${id}` : null)
  const notify = useNotice()
  const done = () => { reload(); onChanged() }
  const { saving, run } = useSave(done)
  const [invoice, setInvoice] = useState('')
  const [cancelling, setCancelling] = useState(false)
  if (!id) return null
  const o = data && num(data.id_pedido) === id ? data : null
  const [label, tone] = orderStatus(o?.status)
  async function send(text: string) {
    try {
      await post(`api/purchasing/orders/${id}/messages`, { texto: text })
      reload()
      return true
    } catch (e) {
      notify(e instanceof ApiError ? e.message : 'Falha ao enviar.', false)
      return false
    }
  }
  return (
    <Dialog open onClose={onClose} width="max-w-3xl" title={`Pedido de compra #${id}`}>
      {!o ? <Loading /> : (
        <div className="space-y-4 text-[13px]">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-[15px] font-medium">{String(o.fornecedor)}</p>
              <p className="text-muted">{cnpj(o.cnpj)} · {String(o.fornecedor_email)}{o.fornecedor_telefone ? ` · ${String(o.fornecedor_telefone)}` : ''}</p>
            </div>
            <Badge tone={tone}>{label}</Badge>
          </div>
          <dl className="grid grid-cols-2 gap-2 rounded-lg bg-raised p-3 sm:grid-cols-4">
            <div><dt className="text-muted">Criado</dt><dd>{formatDate(o.criado_em)}{o.criado_por ? ` · ${String(o.criado_por)}` : ''}</dd></div>
            <div><dt className="text-muted">Prazo de entrega</dt><dd>{num(o.prazo_entrega_dias)} dia(s){o.entrega_prevista ? ` · ${formatDate(o.entrega_prevista)}` : ''}</dd></div>
            <div><dt className="text-muted">Pagamento</dt><dd>{num(o.prazo_pagamento_dias)} dias após o recebimento</dd></div>
            <div><dt className="text-muted">Taxa da plataforma ({qty(o.taxa_pct, 2)}%)</dt><dd>{num(o.valor_taxa) ? `${brl(o.valor_taxa)} · paga pelo fornecedor` : 'No fechamento'}</dd></div>
          </dl>
          {o.status === 'em_negociacao' && (
            <Alert>O fornecedor propôs novos preços: total de {brl(o.valor_proposto)} (era {brl(o.valor_total)}). Aceite a contraproposta ou responda na conversa.</Alert>
          )}
          {o.motivo ? <Alert tone="erro">Motivo: {String(o.motivo)}</Alert> : null}
          <div className="overflow-hidden rounded-lg border border-line"><OrderItems order={o} /></div>
          {o.observacoes ? <p className="text-muted">Observações: {String(o.observacoes)}</p> : null}
          {(o.solicitacoes as Row[])?.length > 0 && (
            <p className="text-muted">Atende às solicitações: {(o.solicitacoes as Row[]).map((x) => `${String(x.descricao)} (${String(x.solicitante)})`).join('; ')}</p>
          )}

          <div className="flex flex-wrap items-end gap-2 border-t border-line pt-3">
            {o.status === 'rascunho' && <Button variant="primario" icon={Send} loading={saving} onClick={() => run(`api/purchasing/orders/${id}/send`, {})}>Enviar ao fornecedor</Button>}
            {o.status === 'em_negociacao' && <Button variant="primario" icon={CheckCircle2} loading={saving} onClick={() => run(`api/purchasing/orders/${id}/accept-proposal`, {})}>Aceitar contraproposta</Button>}
            {o.status === 'aceito' && (
              <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); run(`api/purchasing/orders/${id}/receive`, { documento: invoice }) }}>
                <Field label="Nota fiscal (opcional)" name="documento"><Input value={invoice} onChange={(e) => setInvoice(e.target.value)} maxLength={60} className="w-40" /></Field>
                <Button type="submit" variant="primario" icon={Truck} loading={saving}>Registrar recebimento</Button>
              </form>
            )}
            <ButtonLink small icon={FileText} to={`/financeiro/imprimir/pedido/${id}`}>Pedido (PDF)</ButtonLink>
            {!['recebido', 'cancelado', 'recusado'].includes(String(o.status)) && (
              <Button small variant="perigo" icon={XCircle} className="ml-auto" onClick={() => setCancelling(true)}>Cancelar pedido</Button>
            )}
          </div>

          <div>
            <h3 className="mb-2 font-medium">Conversa com o fornecedor</h3>
            <OrderChat messages={(o.mensagens as Row[]) ?? []} me="clinica" canWrite={o.status !== 'rascunho' && o.status !== 'cancelado'} onSend={send} />
          </div>
        </div>
      )}
      <ReasonDialog open={cancelling} title={`Cancelar o pedido #${id}`} help="As solicitações ligadas voltam para a fila de compra." buttonLabel="Cancelar pedido"
        onClose={() => setCancelling(false)} onConfirm={async (reason) => { if (await run(`api/purchasing/orders/${id}/cancel`, { motivo: reason })) setCancelling(false) }} />
    </Dialog>
  )
}

// ---- new order ----

type Line = { id_material: string; quantidade: string; preco_unitario: string }

function NewOrder({ open, requests, onClose, onDone }: { open: boolean; requests: Row[]; onClose: () => void; onDone: (id: number) => void }) {
  const { data: mats } = useApi<{ materiais: Row[] }>(open ? 'api/purchasing/materials' : null)
  const { data: sup } = useApi<Suppliers>(open ? 'api/purchasing/suppliers' : null, { status: 'habilitado', por_pagina: 100 })
  const notify = useNotice()
  const [supplier, setSupplier] = useState('')
  const [lines, setLines] = useState<Line[]>([])
  const [notes, setNotes] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const [loadingSuggestion, setLoadingSuggestion] = useState(false)
  const [key, setKey] = useState<unknown>(null)
  const materials = mats?.materiais ?? []
  const cost = (id: string) => String(materials.find((m) => String(m.id_material) === id)?.custo_unitario ?? '')
  if (open && requests !== key && mats) {
    setKey(requests)
    setSupplier('')
    setNotes(requests.length ? `Atende ${requests.length} solicitação(ões) da equipe.` : '')
    setErrors({})
    const merged = new Map<string, Line>()
    requests.filter((x) => x.id_material).forEach((x) => {
      const id = String(x.id_material)
      const prev = merged.get(id)
      merged.set(id, { id_material: id, quantidade: String(num(prev?.quantidade) + num(x.quantidade)), preco_unitario: cost(id) })
    })
    setLines(merged.size ? [...merged.values()] : [{ id_material: '', quantidade: '', preco_unitario: '' }])
  }
  if (!open) {
    if (key !== null) setKey(null)
    return null
  }
  const suppliers = (sup?.lista.itens ?? []).filter((f) => f.apto)
  const total = lines.reduce((s, l) => s + num(l.quantidade.replace(',', '.')) * num(l.preco_unitario.replace(',', '.')), 0)
  const set = (i: number, patch: Partial<Line>) => setLines(lines.map((l, j) => (j === i ? { ...l, ...patch } : l)))

  async function suggestion() {
    setLoadingSuggestion(true)
    try {
      const res = (await get<{ lista: { itens: Row[] } }>('api/finance/materials', { situacao: 'comprar', ordem: 'urgencia', por_pagina: 100 })).data
      const have = new Set(lines.map((l) => l.id_material))
      const extra = res.lista.itens.filter((m) => !have.has(String(m.id_material)) && num(m.compra_sugerida) > 0)
        .map((m) => ({ id_material: String(m.id_material), quantidade: String(Math.ceil(num(m.compra_sugerida))), preco_unitario: String(m.custo_unitario) }))
      setLines([...lines.filter((l) => l.id_material), ...extra])
      notify(extra.length ? `${extra.length} item(ns) da sugestão de compra do estoque incluídos.` : 'Nenhum item novo na sugestão do estoque.')
    } finally {
      setLoadingSuggestion(false)
    }
  }

  async function save(sendNow: boolean) {
    setSaving(true)
    setErrors({})
    try {
      const r = await post<{ id: number }>('api/purchasing/orders', {
        id_fornecedor: supplier, observacoes: notes, enviar: sendNow,
        itens: lines.filter((l) => l.id_material).map((l) => ({ ...l, quantidade: l.quantidade.replace(',', '.'), preco_unitario: l.preco_unitario.replace(',', '.') })),
        solicitacoes: requests.map((x) => x.id_solicitacao),
      })
      notify(r.message ?? 'Pedido criado.')
      onDone(r.data.id)
    } catch (e) {
      if (e instanceof ApiError) {
        if (e.details) setErrors(e.details)
        notify(e.message, false)
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open onClose={onClose} width="max-w-3xl" title="Novo pedido de compra">
      <div className="space-y-4 text-[13px]">
        <Field label="Fornecedor habilitado" name="id_fornecedor" required error={errors.id_fornecedor}
          help={suppliers.length ? 'Só aparecem fornecedores com vistoria aprovada e válida.' : 'Nenhum fornecedor habilitado: registre uma vistoria aprovada primeiro.'}>
          <Select value={supplier} onChange={(e) => setSupplier(e.target.value)}>
            <option value="">Escolha…</option>
            {suppliers.map((f) => <option key={String(f.id_fornecedor)} value={String(f.id_fornecedor)}>
              {String(f.nome_fantasia ?? f.razao_social)} · entrega em {num(f.prazo_entrega_dias)} d · pagamento em {num(f.prazo_pagamento_dias)} d</option>)}
          </Select>
        </Field>
        <div>
          <div className="mb-2 flex items-center justify-between">
            <h3 className="font-medium">Itens</h3>
            <Button small icon={Wand2} loading={loadingSuggestion} onClick={suggestion}>Trazer a sugestão de compra do estoque</Button>
          </div>
          {errors.itens && <p className="mb-2 text-negative">{errors.itens}</p>}
          <div className="space-y-2">
            {lines.map((l, i) => (
              <div key={i} className="grid grid-cols-[1fr_90px_110px_32px] items-center gap-2">
                <Select value={l.id_material} aria-label="Material" onChange={(e) => set(i, { id_material: e.target.value, preco_unitario: l.preco_unitario || cost(e.target.value) })}>
                  <option value="">Material…</option>
                  {materials.map((m) => <option key={String(m.id_material)} value={String(m.id_material)}>{String(m.nome)} ({qty(m.estoque_atual)} {String(m.unidade)} em estoque)</option>)}
                </Select>
                <Input inputMode="decimal" aria-label="Quantidade" placeholder="Qtd." value={l.quantidade} onChange={(e) => set(i, { quantidade: e.target.value })} />
                <Input inputMode="decimal" aria-label="Preço unitário" placeholder="Preço unit." value={l.preco_unitario} onChange={(e) => set(i, { preco_unitario: e.target.value })} />
                <button type="button" aria-label="Remover item" className="rounded-lg p-1.5 text-muted hover:bg-raised hover:text-negative"
                  onClick={() => setLines(lines.length > 1 ? lines.filter((_, j) => j !== i) : [{ id_material: '', quantidade: '', preco_unitario: '' }])}><Trash2 className="size-4" /></button>
              </div>
            ))}
          </div>
          <div className="mt-2 flex items-center justify-between">
            <Button small icon={PackagePlus} onClick={() => setLines([...lines, { id_material: '', quantidade: '', preco_unitario: '' }])}>Adicionar item</Button>
            <span className="num font-medium">Total: {brl(total)}</span>
          </div>
        </div>
        {requests.length > 0 && <p className="rounded-lg bg-raised p-2 text-muted">Ligado a {requests.length} solicitação(ões): elas passam para “Em compra” e ficam atendidas no recebimento.</p>}
        <Field label="Observações para o fornecedor" name="observacoes" error={errors.observacoes}><TextArea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={1000} /></Field>
        <p className="text-[12px] text-muted">Preço inicial = custo médio atual do material. O fornecedor pode aceitar ou fazer uma contraproposta pelo portal.</p>
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>Voltar</Button>
          <Button loading={saving} onClick={() => save(false)}>Salvar rascunho</Button>
          <Button variant="primario" icon={Send} loading={saving} onClick={() => save(true)}>Enviar ao fornecedor</Button>
        </div>
      </div>
    </Dialog>
  )
}

// ---- suppliers ----

const EMPTY_SUPPLIER = { razao_social: '', nome_fantasia: '', cnpj: '', email: '', telefone: '', cidade: '', uf: '', categorias: '', prazo_entrega_dias: '7', prazo_pagamento_dias: '30' }

function SupplierForm({ open, current, onClose, onDone }: { open: boolean; current?: Row; onClose: () => void; onDone: (id: number) => void }) {
  const notify = useNotice()
  const [f, setF] = useState(EMPTY_SUPPLIER)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const [key, setKey] = useState<unknown>(null)
  const token = open ? (current ?? 'novo') : null
  if (token !== key) {
    setKey(token)
    setErrors({})
    setF(current ? Object.fromEntries(Object.keys(EMPTY_SUPPLIER).map((k) => [k, String(current[k] ?? '')])) as typeof EMPTY_SUPPLIER : EMPTY_SUPPLIER)
  }
  if (!open) return null
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  async function save(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    setErrors({})
    try {
      const r = await post<{ id: number }>(current ? `api/purchasing/suppliers/${current.id_fornecedor}` : 'api/purchasing/suppliers', f)
      notify(r.message ?? 'Salvo.')
      onDone(r.data.id)
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.details) setErrors(err.details)
        notify(err.message, false)
      }
    } finally {
      setSaving(false)
    }
  }
  return (
    <Dialog open onClose={onClose} width="max-w-2xl" title={current ? 'Editar fornecedor' : 'Novo fornecedor'}>
      <form className="grid gap-3 sm:grid-cols-6" onSubmit={save}>
        <Field className="sm:col-span-4" label="Razão social" name="razao_social" required error={errors.razao_social}><Input value={f.razao_social} onChange={set('razao_social')} /></Field>
        <Field className="sm:col-span-2" label="CNPJ" name="cnpj" required error={errors.cnpj}><Input value={f.cnpj} onChange={set('cnpj')} placeholder="00.000.000/0000-00" /></Field>
        <Field className="sm:col-span-3" label="Nome fantasia" name="nome_fantasia" error={errors.nome_fantasia}><Input value={f.nome_fantasia} onChange={set('nome_fantasia')} /></Field>
        <Field className="sm:col-span-3" label="E-mail comercial" name="email" required error={errors.email} help="Também é o login do portal"><Input type="email" value={f.email} onChange={set('email')} /></Field>
        <Field className="sm:col-span-2" label="Telefone" name="telefone" error={errors.telefone}><Input value={f.telefone} onChange={set('telefone')} /></Field>
        <Field className="sm:col-span-3" label="Cidade" name="cidade" error={errors.cidade}><Input value={f.cidade} onChange={set('cidade')} /></Field>
        <Field className="sm:col-span-1" label="UF" name="uf" error={errors.uf}><Input value={f.uf} onChange={set('uf')} maxLength={2} /></Field>
        <Field className="sm:col-span-6" label="Categorias atendidas" name="categorias" error={errors.categorias} help="Ex.: EPI, Curativo, Medicamento"><Input value={f.categorias} onChange={set('categorias')} /></Field>
        <Field className="sm:col-span-3" label="Prazo de entrega (dias)" name="prazo_entrega_dias" error={errors.prazo_entrega_dias}><Input inputMode="numeric" value={f.prazo_entrega_dias} onChange={set('prazo_entrega_dias')} /></Field>
        <Field className="sm:col-span-3" label="Prazo de pagamento (dias)" name="prazo_pagamento_dias" error={errors.prazo_pagamento_dias}><Input inputMode="numeric" value={f.prazo_pagamento_dias} onChange={set('prazo_pagamento_dias')} /></Field>
        <div className="flex justify-end gap-2 sm:col-span-6"><Button type="button" onClick={onClose}>Voltar</Button><Button type="submit" variant="primario" loading={saving}>Salvar</Button></div>
      </form>
    </Dialog>
  )
}

function SupplierDialog({ id, checklist, onClose, onChanged }: { id: number | null; checklist: Row[]; onClose: () => void; onChanged: () => void }) {
  const { data, reload } = useApi<Row>(id ? `api/purchasing/suppliers/${id}` : null)
  const done = () => { reload(); onChanged() }
  const { errors, saving, run } = useSave(done)
  const [editing, setEditing] = useState(false)
  const [inspecting, setInspecting] = useState(false)
  const [suspending, setSuspending] = useState(false)
  const [checks, setChecks] = useState<Record<string, boolean>>({})
  const [notes, setNotes] = useState('')
  const [date, setDate] = useState(todayIso())
  if (!id) return null
  const s = data && num(data.id_fornecedor) === id ? data : null
  const [label, tone] = s ? supplierStatus(s) : ['', 'neutral' as const]
  const inspections = (s?.vistorias as Row[]) ?? []
  const passed = checklist.filter((c) => checks[String(c.chave)]).length
  const required = checklist.every((c) => !c.obrigatorio || checks[String(c.chave)])
  const score = checklist.length ? Math.round((passed * 100) / checklist.length) : 0
  const outcome = required ? ['Aprovada: habilita por 12 meses', 'positive'] : score >= 50 ? ['Com pendências: fica em vistoria', 'warning'] : ['Reprovada', 'negative']
  return (
    <Dialog open onClose={onClose} width="max-w-3xl" title={s ? String(s.nome_fantasia ?? s.razao_social) : 'Fornecedor'}>
      {!s ? <Loading /> : (
        <div className="space-y-4 text-[13px]">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="font-medium">{String(s.razao_social)}</p>
              <p className="text-muted">CNPJ {cnpj(s.cnpj)} · {String(s.email)}{s.telefone ? ` · ${String(s.telefone)}` : ''}</p>
              <p className="text-muted">{String(s.categorias ?? 'Sem categorias')} · entrega em {num(s.prazo_entrega_dias)} d · pagamento em {num(s.prazo_pagamento_dias)} d · taxa {qty(s.taxa_plataforma_pct, 2)}%</p>
            </div>
            <div className="text-right"><Badge tone={tone as never}>{label}</Badge>{s.habilitado_ate ? <p className="mt-1 text-[12px] text-muted">Vistoria válida até {formatDate(s.habilitado_ate)}</p> : null}</div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button small onClick={() => setEditing(true)}>Editar dados</Button>
            <Button small variant="primario" icon={ShieldCheck} onClick={() => { setChecks({}); setNotes(''); setDate(todayIso()); setInspecting(!inspecting) }}>Registrar vistoria</Button>
            {s.status === 'habilitado' && <Button small variant="perigo" icon={Ban} onClick={() => setSuspending(true)}>Suspender</Button>}
            {s.status === 'suspenso' && <Button small icon={BadgeCheck} loading={saving} onClick={() => run(`api/purchasing/suppliers/${id}/status`, { status: 'habilitado' })}>Habilitar novamente</Button>}
            {s.id_usuario ? <span className="inline-flex items-center gap-1 text-muted"><KeyRound className="size-3.5" />Acesso ao portal: {String(s.acesso_email)}</span>
              : <Button small icon={KeyRound} loading={saving} onClick={() => run(`api/purchasing/suppliers/${id}/access`, {})}>Criar acesso ao portal</Button>}
          </div>

          {inspecting && (
            <form className="space-y-3 rounded-lg border border-line p-3" onSubmit={(e) => { e.preventDefault(); run(`api/purchasing/suppliers/${id}/inspection`, { checklist: checks, observacoes: notes, realizada_em: date }).then((ok) => ok && setInspecting(false)) }}>
              <h3 className="font-medium">Checklist da vistoria</h3>
              <ul className="grid gap-1.5 sm:grid-cols-2">
                {checklist.map((c) => (
                  <li key={String(c.chave)}>
                    <label className="flex cursor-pointer items-start gap-2">
                      <input type="checkbox" className="mt-0.5" checked={!!checks[String(c.chave)]} onChange={(e) => setChecks({ ...checks, [String(c.chave)]: e.target.checked })} />
                      <span>{String(c.rotulo)}{c.obrigatorio ? <span className="text-negative"> *</span> : <span className="text-muted"> (recomendado)</span>}</span>
                    </label>
                  </li>
                ))}
              </ul>
              <div className="grid gap-3 sm:grid-cols-[160px_1fr]">
                <Field label="Data da vistoria" name="realizada_em" error={errors.realizada_em}><Input type="date" value={date} max={todayIso()} onChange={(e) => setDate(e.target.value)} /></Field>
                <Field label="Observações" name="observacoes" error={errors.observacoes} help={required ? undefined : 'Obrigatório quando há pendências'}><TextArea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={1000} /></Field>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span>Nota {score}/100 · <Badge tone={outcome[1] as never}>{outcome[0]}</Badge></span>
                <Button type="submit" variant="primario" loading={saving}>Salvar vistoria</Button>
              </div>
            </form>
          )}

          <div>
            <h3 className="mb-2 font-medium">Histórico de vistorias</h3>
            {!inspections.length ? <Empty>Nenhuma vistoria registrada. Sem vistoria aprovada, o fornecedor não recebe pedidos.</Empty> : (
              <ul className="space-y-2">
                {inspections.map((v) => {
                  const items = v.checklist as Record<string, boolean>
                  const missing = checklist.filter((c) => !items[String(c.chave)]).map((c) => String(c.rotulo))
                  const t = v.resultado === 'aprovada' ? 'positive' : v.resultado === 'pendencias' ? 'warning' : 'negative'
                  return (
                    <li key={String(v.id_vistoria)} className="rounded-lg bg-raised p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span>{formatDate(v.realizada_em)} · nota {num(v.nota)}/100{v.registrado_por ? ` · ${String(v.registrado_por)}` : ''}</span>
                        <Badge tone={t}>{v.resultado === 'aprovada' ? `Aprovada${v.valida_ate ? ` até ${formatDate(v.valida_ate)}` : ''}` : v.resultado === 'pendencias' ? 'Com pendências' : 'Reprovada'}</Badge>
                      </div>
                      {missing.length > 0 && <p className="mt-1 text-[12px] text-muted">Não atendido: {missing.join('; ')}</p>}
                      {v.observacoes ? <p className="mt-1 text-[12px]">{String(v.observacoes)}</p> : null}
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
          {(s.pedidos as Row[])?.length > 0 && (
            <div>
              <h3 className="mb-2 font-medium">Últimos pedidos</h3>
              <ul className="space-y-1">
                {(s.pedidos as Row[]).map((p) => {
                  const [l, t] = orderStatus(p.status)
                  return <li key={String(p.id_pedido)} className="flex justify-between gap-2"><span className="num">#{String(p.id_pedido)} · {formatDate(p.criado_em)}</span><span className="num">{brl(p.valor_total)} <Badge tone={t}>{l}</Badge></span></li>
                })}
              </ul>
            </div>
          )}
        </div>
      )}
      <SupplierForm open={editing} current={s ?? undefined} onClose={() => setEditing(false)} onDone={() => { setEditing(false); done() }} />
      <ReasonDialog open={suspending} title="Suspender fornecedor" help="Pedidos novos ficam bloqueados até a reabilitação." buttonLabel="Suspender"
        onClose={() => setSuspending(false)} onConfirm={async (reason) => { if (await run(`api/purchasing/suppliers/${id}/status`, { status: 'suspenso', motivo: reason })) setSuspending(false) }} />
    </Dialog>
  )
}

// ---- requests ----

function RequestDialog({ item, onClose, onDone, onBuy }: { item: Row | null; onClose: () => void; onDone: () => void; onBuy: (r: Row) => void }) {
  const { errors, saving, run } = useSave(onDone)
  const [answer, setAnswer] = useState('')
  const [key, setKey] = useState<unknown>(null)
  if (item !== key) {
    setKey(item)
    setAnswer('')
  }
  if (!item) return null
  const [ul, ut] = URGENCY[String(item.urgencia)] ?? ['—', 'neutral']
  const [sl, st] = REQUEST_STATUS[String(item.status)] ?? ['—', 'neutral']
  const pending = ['aberta', 'aprovada'].includes(String(item.status))
  return (
    <Dialog open onClose={onClose} title={`Solicitação · ${String(item.descricao)}`}>
      <div className="space-y-3 text-[13px]">
        <div className="flex flex-wrap gap-2"><Badge tone={ut}>{ul}</Badge><Badge tone={st}>{sl}</Badge></div>
        <dl className="grid grid-cols-2 gap-2 rounded-lg bg-raised p-3">
          <dt className="text-muted">Quantidade</dt><dd className="num text-right">{qty(item.quantidade, 2)} {String(item.unidade)}</dd>
          <dt className="text-muted">Em estoque</dt><dd className="num text-right">{item.id_material ? `${qty(item.estoque_atual)} ${String(item.unidade)}` : 'Fora do cadastro'}</dd>
          <dt className="text-muted">Necessário até</dt><dd className="text-right">{item.necessario_ate ? formatDate(item.necessario_ate) : '—'}</dd>
          <dt className="text-muted">Solicitante</dt><dd className="text-right">{String(item.solicitante)}</dd>
        </dl>
        <p><span className="text-muted">Motivo: </span>{String(item.motivo)}</p>
        {item.resposta ? <p><span className="text-muted">Resposta{item.respondido_por ? ` de ${String(item.respondido_por)}` : ''}: </span>{String(item.resposta)}</p> : null}
        {pending && (
          <>
            <Field label="Resposta ao solicitante" name="resposta" error={errors.resposta} help="Obrigatória na recusa"><TextArea rows={2} value={answer} onChange={(e) => setAnswer(e.target.value)} maxLength={500} /></Field>
            <div className="flex flex-wrap justify-between gap-2">
              <Button variant="perigo" loading={saving} onClick={() => run(`api/purchasing/requests/${item.id_solicitacao}/answer`, { decisao: 'recusada', resposta: answer })}>Recusar</Button>
              <div className="flex gap-2">
                <Button loading={saving} onClick={() => run(`api/purchasing/requests/${item.id_solicitacao}/answer`, { decisao: 'atendida', resposta: answer || 'Atendido com o estoque atual.' })}>Atender do estoque</Button>
                {item.status === 'aberta' && <Button loading={saving} onClick={() => run(`api/purchasing/requests/${item.id_solicitacao}/answer`, { decisao: 'aprovada', resposta: answer })}>Aprovar</Button>}
                {item.id_material ? <Button variant="primario" icon={ShoppingCart} onClick={() => onBuy(item)}>Comprar</Button> : null}
              </div>
            </div>
            {!item.id_material && <p className="text-[12px] text-muted">Item fora do cadastro: cadastre o material na aba Estoque para poder comprá-lo por pedido.</p>}
          </>
        )}
      </div>
    </Dialog>
  )
}
