import { useState } from 'react'
import { Link } from 'react-router'
import { FilePlus2, Paperclip, X } from 'lucide-react'
import { Alert, Badge, Button, Empty, Field, Input, Loading, PageHeader, Panel, Table, Tabs, Td, TextArea, Th, ClickRow } from '../components/ui'
import { Dialog, useNotice } from '../components/notices'
import { ApiError, post, readFile } from '../lib/api'
import { formatDateTime } from '../lib/format'
import { useApi } from '../lib/useApi'

type Row = Record<string, unknown>
type Filter = 'pendentes' | 'todos'
const MAX_FILES = 6
const MAX_BYTES = 10 * 1024 * 1024
const ACCEPT = ['image/jpeg', 'image/png', 'application/pdf']

export default function ExamReports() {
  const [filter, setFilter] = useState<Filter>('pendentes')
  const { data, loading, error, reload } = useApi<{ exams: Row[]; days: number }>('api/exam-results/worklist', { filter })
  const [target, setTarget] = useState<{ exam: Row; complement: boolean } | null>(null)

  return (
    <>
      <PageHeader title="Laudos de exames"
        subtitle="Quem realizou o exame registra o laudo e anexa imagens ou PDF. O resultado vai para o prontuário, avisa o médico que pediu e, se liberado, aparece no portal do paciente." />
      <Tabs<Filter> tabs={[{ id: 'pendentes', label: 'Sem laudo' }, { id: 'todos', label: `Todos (${data?.days ?? 30} dias)` }]} current={filter} onChange={setFilter} />
      <Panel title={filter === 'pendentes' ? 'Exames aguardando laudo' : 'Exames dos últimos dias'} noPadding className="mt-4">
        {loading && !data ? <Loading variant="table" /> : error ? <div className="p-5"><Empty>{error.message}</Empty></div> : !data?.exams.length ? (
          <div className="p-5"><Empty>Nenhum exame aguardando laudo.</Empty></div>
        ) : (
          <Table header={<><Th>Data</Th><Th>Paciente</Th><Th>Exame</Th><Th className="hidden lg:table-cell">Pedido por</Th><Th>Situação</Th><Th /></>}>
            {data.exams.map((x) => {
              const done = !!x.id_resultado
              return (
                <ClickRow key={String(x.id_exame_agendado)} onOpen={() => setTarget({ exam: x, complement: done })} title={done ? 'Registrar laudo complementar' : 'Registrar laudo'}>
                  <Td className="num whitespace-nowrap">{formatDateTime(x.data_hora)}</Td>
                  <Td><Link to={`/pacientes/${x.id_paciente}/historico`} className="text-brand-700 hover:underline">{String(x.paciente)}</Link></Td>
                  <Td>{x.codigo ? <span className="num mr-1.5 text-muted">{String(x.codigo)}</span> : null}{String(x.exame)}
                    <span className="block text-[12px] text-muted">{String(x.local)}</span></Td>
                  <Td className="hidden lg:table-cell">{x.medico_solicitante ? String(x.medico_solicitante) : <span className="text-muted">sem pedido no sistema</span>}
                    {x.justificativa ? <span className="block text-[12px] text-muted">{String(x.justificativa)}</span> : null}</Td>
                  <Td>{done ? <Badge tone="positive">Laudado{x.executante ? ` · ${x.executante}` : ''}</Badge> : <Badge tone="warning">Aguardando laudo</Badge>}</Td>
                  <Td className="text-right">
                    <Button small variant={done ? 'secundario' : 'primario'} icon={FilePlus2} onClick={() => setTarget({ exam: x, complement: done })}>
                      {done ? 'Laudo complementar' : 'Registrar laudo'}
                    </Button>
                  </Td>
                </ClickRow>
              )
            })}
          </Table>
        )}
      </Panel>
      <ReportDialog target={target} onClose={() => setTarget(null)} onSaved={() => { setTarget(null); reload() }} />
    </>
  )
}

