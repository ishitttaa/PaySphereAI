import { useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { createStaffApi, publicApi } from '../api/client'
import { SessionContext, tokenIdentity } from './session'
import type { Session } from './session'

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const api = useMemo(() => {
    if (!session) return null
    return createStaffApi(session.token, () => setSession(current =>
      current?.token === session.token ? null : current))
  }, [session])

  async function signIn(email: string, password: string) {
    const response = await publicApi.login(email, password)
    setSession({ ...tokenIdentity(response.accessToken), token: response.accessToken, email: response.email })
  }

  return <SessionContext.Provider value={{ session, api, signIn, signOut: () => setSession(null) }}>
    {children}
  </SessionContext.Provider>
}
