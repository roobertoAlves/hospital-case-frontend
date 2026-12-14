import { VerifyStamp } from './VerifyStamp'
import { useEffect, useState } from 'react'
import { AlertTriangle, FileText, Lock, Unlock, ZoomIn } from 'lucide-react'
import { Badge, Button, Empty } from './ui'
import { Dialog, useNotice } from './notices'
import { ApiError, http, openFile, post } from '../lib/api'
import { formatDateTime } from '../lib/format'

type Row = Record<string, unknown>

/** Loads an authenticated file as an object URL (the session cookie and headers go with axios). */
function useBlobUrl(path: string | null) {
  const [url, setUrl] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (!path) return
    let alive = true
    let made: string | null = null
    http.get<Blob>(path, { responseType: 'blob' }).then((r) => {
      if (!alive) return
      if (r.status !== 200) { setFailed(true); return }
      made = URL.createObjectURL(r.data)
      setUrl(made)
    }).catch(() => alive && setFailed(true))
    return () => { alive = false; if (made) URL.revokeObjectURL(made) }
  }, [path])
  return { url, failed }
}

const kb = (n: unknown) => {
  const v = Number(n)
  return v > 1024 * 1024 ? `${(v / 1024 / 1024).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(v / 1024))} KB`
}

function ImageThumb({ path, name, onOpen }: { path: string; name: string; onOpen: (url: string) => void }) {
  const { url, failed } = useBlobUrl(path)
  if (failed) return <span className="text-[12px] text-negative">Não foi possível carregar {name}.</span>
  return (
    <button type="button" onClick={() => url && onOpen(url)} title={`Ampliar ${name}`}
      className="group relative size-24 overflow-hidden rounded-md border border-line bg-black/80">
      {url ? <img src={url} alt={name} className="size-full object-contain" /> : <span className="block size-full animate-pulse bg-line" />}
      <ZoomIn className="absolute right-1 bottom-1 size-4 text-white opacity-0 transition group-hover:opacity-100" />
    </button>
  )
}

export function Attachments({ files, base }: { files: Row[]; base: string }) {
  const [big, setBig] = useState<{ url: string; name: string } | null>(null)
  const notify = useNotice()
  if (!files.length) return null
  return (
    <>
      <div className="mt-2 flex flex-wrap items-end gap-3">
        {files.map((f) => {
          const path = `${base}/${f.id_anexo}`
          const name = String(f.nome_original)
          return String(f.mime_type).startsWith('image/') ? (
            <figure key={String(f.id_anexo)} className="grid gap-1">
              <ImageThumb path={path} name={name} onOpen={(url) => setBig({ url, name })} />
              <figcaption className="max-w-24 truncate text-[11px] text-muted" title={name}>{name}</figcaption>
            </figure>
          ) : (
            <Button key={String(f.id_anexo)} small icon={FileText}
              onClick={() => openFile(path).catch((e) => notify(e instanceof ApiError ? e.message : 'Falha ao abrir.', false))}>
              {name} · {kb(f.tamanho_bytes)}
            </Button>
          )
        })}
      </div>
      <Dialog open={!!big} onClose={() => setBig(null)} title={big?.name ?? ''} width="max-w-4xl">
        {big && <img src={big.url} alt={big.name} className="mx-auto max-h-[75vh] rounded-md bg-black object-contain" />}
      </Dialog>
    </>
  )
}

export function ExamResultList({ results, portal = false, canRelease = false, onChanged }: {
  results: Row[]; portal?: boolean; canRelease?: boolean; onChanged?: () => void
}) {
  const notify = useNotice()
  const [busy, setBusy] = useState(0)
  if (!results.length) return <Empty>{portal ? 'Nenhum resultado liberado ainda.' : 'Nenhum resultado de exame.'}</Empty>
  const base = portal ? 'api/portal/exam-results/attachments' : 'api/exam-results/attachments'
  const release = async (id: number) => {
    setBusy(id)
    try {
      const r = await post(`api/exam-results/${id}/release`, {})
      notify(r.message ?? 'Liberado.'); onChanged?.()
    } catch (e) { notify(e instanceof ApiError ? e.message : 'Não foi possível liberar.', false) } finally { setBusy(0) }
  }
  return (
    <ul className="divide-y divide-rule">
      {results.map((r) => {
        const id = Number(r.id_resultado)
        return (
          <li key={id} className="py-3 first:pt-0">
            <p className="flex flex-wrap items-center gap-2">
              <span className="grow font-medium">{r.complementa_id ? 'Laudo complementar · ' : ''}{String(r.nome_exame)}</span>
              {r.critico ? <Badge tone="negative"><AlertTriangle className="mr-1 inline size-3" />valor crítico</Badge> : null}
              {!portal && (r.liberado_portal
                ? <Badge tone="positive"><Unlock className="mr-1 inline size-3" />no portal</Badge>
                : <Badge tone="warning"><Lock className="mr-1 inline size-3" />retido p/ entrega</Badge>)}
              {!portal && canRelease && !r.liberado_portal && (
                <Button small loading={busy === id} onClick={() => release(id)}>Liberar no portal</Button>
              )}
            </p>
            <p className="text-[12px] text-muted">
              Realizado em {formatDateTime(r.realizado_em)} · laudo de {String(r.executante)}
              {r.medico_solicitante ? ` · pedido por ${r.medico_solicitante}` : ''}
            </p>
            {r.conclusao ? <p className="mt-1 text-[13px]"><strong>Conclusão:</strong> {String(r.conclusao)}</p> : null}
            <details className="mt-1 text-[13px]">
              <summary className="cursor-pointer text-brand-700">Laudo completo</summary>
              <p className="mt-1 whitespace-pre-wrap">{String(r.laudo)}</p>
            </details>
            <Attachments files={(r.anexos as Row[]) ?? []} base={base} />
            {r.codigo_verificacao ? (
              <details className="mt-1 text-[12px] text-faint">
                <summary className="cursor-pointer">Código de verificação: <span className="num">{String(r.codigo_verificacao)}</span></summary>
                <div className="mt-2"><VerifyStamp code={r.codigo_verificacao} compact /></div>
              </details>
            ) : null}
          </li>
        )
      })}
    </ul>
  )
}
