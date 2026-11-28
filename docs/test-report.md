# PaySphere verification report

Verified locally on 29 November 2026 with Java 21, Spring Boot 3.3.5, PostgreSQL 16 in Docker and Node 24. All payment checks used simulated money.

## Automated checks

| Command | Result |
|---|---|
| `mvn test` on fetched `main` | 261 tests, 0 failures, 0 errors, 0 skipped. BUILD SUCCESS |
| `mvn test` on this work | 290 tests, 0 failures, 0 errors, 0 skipped. BUILD SUCCESS |
| `npm ci` | 119 packages installed. npm reported a development dependency deprecation for `whatwg-encoding` |
| `npm run lint` | No findings |
| `npm run build` | Strict TypeScript and Vite build passed |
| `npm test` | 5 files and 16 tests passed |
| `npm audit --omit=dev` | 0 known production dependency vulnerabilities reported |
| Gitleaks source snapshot | No leaks found |
| Maven CycloneDX plugin | Generated the dependency SBOM successfully |
| OSV Maven scan | 104 packages scanned, 22 with findings, 99 unique advisory IDs. The workflow uploads the advisory report for review |

GitHub Actions passed for PR #41. The backend workflow ran the Maven dependency scan and Gitleaks. The frontend workflow ran lint, tests, the build, and the production npm audit. The Maven scan step publishes advisories for review. [Backend run](https://github.com/ishitttaa/PaySphereAI/actions/runs/46192840017) · [Frontend run](https://github.com/ishitttaa/PaySphereAI/actions/runs/46192840182).

Backend regression coverage includes suspended catalog filtering and existing orders, ledger entries selected by transaction ID, DTO serialization, merchant operator access, key creation and revocation, cross-tenant reads, existing sessions after suspension, audit actor foreign keys, proxy trust, headers, rate limits, request correlation, secret-free login logging and operational metrics. Local Razorpay HTTP tests cover typed failures and the external refund idempotency header.

The two new catalog tests failed on the original catalog and passed with the common active-merchant filter. Frontend tests cover role navigation, typed errors, paise formatting, refund-key reuse, and checkout error and decline handling.

## Simulator browser and PowerShell checks

Both Docker images built. PostgreSQL and backend health checks passed, nginx served the frontend, and the backend ran as UID 999. Chromium exercised the workflow on that stack. The first browser sign-in exposed nginx dropping the forwarded host port. Preserving the host and port let Spring recognize same-origin requests.

| Browser check | Actual output |
|---|---|
| Admin login and checkout | `pay_sim_qqewomjk5xnmw6` was `CAPTURED` with `signatureVerified: true` |
| Journal | `ab61443c-e6f7-4ce1-b596-5c86c381f0c7` showed debit and credit of 99,900 paise each |
| Partial refund | `3f14eb6a-916d-41b8-8ccb-b5c68919957c`, 10,000 paise, `PROCESSED` |
| Reconciliation | 0 problems and 0 new flags |
| Decline | `pay_sim_2or4nm4m903xrt` was displayed and persisted as `FAILED` |
| Merchant role | Own order `ORD-98591212-78C6` was present. Other merchant's `ORD-98594819-322A` was absent and direct lookup returned `404` |
| Responsive layout | 1,440 px light dashboard and ledger. 360 px dark dashboard, drawer closed with Escape, focus returned to the menu, theme persisted and the session cleared on reload |

Running `docs/demo-simulator.ps1` against the same stack produced a separate verified capture, 99,900 paise on each ledger side, a processed refund and retry with identical ID `199cb2ff-1a2b-40fa-b8b6-7b3571d2f563`, a failed payment and 0 reconciliation findings.

## Theme contrast

Ratios are sRGB relative-luminance comparisons for text, links, badges, focus treatments and control borders used by the two palettes. Values are rounded for display. Threshold decisions use the unrounded ratios. [WCAG minimum text contrast](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) and [non-text contrast](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html).

| Foreground | Background | Minimum | Light | Dark |
|---|---|---:|---:|---:|
| `--text` | `--bg` | 4.5 | 15.60 | 16.09 |
| `--text` | `--surface` | 4.5 | 16.91 | 14.62 |
| `--text` | `--surface-2` | 4.5 | 15.02 | 12.50 |
| `--text-2` | `--bg` | 4.5 | 7.94 | 11.34 |
| `--text-2` | `--surface` | 4.5 | 8.61 | 10.31 |
| `--text-2` | `--surface-2` | 4.5 | 7.65 | 8.81 |
| `--text-muted` | `--bg` | 4.5 | 5.74 | 8.55 |
| `--text-muted` | `--surface` | 4.5 | 6.22 | 7.77 |
| `--text-muted` | `--surface-2` | 4.5 | 5.52 | 6.64 |
| `--brand` | `--bg` | 4.5 | 6.04 | 8.60 |
| `--brand` | `--surface` | 4.5 | 6.55 | 7.82 |
| `--brand` | `--surface-2` | 4.5 | 5.82 | 6.68 |
| `--accent` | `--bg` | 4.5 | 5.74 | 10.71 |
| `--accent` | `--surface` | 4.5 | 6.22 | 9.74 |
| `--accent` | `--surface-2` | 4.5 | 5.53 | 8.32 |
| `--brand` | `--brand-soft` | 4.5 | 5.63 | 5.42 |
| `--brand-on` | `--brand` | 4.5 | 6.55 | 8.40 |
| `--brand-on` | `--brand-hover` | 4.5 | 8.30 | 10.91 |
| `--success` | `--success-soft` | 4.5 | 5.98 | 8.79 |
| `--warning` | `--warning-soft` | 4.5 | 6.68 | 9.06 |
| `--danger` | `--danger-soft` | 4.5 | 6.26 | 7.47 |
| `--info` | `--info-soft` | 4.5 | 6.83 | 7.93 |
| `--sidebar-text` | `--sidebar-bg` | 4.5 | 11.20 | 12.14 |
| `--sidebar-heading` | `--sidebar-bg` | 4.5 | 16.24 | 17.86 |
| `--sidebar-heading` | `--sidebar-active` | 4.5 | 11.64 | 12.38 |
| `--control-border` | `--bg` | 3.0 | 3.56 | 5.00 |
| `--focus` | `--bg` | 3.0 | 6.04 | 10.93 |
| `--control-border` | `--surface` | 3.0 | 3.86 | 4.54 |
| `--focus` | `--surface` | 3.0 | 6.55 | 9.94 |
| `--control-border` | `--surface-2` | 3.0 | 3.43 | 3.88 |
| `--focus` | `--surface-2` | 3.0 | 5.82 | 8.49 |

These are palette checks. A full accessibility certification, deployed alert delivery and real Razorpay checkout remain unverified. Merchant-initiated refunds and SSE were deferred. The dashboard polls the scoped stats endpoint.
