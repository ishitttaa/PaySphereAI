import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowRight, CreditCard, Layers, ShoppingBag } from 'lucide-react'
import { publicApi } from '../api/client'
import { openCheckout } from '../api/razorpay'
import type { OrderResponse, PaymentResponse, Product, SimulatorPayment, VerificationRequest } from '../api/types'
import { Button, Card, CopyCode, EmptyState, ErrorState, Skeleton, StatusPill } from '../components/ui'
import { money } from '../components/format'
import { VisibleRows } from '../components/tables'
import { useResource } from '../hooks/useResource'

type PendingResult =
  | { type: 'verify'; verification: VerificationRequest }
  | { type: 'failed'; payment: Extract<SimulatorPayment, { outcome: 'FAILURE' }>; amountPaise: number }

export function Storefront() {
  const { data, error, loading, refresh } = useResource(publicApi.products)
  const [selected, select] = useState<Product | null>(null)

  return <div className="storefront">
    <div className="storefront-heading">
      <span className="feature-icon"><ShoppingBag size={27} aria-hidden="true" /></span>
      <h1>Storefront</h1>
      <p>Choose a product to start checkout.</p>
    </div>
    {error !== undefined && <ErrorState error={error} retry={refresh} />}
    {loading && <Skeleton label="Loading products" />}
    {data?.length === 0 && <EmptyState title="No products are available" detail="Check back later." />}
    {data && data.length > 0 && <VisibleRows rows={data} initialSize={6}>
      {products => <div className="product-grid">{products.map(product => <Card key={product.id} className="product-card">
        <span className="feature-icon"><Layers size={21} aria-hidden="true" /></span>
        <h2>{product.name}</h2>
        {product.description && <p>{product.description}</p>}
        <div className="product-buy">
          <strong className="numeric">{money(product.pricePaise)}</strong>
          <Button variant="secondary" onClick={() => select(product)} aria-label={`Select ${product.name}`}>
            Select <ArrowRight size={15} aria-hidden="true" />
          </Button>
        </div>
      </Card>)}</div>}
    </VisibleRows>}
    {selected && <Checkout key={selected.id} product={selected} />}
  </div>
}

