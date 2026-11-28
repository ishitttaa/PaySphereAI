import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, expect, it, vi } from 'vitest'
import { createStaffApi } from '../src/api/client'
import type { PaymentResponse } from '../src/api/types'
import { Payments } from '../src/pages/Payments'

beforeAll(() => {
  if (!HTMLDialogElement.prototype.showModal) {
    HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', '') }
    HTMLDialogElement.prototype.close = function () { this.removeAttribute('open') }
  }
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('uses one idempotency key and payload across retries of a refund', async () => {
  const payment: PaymentResponse = {
    id: 'payment-id', businessOrderId: 'order-id', razorpayPaymentId: 'pay_fixture',
    razorpayOrderId: 'order_sim_fixture', status: 'CAPTURED', amountPaise: 500,
    amountRefundedPaise: 0, currency: 'INR', method: 'card',
    signatureVerified: true, international: false, createdAt: '2026-11-29T01:00:00Z',
    updatedAt: '2026-11-29T01:00:00Z',
  }
  const attempts: { key: string | null; body: BodyInit | null | undefined }[] = []
  const randomUUID = vi.spyOn(crypto, 'randomUUID')
  vi.stubGlobal('fetch', vi.fn(async (url: string, options: RequestInit) => {
    if (url.includes('/payments?')) return Response.json({
      success: true, data: { content: [payment], number: 0, totalPages: 1, totalElements: 1, first: true, last: true },
    })
    if (url.includes('/refunds/payment/')) return Response.json({ success: true, data: [] })
    attempts.push({ key: new Headers(options.headers).get('Idempotency-Key'), body: options.body })
    return attempts.length === 1
      ? Response.json({ success: false, error: 'Temporary backend failure' }, { status: 503 })
      : Response.json({ success: true, data: { id: 'refund-id', status: 'PENDING' } })
  }))

  const notify = vi.fn()
  render(<Payments api={createStaffApi('fixture-token', vi.fn())} canRefund notify={notify} />)
  fireEvent.click(await screen.findByRole('button', { name: 'Refund', exact: true }))
  fireEvent.change(await screen.findByLabelText('Refund amount (paise)'), { target: { value: '100' } })
  fireEvent.click(screen.getByRole('button', { name: 'Submit refund' }))
  expect(await screen.findByRole('alert')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Retry refund' }))
  await screen.findByRole('table', { name: 'Payments' })

  expect(randomUUID).toHaveBeenCalledTimes(1)
  expect(attempts).toHaveLength(2)
  expect(attempts[0].key).toMatch(/^[a-f0-9-]{36}$/)
  expect(attempts[1]).toEqual(attempts[0])
  expect(notify).toHaveBeenCalledWith('Refund refund-id · Processing')
})
