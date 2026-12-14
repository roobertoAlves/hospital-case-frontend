import { useState } from 'react'
import { motion } from 'motion/react'
import {
  Activity, AlertTriangle, ArrowRight, CalendarCheck, CalendarDays, CalendarX, ClipboardList, Clock, FlaskConical, HeartPulse, LifeBuoy, LogIn,
  ShieldAlert, Stethoscope, UserCheck, UserRoundX, Users, UsersRound,
} from 'lucide-react'
import { Link } from 'react-router'
import { DayTimeline } from '../components/DayTimeline'
import { useNotice } from '../components/notices'
import { Badge, Button, ButtonLink, CardLink, Empty, FadeIn, Kpi, Loading, PageHeader, Panel, Priority, cx } from '../components/ui'
import { ApiError, post } from '../lib/api'
import { age, appointmentStatus, formatDateTime, formatTime, longDate } from '../lib/format'
import { SHORTCUTS, visibleItems } from '../lib/menu'
import { useSession } from '../lib/session'
import { useApi } from '../lib/useApi'

type Row = Record<string, unknown>
interface DashboardData {
  today: string
  reception?: boolean; day_appointments?: number; arrived?: number; awaiting_triage?: number; day_exams?: number; cancelled?: number; next_arrivals?: Row[]
  timeline_doctors?: Row[]; timeline_appointments?: Row[]
  nursing?: boolean; triage_queue?: Row[]; by_priority?: Row[]
  doctor?: boolean; professional?: Row; my_schedule?: Row[]; doctor_queue?: Row[]; completed?: number; pending_reports?: number
  admin?: boolean; active_patients?: number; active_professionals?: number; completed_this_month?: number; scheduled_ahead?: number; active_users?: number; blocked_users?: number
  pending_emergency_reviews?: number; open_tickets?: number; recent_audit?: Row[]
}

function greeting() {
  const h = new Date().getHours()
  return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'
}