function Checkout({ product }: { product: Product }) {
  const heading = useRef<HTMLHeadingElement>(null)
  const [order, setOrder] = useState<OrderResponse>()
  const [payment, setPayment] = useState<PaymentResponse>()
  const [failed, setFailed] = useState<Extract<SimulatorPayment, { outcome: 'FAILURE' }>>()
  const [pending, setPending] = useState<PendingResult>()
  const [international, setInternational] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>()

  useEffect(() => heading.current?.focus(), [])

  async function run(work: () => Promise<void>) {
    setError(undefined)
    setBusy(true)
    try {
      await work()
    } catch (failure) {
      setError(failure)
    } finally {
      setBusy(false)
    }
  }

  async function createOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    function optional(name: string) {
      return String(form.get(name) ?? '').trim() || undefined
    }
    await run(async () => {
      const result = await publicApi.createOrder({
        productCode: product.productCode,
        customerName: optional('customerName'),
        customerEmail: optional('customerEmail'),
        customerPhone: optional('customerPhone'),
      })
      setOrder(result)
    })
  }

  async function settle(result: PendingResult) {
    if (result.type === 'verify') {
      setPayment(await publicApi.verify(result.verification))
    } else {
      const attempt = result.payment
      const delivery = await publicApi.simulatorWebhook({
        eventType: 'payment.failed',
        paymentId: attempt.razorpayPaymentId,
        razorpayOrderId: attempt.razorpayOrderId,
        amountPaise: result.amountPaise,
        eventId: `evt_failure_${attempt.razorpayPaymentId}`,
      })
      if (!delivery.delivered) throw new Error('The simulator could not record the failed payment.')
      setFailed(attempt)
    }
    setPending(undefined)
  }

  async function pay(outcome: 'SUCCESS' | 'FAILURE') {
    if (!order?.razorpayOrderId) return
    const id = order.razorpayOrderId
    await run(async () => {
      setFailed(undefined)
      let result: PendingResult
      if (id.startsWith('order_sim_')) {
        const attempt = await publicApi.simulatePayment(id, outcome, international)
        result = attempt.outcome === 'SUCCESS'
          ? { type: 'verify', verification: {
            razorpayOrderId: attempt.razorpayOrderId,
            razorpayPaymentId: attempt.razorpayPaymentId,
            razorpaySignature: attempt.razorpaySignature,
          } }
          : { type: 'failed', payment: attempt, amountPaise: order.amountPaise }
      } else {
        if (!order.razorpayKeyId) throw new Error('The gateway public key is missing from the order.')
        const verification = await openCheckout(order.razorpayKeyId, id)
        if (!verification) return
        result = { type: 'verify', verification }
      }
      setPending(result)
      await settle(result)
    })
  }

  const simulator = order?.razorpayOrderId?.startsWith('order_sim_')
  const completed = payment?.status === 'CAPTURED' && payment.signatureVerified

  return <Card className="checkout">
    <div className="panel-heading">
      <div>
        <h2 tabIndex={-1} ref={heading}>Checkout</h2>
        <p>{order?.productName ?? product.name}</p>
      </div>
      <strong className="numeric">{money(order?.amountPaise ?? product.pricePaise)}</strong>
    </div>
    {error !== undefined && <ErrorState error={error} retry={pending ? () => { void run(() => settle(pending)) } : undefined} />}
    {!order && <form className="form-stack" onSubmit={event => void createOrder(event)}>
      <div className="field-grid">
        <label>Name (optional)<input name="customerName" autoComplete="name" maxLength={100} /></label>
        <label>Email (optional)<input name="customerEmail" type="email" autoComplete="email" maxLength={255} /></label>
        <label>Phone (optional)<input name="customerPhone" type="tel" autoComplete="tel" pattern="[+]?[0-9]{10,15}" /></label>
      </div>
      <Button type="submit" disabled={busy}>{busy ? 'Creating order…' : 'Create order'}<ArrowRight size={16} aria-hidden="true" /></Button>
    </form>}
    {order && <div className="checkout-details">
      <div className="order-summary">
        <span>Order <CopyCode value={order.orderReference} /></span>
        <StatusPill status={completed ? 'PAYMENT_CAPTURED' : failed ? 'PAYMENT_FAILED' : order.status} />
      </div>
      {!order.razorpayOrderId && <ErrorState error={new Error('The order does not have a gateway reference.')} />}
      {payment && <div className={`checkout-result ${completed ? 'checkout-result--success' : ''}`} role="status">
        <StatusPill status={payment.status} />
        <span>{completed ? 'Payment captured. Signature verified.' : 'The backend returned this payment status.'}</span>
        <CopyCode value={payment.razorpayPaymentId} />
      </div>}
      {failed && <div className="checkout-result checkout-result--failure" role="status">
        <StatusPill status="FAILED" /><span>{failed.errorDescription}</span><CopyCode value={failed.razorpayPaymentId} />
      </div>}
      {order.razorpayOrderId && !payment && !pending && <>
        {simulator && <label className="checkbox">
          <input type="checkbox" checked={international} onChange={event => setInternational(event.target.checked)} />
          International card
        </label>}
        <div className="button-row">
          <Button disabled={busy} onClick={() => void pay('SUCCESS')}>
            <CreditCard size={17} aria-hidden="true" />
            {busy ? 'Waiting for payment…' : simulator ? 'Simulate success' : 'Pay with Razorpay'}
          </Button>
          {simulator && <Button variant="secondary" disabled={busy} onClick={() => void pay('FAILURE')}>
            Simulate failure
          </Button>}
        </div>
      </>}
      {pending && busy && <p role="status">Recording payment outcome…</p>}
    </div>}
  </Card>
}
