import { useState } from 'react'
import type { FormEvent } from 'react'
import type { StaffApi } from '../api/client'
import type { AuditLog, ReconciliationFinding, ReconciliationReport, RiskFlag, Settlement } from '../api/types'
import { formatCount, formatDate, money, statusName } from '../components/format'
import { DataTable, PagedTable, VisibleRows } from '../components/tables'
import type { Column } from '../components/tables'
import { Button, Card, CopyCode, EmptyState, ErrorState, Modal, StatusPill } from '../components/ui'
import { useAction } from '../hooks/useAction'

type Props = { api: StaffApi; admin: boolean; notify: (text: string) => void }

const settlementColumns: Column<Settlement>[] = [
  { label: 'Settlement ID', numeric: true, cell: row => <CopyCode value={row.razorpaySettlementId} /> },
  { label: 'Status', cell: row => <StatusPill status={row.status} /> },
  { label: 'Amount', numeric: true, cell: row => money(row.amountPaise) },
  { label: 'Fees', numeric: true, cell: row => money(row.feesPaise) },
  { label: 'Tax', numeric: true, cell: row => money(row.taxPaise) },
  { label: 'UTR', cell: row => row.utr ? <CopyCode value={row.utr} /> : '—' },
  { label: 'Settled', cell: row => formatDate(row.settledAt) },
]

export function Settlements({ api, admin, notify }: Props) {
  const [open, setOpen] = useState(false)
  const [revision, setRevision] = useState(0)
  const { run, error, busy } = useAction()

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    void run(async () => {
      const [amountPaise, feesPaise, taxPaise] = ['amountPaise', 'feesPaise', 'taxPaise'].map(field => Number(data.get(field)))
      if (![amountPaise, feesPaise, taxPaise].every(Number.isSafeInteger)) {
        throw new Error('Enter whole paise amounts within the supported range.')
      }
      const result = await api.recordSettlement({
        razorpaySettlementId: String(data.get('razorpaySettlementId')).trim(),
        amountPaise, feesPaise, taxPaise, utr: String(data.get('utr') || '').trim() || undefined,
      })
      notify(`Settlement ${result.razorpaySettlementId} recorded.`)
      setRevision(value => value + 1)
      setOpen(false)
    })
  }

  return <>
    <div className="page-heading">
      <div><h1>Settlements</h1><p>Review gateway transfers and fees.</p></div>
      {admin && <Button onClick={() => setOpen(true)}>Record settlement</Button>}
    </div>
    <Card className="table-card">
      <PagedTable key={revision} label="Settlements" load={api.settlements} columns={settlementColumns}
        empty="No settlements recorded" />
    </Card>
    {open && <Modal title="Record settlement" onClose={() => { if (!busy) setOpen(false) }}>
      <form className="form-stack" onSubmit={submit}>
        <label>Gateway settlement ID<input name="razorpaySettlementId" required /></label>
        <label>Amount (paise)<input name="amountPaise" type="number" min={1} step={1} required /></label>
        <div className="field-grid">
          <label>Fees (paise)<input name="feesPaise" type="number" min={0} defaultValue={0} required /></label>
          <label>Tax (paise)<input name="taxPaise" type="number" min={0} defaultValue={0} required /></label>
        </div>
        <label>UTR (optional)<input name="utr" /></label>
        {error !== undefined && <ErrorState error={error} />}
        <Button type="submit" disabled={busy}>{busy ? 'Recording…' : 'Record settlement'}</Button>
      </form>
    </Modal>}
  </>
}

export function RiskFlags({ api, admin, notify }: Props) {
  const [selected, setSelected] = useState<RiskFlag>()
  const [revision, setRevision] = useState(0)
  const columns: Column<RiskFlag>[] = [
    { label: 'Rule', cell: row => <code>{row.ruleCode}</code> },
    { label: 'Severity', cell: row => <StatusPill status={row.severity} /> },
    { label: 'Status', cell: row => <StatusPill status={row.status} /> },
    { label: 'Details', cell: row => row.description },
    { label: 'Entity', numeric: true, cell: row => <CopyCode value={row.entityId} /> },
    { label: 'Raised', cell: row => formatDate(row.createdAt) },
  ]
  if (admin) columns.push({ label: 'Review', cell: row =>
    <Button variant="secondary" onClick={() => setSelected(row)}>Dismiss</Button> })

  return <>
    <div className="page-heading"><div><h1>Risk flags</h1><p>Review open risk and reconciliation findings.</p></div></div>
    <Card className="table-card">
      <PagedTable key={revision} label="Open risk flags" load={api.riskFlags} columns={columns} empty="No open risk flags" />
    </Card>
    {selected && <DismissFlag api={api} flag={selected} close={() => setSelected(undefined)} done={() => {
      setSelected(undefined)
      setRevision(value => value + 1)
      notify('Risk flag dismissed.')
    }} />}
  </>
}

