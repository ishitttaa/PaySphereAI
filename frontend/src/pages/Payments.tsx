import { useState } from 'react'
import type { FormEvent } from 'react'
import type { StaffApi } from '../api/client'
import type { PaymentResponse, RefundResponse } from '../api/types'
import { formatDate, money } from '../components/format'
import { PagedTable } from '../components/tables'
import type { Column } from '../components/tables'
import { Button, Card, CopyCode, ErrorState, Modal, Skeleton, StatusPill } from '../components/ui'
import { useResource } from '../hooks/useResource'

export function Payments({ api, canRefund, notify }: { api: StaffApi; canRefund: boolean; notify: (text: string) => void }) {
  const [refund, setRefund] = useState<{ payment: PaymentResponse; key: string }>()
  const [revision, setRevision] = useState(0)
  const columns: Column<PaymentResponse>[] = [
    { label: 'Payment ID', numeric: true, cell: row => <CopyCode value={row.razorpayPaymentId} /> },
    { label: 'Status', cell: row => <StatusPill status={row.status} /> },
    { label: 'Signature', cell: row => row.signatureVerified ? 'Verified' : 'Unverified' },
    { label: 'Method', cell: row => row.method ?? '—' },
    { label: 'Amount', numeric: true, cell: row => money(row.amountPaise) },
    { label: 'Refunded', numeric: true, cell: row => money(row.amountRefundedPaise) },
    { label: 'Recorded', cell: row => formatDate(row.createdAt) },
    { label: 'Actions', cell: row => <div className="table-actions">
      <a href={`#/refunds?payment=${encodeURIComponent(row.id)}`}>Refund history</a>
      {canRefund && row.status === 'CAPTURED' && row.amountRefundedPaise < row.amountPaise &&
        <Button variant="secondary" onClick={() => setRefund({ payment: row, key: crypto.randomUUID() })}>Refund</Button>}
    </div> },
  ]

  function complete(result: RefundResponse) {
    setRefund(undefined)
    setRevision(previous => previous + 1)
    notify(`Refund ${result.id} · ${result.status === 'PENDING' ? 'Processing' : result.status.toLowerCase()}`)
  }

  return <>
    <div className="page-heading"><div><h1>Payments</h1><p>Inspect payment attempts, verification and refunds.</p></div></div>
    <Card className="table-card">
      <PagedTable key={revision} label="Payments" load={api.payments} columns={columns} empty="No payments recorded" />
    </Card>
    {refund && <RefundDialog api={api} payment={refund.payment} idempotencyKey={refund.key}
      close={() => setRefund(undefined)} complete={complete} />}
  </>
}

export function RefundDialog({ api, payment, idempotencyKey, close, complete }: {
  api: StaffApi
  payment: PaymentResponse
  idempotencyKey: string
  close: () => void
  complete: (result: RefundResponse) => void
}) {
  const [amount, setAmount] = useState('')
  const [reason, setReason] = useState('')
  const [attempted, setAttempted] = useState(false)
  const [error, setError] = useState<unknown>()
  const [busy, setBusy] = useState(false)
  const [load] = useState(() => (signal: AbortSignal) => api.refundsFor('payment', payment.id, signal))
  const history = useResource(load)
  const reserved = history.data?.reduce((total, refund) => total + (refund.status === 'PENDING' ? refund.amountPaise : 0), 0)
  const remaining = Math.max(0, payment.amountPaise - payment.amountRefundedPaise - (reserved ?? 0))
  const paise = Number(amount)
  const valid = /^\d+$/.test(amount) && Number.isSafeInteger(paise) && paise > 0 && paise <= remaining

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!valid || busy) return
    setAttempted(true)
    setBusy(true)
    setError(undefined)
    try {
      complete(await api.refund(payment.id, paise, reason.trim(), idempotencyKey))
    } catch (failure) {
      setError(failure)
    } finally {
      setBusy(false)
    }
  }

  return <Modal title="Issue refund" onClose={() => { if (!busy) close() }}>
    <div className="value-list">
      <div><span>Payment</span><CopyCode value={payment.razorpayPaymentId} /></div>
      {history.data && <div><span>Available to refund</span><strong className="numeric">{money(remaining)}</strong></div>}
    </div>
    {history.loading && <Skeleton label="Checking refundable balance" />}
    {history.error !== undefined && <ErrorState error={history.error} retry={history.refresh} />}
    {history.data && (remaining === 0 ? <p>No refundable balance remains.</p> :
      <form className="form-stack" onSubmit={event => void submit(event)}>
        <label>Refund amount (paise)
          <input value={amount} onChange={event => setAmount(event.target.value)}
            type="number" inputMode="numeric" min={1} max={remaining} step={1} readOnly={attempted} required />
        </label>
        <label>Reason (optional)
          <textarea value={reason} onChange={event => setReason(event.target.value)} maxLength={500} readOnly={attempted} />
        </label>
        {error !== undefined && <ErrorState error={error} />}
        <Button type="submit" disabled={!valid || busy}>
          {busy ? 'Submitting…' : attempted ? 'Retry refund' : 'Submit refund'}
        </Button>
      </form>)}
  </Modal>
}
