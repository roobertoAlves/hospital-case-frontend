import { motion } from 'motion/react'
import { ArrowRight, Loader2, type LucideIcon } from 'lucide-react'
import { cloneElement, isValidElement } from 'react'
import type { ButtonHTMLAttributes, ComponentType, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react'
import { Link, useNavigate } from 'react-router'
import type { Tone } from '../lib/format'

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')
export { cx }

export function FadeIn({ children, delay = 0, className }: { children: ReactNode; delay?: number; className?: string }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: 'easeOut', delay }}
      className={className}
    >
      {children}
    </motion.div>
  )
}

type Variant = 'primario' | 'secundario' | 'texto' | 'perigo' | 'perigoTexto'
const VAR: Record<Variant, string> = {
  primario: 'bg-ink text-white hover:bg-black shadow-sm',
  secundario: 'bg-surface border border-control text-ink hover:bg-raised',
  texto: 'text-brand-700 hover:bg-brand-50',
  perigo: 'bg-surface border border-red-200 text-negative hover:bg-red-50',
  perigoTexto: 'text-negative hover:bg-red-50',
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  small?: boolean
  loading?: boolean
  icon?: ComponentType<{ className?: string }>
}

export function Button({ variant = 'secundario', small, loading, icon: Icon, className, children, disabled, ...r }: ButtonProps) {
  return (
    <button
      {...r}
      disabled={disabled || loading}
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-[var(--radius-control)] font-medium whitespace-nowrap transition-colors disabled:opacity-55 disabled:cursor-not-allowed',
        small ? 'h-8 px-3 text-[13px]' : 'h-10 px-4 text-[14px]',
        VAR[variant],
        className,
      )}
    >
      {loading ? <Loader2 className="size-4 animate-spin" /> : Icon ? <Icon className="size-4" /> : null}
      {children}
    </button>
  )
}

export function ButtonLink({ to, variant = 'secundario', small, icon: Icon, children, className }: {
  to: string; variant?: Variant; small?: boolean; icon?: ComponentType<{ className?: string }>; children: ReactNode; className?: string
}) {
  return (
    <Link
      to={to}
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-[var(--radius-control)] font-medium whitespace-nowrap transition-colors',
        small ? 'h-8 px-3 text-[13px]' : 'h-10 px-4 text-[14px]',
        VAR[variant],
        className,
      )}
    >
      {Icon && <Icon className="size-4" />}
      {children}
    </Link>
  )
}