function DismissFlag({ api, flag, close, done }: { api: StaffApi; flag: RiskFlag; close: () => void; done: () => void }) {
  const { run, error, busy } = useAction()
  return <Modal title="Dismiss risk flag" onClose={() => { if (!busy) close() }}>
    <p>{flag.description}</p>
    <form className="form-stack" onSubmit={event => {
      event.preventDefault()
      const notes = String(new FormData(event.currentTarget).get('notes') ?? '').trim()
      void run(async () => { await api.dismissFlag(flag.id, notes || 'Dismissed by admin'); done() })
    }}>
      <label>Review notes (optional)<textarea name="notes" maxLength={500} /></label>
      {error !== undefined && <ErrorState error={error} />}
      <Button type="submit" disabled={busy}>{busy ? 'Dismissing…' : 'Dismiss flag'}</Button>
    </form>
  </Modal>
}

const findingColumns: Column<ReconciliationFinding>[] = [
  { label: 'Rule', cell: row => <code>{row.ruleCode}</code> },
  { label: 'Severity', cell: row => <StatusPill status={row.severity} /> },
  { label: 'Entity ID', numeric: true, cell: row => <CopyCode value={row.entityId} /> },
  { label: 'Finding', cell: row => row.description },
]

export function Reconciliation({ api }: { api: StaffApi }) {
  const [report, setReport] = useState<ReconciliationReport>()
  const { run, error, busy } = useAction()
  const runNow = () => { void run(async () => setReport(await api.reconcile())) }

  return <>
    <div className="page-heading">
      <div><h1>Reconciliation</h1><p>Compare gateway, payment, refund and ledger records.</p></div>
      <Button onClick={runNow} disabled={busy}>{busy ? 'Running reconciliation…' : 'Run reconciliation'}</Button>
    </div>
    {error !== undefined && <ErrorState error={error} retry={runNow} />}
    {!report && !busy && <Card><EmptyState title="Run reconciliation to view its findings" /></Card>}
    {report && <>
      <Card className="panel">
        <div className="panel-heading"><h2>Latest run</h2><span>{formatDate(report.ranAt)}</span></div>
        <dl className="value-list">
          <div><dt>Problems found</dt><dd>{formatCount(report.problemsFound)}</dd></div>
          <div><dt>New risk flags</dt><dd>{formatCount(report.newFlags)}</dd></div>
          {Object.entries(report.refundsSettled).map(([outcome, count]) =>
            <div key={outcome}><dt>Refunds · {statusName(outcome)}</dt><dd>{formatCount(count)}</dd></div>)}
          {Object.keys(report.refundsSettled).length === 0 && <div><dt>Pending refunds checked</dt><dd>0</dd></div>}
          {Object.entries(report.gatewayPayments).map(([outcome, count]) =>
            <div key={outcome}><dt>Gateway payments · {statusName(outcome)}</dt><dd>{formatCount(count)}</dd></div>)}
        </dl>
      </Card>
      <Card className="table-card stacked-card">
        <div className="table-toolbar"><h2>Findings</h2></div>
        {report.findings.length === 0 ? <EmptyState title="No discrepancies reported" /> :
          <VisibleRows rows={report.findings}>{rows => <DataTable label="Reconciliation findings"
            rows={rows} columns={findingColumns} rowKey={row => `${row.entityType}:${row.entityId}:${row.ruleCode}`} />}</VisibleRows>}
      </Card>
    </>}
  </>
}

const auditColumns: Column<AuditLog>[] = [
  { label: 'Action', cell: row => <code>{row.action}</code> },
  { label: 'Actor', cell: row => row.actorEmail ?? '—' },
  { label: 'Entity', cell: row => row.entityType ?? '—' },
  { label: 'Entity ID', numeric: true, cell: row => row.entityId ? <CopyCode value={row.entityId} /> : '—' },
  { label: 'Description', cell: row => row.description ?? '—' },
  { label: 'Recorded', cell: row => formatDate(row.createdAt) },
]

export function Audit({ api }: { api: StaffApi }) {
  return <>
    <div className="page-heading"><div><h1>Audit log</h1><p>Review recorded actions and their actors.</p></div></div>
    <Card className="table-card">
      <PagedTable label="Audit log" load={api.auditLogs} columns={auditColumns} empty="No audit events recorded" />
    </Card>
  </>
}
