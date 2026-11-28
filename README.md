# PaySphere: Project README and AI Handover

> **Payment orchestration, double-entry ledger, refunds, webhooks, reconciliation and risk checks for merchants.**
> Spring Boot 3.3.5 · Java 21 · PostgreSQL 16 · Flyway · React + Vite (separate frontend)

This file serves two readers:

1. **Humans** who want to run and understand the project.
2. **An AI assistant** that is taking over the work. Section 0 is written for you.

Everything below is based on the actual code and on checks that were run, not on wishes.
Last updated 29 November 2026. Phase A passed 290 tests. Merchant operators and API keys have scoped access, suspension takes effect on the next request, and the public catalog filters inactive merchants. Merchant refunds and merchant product management remain open.

---

## 0. For the AI assistant taking over this project

**Read this section first, then sections 2, 9, 12 and 13.**

### Who you are helping

- PaySphere is a college project maintained from a Windows PowerShell and VS Code workspace.
- Comfortable following exact steps, but **new to Spring, payments and security**. Explain *why*, not just *what*.
- Works on **Windows with PowerShell** and **VS Code**. Often writes in Hinglish (Hindi + English); reply in the language they use.
- Wants to be guided **one small step at a time**, with commands they can paste.

### How to work with them

1. **One step at a time.** Give the edit, the command to run, and what a correct result looks like. Wait for their result before the next step.
2. **Never guess file contents.** If you have not seen a file, ask for it or ask for a `Select-String` result. Many earlier mistakes came from assuming.
3. **Verify with actual commands.** Run the local suites, record counts and name unverified gateway or deployment behavior.
4. **Tell them exactly which folder to work in** (section 3). Edits made in the wrong copy of the project, and commands run from the wrong folder, caused hours of confusion.
5. **Remind them to save (Ctrl+S).** Many "it didn't work" reports were unsaved edits.
6. **Before every commit:** `git diff --stat`. Any file they did not touch means another tool or formatter changed it. Look at it before committing.
7. **Never ask them to paste secrets** (`.env` values, passwords, JWT secret, gateway keys, tokens). Ask for variable *names* only.
8. **Do not commit** `.env`, `backend/mvnw.cmd` (it holds a path that only works on their machine), or build output.
9. **The security rules in section 9 are not optional.** If a request would break one, say so and offer a safe alternative.
10. **Check recency.** Before relying on facts about a gateway's API (headers, fields, behaviour), search the official docs. One earlier bug was a wrong idempotency header name, and the docs also settled how `refund.failed` behaves.
11. **Do not trust a "True".** A comparison of two empty variables is `True`. Make checks print the actual values (ids, counts), and make them fail loudly.
12. **Test with real data flows**, not only unit tests: the payment simulator (section 7.6) exists so the whole flow can be exercised without a gateway account.
13. **One feature per branch, one pull request per branch, CI green before merge** (section 3.2).

### A good first message from you

> "Check the branch, test output and route table before relying on the handover. The simulator exercises checkout, ledger entries, refunds and reconciliation without moving real money."

---

## 1. What PaySphere is

PaySphere sits between a merchant's storefront and a payment gateway. It:

- creates orders with **server-side prices** (the browser never sends an amount),
- creates gateway orders and **verifies payments cryptographically**, then checks the amount and capture status with the gateway,
- records money movement in an **append-only double-entry ledger** (debits always equal credits),
- processes **refunds** safely (duplicate-proof, race-proof, timeout-safe) and settles refunds whose outcome was unknown,
- receives **webhooks** idempotently (payment captured, payment failed, refund processed, refund failed),
- **expires** unpaid orders but never loses a late payment,
- **reconciles** its own books every night, compares recent gateway payments with its records, and asks the gateway about refunds stuck in `PENDING`,
- keeps an **audit trail** that names the real person, address and browser, and runs **risk rules**,
- exposes staff-only APIs behind **JWT login with roles**.

The gateway sits behind an interface (`PaymentGateway`). Two implementations exist:

| Implementation | When | Notes |
|---|---|---|
| `RazorpayAdapter` | `PAYMENT_GATEWAY=razorpay` (default) | Real HTTP calls to Razorpay. **Never run end to end**: the owner has no Razorpay account and chose not to create one for development (the signup asks for a PAN, which is only needed for live mode). |
| `SimulatedGateway` | `PAYMENT_GATEWAY=simulator` | In-memory fake gateway with real HMAC signatures, signed webhooks and failure modes. No money, no network. Refuses to start when `APP_ENV=production`. |

Everything after the gateway (signature checks, amount checks, ledger, audit, risk, refunds, webhooks, reconciliation) is real code in both modes.

---

## 2. Honest status snapshot

"Tests" means automated tests that pass in `mvn test` and CI. "Owner-run" means the project owner ran a manual check with the simulator and reported it done; the assistant did not review every output.

