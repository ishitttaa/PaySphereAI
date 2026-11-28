import { useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowRight, LockKeyhole } from 'lucide-react'
import { useSession } from '../auth/session'
import { Button, Card, ErrorState } from '../components/ui'

export function Login({ done }: { done: () => void }) {
  const { signIn } = useSession()
  const [error, setError] = useState<unknown>()
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setBusy(true)
    setError(undefined)
    try {
      await signIn(String(form.get('email')), String(form.get('password')))
      done()
    } catch (failure) {
      setError(failure)
    } finally {
      setBusy(false)
    }
  }

  return <div className="login-layout">
    <Card className="login-panel">
      <span className="feature-icon"><LockKeyhole size={23} aria-hidden="true" /></span>
      <h1>Staff sign in</h1>
      <p>Sign in with your PaySphere staff or merchant account.</p>
      <form className="form-stack" onSubmit={event => void submit(event)}>
        <label>Email<input name="email" type="email" autoComplete="username" required /></label>
        <label>Password<input name="password" type="password" autoComplete="current-password" required /></label>
        {error !== undefined && <ErrorState error={error} />}
        <Button type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}<ArrowRight size={16} aria-hidden="true" /></Button>
      </form>
    </Card>
  </div>
}