export function PageHeader({ title, subtitle, actions, breadcrumb }: {
  title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; breadcrumb?: { label: string; to?: string }[]
}) {
  return (
    <FadeIn className="mb-6">
      {breadcrumb && (
        <nav className="mb-2 flex flex-wrap items-center gap-1.5 text-[12px] text-muted" aria-label="Trilha">
          {breadcrumb.map((t, i) => (
            <span key={i} className="flex items-center gap-1.5">
              {i > 0 && <span aria-hidden="true">/</span>}
              {t.to ? <Link to={t.to} className="hover:text-brand-700">{t.label}</Link> : <span>{t.label}</span>}
            </span>
          ))}
        </nav>
      )}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-[24px] font-semibold leading-tight">{title}</h1>
          {subtitle && <p className="mt-1 text-muted">{subtitle}</p>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
    </FadeIn>
  )
}

export function Panel({ title, meta, actions, children, className, delay = 0.05, noPadding }: {
  title?: ReactNode; meta?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; delay?: number; noPadding?: boolean
}) {
  return (
    <FadeIn delay={delay} className={cx('rounded-[var(--radius-card)] border border-line bg-surface shadow-[var(--shadow-card)]', className)}>
      {(title || meta || actions) && (
        <div className="flex items-center justify-between gap-3 border-b border-rule px-5 py-3.5">
          <h2 className="text-[15px] font-semibold">{title}</h2>
          <div className="flex items-center gap-2 text-[12px] text-muted">{meta}{actions}</div>
        </div>
      )}
      <div className={noPadding ? '' : 'p-5'}>{children}</div>
    </FadeIn>
  )
}

type KpiTone = 'brand' | 'warning' | 'negative' | 'positive'
const KPI_TONE: Record<KpiTone, string> = {
  brand: 'border-brand-200 bg-brand-50 text-brand-700',
  warning: 'border-amber-200 bg-amber-50 text-[#7a3a0c]',
  negative: 'border-red-200 bg-red-50 text-[#831c1e]',
  positive: 'border-green-200 bg-green-50 text-[#04250e]',
}

/** Indicator card. With {@code to} the whole card is a link (hover, focus ring and arrow). */
export function Kpi({ label, value, note, highlight, delay = 0, to, icon: Icon, tone }: {
  label: string; value: ReactNode; note?: ReactNode; highlight?: boolean; delay?: number; to?: string; icon?: LucideIcon; tone?: KpiTone
}) {
  const t = tone ?? (highlight ? 'brand' : undefined)
  const body = (
    <>
      <div className="flex items-start justify-between gap-2">
        <p className="text-[12px] text-muted">{label}</p>
        {Icon && <span className={cx('flex size-8 items-center justify-center rounded-lg', t ? 'bg-white/70' : 'bg-raised text-brand-700')}><Icon className="size-4" /></span>}
      </div>
      <p className={cx('num mt-1 text-[28px] font-semibold leading-none', t && 'text-current')}>{value}</p>
      <div className="mt-2 flex items-center justify-between gap-2">
        {note ? <p className="text-[12px] text-faint">{note}</p> : <span />}
        {to && <ArrowRight className="size-4 text-faint transition-transform group-hover:translate-x-0.5 group-hover:text-brand-700" />}
      </div>
    </>
  )
  const cls = cx('group block h-full rounded-[var(--radius-card)] border p-4 transition', t ? KPI_TONE[t] : 'border-line bg-surface',
    to && 'cursor-pointer hover:-translate-y-0.5 hover:shadow-[var(--shadow-card)] focus-visible:outline-2 focus-visible:outline-brand-500')
  return (
    <FadeIn delay={delay} className="h-full">
      {to ? <Link to={to} className={cls}>{body}</Link> : <div className={cls}>{body}</div>}
    </FadeIn>
  )
}

const INTERACTIVE = 'a,button,input,select,textarea,label,summary,[role=button],[data-no-row-click]'

/**
 * Table row that opens {@code to} (or runs {@code onOpen}) when clicked anywhere, not only on
 * the text. Clicks on buttons/links inside the row keep their own behaviour.
 */
export function ClickRow({ to, onOpen, children, className, title }: { to?: string; onOpen?: () => void; children: ReactNode; className?: string; title?: string }) {
  const navigate = useNavigate()
  const open = () => (onOpen ? onOpen() : to && navigate(to))
  return (
    <tr
      tabIndex={0}
      role="link"
      title={title}
      className={cx('cursor-pointer focus-visible:bg-brand-50 focus-visible:outline-none', className)}
      onClick={(e) => { if (!(e.target as HTMLElement).closest(INTERACTIVE) && !window.getSelection()?.toString()) open() }}
      onKeyDown={(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) open() }}
    >
      {children}
    </tr>
  )
}

/** Card (any block) that runs {@code onOpen} when clicked anywhere outside its own buttons/links. */
export function ClickCard({ onOpen, children, className, title }: { onOpen: () => void; children: ReactNode; className?: string; title?: string }) {
  return (
    <div
      role="button"
      tabIndex={0}
      title={title}
      className={cx('cursor-pointer rounded-[var(--radius-card)] transition hover:ring-2 hover:ring-brand-200 focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:outline-none', className)}
      onClick={(e) => { if (!(e.target as HTMLElement).closest(INTERACTIVE.replace(',[role=button]', '')) && !window.getSelection()?.toString()) onOpen() }}
      onKeyDown={(e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) { e.preventDefault(); onOpen() } }}
    >
      {children}
    </div>
  )
}

/** List item whose whole surface is the link. */
export function CardLink({ to, children, className }: { to: string; children: ReactNode; className?: string }) {
  return (
    <Link to={to} className={cx('group flex items-center gap-3 rounded-lg px-2 py-2.5 transition-colors hover:bg-raised focus-visible:bg-brand-50 focus-visible:outline-none', className)}>
      {children}
      <ArrowRight className="size-4 shrink-0 text-faint opacity-0 transition group-hover:translate-x-0.5 group-hover:opacity-100 group-focus-visible:opacity-100" />
    </Link>
  )
}

