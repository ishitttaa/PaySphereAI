import { useCallback, useState } from 'react'
import type { StaffApi } from '../api/client'
import { orderStatuses } from '../api/types'
import type { OrderResponse, OrderStatus } from '../api/types'
import { formatDate, money, statusName } from '../components/format'
import { PagedTable } from '../components/tables'
import type { Column } from '../components/tables'
import { Card, CopyCode, StatusPill } from '../components/ui'

const columns: Column<OrderResponse>[] = [
  { label: 'Reference', numeric: true, cell: row => <CopyCode value={row.orderReference} /> },
  { label: 'Order ID', numeric: true, cell: row => <CopyCode value={row.id} /> },
  { label: 'Product', cell: row => row.productName },
  { label: 'Customer', cell: row => row.customerName ?? row.customerEmail ?? '—' },
  { label: 'Status', cell: row => <StatusPill status={row.status} /> },
  { label: 'Amount', numeric: true, cell: row => money(row.amountPaise) },
  { label: 'Placed', cell: row => formatDate(row.createdAt) },
]

export function Orders({ api }: { api: StaffApi }) {
  const [filter, setFilter] = useState<OrderStatus | ''>('')
  const load = useCallback((page: number, signal: AbortSignal) => api.orders(page, filter || undefined, signal),
    [api, filter])
  return <>
    <div className="page-heading"><div><h1>Orders</h1><p>Track checkout and payment status.</p></div></div>
    <Card className="table-card">
      <div className="table-toolbar"><label className="inline-field">Status
        <select value={filter} onChange={event => setFilter(event.target.value as OrderStatus | '')}>
          <option value="">All statuses</option>
          {orderStatuses.map(value => <option key={value} value={value}>{statusName(value)}</option>)}
        </select>
      </label></div>
      <PagedTable key={filter} label="Orders" load={load} columns={columns} empty="No orders match this view" />
    </Card>
  </>
}
