import { useState } from 'react'
import type { FormEvent } from 'react'
import type { StaffApi } from '../api/client'
import type { Merchant } from '../api/types'
import { formatDate } from '../components/format'
import { DataTable, VisibleRows } from '../components/tables'
import type { Column } from '../components/tables'
import { Button, Card, CopyCode, EmptyState, ErrorState, Modal, Skeleton, StatusPill } from '../components/ui'
import { useAction } from '../hooks/useAction'
import { useResource } from '../hooks/useResource'

type Dialog = { kind: 'create' } | { kind: 'admin' | 'status'; merchant: Merchant }

export function Merchants({ api, admin, notify }: { api: StaffApi; admin: boolean; notify: (text: string) => void }) {
  const { data, error, loading, refresh } = useResource(api.merchants)
  const [dialog, setDialog] = useState<Dialog>()
  const columns: Column<Merchant>[] = [
    { label: 'Merchant', cell: row => row.name },
    { label: 'Status', cell: row => <StatusPill status={row.status} /> },
    { label: 'Merchant ID', numeric: true, cell: row => <CopyCode value={row.id} /> },
    { label: 'Onboarded', cell: row => formatDate(row.createdAt) },
  ]
  if (admin) columns.push({ label: 'Actions', cell: row => <div className="table-actions">
    {row.status === 'ACTIVE' && <Button variant="secondary" onClick={() => setDialog({ kind: 'admin', merchant: row })}>
      Add admin
    </Button>}
    <Button variant="quiet" onClick={() => setDialog({ kind: 'status', merchant: row })}>
      {row.status === 'ACTIVE' ? 'Suspend' : 'Reactivate'}
    </Button>
  </div> })

  return <>
    <div className="page-heading">
      <div><h1>Merchants</h1><p>Review merchant accounts and access status.</p></div>
      {admin && <Button onClick={() => setDialog({ kind: 'create' })}>Create merchant</Button>}
    </div>
    <Card className="table-card">
      {loading && <Skeleton />}
      {error !== undefined && <ErrorState error={error} retry={refresh} />}
      {data?.length === 0 && <EmptyState title="No merchants registered" />}
      {data && data.length > 0 && <VisibleRows rows={data}>{rows =>
        <DataTable label="Merchants" rows={rows} columns={columns} rowKey={row => row.id} />}
      </VisibleRows>}
    </Card>
    {dialog && <MerchantDialog api={api} dialog={dialog} close={() => setDialog(undefined)} done={message => {
      notify(message)
      setDialog(undefined)
      refresh()
    }} />}
  </>
}

function MerchantDialog({ api, dialog, close, done }: {
  api: StaffApi; dialog: Dialog; close: () => void; done: (text: string) => void
}) {
  const { run, error, busy } = useAction()
  const activate = dialog.kind === 'status' && dialog.merchant.status === 'SUSPENDED'
  const title = dialog.kind === 'create' ? 'Create merchant' : dialog.kind === 'admin' ? 'Add merchant admin'
    : activate ? 'Reactivate merchant' : 'Suspend merchant'

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const value = (name: string) => String(data.get(name) ?? '')
    void run(async () => {
      if (dialog.kind === 'create') {
        const created = await api.createMerchant(value('name'))
        done(`Created merchant ${created.name}.`)
      } else if (dialog.kind === 'admin') {
        const created = await api.createMerchantAdmin(dialog.merchant.id, {
          email: value('email'), fullName: value('fullName'), password: value('password'),
        })
        done(`Added merchant admin ${created.email}.`)
      } else {
        const updated = await api.updateMerchant(dialog.merchant.id, activate ? 'reactivate' : 'suspend')
        done(`${updated.name} is ${updated.status.toLowerCase()}.`)
      }
    })
  }

  return <Modal title={title} onClose={() => { if (!busy) close() }}>
    <form className="form-stack" onSubmit={submit}>
      {dialog.kind === 'create' && <label>Merchant name<input name="name" maxLength={200} required /></label>}
      {dialog.kind === 'admin' && <>
        <p>{dialog.merchant.name}</p>
        <label>Full name<input name="fullName" maxLength={100} required /></label>
        <label>Email<input name="email" type="email" maxLength={255} required /></label>
        <label>Initial password<input name="password" type="password" autoComplete="new-password"
          minLength={12} maxLength={72} required /></label>
      </>}
      {dialog.kind === 'status' && <p>{activate ? 'Restore account and catalog access for' : 'Pause account and catalog access for'} {dialog.merchant.name}.</p>}
      {error !== undefined && <ErrorState error={error} />}
      <Button type="submit" variant={dialog.kind === 'status' && !activate ? 'danger' : 'primary'} disabled={busy}>
        {busy ? 'Saving…' : title}
      </Button>
    </form>
  </Modal>
}
