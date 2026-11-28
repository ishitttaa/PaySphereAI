import { useCallback, useState } from 'react'
import type { ReactNode } from 'react'
import type { Page } from '../api/types'
import { useResource } from '../hooks/useResource'
import { formatCount } from './format'
import { Button, EmptyState, ErrorState, Skeleton } from './ui'

export interface Column<T> {
  label: string
  cell: (row: T) => ReactNode
  numeric?: boolean
}

export function DataTable<T>({ label, rows, columns, rowKey }: {
  label: string
  rows: T[]
  columns: Column<T>[]
  rowKey: (row: T) => string
}) {
  return <div className="table-scroll" tabIndex={0} role="region" aria-label={label}>
    <table>
      <caption className="sr-only">{label}</caption>
      <thead><tr>{columns.map(column =>
        <th key={column.label} scope="col" className={column.numeric ? 'numeric' : undefined}>{column.label}</th>)}</tr></thead>
      <tbody>{rows.map(row => <tr key={rowKey(row)}>
        {columns.map(column => <td key={column.label} className={column.numeric ? 'numeric' : undefined}>
          {column.cell(row)}
        </td>)}
      </tr>)}</tbody>
    </table>
  </div>
}

export function PagedTable<T extends { id: string }>({ label, load, columns, empty }: {
  label: string
  load: (page: number, signal: AbortSignal) => Promise<Page<T>>
  columns: Column<T>[]
  empty: string
}) {
  const [page, setPage] = useState(0)
  const loadPage = useCallback((signal: AbortSignal) => load(page, signal), [load, page])
  const { data, error, loading, refresh } = useResource(loadPage)

  return <>
    {error !== undefined && <ErrorState error={error} retry={refresh} />}
    {loading && <Skeleton />}
    {!loading && data?.content.length === 0 && <EmptyState title={empty} />}
    {!loading && data && data.content.length > 0 && <DataTable label={label} rows={data.content}
      columns={columns} rowKey={row => row.id} />}
    {data && (data.totalPages > 1 || page > 0) && <nav className="pagination" aria-label={`${label} pages`}>
      <span>{formatCount(data.totalElements)} records · Page {page + 1} of {data.totalPages || 1}</span>
      <div>
        <Button variant="secondary" disabled={loading || page === 0} onClick={() => setPage(page - 1)}>Previous</Button>
        <Button variant="secondary" disabled={loading || data.last} onClick={() => setPage(page + 1)}>Next</Button>
      </div>
    </nav>}
  </>
}

export function VisibleRows<T>({ rows, children, initialSize = 15 }: {
  rows: T[]
  children: (visibleRows: T[]) => ReactNode
  initialSize?: number
}) {
  const [shown, setShown] = useState(initialSize)
  return <>
    {children(rows.slice(0, shown))}
    {rows.length > shown && <div className="pagination">
      <span>{shown} of {formatCount(rows.length)} shown</span>
      <Button variant="secondary" onClick={() => setShown(shown + initialSize)}>Load more</Button>
    </div>}
  </>
}
