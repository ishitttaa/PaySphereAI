# PaySphere database schema

Flyway V1–V13 owns the PostgreSQL schema. This diagram shows the main identifiers and financial fields. The dashed lines link application-level references. Journal transactions carry a source type and source ID, and the source type determines which business table owns the ID.

```mermaid
erDiagram
    MERCHANTS o|--o{ USERS : "has staff users"
    USERS ||--o{ USER_ROLE_ASSIGNMENTS : "has"
    ROLES ||--o{ USER_ROLE_ASSIGNMENTS : "grants"
    MERCHANTS ||--o{ MERCHANT_API_KEYS : "owns"
    MERCHANTS ||--o{ PRODUCTS : "sells"
    MERCHANTS ||--o{ BUSINESS_ORDERS : "owns"
    PRODUCTS ||..o{ BUSINESS_ORDERS : "supplies product code"
    BUSINESS_ORDERS ||--o{ PAYMENTS : "has attempts"
    BUSINESS_ORDERS ||--o{ REFUNDS : "has"
    PAYMENTS ||--o{ REFUNDS : "receives"
    PAYMENTS ||..o{ LEDGER_TRANSACTIONS : "payment posting"
    REFUNDS ||..o{ LEDGER_TRANSACTIONS : "refund and reversal postings"
    SETTLEMENTS ||..o{ LEDGER_TRANSACTIONS : "settlement posting"
    LEDGER_TRANSACTIONS ||--o{ LEDGER_ENTRIES : "contains"
    LEDGER_ACCOUNTS ||--o{ LEDGER_ENTRIES : "classifies"
    USERS o|--o{ AUDIT_LOGS : "acts in"

    MERCHANTS {
        uuid id PK
        string name UK
        string status
    }
    USERS {
        uuid id PK
        uuid merchant_id FK
        string email UK
        string password_hash
    }
    ROLES {
        uuid id PK
        string name UK
    }
    USER_ROLE_ASSIGNMENTS {
        uuid user_id PK, FK
        uuid role_id PK, FK
    }
    MERCHANT_API_KEYS {
        uuid id PK
        uuid merchant_id FK
        string prefix UK
        bytes key_hash UK
        timestamp last_used_at
        timestamp revoked_at
    }
    PRODUCTS {
        uuid id PK
        uuid merchant_id FK
        string product_code UK
        bigint price_paise
        boolean active
    }
    BUSINESS_ORDERS {
        uuid id PK
        uuid merchant_id FK
        string order_reference UK
        string product_id
        string razorpay_order_id
        bigint amount_paise
        string status
    }
    PAYMENTS {
        uuid id PK
        uuid business_order_id FK
        string razorpay_payment_id UK
        bigint amount_paise
        bigint amount_refunded_paise
        string status
    }
    REFUNDS {
        uuid id PK
        uuid payment_id FK
        uuid business_order_id FK
        string idempotency_key UK
        bigint amount_paise
        string status
    }
    SETTLEMENTS {
        uuid id PK
        string razorpay_settlement_id UK
        bigint amount_paise
        bigint fees_paise
    }
    LEDGER_ACCOUNTS {
        uuid id PK
        string code UK
        string account_type
    }
    LEDGER_TRANSACTIONS {
        uuid id PK
        string source_type
        uuid source_id
        string idempotency_key UK
        bigint amount_paise
    }
    LEDGER_ENTRIES {
        uuid id PK
        uuid ledger_transaction_id FK
        uuid ledger_account_id FK
        string entry_type
        bigint amount_paise
    }
    AUDIT_LOGS {
        uuid id PK
        uuid actor_user_id FK
        string actor_email
        string action
        uuid entity_id
    }
    WEBHOOK_EVENTS {
        uuid id PK
        string razorpay_event_id UK
        string event_type
        string status
    }
    RISK_FLAGS {
        uuid id PK
        string entity_type
        uuid entity_id
        string rule_code
        string severity
    }
```

A risk flag references a payment, order, refund or journal transaction through its entity type and ID. Webhook events retain their own delivery identity. Migrations V6 and V7 enforce append-only ledger and audit records. Amounts are integer paise. Local examples use the simulator and handle no real money.
