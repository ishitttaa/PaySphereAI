import { useCallback, useState } from 'react'
import type { StaffApi } from '../api/client'
import type { LedgerAccount, LedgerTransactionResponse } from '../api/types'
import { formatDate, money, statusName } from '../components/format'
import { DataTable, PagedTable, VisibleRows } from '../components/tables'
import type { Column } from '../components/tables'
import { Card, CopyCode, EmptyState, ErrorState, Skeleton, StatusPill } from '../components/ui'
import { useResource } from '../hooks/useResource'

const transactionColumns: Column<LedgerTransactionResponse>[] = [
  { label: 'Transaction', numeric: true, cell: row => <CopyCode value={row.id} /> },
  { label: 'Source', cell: row => statusName(row.sourceType) },
  { label: 'Description', cell: row => row.description },
  { label: 'Posted', cell: row => <time dateTime={row.postedAt}>{formatDate(row.postedAt)}</time> },
  { label: 'Amount', numeric: true, cell: row => money(row.amountPaise) },
  { label: 'Journal entries', cell: row => <JournalEntries transaction={row} /> },
]

const accountColumns: Column<LedgerAccount>[] = [
  { label: 'Code', numeric: true, cell: row => <CopyCode value={row.code} /> },
  { label: 'Name', cell: row => row.name },
  { label: 'Type', cell: row => statusName(row.accountType) },
  { label: 'Description', cell: row => row.description ?? '—' },
]

export function Ledger({ api, platform }: { api: StaffApi; platform: boolean }) {
  const [filter, setFilter] = useState('')
  const load = useCallback((page: number, signal: AbortSignal) => api.ledgerTransactions(page, filter, signal), [api, filter])
  return <>
    <div className="page-heading"><div><h1>Ledger</h1><p>Review journal postings and their debit and credit totals.</p></div></div>
    <Card className="table-card">
      <div className="table-toolbar"><label className="inline-field">Source
        <select value={filter} onChange={event => setFilter(event.target.value)}>
          <option value="">All sources</option><option value="PAYMENT">Payment</option>
          <option value="REFUND">Refund</option><option value="ADJUSTMENT">Adjustment</option>
          {platform && <option value="SETTLEMENT">Settlement</option>}
        </select>
      </label></div>
      <PagedTable key={filter} label="Ledger transactions" load={load} columns={transactionColumns}
        empty="No journal postings match this view" />
    </Card>
    {platform && <LedgerAccounts api={api} />}
  </>
}

function LedgerAccounts({ api }: { api: StaffApi }) {
  const { data, error, loading, refresh } = useResource(api.ledgerAccounts)
  return <Card className="table-card stacked-card">
    <div className="table-toolbar"><h2>Chart of accounts</h2></div>
    {loading && <Skeleton />}
    {error !== undefined && <ErrorState error={error} retry={refresh} />}
    {data?.length === 0 && <EmptyState title="No ledger accounts" />}
    {data && data.length > 0 && <VisibleRows rows={data}>{rows =>
      <DataTable label="Ledger accounts" rows={rows} columns={accountColumns} rowKey={row => row.id} />}
    </VisibleRows>}
  </Card>
}

function JournalEntries({ transaction }: { transaction: LedgerTransactionResponse }) {
  const totals = transaction.entries.reduce((sum, entry) => {
    sum[entry.entryType] += entry.amountPaise
    return sum
  }, { DEBIT: 0, CREDIT: 0 })
  const balanced = transaction.entries.length > 0 && totals.DEBIT === totals.CREDIT
  return <details className="journal">
    <summary>{transaction.entries.length} entries</summary>
    <div className="journal-body">
      {transaction.entries.map(entry => <div className="journal-line" key={entry.id}>
        <strong className={entry.entryType === 'DEBIT' ? 'ledger-debit' : 'ledger-credit'}>
          {entry.entryType === 'DEBIT' ? 'DR' : 'CR'}
        </strong>
        <span title={entry.accountCode}>{entry.accountName}</span>
        <strong className="numeric">{money(entry.amountPaise)}</strong>
      </div>)}
      <div className="journal-totals">
        <span>DR {money(totals.DEBIT)} · CR {money(totals.CREDIT)}</span>
        <StatusPill status={balanced ? 'PAID' : 'FAILED'} label={balanced ? 'Balanced (DR = CR)' : 'Needs review'} />
      </div>
    </div>
  </details>
}
