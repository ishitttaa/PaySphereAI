import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { Storefront } from '../src/pages/Storefront'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it('shows a retryable error and no product or checkout controls when loading products fails', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')))
  render(<Storefront />)
  expect((await screen.findByRole('alert')).textContent).toContain('Backend unreachable.')
  expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy()
  expect(screen.queryByRole('button', { name: /Select/ })).toBeNull()
  expect(screen.queryByRole('heading', { name: 'Checkout' })).toBeNull()
})

function catalogueOrOrder(url: string) {
  if (url.endsWith('/products')) return Response.json({ success: true, data: [{
    id: 'fixture-product', productCode: 'FIXTURE', name: 'Fixture product', pricePaise: 500,
  }] })
  if (url.endsWith('/orders')) return Response.json({ success: true, data: {
    id: 'fixture-order', orderReference: 'ORD-FIXTURE', productName: 'Fixture product',
    razorpayOrderId: 'order_sim_fixture', amountPaise: 500, status: 'PAYMENT_INITIATED',
  } })
}

async function startCheckout() {
  render(<Storefront />)
  fireEvent.click(await screen.findByRole('button', { name: 'Select Fixture product' }))
  fireEvent.click(screen.getByRole('button', { name: 'Create order' }))
}

it('never shows a captured payment when backend verification fails', async () => {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => catalogueOrOrder(url) ?? (
    url.endsWith('/simulator/pay')
      ? Response.json({ success: true, data: { outcome: 'SUCCESS', razorpayPaymentId: 'pay_sim_fixture',
        razorpayOrderId: 'order_sim_fixture', razorpaySignature: 'fixture-signature' } })
      : Response.json({ success: false, error: 'Payment verification failed' }, { status: 400 })
  )))
  await startCheckout()
  fireEvent.click(await screen.findByRole('button', { name: 'Simulate success' }))
  expect((await screen.findByRole('alert')).textContent).toContain('Payment verification failed')
  expect(screen.queryByText('Payment captured. Signature verified.')).toBeNull()
  expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy()
})

it('records a simulator decline as a failed payment through the signed webhook route', async () => {
  const fetchFixture = vi.fn(async (url: string, _options: RequestInit) => catalogueOrOrder(url) ?? (
    url.endsWith('/simulator/pay')
      ? Response.json({ success: true, data: { outcome: 'FAILURE', razorpayPaymentId: 'pay_sim_failed_fixture',
        razorpayOrderId: 'order_sim_fixture', errorDescription: 'Simulated payment failure' } })
      : Response.json({ success: true, data: { delivered: true, eventId: 'fixture-event' } })
  ))
  vi.stubGlobal('fetch', fetchFixture)
  await startCheckout()
  fireEvent.click(await screen.findByRole('button', { name: 'Simulate failure' }))
  expect(await screen.findByText('Simulated payment failure')).toBeTruthy()
  const sent = fetchFixture.mock.calls.find(([url]) => url.endsWith('/simulator/webhook'))
  expect(JSON.parse(String(sent?.[1].body))).toMatchObject({
    eventType: 'payment.failed', paymentId: 'pay_sim_failed_fixture', amountPaise: 500,
  })
  expect(fetchFixture.mock.calls.some(([url]) => url.endsWith('/payments/verify'))).toBe(false)
})
