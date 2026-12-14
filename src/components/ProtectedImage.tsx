import { ImageOff } from 'lucide-react'
import { useEffect, useState } from 'react'
import { blobUrl } from '../lib/api'
import { cx } from './ui'

/**
 * Image served by a protected Servlet (session cookie required, file kept under WEB-INF).
 * A plain <img src> to the API would work with the cookie too, but fetching it lets the page show
 * a fallback when the server answers 401/404 instead of a broken image.
 */
export function ProtectedImage({ src, alt, className }: { src: string; alt: string; className?: string }) {
  const [url, setUrl] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const ctrl = new AbortController()
    let current: string | null = null
    setUrl(null); setFailed(false)
    blobUrl(src, ctrl.signal).then((u) => {
      if (ctrl.signal.aborted) { if (u) URL.revokeObjectURL(u); return }
      current = u
      if (u) setUrl(u); else setFailed(true)
    })
    return () => { ctrl.abort(); if (current) URL.revokeObjectURL(current) }
  }, [src])

  if (failed) {
    return <div className={cx('grid place-items-center bg-active text-faint', className)} role="img" aria-label={`${alt} (imagem indisponível)`}><ImageOff className="size-5" /></div>
  }
  if (!url) return <div className={cx('animate-pulse bg-active', className)} aria-hidden />
  return <img src={url} alt={alt} className={cx('object-cover', className)} />
}
