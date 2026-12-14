import { useState } from 'react'
import { Send } from 'lucide-react'
import { Button, Table, Td, Th, TextArea } from '../../components/ui'
import { formatDateTime, type Tone } from '../../lib/format'
import { brl, num, qty, type Row } from './shared'

/** Shared by the Finance purchasing tab and the supplier portal. */
export const ORDER_STATUS: Record<string, [string, Tone]> = {
  rascunho: ['Rascunho', 'neutral'],
  enviado: ['Aguardando fornecedor', 'warning'],
  em_negociacao: ['Em negociação', 'accent'],
  aceito: ['Aceito · aguardando entrega', 'positive'],
  recebido: ['Recebido', 'positive'],
  recusado: ['Recusado', 'negative'],
  cancelado: ['Cancelado', 'neutral'],
}
export const orderStatus = (s: unknown): [string, Tone] => ORDER_STATUS[String(s)] ?? [String(s ?? '—'), 'neutral']

export const SUPPLIER_STATUS: Record<string, [string, Tone]> = {
  pendente: ['Aguardando vistoria', 'neutral'],
  em_vistoria: ['Vistoria com pendências', 'warning'],
  habilitado: ['Habilitado', 'positive'],
  suspenso: ['Suspenso', 'negative'],
  reprovado: ['Reprovado', 'negative'],
}
export const supplierStatus = (s: Row): [string, Tone] => {
  if (s.status === 'habilitado' && !s.apto) return ['Vistoria vencida', 'warning']
  return SUPPLIER_STATUS[String(s.status)] ?? [String(s.status ?? '—'), 'neutral']
}

export const URGENCY: Record<string, [string, Tone]> = {
  normal: ['Normal', 'neutral'],
  urgente: ['Urgente', 'warning'],
  cirurgia: ['Para cirurgia', 'negative'],
}
export const REQUEST_STATUS: Record<string, [string, Tone]> = {
  aberta: ['Aguardando análise', 'warning'],
  aprovada: ['Aprovada · a comprar', 'accent'],
  em_compra: ['Em compra', 'accent'],
  atendida: ['Atendida', 'positive'],
  recusada: ['Recusada', 'negative'],
}

/** Items of an order; with a counter-offer, the proposed price shows next to the current one. */
export function OrderItems({ order, editable, prices, onPrice }: {
  order: Row; editable?: boolean; prices?: Record<string, string>; onPrice?: (id: string, v: string) => void
}) {
  const items = (order.itens_lista as Row[]) ?? []
  const proposal = num(order.itens_com_proposta) > 0
  return (
    <Table header={<><Th>Material</Th><Th className="text-right">Qtd.</Th><Th className="text-right">Preço unit.</Th>
      {(proposal || editable) && <Th className="text-right">{editable ? 'Seu preço' : 'Proposto'}</Th>}<Th className="text-right">Subtotal</Th></>}>
      {items.map((i) => {
        const id = String(i.id_item)
        const changed = i.preco_proposto !== null && i.preco_proposto !== undefined
        return (
          <tr key={id} className="border-t border-line">
            <Td>{String(i.nome)}<span className="block text-[12px] text-muted">{String(i.categoria ?? '')}</span></Td>
            <Td className="num text-right">{qty(i.quantidade, 2)} {String(i.unidade)}</Td>
            <Td className={`num text-right ${changed ? 'text-muted line-through' : ''}`}>{brl(i.preco_unitario)}</Td>
            {editable ? (
              <Td className="text-right">
                <input inputMode="decimal" aria-label={`Preço de ${String(i.nome)}`} value={prices?.[id] ?? ''} placeholder={String(i.preco_unitario)}
                  onChange={(e) => onPrice?.(id, e.target.value)}
                  className="num w-24 rounded-lg border border-line bg-surface px-2 py-1 text-right text-[13px] focus:border-brand-500 focus:outline-none" />
              </Td>
            ) : proposal && <Td className="num text-right font-medium text-brand-700">{changed ? brl(i.preco_proposto) : '—'}</Td>}
            <Td className="num text-right">{brl(changed ? i.subtotal_proposto : i.subtotal)}</Td>
          </tr>
        )
      })}
      <tr className="border-t border-line bg-raised/60 font-medium">
        <Td>Total</Td><Td /><Td />{(proposal || editable) && <Td />}
        <Td className="num text-right">{brl(proposal ? order.valor_proposto : order.valor_total)}</Td>
      </tr>
    </Table>
  )
}

/** Conversation of an order. {@code me} is the side of the person reading. */
export function OrderChat({ messages, me, canWrite, onSend }: {
  messages: Row[]; me: 'clinica' | 'fornecedor'; canWrite: boolean; onSend: (text: string) => Promise<boolean>
}) {
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  return (
    <div className="space-y-3">
      <ol className="max-h-72 space-y-2 overflow-y-auto rounded-lg bg-raised p-3 text-[13px]">
        {!messages.length && <li className="text-muted">Nenhuma mensagem ainda.</li>}
        {messages.map((m) => {
          if (m.autor === 'sistema') {
            return <li key={String(m.id_mensagem)} className="text-center text-[12px] text-muted">{String(m.texto)} · {formatDateTime(m.criado_em)}</li>
          }
          const mine = m.autor === me
          return (
            <li key={String(m.id_mensagem)} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[80%] rounded-2xl px-3 py-2 ${mine ? 'bg-brand-600 text-white' : 'border border-line bg-surface'}`}>
                <p className="whitespace-pre-wrap">{String(m.texto)}</p>
                <p className={`mt-0.5 text-[11px] ${mine ? 'text-white/75' : 'text-muted'}`}>
                  {m.autor === 'clinica' ? 'Clínica' : 'Fornecedor'}{m.usuario ? ` · ${String(m.usuario)}` : ''} · {formatDateTime(m.criado_em)}
                </p>
              </div>
            </li>
          )
        })}
      </ol>
      {canWrite && (
        <form className="flex items-end gap-2" onSubmit={async (e) => {
          e.preventDefault()
          if (!text.trim()) return
          setSending(true)
          try {
            if (await onSend(text.trim())) setText('')
          } finally {
            setSending(false)
          }
        }}>
          <TextArea rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder="Escreva uma mensagem" aria-label="Mensagem" className="flex-1" maxLength={2000} />
          <Button type="submit" icon={Send} loading={sending}>Enviar</Button>
        </form>
      )}
    </div>
  )
}