/** Waiting time computed by the server (same clock as the arrival time). */
const waited = (r: Row) => (r.espera_min == null ? null : Math.max(0, Number(r.espera_min)))
const waitLabel = (r: Row) => {
  const m = waited(r)
  if (m == null) return '—'
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`
}

/** Where a doctor goes from an appointment of the day, by its status. */
function doctorTarget(c: Row) {
  if (['aguardando_atendimento', 'em_atendimento'].includes(String(c.status))) return `/atendimento/${c.id_consulta}`
  return `/pacientes/${c.id_paciente}/historico`
}

export default function Dashboard() {
  const { user } = useSession()
  const { data, loading, error, reload } = useApi<DashboardData>('api/dashboard')
  if (loading && !data) return <Loading variant="dashboard" />
  if (error) return <Empty>{error.message}</Empty>
  const p = data!
  const quick = visibleItems(SHORTCUTS, user?.permissions ?? [], user?.groups ?? []).filter((a) => a.label !== 'Meu perfil').slice(0, 6)

  return (
    <>
      <PageHeader title={`${greeting()}, ${user?.nome.split(' ')[0]}`} subtitle={`${longDate(p.today)} · ${user?.role_label}`} />

      {quick.length > 0 && (
        <nav aria-label="Ações rápidas" className="mb-6 flex flex-wrap gap-2">
          {quick.map((a) => (
            <Link key={a.label} to={a.to}
              className={cx('inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-[13px] font-medium transition-colors',
                a.to === '/emergencia' ? 'border-red-200 bg-red-50 text-[#831c1e] hover:bg-red-100' : 'border-line bg-surface hover:border-brand-200 hover:bg-brand-50')}>
              <a.icon className="size-4" />{a.label}
            </Link>
          ))}
        </nav>
      )}

      {p.doctor && <DoctorHome p={p} />}
      {p.nursing && !p.doctor && <NursingHome p={p} />}
      {p.reception && <ReceptionHome p={p} onChanged={reload} />}
      {p.admin && <AdminHome p={p} />}

      {p.timeline_doctors && p.timeline_doctors.length > 0 && (
        <Panel title="Linha do dia" meta={`${p.timeline_doctors.length} médicos atendendo hoje`} className="mt-5">
          <DayTimeline doctors={p.timeline_doctors} appointments={p.timeline_appointments ?? []} />
        </Panel>
      )}
    </>
  )
}

function DoctorHome({ p }: { p: DashboardData }) {
  const queue = p.doctor_queue ?? []
  const next = queue[0]
  const schedule = p.my_schedule ?? []
  const active = schedule.filter((c) => c.status !== 'cancelada')
  return (
    <>
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi label="Consultas hoje" value={active.length} highlight icon={CalendarDays} to="/agenda" note={String(p.professional?.license ?? '')} />
        <Kpi label="Aguardando você" value={queue.length} icon={Clock} tone={queue.length ? 'warning' : undefined} to="/atendimento" delay={0.05} />
        <Kpi label="Atendidos hoje" value={p.completed} icon={UserCheck} delay={0.1} />
        <Kpi label="Exames sem laudo" value={p.pending_reports ?? 0} icon={FlaskConical} tone={p.pending_reports ? 'warning' : undefined} to="/laudos" note="últimos 30 dias" delay={0.15} />
      </div>
      <div className="grid gap-5 xl:grid-cols-[2fr_3fr]">
        <div className="grid content-start gap-5">
          {next ? (
            <FadeIn>
              <Link to={`/atendimento/${next.id_consulta}`}
                className="group relative block overflow-hidden rounded-[var(--radius-card)] border border-brand-200 bg-surface p-5 shadow-[var(--shadow-card)] transition hover:-translate-y-0.5 hover:border-brand-500">
                <span className="absolute inset-y-0 left-0 w-1.5" style={{ background: String(next.cor_hex ?? '#94a3b8') }} />
                <p className="text-[12px] font-medium tracking-wide text-muted uppercase">Próximo paciente</p>
                <p className="mt-1 text-[22px] font-semibold leading-tight">{String(next.paciente)}</p>
                <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted">
                  {next.prioridade ? <Priority color={next.cor_hex} name={next.prioridade} /> : <span>sem triagem</span>}
                  {age(next.data_nascimento) != null && <span>{age(next.data_nascimento)} anos</span>}
                  {waited(next) != null && <span>esperando há {waitLabel(next)}</span>}
                  {next.tipo === 'emergencia' && <Badge tone="negative">emergência</Badge>}
                </p>
                {next.queixa_principal ? <p className="mt-3 rounded-md bg-raised px-3 py-2 text-[13px]"><strong>Queixa:</strong> {String(next.queixa_principal)}</p> : null}
                <span className="mt-4 inline-flex items-center gap-2 rounded-md bg-brand-700 px-4 py-2 text-[13px] font-medium text-white group-hover:bg-brand-900">
                  <Stethoscope className="size-4" /> Iniciar atendimento <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
                </span>
              </Link>
            </FadeIn>
          ) : (
            <Panel><Empty icon={Stethoscope}>Ninguém aguardando você agora.</Empty></Panel>
          )}
          {queue.length > 1 && (
            <Panel title="Na fila depois" meta="pela prioridade da triagem">
              <ul className="grid gap-0.5">
                {queue.slice(1).map((c) => (
                  <li key={String(c.id_consulta)}>
                    <CardLink to={`/atendimento/${c.id_consulta}`}>
                      <span className="size-2.5 shrink-0 rounded-full" style={{ background: String(c.cor_hex ?? '#94a3b8') }} />
                      <span className="min-w-0 grow">
                        <span className="block truncate font-medium">{String(c.paciente)}</span>
                        <span className="block truncate text-[12px] text-muted">{String(c.prioridade ?? 'sem triagem')}{c.queixa_principal ? ` · ${c.queixa_principal}` : ''}</span>
                      </span>
                      <span className="num text-[12px] text-muted">{waitLabel(c)}</span>
                    </CardLink>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </div>
        <Panel title="Minha agenda de hoje" meta={`${active.length} consultas`}>
          {!schedule.length ? <Empty>Sem consultas hoje.</Empty> : (
            <ol className="relative grid gap-0.5 before:absolute before:top-2 before:bottom-2 before:left-[58px] before:w-px before:bg-rule">
              {schedule.map((c) => {
                const [label, tone] = appointmentStatus(c.status)
                const done = ['realizada', 'cancelada', 'ausente'].includes(String(c.status))
                return (
                  <li key={String(c.id_consulta)} className={cx(done && 'opacity-60')}>
                    <CardLink to={doctorTarget(c)}>
                      <span className="num w-12 shrink-0 font-medium">{formatTime(c.time ?? c.data_hora)}</span>
                      <span className={cx('relative z-10 size-2.5 shrink-0 rounded-full ring-4 ring-surface', c.status === 'em_atendimento' ? 'bg-brand-500' : done ? 'bg-faint' : 'bg-amber-400')} />
                      <span className="min-w-0 grow">
                        <span className="block truncate font-medium">{String(c.paciente)}</span>
                        <span className="block truncate text-[12px] text-muted">{String(c.especialidade ?? '')}{c.tipo === 'emergencia' ? ' · emergência' : ''}</span>
                      </span>
                      <Badge tone={tone}>{label}</Badge>
                    </CardLink>
                  </li>
                )
              })}
            </ol>
          )}
        </Panel>
      </div>
    </>
  )
}

function NursingHome({ p }: { p: DashboardData }) {
  const queue = p.triage_queue ?? []
  const max = Math.max(1, ...(p.by_priority ?? []).map((x) => Number(x.total)))
  return (
    <>
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi label="Aguardando triagem" value={p.awaiting_triage ?? queue.length} icon={HeartPulse} tone={queue.length ? 'warning' : 'brand'} to="/triagem" />
        {(p.by_priority ?? []).slice(0, 3).map((c, i) => <Kpi key={String(c.codigo)} label={`Triados · ${c.nome}`} value={String(c.total)} delay={0.05 * (i + 1)} />)}
      </div>
      <div className="grid gap-5 xl:grid-cols-2">
        <Panel title="Fila de triagem" meta="por ordem de chegada">
          {!queue.length ? <Empty>Ninguém aguardando triagem.</Empty> : (
            <ul className="grid gap-0.5">
              {queue.map((c) => (
                <li key={String(c.id_consulta)}>
                  <CardLink to={`/triagem/${c.id_consulta}`}>
                    <span className="num w-12 shrink-0 text-[12px] text-muted">{formatTime(c.chegada_em)}</span>
                    <span className="min-w-0 grow"><span className="block truncate font-medium">{String(c.paciente)}</span>
                      <span className="block truncate text-[12px] text-muted">{String(c.medico)}</span></span>
                    <Badge tone={c.status === 'em_triagem' ? 'accent' : 'warning'}>{c.status === 'em_triagem' ? 'em triagem' : waitLabel(c)}</Badge>
                  </CardLink>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Triados hoje por prioridade">
          <ul className="space-y-2.5">
            {(p.by_priority ?? []).map((c) => (
              <li key={String(c.codigo)} className="grid grid-cols-[140px_1fr_32px] items-center gap-3 text-[13px]">
                <Priority color={c.cor_hex} name={c.nome} />
                <span className="h-2 overflow-hidden rounded-full bg-raised">
                  <motion.span className="block h-full rounded-full" style={{ background: String(c.cor_hex) }} initial={{ width: 0 }} animate={{ width: `${(Number(c.total) / max) * 100}%` }} transition={{ duration: 0.6, ease: 'easeOut' }} />
                </span>
                <span className="num text-right">{String(c.total)}</span>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </>
  )
}

function ReceptionHome({ p, onChanged }: { p: DashboardData; onChanged: () => void }) {
  const notify = useNotice()
  const { can } = useSession()
  const [busy, setBusy] = useState<string | null>(null)
  const arrivals = p.next_arrivals ?? []
  const checkIn = async (id: string) => {
    setBusy(id)
    try { const r = await post(`api/appointments/${id}/check-in`); notify(r.message ?? 'Chegada registrada.'); onChanged() }
    catch (e) { notify(e instanceof ApiError ? e.message : 'Não foi possível registrar.', false) } finally { setBusy(null) }
  }
  return (
    <>
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-5">
        <Kpi label="Consultas hoje" value={p.day_appointments} highlight icon={CalendarDays} to="/agenda" />
        <Kpi label="Já chegaram" value={p.arrived} icon={LogIn} to="/agenda" delay={0.05} />
        <Kpi label="Aguardando triagem" value={p.awaiting_triage} icon={HeartPulse} tone={p.awaiting_triage ? 'warning' : undefined} to="/agenda" delay={0.1} />
        <Kpi label="Exames hoje" value={p.day_exams} icon={FlaskConical} to="/exames" delay={0.15} />
        <Kpi label="Canceladas hoje" value={p.cancelled} icon={CalendarX} to="/agenda" delay={0.2} />
      </div>
      <Panel title="Próximas chegadas" meta="pacientes com horário hoje que ainda não chegaram"
        actions={<ButtonLink to="/agenda" small variant="texto">agenda completa</ButtonLink>}>
        {!arrivals.length ? <Empty icon={CalendarCheck}>Ninguém mais previsto para hoje.</Empty> : (
          <ul className="grid gap-0.5 md:grid-cols-2 md:gap-x-6">
            {arrivals.map((c) => {
              const id = String(c.id_consulta)
              return (
                <li key={id} className="flex items-center gap-2 border-b border-rule last:border-0 md:[&:nth-last-child(2)]:border-0">
                  <CardLink to={`/pacientes/${c.id_paciente}`} className="min-w-0 grow">
                    <span className="num w-12 shrink-0 font-medium">{formatTime(c.time ?? c.data_hora)}</span>
                    <span className="min-w-0 grow"><span className="block truncate font-medium">{String(c.paciente)}</span>
                      <span className="block truncate text-[12px] text-muted">{String(c.medico)} · {String(c.especialidade)}</span></span>
                  </CardLink>
                  {can('consultas.chegada') && <Button small loading={busy === id} onClick={() => checkIn(id)}>Chegou</Button>}
                </li>
              )
            })}
          </ul>
        )}
      </Panel>
    </>
  )
}

const AUDIT_LABEL: Record<string, string> = {
  'login.sucesso': 'entrou no sistema', 'login.falha': 'errou a senha', logout: 'saiu do sistema',
  'paciente.ficha_visualizada': 'abriu a ficha de um paciente', 'paciente.criado': 'cadastrou um paciente', 'paciente.atualizado': 'atualizou um paciente',
  'consulta.agendada': 'agendou uma consulta', 'consulta.cancelada': 'cancelou uma consulta', 'consulta.chegada': 'registrou chegada',
  'triagem.registrada': 'registrou uma triagem', 'historico.leitura': 'abriu um histórico clínico', 'historico.negado': 'teve acesso negado a um histórico',
  'prontuario.quebra_de_vidro': 'abriu prontuário em emergência', 'prontuario.registro': 'acrescentou registro ao prontuário',
  'exame.resultado.anexado': 'registrou laudo de exame', 'exame.anexo.leitura': 'abriu imagem de exame', 'exame.resultado.liberado': 'liberou resultado no portal',
  'emergencia.revisada': 'revisou um acesso de emergência', 'auditoria.consultada': 'consultou a auditoria',
}
const auditLabel = (a: unknown) => AUDIT_LABEL[String(a)] ?? String(a).replace(/[._]/g, ' ')

function AdminHome({ p }: { p: DashboardData }) {
  const pending = [
    { n: p.pending_emergency_reviews ?? 0, label: 'acessos de emergência para revisar', to: '/auditoria', icon: ShieldAlert, tone: 'negative' as const },
    { n: p.blocked_users ?? 0, label: 'usuários bloqueados por senha', to: '/admin', icon: UserRoundX, tone: 'warning' as const },
    { n: p.open_tickets ?? 0, label: 'chamados de suporte abertos', to: '/chamados', icon: LifeBuoy, tone: 'warning' as const },
  ]
  const open = pending.filter((x) => x.n > 0)
  return (
    <>
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Kpi label="Pacientes ativos" value={p.active_patients} highlight icon={Users} to="/pacientes" />
        <Kpi label="Profissionais ativos" value={p.active_professionals} icon={UsersRound} to="/profissionais" delay={0.05} />
        <Kpi label="Realizadas no mês" value={p.completed_this_month} icon={Activity} delay={0.1} />
        <Kpi label="Agendadas à frente" value={p.scheduled_ahead} icon={CalendarDays} delay={0.15} />
        <Kpi label="Usuários ativos" value={p.active_users} icon={ClipboardList} to="/admin" delay={0.2} />
        <Kpi label="Bloqueados por senha" value={p.blocked_users} icon={UserRoundX} tone={p.blocked_users ? 'warning' : undefined} to="/admin" delay={0.25} />
      </div>
      <div className="grid gap-5 xl:grid-cols-2">
        <Panel title="Pendências" meta={open.length ? `${open.length} item(ns)` : 'tudo em dia'}>
          {!open.length ? <Empty icon={CalendarCheck}>Nada pendente para a administração.</Empty> : (
            <ul className="grid gap-2">
              {open.map((x) => (
                <li key={x.label}>
                  <Link to={x.to} className={cx('group flex items-center gap-3 rounded-lg border p-3 transition hover:-translate-y-0.5',
                    x.tone === 'negative' ? 'border-red-200 bg-red-50 text-[#831c1e]' : 'border-amber-200 bg-amber-50 text-[#7a3a0c]')}>
                    <x.icon className="size-5 shrink-0" />
                    <span className="grow"><strong className="num text-[18px]">{x.n}</strong> {x.label}</span>
                    <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Atividade recente" actions={<ButtonLink to="/auditoria" small variant="texto">auditoria</ButtonLink>}>
          {!(p.recent_audit ?? []).length ? <Empty>Sem registros.</Empty> : (
            <ul className="divide-y divide-rule text-[13px]">
              {(p.recent_audit ?? []).map((a, i) => (
                <li key={i} className="flex items-center gap-3 py-2">
                  {String(a.acao).includes('quebra') ? <AlertTriangle className="size-4 text-negative" /> : <Activity className="size-4 text-faint" />}
                  <span className="grow"><strong>{String(a.usuario ?? 'Sistema')}</strong> {auditLabel(a.acao)}</span>
                  <span className="num text-[12px] text-muted">{formatDateTime(a.registrado_em)}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </>
  )
}
