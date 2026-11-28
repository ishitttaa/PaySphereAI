import {
  ArrowDownUp, BookOpen, Building2, FileText, FlaskConical, LayoutDashboard,
  ListChecks, RotateCcw, ShieldAlert, ShoppingBag, Wallet,
} from 'lucide-react'
import type { GatewayMode } from '../api/types'
import { isPlatform, isPlatformAdmin } from '../auth/session'
import type { Role } from '../auth/session'

export const staffScreens = {
  dashboard: { label: 'Dashboard', icon: LayoutDashboard },
  orders: { label: 'Orders', icon: ShoppingBag },
  payments: { label: 'Payments', icon: ArrowDownUp },
  refunds: { label: 'Refunds', icon: RotateCcw },
  ledger: { label: 'Ledger', icon: BookOpen },
  settlements: { label: 'Settlements', icon: Wallet },
  risk: { label: 'Risk flags', icon: ShieldAlert },
  reconciliation: { label: 'Reconciliation', icon: ListChecks },
  audit: { label: 'Audit log', icon: FileText },
  merchants: { label: 'Merchants', icon: Building2 },
  simulator: { label: 'Simulator console', icon: FlaskConical },
}

export type StaffScreen = keyof typeof staffScreens
const merchantScreens: StaffScreen[] = ['dashboard', 'orders', 'payments', 'refunds', 'ledger']

export function allowedScreens(role: Role, mode?: GatewayMode): StaffScreen[] {
  if (isPlatformAdmin(role)) {
    const all = Object.keys(staffScreens) as StaffScreen[]
    return all.filter(screen => screen !== 'simulator' || mode === 'SIMULATOR')
  }
  return isPlatform(role) ? [...merchantScreens, 'settlements', 'risk', 'merchants'] : merchantScreens
}
