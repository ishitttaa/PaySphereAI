import type { VerificationRequest } from './types'

interface CheckoutResponse {
  razorpay_order_id: string
  razorpay_payment_id: string
  razorpay_signature: string
}

interface CheckoutOptions {
  key: string
  order_id: string
  handler: (response: CheckoutResponse) => void
  modal: { ondismiss: () => void }
}

type RazorpayConstructor = new (options: CheckoutOptions) => { open: () => void }
type CheckoutWindow = Window & { Razorpay?: RazorpayConstructor }

let loading: Promise<RazorpayConstructor> | undefined

function loadCheckout(): Promise<RazorpayConstructor> {
  const host = window as CheckoutWindow
  if (host.Razorpay) return Promise.resolve(host.Razorpay)
  loading ??= new Promise<RazorpayConstructor>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'https://checkout.razorpay.com/v1/checkout.js'
    script.async = true
    script.onload = () => host.Razorpay ? resolve(host.Razorpay) : reject(new Error('Razorpay Checkout is unavailable.'))
    script.onerror = () => reject(new Error('Razorpay Checkout could not load.'))
    document.head.append(script)
  }).catch(error => {
    loading = undefined
    throw error
  })
  return loading
}

export async function openCheckout(key: string, gatewayOrderId: string): Promise<VerificationRequest | null> {
  const Razorpay = await loadCheckout()
  return new Promise(resolve => {
    new Razorpay({
      key,
      order_id: gatewayOrderId,
      handler: response => resolve({
        razorpayPaymentId: response.razorpay_payment_id,
        razorpayOrderId: response.razorpay_order_id,
        razorpaySignature: response.razorpay_signature,
      }),
      modal: { ondismiss: () => resolve(null) },
    }).open()
  })
}
