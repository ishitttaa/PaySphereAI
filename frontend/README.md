# PaySphere frontend

The React and TypeScript app includes a public storefront and a role-aware operations console. It uses backend data for every screen. The local simulator handles no real money.

## Run locally

Start the backend with `PAYMENT_GATEWAY=simulator` and load the local admin credentials. From this directory, with Node 22.12+ or 24 LTS, run these PowerShell commands.

```powershell
npm ci
npm run dev
```

Open `http://localhost:5173`. Staff sign in uses the account bootstrapped by the backend. The public catalog and checkout are available without staff sign-in.

`VITE_API_BASE_URL` defaults to `http://localhost:8080/api/v1`. Copy `.env.example` to `.env.local` to set a different API URL. The Docker image defaults to the same-origin `/api/v1` nginx proxy. Vite exposes variables in the browser bundle, so keep credentials in the backend environment.

## Checkout and administration

Successful simulator payments go through backend signature verification. Declines use the simulator's signed failure event. The live integration loads Razorpay Checkout on demand. It requires a configured gateway account and has not been exercised end to end.

The staff console displays API records and errors. Sessions are kept in memory, and the saved theme preference is the only app data in browser storage. Platform admins can refund captured payments, record settlements, review risk, run reconciliation, and onboard merchants. Merchant users see their scoped dashboard, orders, payments, refunds and journal postings.

## Verification

```powershell
npm run lint
npm test
npm run build
npm audit --omit=dev
```

Vitest covers Indian rupee formatting, error mapping, role navigation, refund retry identity and checkout failure behavior. See the [project test report](../docs/test-report.md) for simulator and contrast results.
