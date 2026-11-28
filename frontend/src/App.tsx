import { useEffect, useState } from 'react'
import { FlaskConical, LogOut, Menu, Moon, Sun } from 'lucide-react'
import { publicApi } from './api/client'
import type { StaffApi } from './api/client'
import { isPlatform, isPlatformAdmin, roleLabel, useSession } from './auth/session'
import { SessionProvider } from './auth/SessionProvider'
import type { Role } from './auth/session'
import { Brand, Navigation, StorefrontLink } from './components/navigation'
import { allowedScreens, staffScreens } from './components/staffRoutes'
import type { StaffScreen } from './components/staffRoutes'
import { Badge, Button, Card, EmptyState, Modal, Toast } from './components/ui'
import { useResource } from './hooks/useResource'
import { useTheme } from './hooks/useTheme'
import { Dashboard } from './pages/Dashboard'
import { Ledger } from './pages/Ledger'
import { Login } from './pages/Login'
import { Merchants } from './pages/Merchants'
import { Audit, Reconciliation, RiskFlags, Settlements } from './pages/Operations'
import { Orders } from './pages/Orders'
import { Payments } from './pages/Payments'
import { Refunds } from './pages/Refunds'
import { Simulator } from './pages/Simulator'
import { Storefront } from './pages/Storefront'

function currentRoute(): { name: StaffScreen | 'storefront' | 'login'; query: URLSearchParams } {
  const [name, query] = window.location.hash.replace(/^#\/?/, '').split('?', 2)
  const screen = Object.hasOwn(staffScreens, name) ? name as StaffScreen : undefined
  return { name: screen ?? (name === 'login' ? 'login' : 'storefront'), query: new URLSearchParams(query) }
}

function Shell() {
  const [route, setRoute] = useState(currentRoute)
  const [drawer, setDrawer] = useState(false)
  const [notice, setNotice] = useState('')
  const { session, api, signOut } = useSession()
  const { theme, toggleTheme } = useTheme()
  const health = useResource(publicApi.health, 60_000)
  const mode = health.data?.gatewayMode
  const routeName = route.name
  const publicPage = routeName === 'storefront' || routeName === 'login'
  const staff = !publicPage && session && api
  const requested: StaffScreen = publicPage ? 'dashboard' : routeName

  useEffect(() => {
    const update = () => {
      setRoute(currentRoute())
      setDrawer(false)
    }
    window.addEventListener('hashchange', update)
    return () => window.removeEventListener('hashchange', update)
  }, [])

  useEffect(() => {
    if (!publicPage && !session) window.location.hash = '/login'
  }, [publicPage, session])

  useEffect(() => {
    const label = route.name === 'storefront' ? 'Storefront' : route.name === 'login'
      ? 'Staff sign in' : staffScreens[route.name].label
    document.title = `${label} · PaySphere`
  }, [route.name])

  function leave() {
    signOut()
    setNotice('')
    window.location.hash = '/login'
  }

  const canOpen = session && allowedScreens(session.role, mode).includes(requested)
  const closeDrawer = () => setDrawer(false)

  return <div className={staff ? 'app-shell app-shell--staff' : 'app-shell'}>
    <a className="skip-link" href="#main-content" onClick={event => {
      event.preventDefault()
      document.getElementById('main-content')?.focus()
    }}>Skip to content</a>
    {staff && session && <aside className="sidebar">
      <Brand dark />
      <Navigation role={session.role} mode={mode} active={requested} />
      <div className="sidebar-footer">
        <StorefrontLink />
        <div className="session-identity"><strong title={session.email}>{session.email}</strong>
          <span>{roleLabel(session.role)}</span></div>
      </div>
    </aside>}
    <div className="workspace">
      <header className={staff ? 'topbar topbar--staff' : 'topbar'}>
        <div className="topbar-inner">
          <div className="topbar-title">
            {staff && <button className="icon-button mobile-menu" type="button" aria-label="Open navigation"
              onClick={() => setDrawer(true)}><Menu size={21} aria-hidden="true" /></button>}
            <div className={staff ? 'mobile-brand' : ''}><Brand /></div>
            {staff && <span className="workspace-label">Operations console</span>}
          </div>
          <div className="topbar-actions">
            {mode === 'SIMULATOR' && <Badge><FlaskConical aria-hidden="true" size={14} /> SIMULATOR</Badge>}
            {mode === 'TEST' && <Badge tone="neutral">TEST GATEWAY</Badge>}
            {mode === 'LIVE' && <Badge tone="danger">LIVE</Badge>}
            {!mode && <Badge tone="neutral">{health.loading ? 'Checking gateway' : 'Gateway unavailable'}</Badge>}
            <button className="icon-button theme-button" type="button" onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Use light theme' : 'Use dark theme'}>
              {theme === 'dark' ? <Sun size={19} aria-hidden="true" /> : <Moon size={19} aria-hidden="true" />}
            </button>
            {staff && <Button className="desktop-signout" variant="quiet" onClick={leave}>
              <LogOut size={16} aria-hidden="true" /> Sign out
            </Button>}
            {publicPage && route.name !== 'login' && <a className="header-link" href={session ? '#/dashboard' : '#/login'}>
              {session ? 'Dashboard' : 'Staff sign in'}
            </a>}
            {route.name === 'login' && <a className="header-link" href="#/storefront">Storefront</a>}
          </div>
        </div>
      </header>
      <main id="main-content" tabIndex={-1} className={staff ? 'main-content staff-content' : 'main-content'}>
        {route.name === 'storefront' && <Storefront />}
        {(route.name === 'login' || (!publicPage && !session)) &&
          <Login done={() => { window.location.hash = '/dashboard' }} />}
        {staff && api && session && canOpen &&
          <StaffPage key={`${requested}?${route.query}`} screen={requested} api={api} role={session.role}
            paymentId={route.query.get('payment') ?? undefined} notify={setNotice} />}
        {staff && !canOpen && <Card>
          <EmptyState title="This screen is unavailable for your session" />
          <div className="centered-link"><a href="#/dashboard">Go to dashboard</a></div>
        </Card>}
      </main>
      <Toast message={notice} dismiss={() => setNotice('')} />
    </div>
    {drawer && staff && session && <Modal title="Navigation" onClose={closeDrawer} className="modal--drawer">
      <div className="mobile-nav">
        <Navigation role={session.role} mode={mode} active={requested} onChoose={closeDrawer} />
        <StorefrontLink />
        <Button variant="secondary" onClick={leave}><LogOut size={16} aria-hidden="true" /> Sign out</Button>
      </div>
    </Modal>}
  </div>
}

function StaffPage({ screen, api, role, paymentId, notify }: {
  screen: StaffScreen; api: StaffApi; role: Role; paymentId?: string; notify: (message: string) => void
}) {
  const platform = isPlatform(role)
  const admin = isPlatformAdmin(role)
  const props = { api, admin, notify }
  switch (screen) {
    case 'dashboard': return <Dashboard api={api} merchant={!platform} />
    case 'orders': return <Orders api={api} />
    case 'payments': return <Payments api={api} canRefund={admin} notify={notify} />
    case 'refunds': return <Refunds api={api} paymentId={paymentId} />
    case 'ledger': return <Ledger api={api} platform={platform} />
    case 'settlements': return <Settlements {...props} />
    case 'risk': return <RiskFlags {...props} />
    case 'reconciliation': return <Reconciliation api={api} />
    case 'audit': return <Audit api={api} />
    case 'merchants': return <Merchants {...props} />
    case 'simulator': return <Simulator api={api} />
  }
}

export default function App() {
  return <SessionProvider><Shell /></SessionProvider>
}
