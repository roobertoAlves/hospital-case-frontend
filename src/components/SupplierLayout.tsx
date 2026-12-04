import { KeyRound, LogOut } from 'lucide-react'
import { NavLink, Outlet, useNavigate } from 'react-router'
import { initials } from '../lib/format'
import { useSession } from '../lib/session'
import { Logo } from './Logo'

/** Shell of the supplier portal: one area, no clinic menu. */
export function SupplierLayout() {
  const { user, logout } = useSession()
  const navigate = useNavigate()
  return (
    <div className="min-h-screen bg-frame">
      <header className="sticky top-0 z-30 border-b border-line bg-surface/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-[1120px] items-center gap-4 px-4 sm:px-6">
          <NavLink to="/fornecedor" aria-label="Portal do fornecedor"><Logo subtitle={false} /></NavLink>
          <span className="hidden rounded-full bg-brand-50 px-3 py-1 text-[13px] font-medium text-brand-900 sm:inline">Portal do fornecedor</span>
          <div className="ml-auto flex items-center gap-1">
            <span className="mr-2 hidden text-[13px] text-muted md:inline">{user?.nome}</span>
            <span className="mr-1 hidden size-9 items-center justify-center rounded-full bg-brand-100 text-[12px] font-semibold text-brand-900 sm:flex" title={user?.nome}>{initials(user?.nome)}</span>
            <button className="rounded-lg p-2 text-muted hover:bg-raised hover:text-ink" title="Trocar senha" aria-label="Trocar senha" onClick={() => navigate('/trocar-senha')}><KeyRound className="size-5" /></button>
            <button className="rounded-lg p-2 text-muted hover:bg-raised hover:text-negative" title="Sair" aria-label="Sair" onClick={async () => { await logout(); navigate('/') }}><LogOut className="size-5" /></button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-[1120px] px-4 py-7 sm:px-6"><Outlet /></main>
    </div>
  )
}
