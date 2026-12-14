import { useState } from 'react'
import { ShieldAlert, History, Plus } from 'lucide-react'
import { Alert, Badge, Button, Field, Input, Select, TextArea, Table, Td, Th, Empty, Loading } from './ui'
import { Dialog, useNotice } from './notices'
import { ApiError, post } from '../lib/api'
import { useApi } from '../lib/useApi'
import { formatDateTime } from '../lib/format'

type Row = Record<string, unknown>

export const ENTRY_TYPES: [string, string][] = [
  ['nota', 'Nota clínica'], ['resultado_exame', 'Resultado de exame'], ['medicamento', 'Medicamento administrado/prescrito'],
  ['procedimento', 'Procedimento'], ['alergia', 'Alergia observada'], ['vacina', 'Vacina'], ['outro', 'Outro'],
]
const TYPE_LABEL = Object.fromEntries(ENTRY_TYPES)
const ROLE_LABEL: Record<string, string> = { medico: 'Médico(a)', enfermeiro: 'Enfermagem', funcionario: 'Equipe' }

export function EmergencyGate({ patientId, message, onOpened }: { patientId: string; message: string; onOpened: () => void }) {
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)
  const notify = useNotice()
  return (
    <div className="mx-auto max-w-xl">
      <Alert tone="erro"><strong>Sem vínculo de atendimento.</strong> {message}</Alert>
      <form
        className="mt-5 grid gap-4 rounded-[var(--radius-card)] border border-line bg-surface p-5"
        onSubmit={async (e) => {
          e.preventDefault()
          setSending(true); setError('')
          try {
            const r = await post(`api/patients/${patientId}/emergency-access`, { justificativa: reason })
            notify(r.message ?? 'Acesso liberado.')
            onOpened()
          } catch (err) {
            if (err instanceof ApiError) { setError(err.details?.justificativa ?? err.message); notify(err.message, false) }
          } finally { setSending(false) }
        }}
      >
        <p className="flex items-center gap-2 font-medium"><ShieldAlert className="size-5 text-negative" /> Acesso de emergência (quebra de vidro)</p>
        <p className="text-[13px] text-muted">O acesso vale por 4 horas, fica registrado com o seu nome e o administrador recebe um aviso para revisar o motivo.</p>
        <Field label="Justificativa" name="justificativa" required error={error} help="Mínimo de 20 caracteres.">
          <TextArea name="justificativa" rows={3} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} invalid={!!error} />
        </Field>
        <div className="flex justify-end"><Button type="submit" variant="perigo" loading={sending}>Abrir prontuário em emergência</Button></div>
      </form>
    </div>
  )
}

export function ClinicalEntries({ patientId, entries, canAdd, onSaved }: { patientId: string; entries: Row[]; canAdd: boolean; onSaved: () => void }) {
  const [open, setOpen] = useState(false)
  const [log, setLog] = useState<{ entity: string; id: number; title: string } | null>(null)
  return (
    <>
      <div className="mb-3 flex justify-end">
        {canAdd && <Button small icon={Plus} onClick={() => setOpen(true)}>Acrescentar registro</Button>}
      </div>
      {!entries.length ? <p className="text-muted">Nenhum registro de outros profissionais.</p> : (
        <ul className="divide-y divide-rule">
          {entries.map((e) => (
            <li key={String(e.id_registro)} className="py-3 first:pt-0">
              <p className="flex flex-wrap items-center gap-2">
                <Badge tone={e.tipo === 'alergia' ? 'negative' : e.tipo === 'medicamento' ? 'accent' : 'neutral'}>{TYPE_LABEL[String(e.tipo)] ?? String(e.tipo)}</Badge>
                <span className="grow font-medium">{String(e.titulo)}</span>
                <button type="button" className="text-[12px] text-brand-700 hover:underline" onClick={() => setLog({ entity: 'registros_clinicos', id: Number(e.id_registro), title: String(e.titulo) })}>acessos</button>
              </p>
              {e.medicamento ? <p className="text-[13px]">{String(e.medicamento)} {e.dose ? `· ${e.dose}` : ''} {e.via ? `· ${e.via}` : ''} {e.frequencia ? `· ${e.frequencia}` : ''}</p> : null}
              {e.texto ? <p className="whitespace-pre-wrap text-[13px]">{String(e.texto)}</p> : null}
              <p className="text-[12px] text-muted">{formatDateTime(e.registrado_em)} · {String(e.autor)} ({ROLE_LABEL[String(e.autor_tipo)] ?? String(e.autor_tipo)}) · origem: {String(e.origem)}</p>
            </li>
          ))}
        </ul>
      )}
      <EntryDialog open={open} patientId={patientId} onClose={() => setOpen(false)} onSaved={() => { setOpen(false); onSaved() }} />
      <AccessLogDialog patientId={patientId} target={log} onClose={() => setLog(null)} />
    </>
  )
}

