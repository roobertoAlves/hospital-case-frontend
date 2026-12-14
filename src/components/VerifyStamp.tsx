import { useEffect, useState } from 'react'
import QRCode from 'qrcode'

/** Public address that checks a document code. */
export const verifyUrl = (code: string) => `${window.location.origin}/verificar/${code}`

/** QR + code printed on documents so anyone can confirm them at /verificar. */
export function VerifyStamp({ code, compact }: { code: unknown; compact?: boolean }) {
  const [src, setSrc] = useState('')
  const value = typeof code === 'string' ? code : ''
  useEffect(() => {
    if (!value) return
    let alive = true
    QRCode.toDataURL(verifyUrl(value), { margin: 1, width: 192, errorCorrectionLevel: 'M' }).then((url) => alive && setSrc(url))
    return () => { alive = false }
  }, [value])
  if (!value) return null
  return (
    <div className={`flex items-center gap-3 break-inside-avoid ${compact ? 'text-[11px]' : 'text-[12px]'}`}>
      {src && <img src={src} alt={`QR code de verificação ${value}`} className={compact ? 'size-16' : 'size-24'} />}
      <div className="leading-snug">
        <p className="text-muted">Confira a autenticidade em</p>
        <p className="font-medium">{window.location.host}/verificar</p>
        <p className="text-muted">Código</p>
        <p className="num font-semibold tracking-wider">{value}</p>
      </div>
    </div>
  )
}
