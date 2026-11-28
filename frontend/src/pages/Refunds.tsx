import { useCallback, useState } from 'react'
import type { FormEvent } from 'react'
import type { StaffApi } from '../api/client'
import type { RefundResponse } from '../api/types'
import { formatDate, money } from '../components/format'
import { DataTable, VisibleRows } from '../components/tables'
import type { Column } from '../components/tables'
import { Button, Card, CopyCode, EmptyState, ErrorState, Skeleton, StatusPill } from '../components/ui'
import { useResource } from '../hooks/useResource'

type Lookup = { type: 'payment' | 'order'; id: string }

const columns: Column<RefundResponse>[] = [
  { label: 'Refund ID', numeric: true, cell: row => <CopyCode value={row.id} /> },
  { label: 'Gateway refund', numeric: true, cell: row => row.razorpayRefundId ? <CopyCode value={row.razorpayRefundId} /> : '—' },
  { label: 'Status', cell: row => <StatusPill status={row.status} label={row.status === 'PENDING' ? 'Processing' : undefined} /> },
  { label: 'Amount', numeric: true, cell: row => money(row.amountPaise) },
  { label: 'Reason', cell: row => row.reason ?? '—' },
  { label: 'Requested', cell: row => formatDate(row.createdAt) },
]

export function Refunds({ api, paymentId }: { api: StaffApi; paymentId?: string }) {
  const [lookup, setLookup] = useState<Lookup | null>(paymentId ? { type: 'payment', id: paymentId } : null)
  const [type, setType] = useState<Lookup['type']>('payment')
  const [revision, setRevision] = useState(0)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setLookup({ type, id: String(form.get('id')).trim() })
    setRevision(value => value + 1)
  }

  return <>
    <div className="page-heading"><div><h1>Refunds</h1><p>Find refunds for a payment or order in your scope.</p></div></div>
    <Card className="table-card">
      <form className="table-toolbar lookup-form" onSubmit={submit}>
        <label>Find by
          <select value={type} onChange={event => setType(event.target.value === 'order' ? 'order' : 'payment')}>
            <option value="payment">Payment</option><option value="order">Order</option>
          </select>
        </label>
        <label>Internal {type} ID
          <input name="id" defaultValue={paymentId} autoComplete="off" required />
        </label>
        <Button type="submit">Find refunds</Button>
      </form>
      {lookup ? <RefundHistory key={revision} api={api} {...lookup} /> :
        <EmptyState title="Choose a payment or order" detail="You can also open Refund history from Payments." />}
    </Card>
  </>
}

function RefundHistory({ api, type, id }: Lookup & { api: StaffApi }) {
  const load = useCallback((signal: AbortSignal) => api.refundsFor(type, id, signal), [api, id, type])
  const { data, error, loading, refresh } = useResource(load, 30_000)
  return <>
    {loading && <Skeleton />}
    {error !== undefined && <ErrorState error={error} retry={refresh} />}
    {data?.length === 0 && <EmptyState title="No refunds match this record" />}
    {data && data.length > 0 && <VisibleRows rows={data}>{rows =>
      <DataTable label="Refund history" rows={rows} columns={columns} rowKey={row => row.id} />}
    </VisibleRows>}
  </>
}
