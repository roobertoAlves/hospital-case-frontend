import { useState } from 'react'
import { PackageSearch, Send } from 'lucide-react'
import { Badge, Button, Empty, Field, Input, Loading, PageHeader, Panel, Select, Table, Td, TextArea, Th } from '../components/ui'
import { Pager, type PageInfo } from '../components/Pager'
import { addDays, formatDate, formatDateTime, todayIso } from '../lib/format'
import { useApi } from '../lib/useApi'
import { REQUEST_STATUS, URGENCY } from './finance/OrderParts'
import { Chip, num, qty, useSave, useUrlState, type Row } from './finance/shared'

interface Data {
  lista: PageInfo & { itens: Row[] }
  por_status: Record<string, number>
  materiais: Row[]
}

const EMPTY = { id_material: '', descricao: '', quantidade: '', unidade: 'un', urgencia: 'normal', necessario_ate: '', motivo: '' }

/** Doctors and nurses ask Finance for missing materials, or for materials needed in a scheduled surgery. */
export default function MaterialRequests() {
  const { params, go } = useUrlState()
  const status = params.get('status') ?? ''
  const { data, loading, error, reload } = useApi<Data>('api/material-requests', { status, pagina: params.get('pagina') ?? '1', por_pagina: params.get('por_pagina') ?? '20' })
  const [f, setF] = useState(EMPTY)
  const { errors, saving, run } = useSave(() => { setF(EMPTY); reload() })

  if (loading && !data) return <Loading variant="page" />
  if (error || !data) return <Empty>{error?.message ?? 'Sem dados.'}</Empty>
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  const material = data.materiais.find((m) => String(m.id_material) === f.id_material)
  const c = data.por_status
  const rows = data.lista.itens

  return (
    <>
      <PageHeader title="Solicitar materiais" subtitle="Peça ao financeiro um material que está faltando ou que será necessário em uma cirurgia. Você acompanha a resposta aqui." />
      <div className="grid gap-4 xl:grid-cols-[1fr_1.4fr]">
        <Panel title="Nova solicitação">
          <form className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); run('api/material-requests', f) }}>
            <Field className="sm:col-span-2" label="Material" name="id_material" error={errors.id_material} help="Não está na lista? Escolha “Outro” e descreva.">
              <Select value={f.id_material} onChange={(e) => setF({ ...f, id_material: e.target.value, unidade: String(data.materiais.find((m) => String(m.id_material) === e.target.value)?.unidade ?? f.unidade) })}>
                <option value="">Outro (descrever)</option>
                {data.materiais.map((m) => <option key={String(m.id_material)} value={String(m.id_material)}>{String(m.nome)} · {qty(m.estoque_atual)} {String(m.unidade)} em estoque</option>)}
              </Select>
            </Field>
            {!f.id_material && (
              <Field className="sm:col-span-2" label="Descrição do item" name="descricao" required error={errors.descricao}><Input value={f.descricao} onChange={set('descricao')} maxLength={150} /></Field>
            )}
            <Field label="Quantidade" name="quantidade" required error={errors.quantidade}><Input inputMode="decimal" value={f.quantidade} onChange={set('quantidade')} /></Field>
            <Field label="Unidade" name="unidade" error={errors.unidade}><Input value={f.unidade} onChange={set('unidade')} disabled={!!material} maxLength={20} /></Field>
            <Field label="Urgência" name="urgencia" error={errors.urgencia}>
              <Select value={f.urgencia} onChange={set('urgencia')}>{Object.entries(URGENCY).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}</Select>
            </Field>
            <Field label="Necessário até" name="necessario_ate" required={f.urgencia === 'cirurgia'} error={errors.necessario_ate} help={f.urgencia === 'cirurgia' ? 'Data da cirurgia' : undefined}>
              <Input type="date" value={f.necessario_ate} min={todayIso()} max={addDays(todayIso(), 365)} onChange={set('necessario_ate')} />
            </Field>
            <Field className="sm:col-span-2" label="Motivo" name="motivo" required error={errors.motivo}>
              <TextArea rows={3} value={f.motivo} onChange={set('motivo')} maxLength={500} placeholder="Ex.: acabou na sala de isolamento; cirurgia de quinta-feira (sem dados do paciente)" />
            </Field>
            <p className="text-[12px] text-muted sm:col-span-2">Não escreva dados de pacientes: o financeiro não tem acesso a informações clínicas.</p>
            <div className="flex justify-end sm:col-span-2"><Button type="submit" variant="primario" icon={Send} loading={saving}>Enviar ao financeiro</Button></div>
          </form>
        </Panel>

        <Panel noPadding title="Minhas solicitações">
          <div className="flex flex-wrap gap-2 border-b border-line p-3">
            <Chip active={!status} onClick={() => go({ status: '', pagina: '' })}>Todas</Chip>
            <Chip active={status === 'pendentes'} onClick={() => go({ status: 'pendentes', pagina: '' })} tone="warning" count={num(c.aberta) + num(c.aprovada)}>Pendentes</Chip>
            <Chip active={status === 'em_compra'} onClick={() => go({ status: 'em_compra', pagina: '' })} tone="accent" count={num(c.em_compra)}>Em compra</Chip>
            <Chip active={status === 'atendida'} onClick={() => go({ status: 'atendida', pagina: '' })} tone="positive" count={num(c.atendida)}>Atendidas</Chip>
            <Chip active={status === 'recusada'} onClick={() => go({ status: 'recusada', pagina: '' })} tone="negative" count={num(c.recusada)}>Recusadas</Chip>
          </div>
          {!rows.length ? <div className="p-5"><Empty icon={PackageSearch}>Nenhuma solicitação aqui.</Empty></div> : (
            <Table header={<><Th>Item</Th><Th className="text-right">Qtd.</Th><Th>Urgência</Th><Th>Situação</Th></>}>
              {rows.map((x) => {
                const [ul, ut] = URGENCY[String(x.urgencia)] ?? ['—', 'neutral']
                const [sl, st] = REQUEST_STATUS[String(x.status)] ?? ['—', 'neutral']
                return (
                  <tr key={String(x.id_solicitacao)} className="border-t border-line align-top">
                    <Td>{String(x.descricao)}<span className="block text-[12px] text-muted">{formatDateTime(x.solicitado_em)}</span>
                      {x.resposta ? <span className="mt-1 block text-[12px]">Financeiro: {String(x.resposta)}</span> : null}</Td>
                    <Td className="num text-right">{qty(x.quantidade, 2)} {String(x.unidade)}</Td>
                    <Td><Badge tone={ut}>{ul}</Badge>{x.necessario_ate ? <span className="block text-[11px] text-muted">até {formatDate(x.necessario_ate)}</span> : null}</Td>
                    <Td><Badge tone={st}>{sl}</Badge></Td>
                  </tr>
                )
              })}
            </Table>
          )}
          <Pager info={data.lista} label="solicitações" onPage={(n) => go({ pagina: String(n) })} onPerPage={(n) => go({ por_pagina: String(n), pagina: '' })} />
        </Panel>
      </div>
    </>
  )
}
