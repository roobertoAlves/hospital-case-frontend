import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { CircleCheck, CircleX, Search, ShieldCheck } from 'lucide-react'
import { Button, Input, Loading } from '../../components/ui'
import { formatDate, formatDateTime } from '../../lib/format'
import { useApi } from '../../lib/useApi'

type Row = Record<string, unknown>

/** Public page: anyone who received a document (pharmacy, employer, another service) confirms it here. */
export default function Verify() {
  const { codigo } = useParams()
  const navigate = useNavigate()
  const [typed, setTyped] = useState(codigo ?? '')
  const clean = (codigo ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '')
  const { data, loading, error } = useApi<Row>(clean.length === 12 ? `api/public/verify/${clean}` : null)

  return (
    <div className="mx-auto max-w-xl px-4 py-12">
      <div className="mb-6 text-center">
        <ShieldCheck className="mx-auto size-10 text-brand-600" />
        <h1 className="mt-3 text-[24px] font-semibold">Verificar documento</h1>
        <p className="mt-1 text-[14px] text-muted">Digite o código impresso no documento ou leia o QR code. A consulta mostra só o necessário para confirmar a autenticidade, sem dados clínicos.</p>
      </div>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); navigate(`/verificar/${typed.toUpperCase().replace(/[^A-Z0-9]/g, '')}`) }}>
        <Input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="XXXX-XXXX-XXXX" aria-label="Código do documento" className="num flex-1 text-center tracking-widest" maxLength={20} />
        <Button type="submit" variant="primario" icon={Search}>Verificar</Button>
      </form>

      <div className="mt-6">
        {clean && clean.length !== 12 && <Result ok={false} title="Código incompleto" text="O código tem 12 letras e números, como ABCD-2345-EFGH." />}
        {clean.length === 12 && loading && !data && <Loading />}
        {clean.length === 12 && error && <Result ok={false} title="Documento não encontrado" text="Confira o código. Se ele estiver correto, o documento pode não ter sido emitido por esta clínica." />}
        {data && !error && <Found d={data} />}
      </div>
    </div>
  )
}

function Result({ ok, title, text }: { ok: boolean; title: string; text: string }) {
  const Icon = ok ? CircleCheck : CircleX
  return (
    <div className={`flex gap-3 rounded-xl border p-4 ${ok ? 'border-positive/40 bg-positive/5' : 'border-negative/40 bg-negative/5'}`}>
      <Icon className={`size-6 shrink-0 ${ok ? 'text-positive' : 'text-negative'}`} />
      <div><p className="font-semibold">{title}</p><p className="text-[14px] text-muted">{text}</p></div>
    </div>
  )
}

const value = (v: unknown) => {
  const s = String(v ?? '—')
  return /^\d{4}-\d{2}-\d{2}T?\d{0,2}/.test(s) ? (s.length > 10 ? formatDateTime(s) : formatDate(s)) : s
}

function Found({ d }: { d: Row }) {
  const valid = d.valido === true
  return (
    <div className="space-y-3">
      <Result ok={valid} title={`${valid ? 'Documento autêntico' : 'Documento cancelado'} · ${String(d.rotulo)}`}
        text={valid ? 'Este documento foi emitido por esta clínica e continua válido.' : `Emitido por esta clínica, mas cancelado em ${formatDate(d.cancelado_em)}. Não deve ser aceito.`} />
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-xl border border-line bg-surface p-4 text-[14px]">
        <dt className="text-muted">Código</dt><dd className="num text-right font-medium">{String(d.codigo)}</dd>
        <dt className="text-muted">Emitido em</dt><dd className="text-right">{value(d.emitido_em)}</dd>
        <dt className="text-muted">Emitido por</dt><dd className="text-right">{String(d.emissor ?? '—')}{d.registro ? <span className="block text-[12px] text-muted">{String(d.registro)}</span> : null}</dd>
        <dt className="text-muted">Paciente</dt><dd className="text-right">{String(d.paciente)} <span className="text-[12px] text-muted">(iniciais)</span></dd>
        {((d.detalhes as Row[]) ?? []).map((x) => (
          <div key={String(x.rotulo)} className="contents"><dt className="text-muted">{String(x.rotulo)}</dt><dd className="text-right capitalize">{value(x.valor)}</dd></div>
        ))}
      </dl>
      <p className="text-center text-[12px] text-muted">Para proteger o paciente, a consulta não mostra diagnóstico, medicamentos nem resultados. Este código já foi consultado {Number(d.consultas_anteriores ?? 0)} vez(es) antes.</p>
    </div>
  )
}
