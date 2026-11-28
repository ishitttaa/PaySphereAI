import type {
  AuditLog, CreateOrderRequest, DashboardStats, GatewayMode, LedgerAccount, LedgerTransactionResponse,
  LoginResponse, Merchant, MerchantAdminRequest, OrderResponse, OrderStatus, Page, PaymentResponse,
  Product, ReconciliationReport, RefundMode, RefundResponse, RiskFlag, Settlement, SimulatorPayment,
  SimulatorWebhookRequest, VerificationRequest,
} from './types'

const API_BASE = (import.meta.env.VITE_API_BASE_URL?.trim() || 'http://localhost:8080/api/v1')
  .replace(/\/+$/, '')

type Envelope<T> = { success: true; data: T } | { success: false; error?: string }

export class ApiError extends Error {
  readonly status: number
  readonly requestId: string | null

  constructor(status: number, message: string, requestId: string | null = null) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.requestId = requestId
  }
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong.'
}

function responseMessage(status: number, message?: string): string {
  switch (status) {
    case 401: return message || 'Sign in to continue.'
    case 403: return 'Your role is not allowed to do this.'
    case 409: return message || 'The request conflicts with the current record.'
    case 429: return 'Too many attempts, try again later.'
    default: return message || `The backend could not complete the request (HTTP ${status}).`
  }
}

function createRequest(token?: string, onUnauthorized?: () => void) {
  return async function request<T>(path: string, options: RequestInit = {}, allowEmpty = false): Promise<T> {
    const headers = new Headers(options.headers)
    if (options.body) headers.set('Content-Type', 'application/json')
    if (token) headers.set('Authorization', `Bearer ${token}`)
    let response: Response
    try {
      response = await fetch(API_BASE + path, { ...options, headers })
    } catch (error) {
      if (options.signal?.aborted) throw error
      throw new ApiError(0, 'Backend unreachable.')
    }

    const requestId = response.headers.get('X-Request-Id')
    if (response.status === 401 && token) onUnauthorized?.()
    const envelope: Envelope<T> | null = await response.json().catch(() => null)
    if (!response.ok || envelope?.success === false) {
      throw new ApiError(response.status, responseMessage(response.status,
        envelope?.success === false ? envelope.error : undefined), requestId)
    }
    if (envelope?.success !== true || (!allowEmpty && envelope.data == null)) {
      throw new ApiError(response.status, 'The backend returned an invalid response.', requestId)
    }
    return envelope.data
  }
}

function post(body: unknown, headers?: HeadersInit): RequestInit {
  return { method: 'POST', body: JSON.stringify(body), headers }
}

const publicRequest = createRequest()

export const publicApi = {
  health: (signal?: AbortSignal) =>
    publicRequest<{ status: string; version: string; gatewayMode: GatewayMode }>('/health', { signal }),
  products: (signal?: AbortSignal) => publicRequest<Product[]>('/products', { signal }),
  login: (email: string, password: string) => publicRequest<LoginResponse>('/auth/login', post({ email, password })),
  createOrder: (body: CreateOrderRequest) => publicRequest<OrderResponse>('/orders', post(body)),
  verify: (body: VerificationRequest) => publicRequest<PaymentResponse>('/payments/verify', post(body)),
  simulatePayment: (razorpayOrderId: string, outcome: 'SUCCESS' | 'FAILURE', international: boolean) =>
    publicRequest<SimulatorPayment>('/simulator/pay', post({ razorpayOrderId, outcome, international })),
  simulatorWebhook: (body: SimulatorWebhookRequest) =>
    publicRequest<{ eventId: string; delivered: boolean }>('/simulator/webhook', post(body)),
}

function pageQuery(page: number, filter?: Record<string, string>) {
  return new URLSearchParams({ page: String(page), size: '15', ...filter })
}

const idPath = encodeURIComponent

export function createStaffApi(token: string, onUnauthorized: () => void) {
  const request = createRequest(token, onUnauthorized)
  return {
    dashboard: (signal?: AbortSignal) => request<DashboardStats>('/dashboard/stats', { signal }),
    orders: (page: number, status?: OrderStatus, signal?: AbortSignal) =>
      request<Page<OrderResponse>>(`/orders?${pageQuery(page, status ? { status } : undefined)}`, { signal }),
    payments: (page: number, signal?: AbortSignal) =>
      request<Page<PaymentResponse>>(`/payments?${pageQuery(page)}`, { signal }),
    refundsFor: (type: 'payment' | 'order', id: string, signal?: AbortSignal) =>
      request<RefundResponse[]>(`/refunds/${type}/${idPath(id)}`, { signal }),
    refund: (paymentId: string, amountPaise: number, reason: string, key: string) =>
      request<RefundResponse>('/refunds', post({ paymentId, amountPaise, reason }, { 'Idempotency-Key': key })),
    ledgerAccounts: (signal?: AbortSignal) => request<LedgerAccount[]>('/ledger/accounts', { signal }),
    ledgerTransactions: (page: number, sourceType: string, signal?: AbortSignal) =>
      request<Page<LedgerTransactionResponse>>(
        `/ledger/transactions?${pageQuery(page, sourceType ? { sourceType } : undefined)}`, { signal }),
    settlements: (page: number, signal?: AbortSignal) =>
      request<Page<Settlement>>(`/settlements?${pageQuery(page)}`, { signal }),
    recordSettlement: (body: {
      razorpaySettlementId: string; amountPaise: number; feesPaise: number; taxPaise: number; utr?: string
    }) => request<Settlement>('/settlements/record', post(body)),
    riskFlags: (page: number, signal?: AbortSignal) =>
      request<Page<RiskFlag>>(`/risk-flags?${pageQuery(page)}`, { signal }),
    dismissFlag: (id: string, notes: string) => request<void>(`/risk-flags/${idPath(id)}/dismiss`, post({ notes }), true),
    reconcile: () => request<ReconciliationReport>('/reconciliation/run', post({})),
    auditLogs: (page: number, signal?: AbortSignal) =>
      request<Page<AuditLog>>(`/audit-logs?${pageQuery(page)}`, { signal }),
    merchants: (signal?: AbortSignal) => request<Merchant[]>('/merchants', { signal }),
    createMerchant: (name: string) => request<Merchant>('/merchants', post({ name })),
    updateMerchant: (id: string, action: 'suspend' | 'reactivate') =>
      request<Merchant>(`/merchants/${idPath(id)}/${action}`, post({})),
    createMerchantAdmin: (id: string, body: MerchantAdminRequest) =>
      request<{ userId: string; email: string; merchantId: string }>(`/merchants/${idPath(id)}/admins`, post(body)),
    webhook: (body: SimulatorWebhookRequest) =>
      request<{ eventId: string; delivered: boolean }>('/simulator/webhook', post(body)),
    refundMode: (mode: RefundMode) => request<{ mode: RefundMode }>('/simulator/refund-mode', post({ mode })),
  }
}

export type StaffApi = ReturnType<typeof createStaffApi>
