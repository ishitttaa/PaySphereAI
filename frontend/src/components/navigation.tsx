import { Activity, Receipt } from 'lucide-react'
import type { GatewayMode } from '../api/types'
import type { Role } from '../auth/session'
import { allowedScreens, staffScreens } from './staffRoutes'
import type { StaffScreen } from './staffRoutes'

export function Navigation({ role, mode, active, onChoose }: {
  role: Role; mode?: GatewayMode; active: StaffScreen; onChoose?: () => void
}) {
  return <nav className="staff-nav" aria-label="Staff navigation">
    {allowedScreens(role, mode).map(screen => {
      const { icon: Icon, label } = staffScreens[screen]
      return <a key={screen} href={`#/${screen}`} onClick={onChoose}
        aria-current={screen === active ? 'page' : undefined}>
        <Icon size={18} aria-hidden="true" />{label}
      </a>
    })}
  </nav>
}

export function Brand({ dark = false }: { dark?: boolean }) {
  return <a href="#/storefront" className={`brand ${dark ? 'brand--dark' : ''}`} aria-label="PaySphere storefront">
    <span className="brand-mark"><Activity size={20} strokeWidth={2.4} aria-hidden="true" /></span>
    <span>PaySphere</span>
  </a>
}

export function StorefrontLink() {
  return <a className="storefront-link" href="#/storefront"><Receipt size={16} aria-hidden="true" /> Storefront</a>
}
