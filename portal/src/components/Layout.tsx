import { NavLink } from 'react-router-dom'
import { ConnectButton } from '@rainbow-me/rainbowkit'
import type { ReactNode } from 'react'

const navItems = [
  { to: '/',          label: 'Dashboard',  icon: '⬛' },
  { to: '/citizens',  label: 'Citizens',   icon: '👤' },
  { to: '/proposals', label: 'Proposals',  icon: '📋' },
  { to: '/laws',      label: 'Laws',       icon: '⚖️' },
  { to: '/propose',   label: 'New Proposal', icon: '✏️' },
]

interface LayoutProps {
  children: ReactNode
}

export default function Layout({ children }: LayoutProps) {
  return (
    <div className="min-h-screen flex flex-col">
      {/* Top bar */}
      <header className="bg-gray-900 border-b border-gray-800 px-6 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="text-white font-bold text-lg tracking-wide">
            NETWORK STATE
          </span>
          <span className="text-gray-500 text-xs uppercase tracking-widest">
            Gov Portal
          </span>
        </div>
        <ConnectButton />
      </header>

      <div className="flex flex-1">
        {/* Sidebar nav */}
        <nav className="w-56 bg-gray-900 border-r border-gray-800 py-6 flex-shrink-0">
          <ul className="space-y-1 px-3">
            {navItems.map(({ to, label, icon }) => (
              <li key={to}>
                <NavLink
                  to={to}
                  end={to === '/'}
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-3 py-2 rounded text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-indigo-700 text-white'
                        : 'text-gray-400 hover:bg-gray-800 hover:text-gray-100'
                    }`
                  }
                >
                  <span>{icon}</span>
                  {label}
                </NavLink>
              </li>
            ))}
          </ul>

          <div className="mt-8 px-4 border-t border-gray-800 pt-6">
            <p className="text-xs text-gray-600 leading-relaxed">
              Connected to Hardhat<br />
              Chain ID: 31337<br />
              RPC: localhost:8545
            </p>
          </div>
        </nav>

        {/* Main content */}
        <main className="flex-1 p-8 overflow-auto">
          {children}
        </main>
      </div>
    </div>
  )
}
