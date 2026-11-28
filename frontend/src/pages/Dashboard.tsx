import { ArrowDownUp, Banknote, RefreshCw, RotateCcw, ShoppingBag } from 'lucide-react'
import type { StaffApi } from '../api/client'
import { formatClock, formatCount, money } from '../components/format'
import { Button, Card, EmptyState, ErrorState, Skeleton } from '../components/ui'
import { useResource } from '../hooks/useResource'

export function Dashboard({ api, merchant }: { api: StaffApi; merchant: boolean }) {
  const { data, error, loading, refresh, updatedAt } = useResource(api.dashboard, 30_000)
  const totalAttempts = (data?.successfulPaymentsCount ?? 0) + (data?.failedPaymentsCount ?? 0)
  const metrics = data && [
    { label: 'Net revenue', value: money(data.totalRevenuePaise), detail: `${money(data.grossRevenuePaise)} gross`, icon: Banknote },
    { label: 'Captured payments', value: formatCount(data.successfulPaymentsCount),
      detail: `${formatCount(data.failedPaymentsCount)} failed`, icon: ArrowDownUp },
    { label: 'Orders', value: formatCount(data.totalOrdersCount),
      detail: `${formatCount(data.pendingOrdersCount)} pending`, icon: ShoppingBag },
    { label: 'Refunded', value: money(data.refundedAmountPaise),
      detail: `${formatCount(data.refundsCount)} ${data.refundsCount === 1 ? 'refund' : 'refunds'}`, icon: RotateCcw },
  ]

  return <>
    <div className="page-heading">
      <div><h1>Dashboard</h1><p>{merchant ? 'Payments and orders for your merchant.' : 'Payments, orders and ledger activity across merchants.'}</p></div>
      <div className="heading-actions">
        <small role="status">{loading ? 'Refreshing…' : updatedAt ? `Last updated ${formatClock(updatedAt)}` : ''}</small>
        <Button variant="secondary" disabled={loading} onClick={refresh}><RefreshCw size={16} aria-hidden="true" /> Refresh</Button>
      </div>
    </div>
    {error !== undefined && <ErrorState error={error} retry={refresh} />}
    {loading && !data && <Skeleton label="Loading dashboard" />}
    {data && metrics && <>
      <div className="metric-grid">
        {metrics.map(({ label, value, detail, icon: Icon }) => <Card key={label} className="metric">
          <div className="metric-label"><span>{label}</span><Icon aria-hidden="true" size={19} /></div>
          <strong className="metric-value">{value}</strong><span className="muted">{detail}</span>
        </Card>)}
      </div>
      <div className="dashboard-grid">
        <Card className="panel">
          <div className="panel-heading"><h2>Payment outcomes</h2><a href="#/payments">View payments</a></div>
          {totalAttempts === 0 ? <EmptyState title="No recorded payment attempts" /> : <div className="outcomes">
            <div><span>Captured</span><strong>{formatCount(data.successfulPaymentsCount)}</strong></div>
            <progress aria-label="Captured payments" value={data.successfulPaymentsCount} max={totalAttempts} />
            <div><span>Failed</span><strong>{formatCount(data.failedPaymentsCount)}</strong></div>
            <progress className="progress-danger" aria-label="Failed payments"
              value={data.failedPaymentsCount} max={totalAttempts} />
          </div>}
        </Card>
        {data.ledgerTransactionsCount !== undefined && <Card className="panel">
          <div className="panel-heading"><h2>Operations</h2><a href="#/ledger">View ledger</a></div>
          <dl className="value-list">
            <div><dt>Ledger transactions</dt><dd>{formatCount(data.ledgerTransactionsCount)}</dd></div>
            <div><dt>Settled</dt><dd>{data.settledAmountPaise === undefined ? '—' : money(data.settledAmountPaise)}</dd></div>
            <div><dt>Open risk flags</dt><dd>{data.openRiskFlagsCount ?? '—'}</dd></div>
            <div><dt>Webhook events</dt><dd>{data.webhookEventsCount ?? '—'}</dd></div>
          </dl>
        </Card>}
      </div>
    </>}
  </>
}
