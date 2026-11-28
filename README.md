# PaySphere

PaySphere is a payment orchestration app with a public storefront, a staff console, and an append-only, double-entry ledger. The local simulator supports checkout, declines, refunds, and signed webhooks without moving real money. The repository also includes a Razorpay adapter.

**Stack:** Java 21, Spring Boot 3.3.5, Maven, PostgreSQL 16, Flyway, React, TypeScript, and Vite.

## What you can do

| Area | Features |
| --- | --- |
| Storefront | Browse active products, create an order at the server-side price, and simulate a successful or declined payment. The storefront shows the API result and the active gateway mode. |
| Staff console | View the dashboard, orders, payments, refunds, and ledger entries in a responsive light or dark layout. Platform admins can also record settlements, review risk flags and audit events, run reconciliation, manage merchants, and use the Simulator Console in simulator mode. |
| Payments and ledger | Verify checkout signatures and check captured amounts against the gateway. Process signed webhooks and post balanced journal entries for captures, refunds, reversals, and settlements. Amounts are stored as integer paise. |
| Refunds and reconciliation | Use an idempotency key for refund requests. Uncertain gateway outcomes stay pending for webhooks or reconciliation. Reconciliation runs on a nightly schedule and can also be started by a platform admin. |
| Merchant access | Scope reads to each merchant’s own data. Suspension blocks merchant authentication and removes that merchant’s products from the public catalog and checkout. Merchant admins can create and revoke read-only API keys. |
| Operations | View structured logs with request IDs and staff-only metrics for failed webhooks, stale refunds, reconciliation findings, and unbalanced journal entries. The repository includes sample Prometheus alert rules. |

## Run locally

For PowerShell development, install **JDK 21**, **Maven 3.9.x**, **Node.js 22.12+ or 24 LTS**, and **Docker Desktop**. Run the setup commands from the repository root.

### 1. Configure the environment

Keep local values in the gitignored root `.env`. The template contains variable names. [Environment template](.env.example)

```powershell
if (-not (Test-Path -LiteralPath .env)) {
    Copy-Item -LiteralPath .env.example -Destination .env
}
```

| Variable | Local setting |
| --- | --- |
| `DATABASE_URL` | `jdbc:postgresql://localhost:5432/paysphere_dev` for the default local database |
| `DB_USER` | `paysphere` for the default local database |
| `DB_PASSWORD` | The password for the PostgreSQL instance you are using |
| `JWT_SECRET` | A private random value of at least 32 bytes |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Your chosen credentials when creating the local platform admin. The password must be at least 12 characters. |

On startup, the admin bootstrap creates a `PLATFORM_ADMIN` if both admin variables are set and that email is absent from the database. The password is stored as a BCrypt hash. An existing account keeps its original password when the `.env` value changes. [Bootstrap code](backend/src/main/java/com/paysphere/security/AdminBootstrap.java)

### 2. Start PostgreSQL and the backend

For a new local database, run this from the repository root. If `paysphere-postgres` already exists, use `docker start paysphere-postgres` to reuse it.

```powershell
docker compose --env-file .env -f infrastructure/docker-compose.yml up -d postgres
```

From the repository root, load `.env` and start the backend in the same terminal.

```powershell
. .\scripts\load-env.ps1
$env:PAYMENT_GATEWAY = 'simulator'
$env:SECURITY_MODE = 'strict'
Set-Location .\backend
mvn spring-boot:run '-Dspring-boot.run.jvmArguments=-Dspring.devtools.restart.enabled=false'
```