const TONE: Record<Tone, string> = {
  neutral: 'bg-[#eceff4] text-[#353b48]',
  positive: 'bg-[#dcfae5] text-[#04250e]',
  negative: 'bg-[#ffedea] text-[#831c1e]',
  warning: 'bg-[#fff6dd] text-[#7a3a0c]',
  accent: 'bg-brand-50 text-brand-900',
}

export function Badge({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
  return <span className={cx('inline-flex h-[22px] items-center rounded-full px-2.5 text-[12px] font-medium whitespace-nowrap', TONE[tone])}>{children}</span>
}

export function Priority({ color, name }: { color?: unknown; name?: unknown }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span className="size-2.5 rounded-full ring-2 ring-white" style={{ background: String(color ?? '#999') }} />
      {String(name ?? '')}
    </span>
  )
}

export function Field({ label, name, required, help, error, children, className }: {
  label: ReactNode; name?: string; required?: boolean; help?: ReactNode; error?: string; children: ReactNode; className?: string
}) {
  return (
    <div className={cx('flex min-w-0 flex-col gap-1.5', className)}>
      <label htmlFor={name} className="text-[13px] font-medium">
        {label} {required && <span className="text-negative">*</span>}
      </label>
      {name && isValidElement<{ id?: string }>(children) && !children.props.id ? cloneElement(children, { id: name }) : children}
      {help && !error && <span className="text-[12px] text-faint">{help}</span>}
      {error && <span className="text-[12px] text-negative" role="alert">{error}</span>}
    </div>
  )
}

export function Input({ invalid, className, ...r }: InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }) {
  return <input {...r} id={r.id ?? r.name} aria-invalid={invalid || undefined} className={cx('field-input', className)} />
}

export function Select({ invalid, className, children, ...r }: SelectHTMLAttributes<HTMLSelectElement> & { invalid?: boolean }) {
  return <select {...r} id={r.id ?? r.name} aria-invalid={invalid || undefined} className={cx('field-input pr-8', className)}>{children}</select>
}

export function TextArea({ invalid, className, ...r }: TextareaHTMLAttributes<HTMLTextAreaElement> & { invalid?: boolean }) {
  return <textarea {...r} id={r.id ?? r.name} aria-invalid={invalid || undefined} className={cx('field-input', className)} />
}

export function FormSection({ title, description, children }: { title: string; description?: ReactNode; children: ReactNode }) {
  return (
    <section className="grid gap-5 border-b border-rule py-6 first:pt-0 last:border-0 md:grid-cols-[260px_1fr]">
      <div>
        <h2 className="text-[15px] font-semibold">{title}</h2>
        {description && <p className="mt-1 text-[13px] text-muted">{description}</p>}
      </div>
      <div className="grid gap-4 sm:grid-cols-6">{children}</div>
    </section>
  )
}

export function Empty({ children, icon: Icon }: { children: ReactNode; icon?: ComponentType<{ className?: string }> }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-[var(--radius-card)] border border-dashed border-control px-6 py-10 text-center text-muted">
      {Icon && <Icon className="size-6 text-faint" />}
      <div>{children}</div>
    </div>
  )
}

export function Skeleton({ className }: { className?: string }) {
  return <span aria-hidden className={cx('block animate-pulse rounded-md bg-line/70', className)} />
}

function SkeletonPanel({ lines = 4, className }: { lines?: number; className?: string }) {
  return (
    <div className={cx('rounded-[var(--radius-card)] border border-line bg-surface p-5', className)}>
      <Skeleton className="mb-5 h-4 w-32" />
      <div className="space-y-3">
        {Array.from({ length: lines }, (_, i) => <Skeleton key={i} className={cx('h-3.5', ['w-full', 'w-11/12', 'w-4/5', 'w-2/3', 'w-3/4'][i % 5])} />)}
      </div>
    </div>
  )
}