| Area | State | How it was verified |
|---|---|---|
| Server-side price from DB | Done | `OrderServiceTest` |
| Checkout signature verification (HMAC-SHA256, constant-time) | Done | Tests; owner-run simulated payment → `CAPTURED`, `signatureVerified: true` |
| Amount, currency and `captured` check against the gateway record | Done | `PaymentServiceTest` |
| Double-entry ledger posted on capture, refund, settlement | Done | Tests; owner-run: ledger rows matched payments and refunds (10 rows for 3 payments and 2 refunds at the time) |
| Ledger append-only (DB triggers, V6) | Done | Owner-run: `TRUNCATE` on `ledger_entries` rejected with "append-only" |
| `audit_logs` append-only (V7) | Done | Owner-run: `TRUNCATE` on `audit_logs` rejected |
| Refund reversal entry (`ADJUSTMENT`) when a booked refund later fails | Done | `LedgerServiceTest`, `RefundServiceTest`; simulator webhook check |
| Audit trail names the real actor, IP and browser; logins audited | Done (N11) | `AuditServiceTest`, `AuditIdentityIntegrationTest` |
| Risk rules run on capture | Done | Tests; owner-run: international-card payment created a `risk_flags` row |
| Refund idempotency (key required), row lock, `PENDING` on uncertain outcome | Done | `RefundServiceTest`; owner-run: same key twice, one refund row |
| Typed gateway errors (`GatewayException`) decide FAILED vs PENDING | Done (N6) | `GatewayExceptionTest`, `RefundServiceTest` |
| Webhooks: failure persisted, HTTP 500, retried | Done | `WebhookServiceTest` |
| `refund.processed` and `refund.failed` webhooks | Done (N2) | `WebhookServiceTest`, `RefundServiceTest`; signed simulator webhook |
| `payment.failed` webhook records the failed attempt; a later capture of the same payment upgrades it | Done (N3) | `PaymentServiceTest`, `PaymentFailedWebhookIntegrationTest` |
| Order expiry job; late payment on an expired order still recorded | Done (N1) | `OrderExpiryServiceTest`, `BusinessOrderTransitionTest`; owner-run: unpaid order expired, paid orders untouched, late payment captured |
| JWT login, roles, BCrypt, admin bootstrap | Done | Tests; owner-run login |
| Endpoint lockdown, deny by default, operator → 403 | Done (N4) | `HttpSecurityIntegrationTest` (real filter chain) |
| Login rate limiting | Done | `LoginAttemptLimiterTest`; owner-run: 5 × 401 then 429 |
| Nightly reconciliation of payments, refunds and the ledger | Done (N7a) | `ReconciliationServiceTest`, `ReconciliationIntegrationTest` |
| Stuck `PENDING` refunds settled by asking the gateway | Done (N7b) | `RefundServiceTest`, `ReconciliationIntegrationTest`, simulator failure modes |
| Comparing gateway payments with ours; finding paid-but-unrecorded payments | **Done (N7c)** | Last 48 hours of orders, last 24 hours of payments, up to 200 per run |
| CI | Backend and frontend workflows configured | Local test results and scan status are in the [test report](docs/test-report.md) |
| Frontend | Uses the real API and simulator | Strict TypeScript build, 16 Vitest checks and browser simulator verification |
| Merchants table; merchant on products and orders (N9) | Merged | `MerchantSchemaIntegrationTest`, `MerchantOrderIntegrationTest` |
| Optional merchant on users; merchant id in the login token (N9) | Merged | `MerchantTokenTest` |
| Order reads scoped to the authenticated merchant; fail-closed (only `PLATFORM_*` roles are unrestricted) | Done (N9) | `MerchantIsolationIntegrationTest`, `OrderScopeFailClosedIntegrationTest` |
| Merchant onboarding: create and list merchants; create a merchant admin user | Done (N9) | `MerchantOnboardingIntegrationTest`, `MerchantAdminOnboardingIntegrationTest` |
| Payment reads scoped to the authenticated merchant through the order; fail-closed | Done (N9) | `MerchantPaymentIsolationIntegrationTest` |
| Refund reads scoped the same way; `POST /refunds` stays platform-admin only | Done (N9) | `MerchantRefundIsolationIntegrationTest` |
| One shared fail-closed tenant rule (`MerchantScope`) | Done (N9) | `MerchantScopeTest` |
| Merchant-scoped dashboard stats (platform-wide figures omitted for merchants) | Done (N9) | `MerchantDashboardIsolationIntegrationTest`, `DashboardStatsIntegrationTest` |
| Ledger transaction reads scoped per merchant through the source's order (`SETTLEMENT` transactions and the chart of accounts stay staff-only); the endpoint returns a flat `LedgerTransactionResponse` and caps the page size at 100 | Done (N9, PR #36) | `MerchantLedgerIsolationIntegrationTest` |
| Suspension blocks login, existing JWTs and API keys | Done (N9) | Merchant suspension and API-key integration tests |
| Public catalog and checkout require active products and merchants | Done (N9) | `SuspendedMerchantOrderIntegrationTest`, `OrderServiceTest` |
| Platform-admin `POST /merchants/{id}/suspend` and `/reactivate`; idempotent status changes with audit entries | Merged (PR #40, commit `de67ab3`) | `MerchantSuspendEndpointIntegrationTest` (6 tests) |
| Settlements, audit logs, risk flags and reconciliation | **Staff-only by design**; merchant access is not implemented | Security integration tests; see N9 decision below |
| Full tenant isolation (all merchant data) | **Not complete** | Merchant-facing reads listed above are scoped; merchants cannot start refunds, and products are not managed per merchant. Settlements, risk flags, audit logs and reconciliation remain staff-only. Do not treat the system as safe for several merchants |
| Merchant operator and revocable API keys | Done (N9) | Role and key isolation integration tests |
| Redis | Removed from Compose | PostgreSQL enforces idempotency. Rate limits remain in memory |
| Rate limits, trusted proxies, security headers and metrics | Implemented | HTTP security and production headers integration tests |
| Dashboard numbers | Fixed (N10) | Sums computed in the database; revenue is net of refunds |
| Real Razorpay mode | **Never run** | No account |

---

## 3. Repository layout, and how to work with git

### 3.1 Where to work

Open the checkout containing `backend`, `frontend` and `infrastructure`. Run `git rev-parse --show-toplevel` to confirm the repository root.

```
PaySphereAI/                      (git root)
├── backend/                      Spring Boot app (Maven)
│   ├── pom.xml
│   └── src/
│       ├── main/java/com/paysphere/
│       │   ├── audit/            AuditLog, AuditService (record, logAuthEvent), read-only controller
│       │   ├── auth/             AuthController, AuthService, LoginAttemptLimiter, DTOs
│       │   ├── common/           ApiResponse, exceptions (Business, InvalidRequest, ...), GlobalExceptionHandler
│       │   ├── config/           SecurityConfig, RazorpayConfig, OpenApiConfig
│       │   ├── dashboard/        KPI endpoint
│       │   ├── gateway/          PaymentGateway, RazorpayAdapter, SimulatedGateway, SimulatorController, GatewayException
│       │   ├── ledger/           accounts, transactions, entries, LedgerService
│       │   ├── merchant/         Merchant, MerchantService, MerchantController (onboarding: create merchant, create merchant admin)
│       │   ├── order/            BusinessOrder, OrderService, OrderExpiryService, OrderExpiryJob
│       │   ├── payment/          Payment, PaymentService (verify + webhook capture)
│       │   ├── product/          product catalogue (price in paise)
│       │   ├── reconciliation/   ReconciliationService, ReconciliationQueries (SQL checks), nightly job, controller
│       │   ├── refund/           Refund, RefundService (create, webhooks, settle), RefundReconciler
│       │   ├── risk/             RiskService and rules
│       │   ├── security/         JwtService, JwtAuthFilter, CurrentUser, MerchantScope (the one fail-closed tenant rule), MerchantAuthenticationToken, PasswordConfig, AdminBootstrap
│       │   ├── settlement/       Settlement, SettlementService
│       │   ├── user/             User, UserRepository
│       │   └── webhook/          WebhookEvent, WebhookService, controller
│   │   └── main/resources/       application.yml and Flyway migrations V1–V13
│       └── test/java/            unit tests + Testcontainers integration tests
├── frontend/                     React, Vite and TypeScript
├── infrastructure/               Compose profiles and sample alert rules
├── scripts/load-env.ps1          loads .env into the current terminal and reports which variables are set
├── .github/workflows/            backend and frontend CI
├── .env                          LOCAL secrets, gitignored (never commit)
└── .env.example                  names of variables, no values
```

### 3.2 Git workflow

- **One feature per branch** (`feature/<topic>`), created from an up-to-date `main`: `git checkout main`, `git pull`, `git checkout -b feature/<topic>`.
- Commit from the **repo root**: `git diff --stat`, `git add backend/src` (plus any other intended path), `git commit`, `git push -u origin feature/<topic>`.
- Open the pull request with **base `main`, compare `feature/<topic>`**. The reverse direction produces a pull request with zero files changed; close it and redo it.
- **Merge only when CI is green** (all three steps: build and tests, test-report upload, leak scan). GitHub shows a green Merge button even when checks failed.
- Do not merge a pull request early: an early merge once left most commits out of `main`.
- Each workflow includes its own YAML path in its triggers. Review both jobs on a change that spans the backend and frontend.
- A VS Code extension (GitHub Copilot "app modernization / Java upgrade") once created an `appmod/java-upgrade-java25-...` branch and committed a project fix there. **Do not accept Java 25 upgrades** (the project is on Java 21) and disable that extension.

---

## 4. Running locally (Windows PowerShell)

**Prerequisites.** JDK 21, Docker Desktop, Maven 3.9.x and Node 22.12+ or 24 LTS for the frontend.

The Maven wrapper (`mvnw.cmd`) in the repo is **broken** (hardcoded JDK path, missing wrapper jar). Use the installed `mvn`. The PATH entry was added permanently; if `mvn` is not recognised, restart VS Code completely or run, for the current terminal:

```powershell
$env:Path += ";C:\tools\apache-maven-3.9.9\bin"
```

**1. Start the database**

```powershell
cd <repo>\infrastructure
docker compose up -d postgres
```

**2. Load `.env` into the terminal.** Spring does not read `.env` by itself, and variables from another terminal do not exist in a new one. Run this **in every new terminal**, from the repo root, as its own line (note the leading `.` and space; the script must be a file, never pasted into the terminal):

```powershell
cd <repo>
. .\scripts\load-env.ps1
```

It prints `set` or `MISSING` for six key variables (never their values). If scripts are blocked: `Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned`.

`.env` must contain **literal values only**. A line such as `DB_PASSWORD=${DB_PASSWORD:-x}` causes a "circular placeholder" crash.

**3. Run the backend**

```powershell
cd <repo>\backend
mvn spring-boot:run
```

Set `PAYMENT_GATEWAY=simulator` and `SECURITY_MODE=strict`. Startup logs show `PAYMENT SIMULATOR ACTIVE` and Flyway v13.

From the repository root, the full simulator stack runs with `docker compose --env-file .env -f infrastructure/docker-compose.yml --profile stack up --build -d`. Open `http://localhost:5173`. The `tools` profile enables pgAdmin.

**4. Run all tests** (Docker must be running):

```powershell
mvn test
```

Latest local `mvn test` completed with `BUILD SUCCESS`. Tests run: **290**, failures: 0, errors: 0, skipped: 0. The baseline on `main` was 261 tests.

---

## 5. Configuration

Names only. Values live in the gitignored `.env`.

| Variable | Required | Meaning |
|---|---|---|
| `DATABASE_URL` | yes | JDBC URL, e.g. `jdbc:postgresql://localhost:5432/<db>` |
| `DB_USER`, `DB_PASSWORD` | yes | Database credentials |
| `JWT_SECRET` | yes | At least 32 characters. The app refuses to start without it. Generate with a cryptographic random source |
| `JWT_EXPIRY_SECONDS` | no | Token lifetime, default 900 (15 min) |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | first boot only | Creates the first `PLATFORM_ADMIN` if that user does not exist. Password at least 12 characters |
| `PAYMENT_GATEWAY` | no | `razorpay` (default) or `simulator` |
| `APP_ENV` | no | `development` (default) or `production`. In production the simulator and `SECURITY_MODE=open` refuse to start, and Swagger is closed |
| `SECURITY_MODE` | no | `strict` (default) or `open` (everything public; development only) |
| `CORS_ALLOWED_ORIGINS` | no | Comma-separated origins, default `http://localhost:5173` |
| `TRUSTED_PROXY_CIDRS` | no | Trusted reverse-proxy IPs or CIDRs. Blank uses the connection address |
| `PUBLIC_ORDER_REQUESTS_PER_MINUTE`, `PUBLIC_VERIFY_REQUESTS_PER_MINUTE`, `PUBLIC_SIMULATOR_REQUESTS_PER_MINUTE` | no | Default per-IP limits are 120, 180 and 180 |
| `RECONCILIATION_STALE_PENDING_REFUND_AFTER`, `RECONCILIATION_ORDER_LOOKBACK`, `RECONCILIATION_PAYMENT_LOOKBACK`, `RECONCILIATION_PAYMENT_GRACE`, `RECONCILIATION_MAX_PER_RUN` | no | Defaults are 30m, 48h, 24h, 10m and 200 |
| `PGADMIN_EMAIL`, `PGADMIN_PASSWORD` | tools profile | Local pgAdmin credentials |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `RAZORPAY_MODE` | razorpay mode | Use **test** keys only (`rzp_test_...`). In simulator mode any placeholder values are fine |
| `SERVER_PORT` | no | Default 8080 |

Optional Spring properties (defaults in code): `app.order-expiry.interval-ms` (60000), `app.order-expiry.initial-delay-ms` (30000), `app.reconciliation.cron` (`0 0 2 * * *`, server time).

---

## 6. API surface and access rules

Base path: `/api/v1`. Responses use an `ApiResponse` wrapper: `{ "success": true, "data": ... }` or `{ "success": false, "error": "..." }`.

Access is **deny by default**: any route not listed in `SecurityConfig` is closed (401 for anonymous, 403 for logged-in users). These rules are enforced by `HttpSecurityIntegrationTest`; if you change `SecurityConfig`, change that test's route lists too.

| Route | Who |
|---|---|
| `GET /health`, `GET /actuator/health` | Public. API health reports the configured gateway mode |
| `GET /actuator/metrics`, `GET /actuator/metrics/{name}`, `GET /actuator/prometheus` | Platform staff |
| `POST /auth/login` | public (rate limited, audited) |
| `POST /webhooks/razorpay` | public, protected by the gateway's HMAC signature |
| `GET /products`, `GET /products/**` | public |
| `POST /orders` | public (storefront creates an order) |
| `POST /payments/verify` | public (the HMAC signature is the protection) |
| `POST /simulator/pay`, `/simulator/webhook`, `/simulator/refund-mode` | public, exist only when `PAYMENT_GATEWAY=simulator` |
| `GET` orders, payments, refunds, `GET /ledger/transactions`, `GET /dashboard/stats` | Platform staff see all. `MERCHANT_ADMIN`, `MERCHANT_OPERATOR` and merchant API keys see their own records through `MerchantScope` |
| `GET /merchant-api-keys`, `POST /merchant-api-keys`, `POST /merchant-api-keys/{id}/revoke` | `MERCHANT_ADMIN` manages their own merchant's keys |
| `POST /merchants`, `POST /merchants/{id}/admins`, `POST /merchants/{id}/suspend`, `POST /merchants/{id}/reactivate` | `PLATFORM_ADMIN` only |
| `GET /merchants` | `PLATFORM_ADMIN` or `PLATFORM_OPERATOR` |
| `GET` ledger accounts, settlements, risk-flags, other dashboard routes | `PLATFORM_ADMIN` or `PLATFORM_OPERATOR` |
| `POST /refunds`, `POST /settlements/record`, `POST /risk-flags/*/dismiss`, `POST /reconciliation/run` | `PLATFORM_ADMIN` only |
| `GET /audit-logs/**` | `PLATFORM_ADMIN` only |
| Swagger (`/swagger-ui.html`, `/api-docs/**`) | open in development, denied in production |

Order responses can contain customer name and email. Cross-tenant reads return `404`. Ledger accounts and settlement transactions remain platform-only. Merchant operators use the same scoped read routes as merchant admins. The `MERCHANT_OPERATOR` role can be assigned through the existing user-role assignments table.

Creating a merchant API key returns `metadata` and the full key once. Store it securely and send it as `X-API-Key` on scoped reads. List and revoke return metadata with prefix and creation, last-use and revocation times. Revocation and merchant suspension apply on the next request. Every response carries `X-Request-Id`.

Status codes worth knowing: `400` invalid request (for example a refund without `Idempotency-Key`), `401` not logged in or bad token, `403` wrong role, `409` business rule (for example refund larger than the balance, or an order whose gateway call failed), `429` too many failed logins, `500` webhook processing failed (so the gateway retries).

---

## 7. Core flows

### 7.1 Checkout (storefront)

1. `POST /orders` with `{productCode, customerName, customerEmail, customerPhone}`. **No amount.** The server reads the price in paise from the product table, creates a business order (15-minute expiry), creates a gateway order, returns `razorpayOrderId` and the public key id.
2. The customer pays (real Razorpay popup, or `POST /simulator/pay` in simulator mode).
3. `POST /payments/verify` with `{razorpayPaymentId, razorpayOrderId, razorpaySignature}`. The server:
   - returns the existing payment if this payment id was already processed (idempotent),
   - finds the order and **verifies the HMAC signature first**,
   - fetches the payment from the gateway and checks **amount, currency and `captured`** against the order,
   - saves the payment as `CAPTURED`, moves the order to `PAYMENT_CAPTURED` (also from `PAYMENT_EXPIRED`: a late payment is never lost),
   - posts the **ledger** entry, writes an **audit** entry, runs the **risk rules** (advisory; a failure there never blocks the payment).

All in one database transaction.

### 7.2 Webhooks

`POST /webhooks/razorpay`:

1. Verify the HMAC of the **raw body** before parsing anything. Invalid → rejected.
2. Look up the event id. Already `PROCESSED` → skip. Unknown → insert as `PENDING` (a unique constraint blocks concurrent duplicates). `FAILED` or stuck `PENDING` → process again.
3. Process the event. Success → `PROCESSED`. Failure → record `FAILED` with the error and **return HTTP 500 so the gateway retries**.

`processWebhook` is deliberately **not** `@Transactional`; see rule 9.6.

| Event | Handling |
|---|---|
| `payment.captured` | Creates the payment (with an amount check; marked `signatureVerified = true` because the webhook HMAC covers the payload), posts ledger, audit, risk |
| `payment.failed` | Records the attempt as a `FAILED` payment (error code, reason, method), audits it, and fails the order if its state allows. Never overwrites a payment we already hold. A later capture of the same payment id upgrades the row to `CAPTURED` (ledger, audit, risk run then) |
| `refund.created` | Logged only |
| `refund.processed` | `RefundService.handleWebhookRefundProcessed` (below) |
| `refund.failed` | `RefundService.handleWebhookRefundFailed` (below) |

**`refund.processed`:** locks the payment row, then: already applied → no-op; matches a `PENDING` refund (one that timed out on our side) by payment and amount, oldest first → applies it; no match → a refund made **outside** PaySphere (for example from the gateway dashboard) is recorded as a new refund and applied, because the money has left. Refuses (and the webhook is `FAILED` and retried) if the payment is not `CAPTURED` or the amount exceeds the remaining balance.

**`refund.failed`:** `PENDING` refund → `FAILED`; already `PROCESSED` (booked in the ledger) → **reversed**: a new reversing ledger entry, the payment's refunded total reduced, payment and order statuses wound back; already `FAILED` or never recorded → no-op.

### 7.3 Refunds (admin)

`POST /refunds` with `{paymentId, amountPaise?, reason, notes}` and a **required** `Idempotency-Key` header (8–64 chars of `A-Za-z0-9_-`; missing or malformed → `400`):

1. A key that was used before returns the earlier refund; reusing it for a different payment is rejected.
2. The payment row is **locked** (`SELECT ... FOR UPDATE`), so two simultaneous refunds on one payment run one after the other.
3. Only `CAPTURED` payments; amount must be at least 1 and at most the remaining balance. No amount means "refund what is left".
4. The refund is saved as `PENDING` **before** calling the gateway.
5. Gateway result, decided by the typed `GatewayException`:
   - success → `applyProcessedRefund`: `PROCESSED`, payment total updated, order `PARTIALLY_REFUNDED` or `REFUNDED`, audit entry, ledger posting,
   - definite rejection (HTTP 4xx except 408 and 409) → `FAILED`,
   - **timeout, network error, 5xx, 408, 409, or any exception type we did not anticipate → stays `PENDING`** (the gateway may have refunded; never mark it failed on a guess).

The adapter derives a stable vendor key from the client key for `X-Refund-Idempotency`, including for valid eight- and nine-character client keys. Order creation supplies the business reference as the receipt. [Razorpay refund contract](https://razorpay.com/docs/api/refunds/create-normal) and [order contract](https://razorpay.com/docs/api/orders/create).

A `PENDING` refund is resolved by a webhook (7.2) or by reconciliation (7.5).

### 7.4 Ledger

Amounts are **integers in paise** (`long`). Never floating point.

| Event | Debit | Credit |
|---|---|---|
| Payment captured | `RAZORPAY_RECEIVABLE` | `REVENUE` |
| Refund processed | `REVENUE` | `RAZORPAY_RECEIVABLE` |
| Refund reversed after the gateway reports failure (`ADJUSTMENT`) | `RAZORPAY_RECEIVABLE` | `REVENUE` |
| Settlement | `MERCHANT_BANK` (net), `RAZORPAY_FEES` | `RAZORPAY_RECEIVABLE` (gross) |

- Each posting is a new `ledger_transaction` with an idempotency key (`PAYMENT-<id>`, `REFUND-<id>`, `REFUND-REVERSAL-<id>`, `SETTLEMENT-<id>`) under a UNIQUE constraint.
- `validateBalance` rejects unbalanced entries before saving.
- Entries are **never edited or deleted**. Mistakes are fixed with a new, opposite posting. Database triggers (V6) enforce this.
- Only money that actually moved is posted. Pending, failed or abandoned payments never touch the ledger.
- A settlement posts the `MERCHANT_BANK` entry only when net > 0 and the `RAZORPAY_FEES` entry only when fees > 0, because the database rejects zero-amount entries.
- `REFUNDS_PAYABLE` is seeded but unused.

### 7.5 Order expiry and reconciliation

**Order expiry** (`OrderExpiryJob`, every minute): one atomic `UPDATE` moves `PENDING` and `PAYMENT_INITIATED` orders to `PAYMENT_EXPIRED` once `expires_at` is more than **5 minutes** past, and **never** touches an order that has any payment attached. A payment that arrives after expiry is still recorded and the order moves to `PAYMENT_CAPTURED`.

**Reconciliation** (`ReconciliationJob` nightly at 02:00, or `POST /reconciliation/run` by an admin):

1. **Settle stuck refunds.** For each `PENDING` refund older than **30 minutes**, ask the gateway for the payment's refunds and match by amount (not already linked to another of our refunds, not older than 5 minutes before ours): gateway `processed` → apply; `failed` → fail ours; still `pending` → link the gateway id and wait; **no matching refund** → it never happened, mark `FAILED`. Each refund is settled in its own transaction, so one failure cannot spoil the rest. If the gateway cannot be asked, the refund stays `PENDING`.
2. **Compare with the gateway** (N7c): orders from the last 48 hours and payments from the last 24 hours, up to 200 per run (limits in section 12).
3. **Check our own books** (`ReconciliationQueries`): captured payment without ledger posting; ledger amount differs from the payment; processed refund without ledger posting; failed refund whose posting was never reversed; unbalanced ledger transaction; payment refunded total differs from its processed refunds; refund `PENDING` too long.
4. Each problem becomes a **risk flag** with rule code `RECON_...` (once per entity and rule; a dismissed flag is not re-raised) and the run is audited.

### 7.6 The payment simulator

`SimulatedGateway` (only with `PAYMENT_GATEWAY=simulator`) plays the gateway:

- `POST /simulator/pay` `{razorpayOrderId, outcome: SUCCESS|FAILURE, international?}` stands in for the checkout popup and returns a payment id and a real HMAC signature.
- `POST /simulator/webhook` `{eventType: payment.failed|payment.captured|refund.processed|refund.failed, paymentId, razorpayOrderId, amountPaise, refundId?, eventId?}` sends a correctly signed webhook to our own handler (use the same `eventId` twice to test duplicate delivery).
- `POST /simulator/refund-mode` `{mode: NORMAL|TIMEOUT_AFTER_SUCCESS|TIMEOUT_NO_EFFECT}` makes refund calls misbehave: the refund happened but the reply "timed out", or the request "never arrived".
- It lists refunds per payment for reconciliation, rejects a refund larger than the payment (like an HTTP 400), and **keeps everything in memory**: after an app restart it no longer knows old payments.

---

## 8. Database and migrations

Flyway owns the schema; Hibernate only validates it.

| Version | Content |
|---|---|
| V1 | `users`, `roles` (seeds `PLATFORM_ADMIN`, `MERCHANT_ADMIN`), `user_role_assignments` |
| V2 | `business_orders` |
| V3 | `payments` |
| V4 | `webhook_events`, `refunds`, `ledger_accounts`, `ledger_transactions` (source types `PAYMENT`, `REFUND`, `SETTLEMENT`, `ADJUSTMENT`), `ledger_entries`, `settlements`, `audit_logs` |
| V5 | products, `risk_flags` |
| V6 | ledger append-only triggers (blocks UPDATE, DELETE, TRUNCATE) |
| V7 | `audit_logs` append-only triggers |
| V8 | adds the `PLATFORM_OPERATOR` role |
| V9 | `merchants` table |
| V10 | merchant on `products` and `business_orders` |
| V11 | `MERCHANT_OPERATOR` role |
| V12 | merchant API keys with a unique prefix and SHA-256 digest |
| V13 | removes the unused `REFUNDS_PAYABLE` account if it has zero ledger references |

**Rules:** never edit a migration that has been applied; add a new `V<next>__description.sql` (two underscores after the version). Because `audit_logs.actor_user_id` references `users ON DELETE SET NULL`, a user with audit history can no longer be deleted; disable users instead.

---

## 9. Security model: rules that must never be broken

These are the project's invariants. Check every change against them.

### Money and payments

1. **Never trust an amount from the client.** Prices come from the database. Compare gateway amount and currency with the order before recording a payment.
2. **Verify signatures server-side**, before any state change, using HMAC-SHA256 and a **constant-time comparison**. Verify webhook signatures on the **raw body**.
3. **Idempotency everywhere money moves.** Use database UNIQUE constraints (ledger key, webhook event id, refund key), not just an `if exists` check. A check-then-insert has a race; the constraint is the real guard. Refund requests **must** carry an `Idempotency-Key`.
4. **Integer paise only.** No `double` or `float` for money.
5. **Ledger is append-only and balanced.** Fix mistakes (including a refund that failed after being booked) with a reversing entry, never an edit. Post only after money has really moved.
6. **Transactions and exceptions:** never catch an exception *inside* a `@Transactional` method and carry on. The transaction is already marked rollback-only and the later save disappears. For webhooks this once meant a failed event vanished while the gateway got HTTP 200. Persist the failure outside the failing transaction and return a non-2xx status so the sender retries. When one job handles many items, give each item its own transaction (`REQUIRES_NEW`).
7. **Uncertain outcome ≠ failure.** After a timeout the gateway may have acted. Keep the record `PENDING` and resolve it from a webhook or reconciliation. Mark `FAILED` only on a definitive rejection. **Any exception type that is not a typed `GatewayException` with a definitive rejection counts as uncertain.** Never decide this by matching error text.
8. **Lock before read-modify-write** on shared money state (`findByIdForUpdate`), and **read the rows only after taking the lock**. Reading an entity first can leave a stale copy in the persistence context; use an id-only query to find the row to lock.
9. **Write the audit entry in the same transaction as the money change** (`AuditService.record`, `Propagation.MANDATORY`).
10. **A late payment must never be lost.** Expired orders can still become `PAYMENT_CAPTURED`; expiry never touches an order that has a payment.

**Payment-attempt invariant:** A failed payment attempt does not end an order; a captured payment must always be recordable, even after a failure or expiry.

### Authentication and authorisation

11. **Deny by default.** Every new endpoint must be added to `SecurityConfig` deliberately and to `HttpSecurityIntegrationTest`.
12. **Least privilege.** Money-moving and audit endpoints are `PLATFORM_ADMIN` only. Operators are read-only.
13. **JWT.** HMAC signing with an environment-provided secret of at least 32 bytes. The default lifetime is 15 minutes. The filter verifies the signature and issuer, maps roles and checks the current merchant status for merchant tokens.
14. **Identity comes from the token, never from the request.** A client-supplied "reviewer" or "actor" field is ignored (`CurrentUser`). Foreign-key columns that hold a user id are only filled with ids that exist.
15. **Passwords:** BCrypt cost 12. Login returns the **same error and similar timing** for unknown user, wrong password and disabled user.
16. **Brute force.** Login limits are 5 failures per IP and email and 20 per IP per 15 minutes. Orders, verification and simulator requests have separate per-IP budgets. Forwarded addresses are accepted only through configured trusted proxies.
17. **CORS:** explicit allow-list from `CORS_ALLOWED_ORIGINS`. Never `*`. Allowed headers: `Authorization`, `Content-Type`, `Idempotency-Key`.
18. **Dev-only features must fail closed in production:** the simulator and `SECURITY_MODE=open` throw at startup when `APP_ENV=production`.

### Secrets and data

19. **Secrets only in environment variables.** `.env` is gitignored. Gateway secrets never appear in code, logs, API responses or the frontend. Only the public key id is sent to the browser.
20. **Never log** passwords, tokens, signatures, key secrets or full card data. Log ids and references. The CI leak scan prints only file names, never the matching text.
21. **Test mode only** for gateway keys while developing. Integration tests refuse to start if `RAZORPAY_KEY_ID` starts with `rzp_live_`.
22. **Treat PII as sensitive.** Customer name, email and phone are staff-only. Error messages must not leak stack traces or internals.
23. **Audit identity:** the audit trail records the logged-in user's email, the caller's address and browser. `X-Forwarded-For` is deliberately not trusted (anyone can forge it).
24. **Rotate on suspicion.** If any key, secret or password is exposed, rotate it immediately.

### Process

25. **Every security rule gets a test.** Add a test when you add or change a rule.
26. **Review the diff before committing** (`git diff --stat`, then `git diff <file>`). Never commit `.env` or machine-specific files.
27. **Pull request and green CI before merging to `main`.**
28. **Pin dependency versions.** Prefer releases at least two weeks old.
29. **Verify gateway API details against the official docs** (header names, fields, event semantics). Do not rely on memory.
30. **A security scanner must not trip on your own safety code.** The CI scan looks for key-shaped strings (`rzp_live_` followed by 10 or more letters or digits) in text files only; the bare prefix inside `RazorpayConfig`'s guard is allowed.

---

## 10. Testing and CI

`mvn test` runs the whole suite. Phase A passed **290 tests** with zero failures, errors or skips, up from 261 on `main`.

| Kind | Classes |
|---|---|
| Unit (Mockito and plain) | `LedgerServiceTest`, `OrderServiceTest`, `OrderExpiryServiceTest`, `BusinessOrderTransitionTest`, `RiskServiceTest`, `RiskDismissTest`, `WebhookServiceTest`, `PaymentServiceTest`, `RefundServiceTest`, `SettlementServiceTest`, `JwtServiceTest`, `JwtAuthFilterTest`, `CurrentUserTest`, `AuthServiceTest`, `LoginAttemptLimiterTest`, `SimulatedGatewayTest`, `GatewayExceptionTest`, `AuditServiceTest`, `ReconciliationServiceTest`, `GatewayPaymentReconcilerTest`, `MerchantTokenTest`, `MerchantScopeTest` |
| Integration (need Docker) | `HealthControllerIntegrationTest`, `UserRepositoryIntegrationTest`, `HttpSecurityIntegrationTest`, `ReconciliationIntegrationTest`, `AuditIdentityIntegrationTest`, `WebhookFailurePersistenceIntegrationTest`, `PaymentFailedWebhookIntegrationTest`, `MerchantSchemaIntegrationTest`, `MerchantOrderIntegrationTest`, `MerchantIsolationIntegrationTest`, `OrderScopeFailClosedIntegrationTest`, `MerchantOnboardingIntegrationTest`, `MerchantAdminOnboardingIntegrationTest`, `MerchantPaymentIsolationIntegrationTest`, `MerchantRefundIsolationIntegrationTest`, `MerchantDashboardIsolationIntegrationTest`, `DashboardStatsIntegrationTest`, `MerchantLedgerIsolationIntegrationTest`, `MerchantSuspensionLoginIntegrationTest`, `SuspendedMerchantOrderIntegrationTest`, `MerchantSuspendEndpointIntegrationTest` |

**Testcontainers lesson:** `BaseIntegrationTest` starts **one** Postgres container for the whole run (static block, no `@Container`). With one container per class, Spring's cached context kept pointing at a stopped container and later test classes failed with "connection refused".

**Integration tests share one database**, so each test must look only at the rows it created, and tests that leave state behind (a stale `PENDING` refund, a simulator failure mode) must clean up in `@AfterEach`.

**SQL checks need real data:** `ReconciliationIntegrationTest` builds consistent data through the public API with the simulator, then damages it with SQL and asserts the damage is detected. JPQL and native-query mistakes show up only when the application context starts, so run the integration tests, not just unit tests.

CI is `.github/workflows/backend-ci.yml` (`PaySphere Backend CI / Build, Test & Package`). It runs `mvn verify`, uploads the test reports, and scans text files for key-shaped live Razorpay strings. It has read-only repository permissions.

---

## 11. What has been done, in order

1. **Baseline from the original base model:** orders, Razorpay adapter, payments, webhooks, refunds, ledger, settlements, risk rules, a React demo UI. Reviewed with a code audit.
2. **Ledger connected:** payments and refunds were not posting to the ledger at all. Wired them; the refund entry now reverses revenue. Ledger made append-only (V6).
3. **Webhook failure handling fixed** (persist failure, HTTP 500, reprocess).
4. **Payment verification hardened:** amount, currency and captured-status checks against the gateway.
5. **Refunds hardened:** idempotency key, correct Razorpay header, row lock, `PENDING` on uncertain outcomes.
6. **Audit trail and risk rules connected** to capture and refunds; `audit_logs` append-only (V7).
7. **JWT login, roles, admin bootstrap** (V8 adds the operator role); **payment simulator**; **API lockdown** (deny by default, CORS allow-list); **login rate limiting**.
8. **CI repaired:** shared test container; secret scan fixed to look at text files for key-shaped strings; workflow indentation fixed; read-only permissions.
9. **Environment script** `scripts/load-env.ps1`.
10. **N1:** order expiry job; late payments on expired orders are still recorded.
11. **N2:** `refund.processed` and `refund.failed` webhooks, including external refunds and reversal of a booked refund; the shared `applyProcessedRefund`; simulator-signed webhooks.
12. **N4:** HTTP-level security tests (every route × anonymous, operator, admin, bad tokens, CORS).
13. **N5, N6:** refunds require an `Idempotency-Key` (`400` otherwise); typed `GatewayException` replaces error-text matching.
14. **N7a, N7b:** nightly reconciliation of payments, refunds and the ledger, and settlement of stuck `PENDING` refunds against the gateway, with simulator failure modes.
15. **N11:** audit trail records the real actor, IP and browser; logins, settlements and flag dismissals are audited; the risk-flag reviewer comes from the token, not the request body.
16. **Zero-fee settlement fix:** `postSettlement` skips zero-amount entries (fees = 0, or fees = gross), with two new tests in `LedgerServiceTest`.
17. **N3:** `payment.failed` webhook records failed attempts; captures upgrade a FAILED row (checkout, webhook and reconciliation); reconciliation still finds a paid retry after a failed attempt.
18. **Webhook failure fix:** `processWebhook` is no longer `@Transactional`, so a failed event keeps its `FAILED` row (rule 9.6). Proven by `WebhookFailurePersistenceIntegrationTest`.
19. **N7c:** recent gateway payments are compared with our records (`GatewayPaymentReconciler`).
20. **N9, first steps:** merchants table (PR #23); merchant on products and orders, taken from the product (PR #24); optional merchant on users and merchant id in the login token (PR #25).
21. **N9 order-read isolation (PR #26):** order list, status filter, by-id and by-reference reads are scoped to the authenticated merchant; `MERCHANT_ADMIN` is allowed through the GET orders security rule.
22. **N9 cross-tenant tests:** `MerchantIsolationIntegrationTest` proves merchant A cannot list, filter or read merchant B's orders (404), a merchant user without a merchant sees nothing, platform staff see all, and a merchant admin gets 403 on payments, ledger, dashboard and audit logs.
23. **N9 fail-closed scoping:** `merchantScope()` now gives no restriction only to `PLATFORM_*` roles; nobody logged in, or an unknown role, sees no orders. Proven by `OrderScopeFailClosedIntegrationTest` (2 of 3 tests failed before the fix).
24. **N9 merchant onboarding:** `POST/GET /api/v1/merchants` and `POST /api/v1/merchants/{id}/admins` (platform admin). A merchant admin is created with a BCrypt-hashed password, the `MERCHANT_ADMIN` role and an audit entry in one transaction; the new admin can log in, the token carries `merchantId`, and the admin sees only their own orders.
25. **N9 payment-read isolation:** payment list, by-id and by-order reads are scoped to the authenticated merchant through the payment's order (`p.businessOrder.merchantId`); `MERCHANT_ADMIN` is allowed through the GET payments rule. Proven by `MerchantPaymentIsolationIntegrationTest` (7 tests; 6 failed with 403 before the fix).
26. **N9 refund-read isolation:** refund by-id, by-payment and by-order reads are scoped the same way through the refund's order. `POST /refunds` stays `PLATFORM_ADMIN` only. Proven by `MerchantRefundIsolationIntegrationTest` (8 tests; 7 failed before the fix). Refund creation, webhooks and reconciliation keep using the unscoped lookups on purpose, because they run as the system or as platform admin.
27. **N9 shared scope rule:** the three private copies of `merchantScope()` were replaced by `MerchantScope.current()` (`security/MerchantScope.java`). Empty means no restriction and is given only to `PLATFORM_*` roles; anyone else gets their own merchant, or an all-zero id that matches nothing. No behaviour change; `MerchantScopeTest` (8 tests). Services must call this and never write their own copy.
28. **N9 dashboard scoping:** `GET /api/v1/dashboard/stats` is open to `MERCHANT_ADMIN` and returns only that merchant's orders, payments and refunds figures, summed in the database. The settlements, risk-flag, webhook and ledger counts have no merchant link, so they are left out of the JSON for merchants instead of shown as `0` (`@JsonInclude(NON_NULL)`); platform staff output is unchanged. Other dashboard routes stay staff-only. Proven by `MerchantDashboardIsolationIntegrationTest` (6 tests) and the existing `DashboardStatsIntegrationTest`.
29. **N9 ledger scoping (PR #36):** `GET /api/v1/ledger/transactions` (and its `sourceType` filter) is open to `MERCHANT_ADMIN` and returns only transactions that come from that merchant's payments (`PAYMENT`) and refunds (`REFUND`, `ADJUSTMENT`), found through the order with a subquery, so no new column was needed and the append-only triggers are untouched. `GET /ledger/accounts` stays staff-only. The endpoint now returns a flat `LedgerTransactionResponse` (entries with account code and name; no idempotency key) built inside the service transaction, and the page size is capped at 100. This also fixed a bug that predated scoping: the endpoint used to return the JPA entities, which loop (transaction, entries, transaction), so the JSON was cut off whenever entries existed, even for platform staff. Proven by `MerchantLedgerIsolationIntegrationTest` (6 tests; 4 errored with invalid JSON before the response object existed).
30. **N9 merchant suspension.** Login and per-request authentication check the merchant's current status.
31. **N9 suspended merchants.** Checkout and the public catalog share the same sellability predicate. Existing payment and late-payment flows continue for previously created orders.
32. **N9 suspend/reactivate actions.** PR #40 (`de67ab3`) added platform-admin-only status changes with audit entries. The 261-test baseline included that change.

---

## 12. Known issues and technical debt

- Reconciliation checks recent orders with gateway IDs and recent recorded payments. Lookbacks are configurable. Gateway-refund lookups remain limited to the first 100 refunds per payment.
- Accepted refunds use the existing provisional booking workflow. A later `refund.failed` reverses the ledger posting. Real Razorpay checkout and refunds have not been exercised against an account.
- Login audit writes are asynchronous. New transactional audit events retain an existing signed user ID where available. Historical rows remain append-only.
- Suspension adds an indexed database check per merchant JWT request. Reactivation restores access for unexpired JWTs and unrevoked API keys.
- The rate limiters and simulator keep state per process. Limits reset on restart.
- Settlements are manually entered in INR. Payment method details remain limited to display-safe fields.
- Merchant-initiated refunds were deferred pending tests for tenant checks under lock and concurrent money movement. Merchant-level product management also remains open. **Do not treat the system as safe for several merchants** until remaining N9 work is complete.
- Use installed Maven. The checked-in Windows wrapper still points to a machine-specific setup.
- See section 14 for frontend status.

---

## 13. Roadmap: what to do next, in order

Each item lists an acceptance test. Keep the steps small, one branch each.

**N10. Dashboard numbers. (Done except pagination of list endpoints.)** SQL aggregate queries instead of `findAll()`; revenue net of refunds; pagination. Acceptance: with a known set of payments and refunds the dashboard figures equal the hand-computed ones (add an integration test).

**N9. Multi-tenancy.** Scoped reads, catalog filtering, live suspension, the merchant operator role and merchant API keys are implemented. Merchant refunds and merchant-managed products remain open.

- [x] Merchants table
- [x] Merchant on products and orders
- [x] Merchant on users and in the login token
- [x] Order reads (list, status filter, by id, by reference) are scoped to the authenticated merchant, fail-closed, with cross-tenant tests
- [x] Merchant onboarding: create and list merchants, create a merchant admin user (platform admin only)
- [x] Payment reads (list, by id, by order) scoped to the authenticated merchant through the order, fail-closed, with cross-tenant tests (`MerchantPaymentIsolationIntegrationTest`)
- [x] Refund reads (by id, by payment, by order) scoped the same way; creating refunds stays `PLATFORM_ADMIN` only (`MerchantRefundIsolationIntegrationTest`)
- [x] One shared fail-closed rule, `MerchantScope.current()`, used by orders, payments, refunds and the dashboard (`MerchantScopeTest`)
- [x] Dashboard stats (`GET /dashboard/stats`) scoped per merchant, sums computed in the database; platform-wide fields (settlements, risk flags, webhooks, ledger count) are left out for merchants (`MerchantDashboardIsolationIntegrationTest`)
- [x] Ledger transaction reads scoped per merchant through the source's order (no new column, append-only triggers untouched); `SETTLEMENT` transactions have no merchant link and are never shown to merchants; flat `LedgerTransactionResponse` replaces the looping entity (`MerchantLedgerIsolationIntegrationTest`)
- [x] Suspension blocks login, existing JWTs and API keys on the next request
- [x] Suspended merchant products cannot receive new orders; existing orders/payment flows remain unchanged
- [x] Platform-admin suspend/reactivate endpoints implemented and locally tested (6 endpoint tests); merged in PR #40 (`de67ab3`)
- [x] Hide suspended merchants' products from the public catalog
- [ ] Merchant-initiated refunds (merchant A must never refund or reconcile merchant B's data); money-moving, so its own careful step
- [x] Merchant operator role with scoped reads
- [x] Hashed, revocable API keys and audit events
- [ ] Merchant-managed products
- [x] Decision: settlements, audit logs, risk flags and reconciliation remain staff-only for merchants; the ledger and audit tables are append-only, so never backfill by disabling triggers

**Live dashboard updates.** SSE was deferred. Dashboard refresh uses polling.

**N12. Observability.** JSON logs carry generated request IDs. Staff-only Actuator endpoints publish failed webhooks, stale pending refunds, reconciliation findings and ledger imbalance. See `infrastructure/alerts/paysphere.rules.yml` for sample Prometheus rules.

**N13. Redis decision.** Removed the unused Compose service. PostgreSQL uniqueness enforces idempotency. Rate limits are in-memory for the single-instance stack.

**N14. Hardening and deployment.** Public limits, headers, trusted proxies, Actuator restrictions and Docker packaging are implemented. Deployment TLS, backups, production credential management, least-privilege roles and MFA remain open.

**N16. Cleanup.** DTOs replaced JPA responses, open-in-view is off, gateway errors have typed outcomes, reconciliation thresholds are configurable, and audit records can reference an existing signed user. V13 conditionally removes the unused ledger account.

**N15. Deliverables from the project proposal:** schema diagram, sequence diagrams (checkout, webhook, refund, reconciliation), test report, CI evidence, monitoring screenshots, demo video and final report. State clearly that the gateway is simulated and that no real money is handled.

---

## 14. Frontend architecture and demo

React and Vite serve a public storefront and a staff console. Hash routes let each screen open directly on a static host. The company session lives in React memory. A reload requires sign-in, and an authenticated `401` clears the current session. The server's route and tenant checks remain authoritative.

The API client uses `VITE_API_BASE_URL` or the local default `http://localhost:8080/api/v1`. The Docker frontend uses the same-origin `/api/v1` nginx proxy. The client unwraps `ApiResponse`, carries the server request ID with errors, and leaves failed requests visible. It has no preview data.

The storefront sends the product code to create a server-priced order. Successful simulator attempts return a signature for the verification endpoint. For a decline, the simulator returns no signature. The storefront uses its signed failure webhook to record the failed attempt. Razorpay mode loads Checkout on demand and uses the gateway order ID and public key from the order response. [Razorpay Checkout integration](https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps).

The console includes Dashboard, Orders, Payments, Refunds, Ledger, Settlements, Risk flags, Reconciliation, Audit log, Merchants and the simulator console where the role allows. Payment refund history opens by payment or order ID. Refund retries preserve the request's original idempotency key. Pending refunds display **Processing**.

The CSS uses light and dark palettes, a responsive navigation drawer, keyboard-operable dialogs and scrollable tables. Browser storage holds only the theme preference. The gateway badge reflects the backend configuration.

- [Frontend setup](frontend/README.md)
- [Database schema](docs/architecture.md)
- [Payment sequences](docs/payment-flows.md)
- [Test and contrast report](docs/test-report.md)

Load the local admin environment and then run the PowerShell demo from the repository root. It requires the simulator and handles no real money.

```powershell
. .\scripts\load-env.ps1
.\docs\demo-simulator.ps1
```

---


## 15. Pitfalls already hit (avoid repeating)

- **Editing or running commands in the wrong folder**. `not a git repository` is the tell-tale.
- **Running `mvn` from the repo root.** `pom.xml` is in `backend/`; from the root Maven says "no POM in this directory".
- **Unsaved edits** reported as "the fix didn't work".
- **Pasting commands or script text into the wrong place**, or many commands at once; the screen overlaps and the output cannot be trusted. Paste one block at a time, and read the prompt first.
- **A new terminal has no variables.** `.env` values, `$base`, `$token` from another terminal do not exist; empty variables silently turn into broken URLs or `-U -d` style errors. Run `. .\scripts\load-env.ps1` and define variables again in each terminal.
- **Comparing two empty values prints `True`.** Print the real ids as well.
- **VS Code reformatting** files (a diff showed only indentation changes). Restore such files with `git restore`.
- **Case slips:** `razorpayOrderID` instead of `razorpayOrderId` broke JSON binding and compilation. `Select-String` is case-insensitive by default; use `-CaseSensitive`.
- **`mvn` not found** in new terminals; the PATH change must be persisted and VS Code restarted.
- **Code that exists but is never called.** The ledger methods, the audit service and the risk rules were all unused once. After adding a service, search for its callers.
- **A framework filter registered twice:** a `OncePerRequestFilter` marked `@Component` is also registered as a servlet filter outside the security chain. Create it inside `SecurityConfig`.
- **Merging a pull request too early**, and **opening it in the wrong direction** (see 3.2).
- **YAML indentation** in the workflow file silently disabled CI.
- **An IDE extension rewriting the project** (Copilot app modernization); see 3.2.
- **A leak scan that matched our own safety code** (compiled `.class` files contain the text `rzp_live_`). Scan text files for key-shaped strings only.
- **Unit tests cannot catch SQL or JPQL mistakes**; the integration tests do.
- **A test run that passes can still be the wrong run.** After adding tests, check the count (`Tests run: 7`, not 5) before trusting "BUILD SUCCESS".

---

## 16. Pre-production checklist

Do not call the project production-ready until every box is ticked.

- [ ] `APP_ENV=production`, `PAYMENT_GATEWAY=razorpay`, `SECURITY_MODE=strict`
- [ ] Gateway account verified by the gateway (KYC) and **live** keys stored in a secrets manager, never in git
- [ ] Webhook endpoint public over HTTPS, with its signing secret configured
- [ ] Unique `JWT_SECRET` generated for production; `ADMIN_PASSWORD` removed after first boot; admin MFA
- [ ] Database role without permission to drop triggers or alter the ledger
- [ ] Rate limiting on every public endpoint, proxy-aware client IP
- [ ] HTTPS and security headers; Swagger closed; actuator limited
- [ ] Reconciliation running and **alerting** (N12), including gateway payment comparison (N7c)
- [ ] Backups tested; logs free of secrets and PII
- [ ] Multi-tenant isolation tests passing for every data family a merchant may access (N9: orders, payments, refunds, dashboard and ledger transactions done; settlements, risk flags, audit and reconciliation remain staff-only)
- [ ] Dependency and secret scanning in CI (a dedicated scanner, not only the simple grep)
- [ ] Legal and compliance review (payments are regulated; this project alone is not a licensed payment system)

---

## 17. Glossary

- **Paise:** 1/100 of a rupee. All amounts are stored as integer paise.
- **HMAC-SHA256:** keyed hash used to prove a message came from someone holding the secret.
- **Idempotency:** repeating the same request has the same effect as doing it once.
- **Double-entry ledger:** every posting has equal debits and credits, so the books must always balance.
- **Append-only:** rows are only ever added, never changed or removed.
- **Reversing entry:** a new posting that cancels an earlier one, instead of editing it.
- **Webhook:** an HTTP call the gateway makes to your server to report an event.
- **Reconciliation:** comparing your records with the gateway's, and your own tables with each other, to find differences.
- **Tenant:** one merchant; multi-tenancy means merchants must never see each other's data.
- **Typed exception:** an exception class that carries meaning (for example "definitely rejected" vs "outcome unknown") so code does not have to read error text.
