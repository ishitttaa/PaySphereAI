import { createContext, useContext } from 'react'
import type { StaffApi } from '../api/client'

export const roles = ['PLATFORM_ADMIN', 'PLATFORM_OPERATOR', 'MERCHANT_ADMIN', 'MERCHANT_OPERATOR'] as const
export type Role = typeof roles[number]

export interface Session {
  token: string
  email: string
  role: Role
  merchantId?: string
}

interface SessionContextValue {
  session: Session | null
  api: StaffApi | null
  signIn: (email: string, password: string) => Promise<void>
  signOut: () => void
}

export const SessionContext = createContext<SessionContextValue | null>(null)

export function tokenIdentity(token: string): Pick<Session, 'role' | 'merchantId'> {
  const payload = token.split('.')[1]
  if (!payload) throw new Error('The backend returned an invalid access token.')
  const base64 = payload.replaceAll('-', '+').replaceAll('_', '/').padEnd(Math.ceil(payload.length / 4) * 4, '=')
  const claims: { roles?: unknown; merchantId?: unknown } = JSON.parse(
    new TextDecoder().decode(Uint8Array.from(atob(base64), character => character.charCodeAt(0))),
  )
  const assigned = claims.roles
  const role = Array.isArray(assigned) ? roles.find(candidate => assigned.includes(candidate)) : undefined
  if (!role) throw new Error('This account has no supported staff role.')
  return { role, merchantId: typeof claims.merchantId === 'string' ? claims.merchantId : undefined }
}

export const isPlatform = (role: Role) => role === 'PLATFORM_ADMIN' || role === 'PLATFORM_OPERATOR'
export const isPlatformAdmin = (role: Role) => role === 'PLATFORM_ADMIN'
export const roleLabel = (role: Role) => ({
  PLATFORM_ADMIN: 'Platform administrator',
  PLATFORM_OPERATOR: 'Platform operator',
  MERCHANT_ADMIN: 'Merchant administrator',
  MERCHANT_OPERATOR: 'Merchant operator',
})[role]

export function useSession() {
  const context = useContext(SessionContext)
  if (!context) throw new Error('Session provider is unavailable.')
  return context
}
