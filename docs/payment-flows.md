# PaySphere payment flows

The local demo uses the simulator. It creates real application records without sending payments to Razorpay or moving real money.

## Checkout

```mermaid
sequenceDiagram
    actor Buyer
    participant UI as Storefront
    participant API as PaySphere
    participant Gateway as PaymentGateway
    participant DB as PostgreSQL
    Buyer->>UI: Select an active product
    UI->>API: POST /orders with product code
    API->>DB: Read price for an active product and merchant
    API->>Gateway: Create order for server-side amount
    Gateway-->>API: Gateway order ID
    API->>DB: Commit order and gateway ID
    API-->>UI: Return order, amount and public key
    alt Simulator success or Razorpay Checkout success
        UI->>Gateway: Start checkout for gateway order ID
        Gateway-->>UI: Return gateway payment ID and signature
        UI->>API: POST /payments/verify
        API->>API: Verify checkout signature
        API->>Gateway: Fetch payment and verify capture, amount and currency
        API->>DB: Commit capture, balanced posting and audit
        API-->>UI: Return captured payment and verification flag
    else Simulated decline
        UI->>API: Request signed simulator payment.failed delivery
        API->>DB: Record failed payment attempt
        API-->>UI: Confirm delivery and display failure
    end
```

## Webhook

```mermaid
sequenceDiagram
    participant Gateway
    participant API as Webhook handler
    participant DB as PostgreSQL
    Gateway->>API: Deliver signed raw body
    API->>API: Verify HMAC before changing state
    alt Invalid signature
        API-->>Gateway: Reject delivery
    else Authenticated event
        API->>DB: Load or reserve unique event ID
        alt Already processed
            API-->>Gateway: Acknowledge duplicate
        else New or unfinished event
            API->>DB: Apply payment or refund event and ledger changes
            alt Processing succeeds
                API->>DB: Mark event processed
                API-->>Gateway: Acknowledge
            else Processing fails
                API->>DB: Persist FAILED for retry
                API-->>Gateway: Return 500
            end
        end
    end
```

## Refund

```mermaid
sequenceDiagram
    actor Admin as Platform admin
    participant API as Refund service
    participant DB as PostgreSQL
    participant Gateway as PaymentGateway
    Admin->>API: POST /refunds with Idempotency-Key
    API->>DB: Lock payment, check key and remaining balance
    alt Retry with the same key
        API-->>Admin: Return existing refund
    else New refund request
        API->>DB: Reserve PENDING refund
        API->>Gateway: Request refund with stable external key
        alt Request accepted
            API->>DB: Book refund, balanced posting and audit
        else Definitive rejection
            API->>DB: Record FAILED refund
        else Outcome unknown
            API->>DB: Keep refund PENDING
        end
        API-->>Admin: Return the refund's recorded status
    end
```

A later gateway failure for a booked refund creates a reversal entry. A pending refund resolves through a verified webhook or reconciliation.

## Reconciliation

```mermaid
sequenceDiagram
    participant Trigger as Scheduler or platform admin
    participant Job as Reconciliation service
    participant Gateway as PaymentGateway
    participant DB as PostgreSQL
    participant Metrics as Actuator metrics
    Trigger->>Job: Start reconciliation
    Job->>DB: Find stale pending refunds
    Job->>Gateway: Check their gateway outcomes
    Job->>DB: Record confirmed outcomes and journal entries
    Job->>Gateway: Compare recent payments and orders
    Job->>DB: Record verified missed captures
    Job->>DB: Check refund totals, postings and ledger balance
    Job->>DB: Store new flags and audit summary
    Job-->>Metrics: Count findings after commit
    Job-->>Trigger: Return counts and findings
```