function ReportDialog({ target, onClose, onSaved }: { target: { exam: Row; complement: boolean } | null; onClose: () => void; onSaved: () => void }) {
  const notify = useNotice()
  const [report, setReport] = useState('')
  const [conclusion, setConclusion] = useState('')
  const [critical, setCritical] = useState(false)
  const [release, setRelease] = useState(true)
  const [files, setFiles] = useState<File[]>([])
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [sending, setSending] = useState(false)
  const reset = () => { setReport(''); setConclusion(''); setCritical(false); setRelease(true); setFiles([]); setErrors({}) }

  const add = (list: FileList | null) => {
    const picked = Array.from(list ?? [])
    const bad = picked.find((f) => !ACCEPT.includes(f.type) || f.size > MAX_BYTES)
    if (bad) { setErrors((e) => ({ ...e, anexos: `${bad.name}: envie JPG, PNG ou PDF de até 10 MB.` })); return }
    setFiles((cur) => [...cur, ...picked].slice(0, MAX_FILES))
    setErrors((e) => ({ ...e, anexos: '' }))
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!target) return
    setSending(true)
    try {
      const anexos = await Promise.all(files.map(async (f) => ({ nome: f.name, base64: await readFile(f) })))
      const r = await post('api/exam-results', {
        id_exame_agendado: target.exam.id_exame_agendado, laudo: report, conclusao: conclusion,
        critico: critical, liberado_portal: release, complementa_id: target.complement ? target.exam.id_resultado : '', anexos,
      })
      notify(r.message ?? 'Laudo registrado.'); reset(); onSaved()
    } catch (err) {
      if (err instanceof ApiError) { if (err.details) setErrors(err.details); notify(err.message, false) }
    } finally { setSending(false) }
  }

  const x = target?.exam
  return (
    <Dialog open={!!target} onClose={() => { reset(); onClose() }} title={target?.complement ? 'Laudo complementar' : 'Registrar laudo'} width="max-w-2xl">
      {x && (
        <form className="grid gap-4" onSubmit={submit}>
          <Alert tone="nota"><strong>{String(x.paciente)}</strong> · {String(x.exame)} · {formatDateTime(x.data_hora)}
            {x.medico_solicitante ? <> · pedido por {String(x.medico_solicitante)}</> : null}</Alert>
          <Field label="Laudo" name="laudo" required error={errors.laudo} help="Descrição técnica do exame. Depois de salvo não pode ser alterado; correções viram laudo complementar.">
            <TextArea name="laudo" rows={6} maxLength={10000} value={report} onChange={(e) => setReport(e.target.value)} invalid={!!errors.laudo} />
          </Field>
          <Field label="Conclusão" name="conclusao" error={errors.conclusao}>
            <Input name="conclusao" maxLength={500} value={conclusion} onChange={(e) => setConclusion(e.target.value)} />
          </Field>
          <Field label="Imagens e PDF" name="anexos" error={errors.anexos} help={`JPG, PNG ou PDF, até 10 MB cada, no máximo ${MAX_FILES} arquivos.`}>
            <div className="grid gap-2">
              <label className="inline-flex w-fit cursor-pointer items-center gap-2 rounded-md border border-line px-3 py-1.5 text-[13px] hover:bg-surface-2">
                <Paperclip className="size-4" /> Escolher arquivos
                <input type="file" name="anexos" multiple accept=".jpg,.jpeg,.png,.pdf" className="sr-only" onChange={(e) => { add(e.target.files); e.target.value = '' }} />
              </label>
              {files.length > 0 && (
                <ul className="grid gap-1 text-[13px]">
                  {files.map((f, i) => (
                    <li key={i} className="flex items-center gap-2">
                      <span className="grow truncate">{f.name}</span><span className="num text-muted">{Math.max(1, Math.round(f.size / 1024))} KB</span>
                      <button type="button" aria-label={`Remover ${f.name}`} onClick={() => setFiles((c) => c.filter((_, k) => k !== i))}><X className="size-4 text-muted" /></button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Field>
          <label className="flex items-start gap-2 text-[13px]">
            <input type="checkbox" name="critico" checked={critical} onChange={(e) => setCritical(e.target.checked)} className="mt-0.5" />
            <span><strong>Valor crítico</strong>: o médico que pediu o exame recebe um aviso urgente.</span>
          </label>
          <label className="flex items-start gap-2 text-[13px]">
            <input type="checkbox" name="liberado_portal" checked={release} onChange={(e) => setRelease(e.target.checked)} className="mt-0.5" />
            <span><strong>Liberar no portal do paciente</strong>. Desmarque para resultados que o médico deve entregar pessoalmente (ex.: sorologias, biópsias).</span>
          </label>
          <div className="flex justify-end gap-2">
            <Button type="button" onClick={() => { reset(); onClose() }}>Voltar</Button>
            <Button type="submit" variant="primario" loading={sending}>Salvar laudo</Button>
          </div>
        </form>
      )}
    </Dialog>
  )
}