Wait for `Started PaySphereApplication`. The health response should show `gatewayMode` as `SIMULATOR`. [Backend health](http://localhost:8080/api/v1/health)

### 3. Start the frontend

In a second terminal opened at the repository root, run:

```powershell
Set-Location .\frontend
npm.cmd ci
npm.cmd run dev -- --port 5173 --strictPort
```

Open the public storefront or choose **Staff sign in** and use the account’s existing credentials. The frontend defaults to `http://localhost:8080/api/v1`. For a different backend URL, set `VITE_API_BASE_URL` in `frontend/.env.local`. [Storefront](http://localhost:5173/) · [Staff sign in](http://localhost:5173/#/login) · [Frontend setup](frontend/README.md)

### Docker alternative

The full Compose profile starts PostgreSQL, the simulator backend, and the nginx frontend. Use the same root `.env`, with ports 8080 and 5173 available.

```powershell
docker compose --env-file .env -f infrastructure/docker-compose.yml --profile stack up --build -d
```

### Simulator demo

With the app running, choose a product in the storefront. Simulate a success, then use **Payments** and **Ledger** in the staff console to inspect the capture and its journal entry. Platform admins can issue a partial refund and run reconciliation. The PowerShell demo also checks a decline and a retry with the same refund key. Run it from the repository root.

```powershell
. .\scripts\load-env.ps1
.\docs\demo-simulator.ps1
```

## Roles and API

| Role | Access |
| --- | --- |
| `PLATFORM_ADMIN` | Platform-wide reads, operational actions, audit logs, and merchant onboarding and suspension. |
| `PLATFORM_OPERATOR` | Platform-wide operational reads, including settlements, risk flags, and merchant listings. |
| `MERCHANT_ADMIN` | Own dashboard, orders, payments, refunds, and ledger transactions. Can manage keys for its merchant through the API. |
| `MERCHANT_OPERATOR` | The same merchant-scoped reads, with a read-only role. |

Staff sign-in uses a JWT with a default 15-minute lifetime. The frontend keeps the session in memory. Merchant API keys go in the `X-API-Key` header and are limited to scoped reads. The API shows the key at creation and stores a SHA-256 digest. A revoked key fails on the next request.

Strict mode uses an endpoint allow-list. Login and public checkout endpoints are rate-limited, and trusted-proxy IP resolution is opt-in. Production rejects the simulator and open security mode.

| Route | Purpose |
| --- | --- |
| `GET /api/v1/products`, `POST /api/v1/orders` | Public catalog and order creation |
| `POST /api/v1/payments/verify`, `POST /api/v1/webhooks/razorpay` | Checkout verification and signed webhook intake |
| `POST /api/v1/auth/login` | Staff sign-in |
| `POST /api/v1/refunds` | Platform-admin refund with an `Idempotency-Key` header |
| `GET` and `POST /api/v1/merchant-api-keys`, `POST /api/v1/merchant-api-keys/{id}/revoke` | Merchant admin key management |
| `GET /actuator/health`, `GET /actuator/prometheus` | Public health and platform-staff metrics respectively |

See the development API browser for request and response details. [Swagger UI](http://localhost:8080/swagger-ui.html)

## Tests and project status

The recorded verification passed **290 backend tests** and **16 frontend tests**. Chromium exercised approval, decline, balanced ledger posting, partial refund, reconciliation, and cross-merchant isolation on the simulator stack. PR #41 passed backend and frontend GitHub Actions, including dependency and secret scans. The Maven advisory report still requires review. [Test report](docs/test-report.md)

Run `mvn test` from `backend` with Docker Desktop running for Testcontainers. From `frontend`, run `npm.cmd ci`, `npm.cmd run lint`, `npm.cmd test`, and `npm.cmd run build`.

Real Razorpay checkout and deployed alert delivery remain unverified. The current scope leaves merchant-initiated refunds and merchant-managed products open. The dashboard refreshes by polling.

## Repository map

- [`backend/`](backend/) — API, ledger, security, and Flyway migrations.
- [`frontend/`](frontend/) — storefront and staff console.
- [`infrastructure/`](infrastructure/) — Compose stack and sample alerts.
- [Database schema](docs/architecture.md) · [Payment flows](docs/payment-flows.md) · [PowerShell demo](docs/demo-simulator.ps1) · [Test report](docs/test-report.md)

Flyway owns schema changes. Add a migration for each schema change. V6 and V7 enforce append-only ledger and audit records.
