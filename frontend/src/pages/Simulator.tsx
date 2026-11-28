import { useState } from 'react'
import type { FormEvent } from 'react'
import type { StaffApi } from '../api/client'
import type { RefundMode, WebhookEventType } from '../api/types'
import { Button, Card, CopyCode, ErrorState, StatusPill } from '../components/ui'
import { useAction } from '../hooks/useAction'

const refundModes: RefundMode[] = ['NORMAL', 'TIMEOUT_AFTER_SUCCESS', 'TIMEOUT_NO_EFFECT']
const events: WebhookEventType[] = ['payment.captured', 'payment.failed', 'refund.processed', 'refund.failed']

export function Simulator({ api }: { api: StaffApi }) {
  const [mode, setMode] = useState<RefundMode>('NORMAL')
  const [acceptedMode, setAcceptedMode] = useState<RefundMode>()
  const [eventType, setEventType] = useState<WebhookEventType>('payment.failed')
  const [delivery, setDelivery] = useState<{ eventId: string; delivered: boolean }>()
  const modeAction = useAction()
  const webhookAction = useAction()
  const isRefund = eventType.startsWith('refund')

  function sendWebhook(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const amountPaise = Number(data.get('amountPaise'))
    const value = (key: string) => String(data.get(key) ?? '').trim() || undefined
    void webhookAction.run(async () => {
      if (!Number.isSafeInteger(amountPaise) || amountPaise < 1) throw new Error('Enter a positive whole paise amount.')
      const result = await api.webhook({
        eventType, amountPaise, paymentId: value('paymentId') ?? '',
        refundId: value('refundId'), razorpayOrderId: value('razorpayOrderId'), eventId: value('eventId'),
      })
      setDelivery(result)
    })
  }

  return <>
    <div className="page-heading"><div><h1>Simulator console</h1><p>Send signed test events and configure simulated refund outcomes.</p></div></div>
    <div className="dashboard-grid">
      <Card className="panel">
        <h2>Send webhook</h2>
        <form className="form-stack" onSubmit={sendWebhook}>
          <label>Event type<select value={eventType} onChange={event => setEventType(event.target.value as WebhookEventType)}>
            {events.map(type => <option key={type} value={type}>{type}</option>)}
          </select></label>
          <label>Gateway payment ID<input name="paymentId" required /></label>
          {isRefund ? <label key="refund">Gateway refund ID<input name="refundId" required /></label>
            : <label key="order">Gateway order ID<input name="razorpayOrderId" required /></label>}
          <label>Amount (paise)<input name="amountPaise" type="number" min={1} step={1} required /></label>
          <label>Event ID (optional)<input name="eventId" /></label>
          {webhookAction.error !== undefined && <ErrorState error={webhookAction.error} />}
          <Button type="submit" disabled={webhookAction.busy}>{webhookAction.busy ? 'Sending…' : 'Send webhook'}</Button>
        </form>
        {delivery && <div className="checkout-result" role="status">
          <StatusPill status={delivery.delivered ? 'PROCESSED' : 'FAILED'} label={delivery.delivered ? 'Delivered' : 'Failed'} />
          <CopyCode value={delivery.eventId} />
        </div>}
      </Card>
      <Card className="panel">
        <h2>Refund mode</h2>
        <form className="form-stack" onSubmit={event => {
          event.preventDefault()
          void modeAction.run(async () => setAcceptedMode((await api.refundMode(mode)).mode))
        }}>
          <label>Outcome<select value={mode} onChange={event => setMode(event.target.value as RefundMode)}>
            {refundModes.map(value => <option value={value} key={value}>{value}</option>)}
          </select></label>
          {modeAction.error !== undefined && <ErrorState error={modeAction.error} />}
          <Button type="submit" disabled={modeAction.busy}>{modeAction.busy ? 'Saving…' : 'Set refund mode'}</Button>
          {acceptedMode && <p role="status">Current mode <code>{acceptedMode}</code></p>}
        </form>
      </Card>
    </div>
  </>
}
