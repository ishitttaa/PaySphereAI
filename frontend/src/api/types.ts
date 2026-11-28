export interface Page<T> {
  content: T[]
  number: number
  size: number
  totalElements: number
  totalPages: number
  first: boolean
  last: boolean
}

export const orderStatuses = [
  'PENDING', 'PAYMENT_INITIATED', 'PAYMENT_CAPTURED', 'PAYMENT_FAILED',
  'PAYMENT_EXPIRED', 'PARTIALLY_REFUNDED', 'REFUNDED',
] as const

export type OrderStatus = typeof orderStatuses[number]
export type PaymentStatus = 'CREATED' | 'AUTHORIZED' | 'CAPTURED' | 'FAILED' | 'REFUNDED'
export type RefundStatus = 'PENDING' | 'PROCESSED' | 'FAILED'
export type RiskSeverity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'
export type GatewayMode = 'SIMULATOR' | 'TEST' | 'LIVE'

export interface Product {
  id: string
  merchantId: string
  productCode: string
  name: string
  description?: string
  pricePaise: number
  currency: string
  active: boolean
  createdAt: string
  updatedAt: string
}

export interface CreateOrderRequest {
  productCode: string
  customerName?: string
  customerEmail?: string
  customerPhone?: string
}

export interface OrderResponse {
  id: string
  orderReference: string
  productId: string
  productName: string
  amountPaise: number
  currency: string
  status: OrderStatus
  razorpayOrderId?: string
  razorpayKeyId?: string
  customerName?: string
  customerEmail?: string
  createdAt: string
  expiresAt?: string
}

export interface PaymentResponse {
  id: string
  businessOrderId: string
  razorpayPaymentId: string
  razorpayOrderId: string
  status: PaymentStatus
  amountPaise: number
  amountRefundedPaise: number
  currency: string
  method?: string
  bank?: string
  wallet?: string
  vpa?: string
  cardLast4?: string
  cardNetwork?: string
  errorCode?: string
  errorDescription?: string
  signatureVerified: boolean
  international: boolean
  createdAt: string
  updatedAt: string
  razorpayCapturedAt?: string
}

export interface RefundResponse {
  id: string
  paymentId: string
  businessOrderId: string
  razorpayRefundId?: string
  amountPaise: number
  currency: string
  status: RefundStatus
  reason?: string
  createdAt: string
  processedAt?: string
}

export interface Settlement {
  id: string
  razorpaySettlementId: string
  amountPaise: number
  feesPaise: number
  taxPaise: number
  currency: string
  status: RefundStatus
  utr?: string
  settledAt?: string
  createdAt: string
  updatedAt: string
}

export interface RiskFlag {
  id: string
  entityType: string
  entityId: string
  ruleCode: string
  severity: RiskSeverity
  description: string
  status: 'OPEN' | 'REVIEWED' | 'DISMISSED'
  reviewedBy?: string
  reviewedAt?: string
  reviewNotes?: string
  createdAt: string
  updatedAt: string
}

export interface LedgerAccount {
  id: string
  code: string
  name: string
  accountType: 'ASSET' | 'LIABILITY' | 'EQUITY' | 'REVENUE' | 'EXPENSE'
  description?: string
  createdAt: string
}

export interface LedgerEntry {
  id: string
  entryType: 'DEBIT' | 'CREDIT'
  amountPaise: number
  currency: string
  description?: string
  accountCode: string
  accountName: string
}

export interface LedgerTransactionResponse {
  id: string
  sourceId: string
  sourceType: string
  description: string
  amountPaise: number
  currency: string
  postedAt: string
  entries: LedgerEntry[]
}

export interface DashboardStats {
  grossRevenuePaise: number
  totalRevenuePaise: number
  totalRevenueRupees: number
  successfulPaymentsCount: number
  failedPaymentsCount: number
  totalOrdersCount: number
  pendingOrdersCount: number
  refundedAmountPaise: number
  refundsCount: number
  settledAmountPaise?: number
  openRiskFlagsCount?: number
  webhookEventsCount?: number
  ledgerTransactionsCount?: number
}

export interface Merchant {
  id: string
  name: string
  status: 'ACTIVE' | 'SUSPENDED'
  createdAt: string
}

export interface MerchantAdminRequest {
  email: string
  fullName: string
  password: string
}

export interface AuditLog {
  id: string
  actorUserId?: string
  actorEmail?: string
  action: string
  entityType?: string
  entityId?: string
  description?: string
  metadata?: string
  ipAddress?: string
  userAgent?: string
  createdAt: string
}

export interface ReconciliationFinding {
  ruleCode: string
  entityType: string
  entityId: string
  severity: RiskSeverity
  description: string
}

export interface ReconciliationReport {
  ranAt: string
  problemsFound: number
  newFlags: number
  refundsSettled: Record<string, number>
  gatewayPayments: Record<string, number>
  findings: ReconciliationFinding[]
}

export interface LoginResponse {
  accessToken: string
  tokenType: string
  expiresInSeconds: number
  email: string
  roles: string[]
}

export interface VerificationRequest {
  razorpayOrderId: string
  razorpayPaymentId: string
  razorpaySignature: string
}

export type SimulatorPayment =
  | (VerificationRequest & { outcome: 'SUCCESS' })
  | { outcome: 'FAILURE'; razorpayOrderId: string; razorpayPaymentId: string; errorDescription: string }

export type RefundMode = 'NORMAL' | 'TIMEOUT_AFTER_SUCCESS' | 'TIMEOUT_NO_EFFECT'
export type WebhookEventType = 'payment.captured' | 'payment.failed' | 'refund.processed' | 'refund.failed'

export interface SimulatorWebhookRequest {
  eventType: WebhookEventType
  paymentId: string
  amountPaise: number
  razorpayOrderId?: string
  refundId?: string
  eventId?: string
}