function SkeletonHeader() {
  return (
    <div className="mb-6 flex items-end justify-between gap-4">
      <div className="grid gap-2.5">
        <Skeleton className="h-3 w-28" />
        <Skeleton className="h-7 w-64 max-w-full" />
        <Skeleton className="h-3.5 w-96 max-w-full" />
      </div>
      <Skeleton className="hidden h-10 w-36 rounded-[var(--radius-control)] sm:block" />
    </div>
  )
}

export type LoadingVariant = 'page' | 'table' | 'document' | 'inline' | 'dashboard' | 'form' | 'cards' | 'list'

function SkeletonLines({ widths }: { widths: string[] }) {
  return <div className="space-y-2.5">{widths.map((w, i) => <Skeleton key={i} className={cx('h-3.5', w)} />)}</div>
}

export function Loading({ text = 'Carregando…', variant = 'page' }: { text?: string; variant?: LoadingVariant }) {
  const label = <span className="sr-only">{text}</span>
  if (variant === 'inline') {
    return (
      <div className="flex items-center gap-2 py-6 text-muted" role="status" aria-busy="true">
        <Loader2 className="size-4 animate-spin" /> {text}
      </div>
    )
  }
  if (variant === 'document') {
    return (
      <div className="mx-auto max-w-[760px] rounded-[var(--radius-card)] bg-surface p-10 shadow-[var(--shadow-card)]" role="status" aria-busy="true">
        {label}
        <div className="flex items-center justify-between border-b border-line pb-5">
          <div className="flex items-center gap-3"><Skeleton className="size-10 rounded-xl" /><Skeleton className="h-4 w-48" /></div>
          <Skeleton className="h-4 w-24" />
        </div>
        <Skeleton className="mx-auto mt-10 h-6 w-56" />
        <div className="mt-10 space-y-3">{['w-full', 'w-full', 'w-5/6', 'w-2/3'].map((w, i) => <Skeleton key={i} className={cx('h-4', w)} />)}</div>
        <div className="mt-24 flex justify-end"><Skeleton className="h-10 w-64" /></div>
      </div>
    )
  }
  if (variant === 'dashboard') {
    return (
      <div role="status" aria-busy="true">
        {label}
        <SkeletonHeader />
        <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-5">
          {Array.from({ length: 5 }, (_, i) => (
            <div key={i} className="rounded-[var(--radius-card)] border border-line bg-surface p-4">
              <Skeleton className="h-3 w-24" /><Skeleton className="mt-3 h-7 w-12" />
            </div>
          ))}
        </div>
        <div className="grid gap-5 xl:grid-cols-[2fr_1fr]"><SkeletonPanel lines={6} /><SkeletonPanel lines={4} /></div>
      </div>
    )
  }
  if (variant === 'form') {
    return (
      <div role="status" aria-busy="true" className="max-w-[1100px]">
        {label}
        <SkeletonHeader />
        {Array.from({ length: 3 }, (_, s) => (
          <div key={s} className="grid gap-6 border-b border-line py-6 md:grid-cols-[260px_1fr]">
            <div className="grid content-start gap-2"><Skeleton className="h-4 w-32" /><Skeleton className="h-3 w-52" /></div>
            <div className="grid gap-4 sm:grid-cols-2">
              {Array.from({ length: s === 0 ? 2 : 4 }, (_, i) => (
                <div key={i} className="grid gap-2"><Skeleton className="h-3 w-24" /><Skeleton className="h-10 w-full rounded-[var(--radius-control)]" /></div>
              ))}
            </div>
          </div>
        ))}
      </div>
    )
  }
  if (variant === 'cards') {
    return (
      <div role="status" aria-busy="true">
        {label}
        <div className="mb-6 grid gap-2.5"><Skeleton className="h-8 w-56" /><Skeleton className="h-3.5 w-40" /></div>
        <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="rounded-[var(--radius-card)] border border-line bg-surface p-5">
              <Skeleton className="size-10 rounded-xl" /><Skeleton className="mt-4 h-4 w-28" />
            </div>
          ))}
        </div>
        <div className="grid gap-5 lg:grid-cols-2"><SkeletonPanel lines={4} /><SkeletonPanel lines={4} /></div>
      </div>
    )
  }
  if (variant === 'list') {
    return (
      <div role="status" aria-busy="true">
        {label}
        <SkeletonHeader />
        <div className="rounded-[var(--radius-card)] border border-line bg-surface p-5">
          <Skeleton className="mb-5 h-4 w-32" />
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="flex items-center gap-4 border-b border-rule py-4 last:border-0">
              <Skeleton className="h-12 w-14 rounded-xl" />
              <div className="grid grow gap-2"><Skeleton className="h-4 w-48 max-w-full" /><Skeleton className="h-3 w-64 max-w-full" /></div>
              <Skeleton className="h-6 w-24 rounded-full" />
            </div>
          ))}
        </div>
      </div>
    )
  }
  if (variant === 'table') {
    return (
      <div role="status" aria-busy="true">
        {label}
        <SkeletonHeader />
        <div className="rounded-[var(--radius-card)] border border-line bg-surface">
          <div className="flex gap-6 border-b border-line px-4 py-3">{['w-20', 'w-40', 'w-32', 'w-24'].map((w, i) => <Skeleton key={i} className={cx('h-3', w)} />)}</div>
          {Array.from({ length: 7 }, (_, i) => (
            <div key={i} className="flex items-center gap-6 border-b border-rule px-4 py-4 last:border-0">
              <Skeleton className="h-3.5 w-14" />
              <div className="grid grow gap-2"><Skeleton className="h-3.5 w-48 max-w-full" /><Skeleton className="h-3 w-32" /></div>
              <Skeleton className="hidden h-3.5 w-28 md:block" />
              <Skeleton className="h-6 w-24 rounded-full" />
            </div>
          ))}
        </div>
      </div>
    )
  }
  return (
    <div role="status" aria-busy="true">
      {label}
      <SkeletonHeader />
      <div className="grid gap-5 xl:grid-cols-[2fr_1fr]">
        <div className="grid content-start gap-5"><SkeletonPanel lines={5} /><SkeletonPanel lines={3} /></div>
        <div className="grid content-start gap-5"><SkeletonPanel lines={4} /><SkeletonPanel lines={2} /></div>
      </div>
    </div>
  )
}