function EntryDialog({ open, patientId, onClose, onSaved }: { open: boolean; patientId: string; onClose: () => void; onSaved: () => void }) {
  const empty = { tipo: 'nota', titulo: '', texto: '', medicamento: '', dose: '', via: '', frequencia: '', origem: 'avulso' }
  const [v, setV] = useState(empty)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [sending, setSending] = useState(false)
  const notify = useNotice()
  const set = (k: keyof typeof empty, value: string) => { setV((x) => ({ ...x, [k]: value })); setErrors((x) => ({ ...x, [k]: '' })) }
  return (
    <Dialog open={open} onClose={onClose} title="Acrescentar registro ao prontuário" width="max-w-lg">
      <form
        className="grid gap-4"
        onSubmit={async (e) => {
          e.preventDefault(); setSending(true)
          try {
            const r = await post(`api/patients/${patientId}/clinical-entries`, v)
            notify(r.message ?? 'Registrado.'); setV(empty); onSaved()
          } catch (err) {
            if (err instanceof ApiError) { if (err.details) setErrors(err.details); notify(err.message, false) }
          } finally { setSending(false) }
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Tipo" name="tipo" required error={errors.tipo}>
            <Select name="tipo" value={v.tipo} onChange={(e) => set('tipo', e.target.value)}>{ENTRY_TYPES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>
          </Field>
          <Field label="Origem" name="origem">
            <Select name="origem" value={v.origem} onChange={(e) => set('origem', e.target.value)}>
              {[['avulso', 'Registro avulso'], ['consulta', 'Consulta'], ['triagem', 'Triagem'], ['exame', 'Exame'], ['vacina', 'Vacina'], ['emergencia', 'Emergência']].map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </Select>
          </Field>
        </div>
        <Field label="Título" name="titulo" required error={errors.titulo}>
          <Input name="titulo" maxLength={150} value={v.titulo} onChange={(e) => set('titulo', e.target.value)} invalid={!!errors.titulo} />
        </Field>
        {v.tipo === 'medicamento' && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Medicamento" name="medicamento" required error={errors.medicamento}><Input name="medicamento" value={v.medicamento} onChange={(e) => set('medicamento', e.target.value)} invalid={!!errors.medicamento} /></Field>
            <Field label="Dose" name="dose"><Input name="dose" value={v.dose} onChange={(e) => set('dose', e.target.value)} /></Field>
            <Field label="Via" name="via"><Input name="via" value={v.via} onChange={(e) => set('via', e.target.value)} /></Field>
            <Field label="Frequência" name="frequencia"><Input name="frequencia" value={v.frequencia} onChange={(e) => set('frequencia', e.target.value)} /></Field>
          </div>
        )}
        <Field label="Descrição" name="texto" error={errors.texto}>
          <TextArea name="texto" rows={4} maxLength={5000} value={v.texto} onChange={(e) => set('texto', e.target.value)} />
        </Field>
        <p className="text-[12px] text-muted">Registros não podem ser alterados nem excluídos depois de salvos. Para corrigir, acrescente um novo.</p>
        <div className="flex justify-end gap-2"><Button type="button" onClick={onClose}>Voltar</Button><Button type="submit" variant="primario" loading={sending}>Salvar registro</Button></div>
      </form>
    </Dialog>
  )
}

export function AccessLogDialog({ patientId, target, onClose }: { patientId: string; target: { entity: string; id: number; title: string } | null; onClose: () => void }) {
  return (
    <Dialog open={!!target} onClose={onClose} title={target ? `Acessos · ${target.title}` : 'Acessos'} width="max-w-3xl">
      {target && <AccessLogTable path={`api/patients/${patientId}/access-log`} params={target.entity ? { entity: target.entity, entity_id: target.id || undefined } : undefined} />}
    </Dialog>
  )
}

export function AccessLogButton({ patientId }: { patientId: string }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button icon={History} onClick={() => setOpen(true)}>Histórico de acessos</Button>
      <AccessLogDialog patientId={patientId} target={open ? { entity: '', id: 0, title: 'todo o prontuário' } : null} onClose={() => setOpen(false)} />
    </>
  )
}

export function AccessLogTable({ path, params, showIp = true }: { path: string; params?: Record<string, string | number | undefined>; showIp?: boolean }) {
  const { data, loading, error } = useApi<{ accesses: Row[] }>(path, params)
  if (loading && !data) return <Loading variant="table" />
  if (error) return <Empty>{error.message}</Empty>
  const rows = data?.accesses ?? []
  if (!rows.length) return <Empty>Nenhum acesso registrado.</Empty>
  return (
    <Table header={<><Th>Quando</Th><Th>Quem</Th><Th>O que fez</Th>{showIp && <Th className="hidden md:table-cell">Origem</Th>}</>}>
      {rows.map((a) => (
        <tr key={String(a.id_auditoria)} className={a.emergencia ? 'bg-negative/5' : undefined}>
          <Td className="num whitespace-nowrap">{formatDateTime(a.registrado_em)}</Td>
          <Td>{String(a.usuario ?? 'Sistema')}<span className="block text-[12px] text-muted">{String(a.perfis ?? '')}</span></Td>
          <Td>{String(a.descricao)}{a.emergencia ? <Badge tone="negative">emergência</Badge> : null}{showIp && a.detalhes ? <span className="block text-[12px] text-muted">{String(a.detalhes)}</span> : null}</Td>
          {showIp && <Td className="num hidden md:table-cell">{String(a.ip ?? '—')}</Td>}
        </tr>
      ))}
    </Table>
  )
}