export function PublicSkeleton() {
  return (
    <div className="min-h-screen bg-surface" role="status" aria-busy="true">
      <span className="sr-only">Carregando…</span>
      <div className="border-b border-line">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-6"><Skeleton className="h-8 w-28 rounded-xl" /><Skeleton className="hidden h-4 w-64 md:block" /></div>
          <Skeleton className="h-10 w-32 rounded-full" />
        </div>
      </div>
      <div className="bg-gradient-to-b from-brand-50 to-surface">
        <div className="mx-auto grid max-w-[1200px] items-center gap-12 px-4 py-16 sm:px-6 md:py-24 lg:grid-cols-[1.1fr_1fr]">
          <div className="grid gap-4">
            <Skeleton className="h-7 w-72 max-w-full rounded-full" />
            <Skeleton className="h-12 w-full" /><Skeleton className="h-12 w-4/5" />
            <SkeletonLines widths={['w-full', 'w-3/4']} />
            <Skeleton className="mt-2 h-14 w-full rounded-full" />
            <div className="flex gap-3"><Skeleton className="h-12 w-36 rounded-full" /><Skeleton className="h-12 w-36 rounded-full" /></div>
          </div>
          <div className="grid gap-4">
            {Array.from({ length: 3 }, (_, i) => (
              <div key={i} className="flex items-center gap-4 rounded-[var(--radius-sheet)] border border-line bg-surface p-6">
                <Skeleton className="size-12 rounded-xl" /><div className="grid grow gap-2"><Skeleton className="h-4 w-32" /><Skeleton className="h-3 w-full" /></div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

export function PortalSkeleton() {
  return (
    <div className="min-h-screen bg-frame" role="status" aria-busy="true">
      <span className="sr-only">Carregando…</span>
      <div className="border-b border-line bg-surface">
        <div className="mx-auto flex h-16 max-w-[1120px] items-center gap-6 px-4 sm:px-6">
          <Skeleton className="h-8 w-28 rounded-xl" />
          <div className="hidden gap-3 md:flex">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-8 w-24 rounded-full" />)}</div>
          <Skeleton className="ml-auto size-9 rounded-full" />
        </div>
      </div>
      <div className="mx-auto max-w-[1120px] px-4 py-7 sm:px-6"><Loading variant="cards" /></div>
    </div>
  )
}

export function AppShellSkeleton() {
  return (
    <div className="flex min-h-screen bg-frame" role="status" aria-busy="true">
      <span className="sr-only">Carregando…</span>
      <aside className="hidden w-60 shrink-0 flex-col gap-3 p-5 md:flex">
        <div className="mb-6 flex items-center gap-2"><Skeleton className="size-9 rounded-xl" /><Skeleton className="h-4 w-24" /></div>
        {Array.from({ length: 7 }, (_, i) => <Skeleton key={i} className="h-8 w-full rounded-lg" />)}
      </aside>
      <main className="grow p-4 md:p-6">
        <div className="mb-5 flex items-center justify-between"><Skeleton className="h-10 w-80 max-w-[60%] rounded-full" /><Skeleton className="size-9 rounded-full" /></div>
        <div className="rounded-[var(--radius-sheet)] bg-surface p-6"><Loading /></div>
      </main>
    </div>
  )
}

export function Alert({ tone = 'nota', children }: { tone?: 'nota' | 'erro' | 'ok'; children: ReactNode }) {
  const c = tone === 'erro' ? 'border-red-200 bg-red-50 text-[#831c1e]' : tone === 'ok' ? 'border-green-200 bg-green-50 text-[#04250e]' : 'border-amber-200 bg-amber-50 text-[#5c3a07]'
  return <div className={cx('rounded-[var(--radius-card)] border px-4 py-3 text-[13px]', c)} role={tone === 'erro' ? 'alert' : 'status'}>{children}</div>
}

export function Table({ header, children }: { header: ReactNode; children: ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-left">
        <thead className="text-[12px] font-medium text-muted">
          <tr className="border-b border-line">{header}</tr>
        </thead>
        <tbody className="[&>tr]:border-b [&>tr]:border-rule [&>tr:last-child]:border-0 [&>tr:hover]:bg-raised/60">{children}</tbody>
      </table>
    </div>
  )
}

export const Th = ({ children, className }: { children?: ReactNode; className?: string }) => <th className={cx('px-3 py-2.5 font-medium', className)}>{children}</th>
export const Td = ({ children, className, colSpan }: { children?: ReactNode; className?: string; colSpan?: number }) => <td colSpan={colSpan} className={cx('px-3 py-3 align-middle', className)}>{children}</td>

export function Main({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  return (
    <span className="block min-w-0">
      <span className="block font-medium">{children}</span>
      {sub && <span className="block text-[12px] text-muted">{sub}</span>}
    </span>
  )
}

export function Tabs<T extends string>({ tabs, current, onChange }: { tabs: { id: T; label: string }[]; current: T; onChange: (id: T) => void }) {
  return (
    <div className="mb-5 flex gap-1 border-b border-line" role="tablist">
      {tabs.map((a) => (
        <button
          key={a.id}
          role="tab"
          aria-selected={a.id === current}
          onClick={() => onChange(a.id)}
          className={cx('-mb-px border-b-2 px-3.5 py-2.5 font-medium transition-colors', a.id === current ? 'border-ink text-ink' : 'border-transparent text-muted hover:text-ink')}
        >
          {a.label}
        </button>
      ))}
    </div>
  )
}

export function Avatar({ name, photo, size = 'size-8', className }: { name?: string; photo?: string | null; size?: string; className?: string }) {
  const parts = String(name ?? '').trim().split(/\s+/).filter(Boolean)
  const initials = parts.length ? (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase() : '?'
  return photo
    ? <img src={photo} alt="" className={cx('shrink-0 rounded-full object-cover ring-1 ring-line', size, className)} />
    : <span className={cx('flex shrink-0 items-center justify-center rounded-full bg-brand-100 font-semibold text-brand-900', size, className)} aria-hidden="true">{initials}</span>
}

