# YIDO — Production Backlog

_Last updated: 29/11/2026 · Owner: Dimitrios_

This is everything left to do before YIDO goes to production, taken from the code review of 28/11/2026, the
[Production Readiness Guide](https://claude.ai/artifact/JFhkpeo1QLoom1Qv25cXWt), the
[Cost Model](https://claude.ai/artifact/QzcFhqcYnHvQoRtSBqoPvG), and the Business and Marketing Plans (16/10/2026).

**Stack stays .NET:** ASP.NET Core + EF Core + SQL Server (Azure SQL) + Hangfire on Azure Container Apps,
with the existing Next.js frontend. Every new backend piece below is a .NET library or an Azure service.

**Legend**

- **P0**: blocks the closed beta (target mid-March 2027)
- **P1**: blocks the public launch (target May–June 2027)
- **P2**: after launch
- `d` = developer-days, for one developer who knows the code

| Area | Section | Days | Mostly |
| --- | --- | --- | --- |
| Partner decisions | §0 | — | P0 |
| Platform upkeep (.NET 10, commit work, pinned versions) | §1 | 3–4 | P0 |
| Features | §2 | 36–46 | P0/P1 |
| Admin UI | §3 | 5–6 | P1 |
| Testing | §4 | 6–8 | P0/P1 |
| Documentation | §5 | 2–3 | P1 |
| Production & infrastructure | §6 | 3–4 | P0 |
| Licenses | §7 | 0.5 | P0 |
| Printed invitation conversion (not in the total) | §9 | 7–10 | P1/P2 |
| **Total** | | **56–72** | |

The total is higher than the guide's 50–65 days because it adds the .NET 10 upgrade and counts documentation and guest work separately.

---

## 0. Decisions needed before coding (partners)

- [x] **P0** _Decided 29/11/2026: business plan tiers._ Final packages: Free / Silver 49€ / Gold 119€ / Platinum 199€, with limits of 30 / 100 / 300 / 1,000 people, and the feature matrix (guide §4)
- [x] **P0** _Decided 29/11/2026: free beta via 100% promo code._ Beta free (a 100% promo code) or discounted. Recommended: free, so tax documents can wait until soft launch
- [x] **P0** _Decided 29/11/2026: about 20 h/week until April._ Development hours: about 20 h/week until April, or accept an autumn 2027 launch
- [ ] **P0** _Deferred 29/11/2026 ("not for now"): not needed while the beta is free; must be decided before soft launch, when real payments start._ Tax documents through a certified provider API (recommended) or your own myDATA integration
- [x] **P0** _Decided 29/11/2026: as recommended._ Media at launch: cover, people photos and a small gallery. Video as links only. Guest uploads hidden
- [x] **P0** _Decided 29/11/2026: as recommended; lawyer still to confirm._ What happens to data after an event: offline at event + 3 months, export until + 6 months, then deleted (lawyer to confirm)
- [x] **P1** _Decided 29/11/2026: as recommended._ First three paid services: design 59€, done-for-you 79€, print suite 29€
- [ ] **P1** _Open 29/11/2026: not yet decided; talk to the partners before the beta._ The I.K.E. owns the domain, Stripe, Azure, the email provider and the code (written assignment of rights)

### Feature decisions (29/11/2026)

- [x] **Free tier:** 30 people, published for 30 days (`publish_days` = 30), "Made with YIDO" footer
- [x] **Markets:** Greece only at launch, with a country check at checkout. EU OSS VAT waits
- [x] **Upgrades:** Silver→Gold→Platinum charging the difference, built in P1 (before launch)
- [x] **RSVP:** public slug in the beta, personal per-guest/household links in P1
- [x] **Analytics:** own funnel events in the database, plus Plausible loaded only after cookie consent. Plausible is a paid hosted service, not a library, so §7 is unaffected
- [x] **Partners:** `Partner` entity and commission report in P1, as planned
- [x] **Email:** SendGrid, as in the code. Check its current plan and limits before the beta
- [x] **Security:** email verification and admin 2FA both required in P0

## 1. Platform upkeep

- [x] **P0 · 1–2d · Upgrade .NET 9 → .NET 10 LTS.** .NET 9 left support on 10/11/2026, so it gets no more security fixes. .NET 10 is supported until November 2028. Done 20/12/2026 (SDK 10.0.405, EF Core 10.0.16). Still to do: run the migrations against a copy of staging
  - Change `TargetFramework` to `net10.0` in all 5 projects, and EF Core and ASP.NET packages to `10.*`
  - Base images `mcr.microsoft.com/dotnet/aspnet:10.0` and `sdk:10.0` in `docker/*.Dockerfile` and in `src/*/Dockerfile`
  - Update `DOTNET_VERSION` in `.github/workflows/ci.yml` and `deploy.yml`
  - Re-run migrations against a copy of staging, then the full test suite
- [x] **P0 · 0.5d** Commit the uncommitted template work: 12 modified files plus the new Baptism, Birthday, Video and EventLanding templates, `registry.ts` and `template-gallery.tsx`. Done 29/11/2026 (commit 539afed)
- [x] **P0 · 0.5d** Decide what happens to the Figma export folder `Classic Greek Wedding Invitation (3)`. Move it out of the repo or add it to `.gitignore`: it carries its own `package.json` and Unsplash photos. Done 20/12/2026: added to `.gitignore`
- [ ] **P0 · 0.5d** Six Labors licence key for ImageSharp (found 20/12/2026). Version 3.2+ refuses **Release** builds without a key, so CI and the Docker images fail until there is one. Community licences are free under US$1M revenue but need an application at licensing.sixlabors.com. 3.1.x needs no key but has known high-severity vulnerabilities. Alternative: SkiaSharp (MIT)
- [x] **P0 · 0.5d** Pin wildcard package versions (`9.*`, `3.*`, `7.*`) to exact versions, so builds can be reproduced and license changes don't slip in (see §7)
- [x] **P1 · 0.5d** Remove the duplicate expiry job in `InvitationPlatform.Worker`. Hangfire in the API already runs it daily. Drop the Worker container and Dockerfiles if nothing else uses them

## 2. Features

### 2.1 Packages and pricing — 3–4d

- [x] **P0** `PackageTier`: add `Free`, rename to Silver / Gold / Platinum, write the EF migration, re-seed staging. Done 29/11/2026: stored values 1–3 kept (Mini→Silver, Digital→Gold, Video→Platinum), so no schema migration; the seeder syncs `PackageCatalog` on every start
- [x] **P0** `DatabaseSeeder.cs`: new prices and feature values. Add `remove_branding` and `publish_days`, remove `event_duration_months`
- [x] **P0** Free tier: every new event gets an active Free subscription, so publishing works without paying. Done: existing events without a subscription get Free on next start
- [x] **P0** `max_guests` counts people (guest + allowed companions + children), not guest records (`GuestsController` line 179). Done: guest + `AllowedPlusOnes`. Children are not counted, because a guest has no allowed-children field yet
- [x] **P1** Upgrades: Silver→Gold→Platinum checkout charges the difference (`CheckoutController` refuses a second purchase today). Done 20/12/2026: charges the price minus what was really paid for the event, so a discounted Silver does not count as 49€
- [ ] **P1** "Made with YIDO" footer with UTM link on Free and Silver invitations
- [x] **P0** Update the pricing page, homepage pricing, `CLAUDE.md` and `docs/TECHNICAL-PLAN.md`. They still say Mini/Digital/Video 49/99/179€

### 2.2 Event lifecycle — 3d

- [x] **P0** Reject event dates more than 12 months ahead (18 with the paid `long_lead` option). Done for 12 months; the paid `long_lead` option is not built yet
- [x] **P0** `Subscription.ExpiresAt` = event date + 3 months, recalculated when the date changes (`CheckoutController` line 259 uses the purchase date today)
- [x] **P0** Date changes: 2 free changes, each audit-logged, then via support. Done: admins are not limited
- [ ] **P1** Stages Live → Closed (event + 3 months, read and export only) → Deleted (event + 6 months), handled by the daily Hangfire job
- [ ] **P1** Owner emails 14 days before Closed and 14 days before Deleted
- [ ] **P1** "Lifecycle" add-on type for the paid hosting extension (+12 months)

### 2.3 Payments, VAT and tax documents (myDATA) — 6–8d

- [x] **P0** Make `Stripe:AllowDevBypass` default to `false` in code, and refuse to start in Production if it is on (Bicep already sets it to false in production)
- [x] **P0** `ProcessedStripeEvents` table, so a repeated webhook never activates an order twice. Also fixed: the anonymous webhook could not see the order through the tenant query filter, so real Stripe payments never activated
- [x] **P0** Stripe promotion codes on Checkout (beta and partner codes). Done: `AllowPromotionCodes`; create the codes in the Stripe dashboard
- [x] **P1** `Order`: add `NetAmount`, `VatAmount`, `VatRate`, `BillingCountry` and billing details. Optional invoice details: ΑΦΜ, ΔΟΥ, company name, address. Done 20/12/2026, also shown on the admin orders page. VAT rate in `Tax:VatRate`; ΑΦΜ check digit verified
- [x] **P1** Sell only within Greece at launch (country check), so EU OSS VAT rules can wait. Done 20/12/2026: the customer states the country at checkout. The card's own country is not compared
- [ ] **P1** `ITaxDocumentProvider` interface in Application and the provider's API client in Infrastructure. Hangfire job `IssueTaxDocument(orderId)`, idempotent per order. Store MARK, UID, QR URL and PDF on the order
- [ ] **P1** Refund → `IssueCreditDocument(orderId)` against the original MARK
- [ ] **P1** Document types (accountant to confirm): 11.2 for consumers, 2.1 for businesses, 11.4 / 5.1 for credits. Payment method recorded as card/e-POS
- [ ] **P1** Purchase email with the PDF document, sharing instructions and FAQ link. _Partly done 20/12/2026: the email goes out with price, VAT, sharing instructions and FAQ link; the PDF waits for the tax-document provider_
- [x] **P1** Required checkbox at checkout giving up the 14-day withdrawal right, with its text and time stored on the order (lawyer to confirm wording). Done 20/12/2026: the exact text is stored on each order. The wording in `Billing.WithdrawalWaiverText` is a draft until the lawyer confirms it
- [x] **P0** Found and fixed 20/12/2026: refunds left the package active; orders with a promotion code stored the full price; delayed payments (SEPA) activated before the money arrived; an abandoned checkout hid the event's real package; an admin could buy while acting as a customer

### 2.4 Paid services (extras) — 4–5d

- [ ] **P1** `ServiceOrder` entity: type, event, status Requested → In progress → Delivered → Accepted, revisions used, minutes logged, assignee, notes, files
- [ ] **P1** Buying a service goes through the same checkout and tax-document flow. The customer fills a brief and can attach reference images
- [ ] **P1** The customer approves a delivery or asks for a revision. Revisions are capped by the service terms
- [ ] **P2** Quote flow for premium custom design (129€+): admin sends a Stripe payment link
- [ ] **P2** Extra language: content per language for each section, and a language switch on the public page (about 5d)
- [ ] **P2** Automated print-suite PDF (QuestPDF, see §7). Until then a designer makes the PDF by hand

### 2.5 Media — 2–3d

- [x] **P0** Feature flags: hide guest photo uploads (the 29€ add-on). Video by YouTube/Vimeo link only. Background audio only from a library YIDO owns. Done 29/11/2026 as server-side flags (`Media:*`, all off). The wedding editor takes a YouTube ID; there is no Vimeo field or audio library picker yet
- [x] **P0** Storage quota per event in MB, on top of photo counts. Done: `max_storage_mb` 25 / 50 / 200 / 500
- [x] **P0** Check each file's real type from its first bytes, not only the declared type
- [x] **P0** Re-encode every original (not only thumbnails) and strip metadata, including GPS location (ImageSharp). Done for owner media, people photos and guest uploads; originals are capped at 2560 px
- [ ] **P1** Delete media at the Deleted stage, with a ZIP download during Closed
- [ ] **P1** Serve images through Cloudflare cache

### 2.6 Guests — 3d

- [x] **P0** Import guests from Excel/CSV (ClosedXML is already in the project) with preview and error rows. Done: Greek or English headers, `;` or `,` CSV, UTF-8 or Windows-1253
- [ ] **P1** Unique RSVP link per guest or household (token), instead of the public slug only
- [ ] **P1** Make the allergies field optional, say who sees it, and delete it with the event (it counts as health data under GDPR)

### 2.7 Legal and GDPR — 4–5d (plus the lawyer)

- [x] **P0** `/terms`, `/privacy`, `/cookies` and `/refunds` pages with a version number. Replace the footer mailto. Done 29/11/2026 as drafts marked for the lawyer; company details are placeholders in `src/lib/legal.ts`
- [x] **P0** Accepting the terms is required at sign-up and checkout. Store `TermsVersion` and `AcceptedAt`. Done, also for invited users. Version kept in `Legal:TermsVersion` and `LEGAL_VERSION`
- [x] **P0** Cookie consent banner. Analytics load only after consent. Done: Plausible loads only after "Accept"; never on invitation pages
- [x] **P0** `noindex` on `/e/{slug}` (today `e/[slug]/layout.tsx` sets Open Graph tags only, so invitations can be indexed by Google)
- [x] **P0** Privacy notice on the RSVP form for guests. Done in all 12 RSVP forms
- [x] **P0** Self-host template fonts. Templates load `fonts.googleapis.com` directly, which sends visitors' IP addresses to Google. Use `next/font` like the main layout does. Done with `@fontsource` packages (same family names, so templates are unchanged)
- [ ] **P1** "Download my data" (JSON + Excel) and "Delete my account" (purged after 30 days)
- [ ] **P1** Retention jobs: lifecycle purge, soft-deleted records, logs. Orders and tax documents are kept for the legal period
- [ ] **P1** Double opt-in for the waitlist and newsletter, with an unsubscribe link

### 2.8 Marketing and growth — 7–9d

- [x] **P0** Waitlist form (email, event type, event month) with double opt-in, stored in the database and exportable. Done: homepage section, double opt-in, unsubscribe link, admin CSV export at `/api/v1/waitlist/export.csv`
- [x] **P0** Consent-based analytics. Store the first UTM source, medium and campaign on the tenant at sign-up. Done: first-touch UTM is kept in the browser only after analytics consent and saved on the tenant at sign-up
- [x] **P0** Funnel events in the database: `signed_up`, `event_created`, `invitation_completed`, `purchased`, `published`, `first_rsvp`. Done: `FunnelEvents` table via `FunnelTracker`. "invitation_completed" = first section save once the event has a date and a venue
- [ ] **P1** Four Greek landing pages: wedding invitation, baptism invitation, wedding RSVP, event QR. Each has a demo, prices and FAQ
- [ ] **P1** Three demos (wedding, baptism, birthday) with a test RSVP that needs no sign-up
- [ ] **P1** `sitemap.xml`, `robots.txt`, canonical URLs, structured data (FAQ, Offer)
- [ ] **P1** `Partner` entity with its own code and discount, and `PartnerId` on the order. Commission report at 10–15% after the refund window
- [ ] **P1** Lifecycle emails, sent by Hangfire with an `EmailLog` and an unsubscribe link: welcome, unfinished setup, purchase confirmation, export reminder, review request + referral code
- [ ] **P2** Blog (MDX) for SEO articles
- [ ] **P2** Customer referral codes

### 2.9 Security — 4–6d

- [x] **P0** Require email verification (`RequireConfirmedEmail = true` in `Infrastructure/DependencyInjection.cs`). Done: unverified accounts get a "verify your email" answer only with the right password, plus a resend link
- [x] **P0** Admin 2FA: enrolment and login screens (the backend exists), then require it for the Admin role. Done: admin rights need a session that passed 2FA (`Security:RequireAdminMfa`, off in Development)
- [x] **P0** CSP without `unsafe-inline` in production (nonce for Next.js). Done for scripts (nonce + strict-dynamic in `src/proxy.ts`). `style-src` keeps `unsafe-inline` because templates use inline style attributes, which nonces cannot cover
- [x] **P0** Turnstile also on sign-up, forgot password, the waitlist, and login after failed attempts. Done: login asks for it after 2 failed passwords on the account
- [x] **P0** Mask emails and phone numbers in logs
- [ ] **P1** Dependency scanning (Dependabot), container scanning (Trivy) and code scanning in CI (see §7 for CodeQL on private repos)
- [ ] **P1** OWASP ZAP baseline scan against staging. Fix every high finding
- [ ] **P2** Optional 2FA for customers

## 3. Admin UI — 5–6d (P1)

The APIs exist unless the line says "new".

_Decided 29/11/2026: impersonation in P1 (before launch), services queue as an admin screen, full KPI page, templates stay in code._

- [x] Impersonation: button, required reason, "editing as …" banner, 60-minute limit, audit entries under the real admin's name. Done 29/11/2026: while impersonating the admin acts exactly as the customer (no admin bypass); every change is logged as `impersonation.request`
- [x] Audit log viewer: search by user, tenant, action and date. Exports and impersonation included. Done at `/admin/audit` with CSV export (the export is itself audited)
- [x] Media moderation queue (flagged images). Done at `/admin/moderation`: flagged images plus unreviewed guest uploads
- [ ] Services queue (new): filter by status, log minutes, upload deliverables, mark delivered
- [ ] Failed tax documents (new): see the error, retry
- [ ] Partners and commissions (new): codes, sales, commission due
- [x] Waitlist export and GDPR request log (new). Done at `/admin/waitlist` and `/admin/gdpr` (one-month deadline, overdue highlighted)
- [ ] **P2** Template management: create a template and upload its assets (only editing exists today). _Decided 29/11/2026: templates stay in code for now, so this moves after launch and saves about 1.5d from the 5–6d_
- [x] KPI page: sign-ups, completed invitations, paid orders by package, average order value with and without extras, refunds, partner sales, support minutes per paid event, and a monthly ad-spend field per channel to work out customer acquisition cost. Done at `/admin/kpis`, except partner sales (waits for §2.8 partners). Support minutes come from `/admin/support`
- [x] Customer support: `/help` FAQ page, and a "Report a problem" form that attaches the tenant, event, page and browser. Done: `/help` and `/admin/support`; reports email `Support:Email`

## 4. Testing — 6–8d

Today there are 20 domain tests, 5 health-check tests and 1 Playwright smoke test.

- [x] **P0** Integration tests on a real SQL Server (Testcontainers) replacing EF InMemory for the important flows. Done 29/11/2026 without Testcontainers (no Docker here): LocalDB locally, a SQL Server service container in CI (`YIDO_TEST_SQL`); each run migrates a fresh database
- [x] **P0** Cross-tenant isolation: one test per customer-owned endpoint (events, guests, RSVPs, media, tables, invitations, persons, venues), proving tenant A gets 404 on tenant B's data. Done: 49 read/change/create attempts against another tenant. Found and fixed: manual RSVP could be added to another tenant's event
- [x] **P0** Entitlements: people limits 30/100/300/1,000, gated features per package. Done for Free (30 people) and Gold gates over HTTP; Silver/Platinum limits are covered by catalog tests
- [x] **P0** Lifecycle: date rules, expiry recalculation, stage changes. Done: 12-month limit, 2 date changes + audit, expiry recalculation, Free 30 days. The Closed/Deleted stages are P1
- [x] **P1** Payments: a webhook replayed twice activates once, one tax document per order, a refund creates a credit document. Done 20/12/2026 except tax and credit documents, which wait for the provider
- [x] **P0** Playwright on mobile (390 px) and desktop: sign up and verify, create an event, edit and publish (Free), guest RSVP and change, guest import/export. Done 20/12/2026: `npm run test:e2e`, with its own database. Runs locally; not yet part of CI
- [ ] **P1** Playwright: buy Silver in Stripe test mode, upgrade to Gold, refund, admin impersonation
- [ ] **P1** Load test (k6): 300 guests opening one invitation and sending RSVPs at the same time
- [ ] **P1** Restore test: restore the latest Azure SQL backup into a temporary database and check row counts (monthly from then on)
- [ ] **P1** ZAP scan (§2.9) and the security checklist in `TECHNICAL-PLAN.md` §15 filled in
- [ ] **P1** Assertion library: AwesomeAssertions or Shouldly, **not** FluentAssertions 8 (see §7)

## 5. Documentation — 2–3d

- [x] **P0** `CLAUDE.md`: new package names and prices. Hangfire, storage and email are built. .NET 10. Done 20/12/2026, with .NET 10 and the burgundy/gold colours
- [x] **P0** `docs/TECHNICAL-PLAN.md`: packages, lifecycle, media scope
- [x] **P0** `docs/TEMPLATE-INTEGRATION-GUIDE.md`: template switching is done, so remove it from TODO
- [ ] **P1** `docs/OPERATOR.md`: production runbook covering deploys, rollback, restore test, failed tax documents, refunds, GDPR requests, impersonation rules
- [ ] **P1** `docs/DEPLOYMENT.md`: production environment, Cloudflare, SPF/DKIM/DMARC, GitHub environment approval
- [ ] **P1** Security checklist (tech plan §15) and production checklist (§23) with a status for each item
- [ ] **P1** Customer help content (Greek FAQ), and support canned replies
- [ ] **P1** `THIRD-PARTY-NOTICES.md` listing the licenses of every shipped library (§7)
- [ ] **P1** Correct Business Plan §7: the stack is .NET + Next.js, not Node/Express/MySQL

## 6. Production and infrastructure — 3–4d

- [x] **P0** Production environment from `deploy.yml` with a GitHub environment that needs manual approval. Done in code: production deploys only by manual run. Turn on Required reviewers for the `production` environment in GitHub settings (see `docs/DEPLOYMENT.md`)
- [ ] **P0** Everything under the I.K.E.'s Azure subscription, Stripe account and domain
- [ ] **P0** Cloudflare (free plan) in front of `yido.gr`: DNS, TLS, caching, basic WAF/DDoS protection
- [x] **P0** Azure SQL: explicit backup retention plus a monthly long-term backup. Blob storage: soft delete and versioning. Done in Bicep: 7-day PITR, monthly LTR for 12 months, blob soft delete + versioning for 14 days
- [x] **P0** Application Insights alerts: health probe, 5xx rate, failed Hangfire jobs, Stripe webhook errors, failed tax documents. Plus an external uptime check. Done in Bicep (needs `ALERT_EMAIL`): uptime checks, 5xx, Hangfire, Stripe webhook, unhandled exceptions. Failed tax documents wait for §2.3
- [ ] **P0** Email via Azure Communication Services over SMTP (the existing `SmtpEmailSender`), or SendGrid. SPF, DKIM and DMARC on `yido.gr`
- [ ] **P0** Read one full month of the staging bill. The model expects about €40/month for Azure, or about €67 if the containers never go idle
- [ ] **P1** Logging at Warning level in production, and a daily cap on Log Analytics
- [ ] **P1** Hangfire dashboard reachable only by admins in production (today it is mapped only in Development)
- [ ] **P2** Lean setup if cost matters: a 0.25 vCPU API container, Basic database, GitHub container registry (about €19/month)

## 7. Third-party licenses

Checked on 29/11/2026. **Nothing in the code today needs a paid license.** Two libraries are free only while
revenue is under a limit, and a few common .NET libraries went commercial in 2025, so watch for them.

### 7.1 Libraries in the code today

| Package | Version | License | Paid? | Action |
| --- | --- | --- | --- | --- |
| **SixLabors.ImageSharp** | 3.2.1 | Six Labors Split License | **Free under US$1M annual gross revenue**, commercial license above that. Release builds need a licence key (§1) | Version pinned. Check revenue every year. Alternative: SkiaSharp (MIT) |
| **Hangfire.Core / .SqlServer / .AspNetCore** | 1.8.24 | LGPL v3 | No. Free for commercial use; Pro add-ons are paid and not used | Keep the license notice |
| ClosedXML | 0.104.2 | MIT | No | — |
| QRCoder | 1.6.0 | MIT | No | — |
| Stripe.net | 47.4.0 | Apache 2.0 | No (Stripe charges per payment) | — |
| SendGrid | 9.29.3 | MIT | No (the email service is paid per plan) | Or Azure Communication Services over SMTP |
| Azure.Storage.Blobs | 12.29.2 | MIT | No | — |
| Swashbuckle.AspNetCore.SwaggerUI | 10.3.1 | MIT | No | Only the UI page; .NET creates the OpenAPI document |
| Microsoft.AspNetCore.*, EF Core, Identity, OpenApi, Extensions | 9.* → 10.x | MIT | No | Upgrade to 10 (§1) |
| xunit, xunit.runner.visualstudio | 2.9.2 / 2.8.2 | Apache 2.0 | No | — |
| coverlet.collector, Microsoft.NET.Test.Sdk, Mvc.Testing | — | MIT | No | — |
| next, react, react-dom | 16.2.11 / 19.2.4 | MIT | No | — |
| motion | ^13.2 | MIT | No (the "Motion+" extras are separate and paid) | Don't add Motion+ packages without a license |
| lucide-react | ^1.45 | ISC | No | — |
| tailwindcss, eslint, typescript, @playwright/test | — | MIT / MIT / Apache 2.0 / Apache 2.0 | No | — |

### 7.2 Libraries and tools the backlog adds

| Package / tool | For | License | Paid? |
| --- | --- | --- | --- |
| FluentValidation | Input validation | Apache 2.0 | No |
| Testcontainers.MsSql | Integration tests | MIT | No |
| **AwesomeAssertions** or Shouldly | Test assertions | Apache 2.0 / BSD | No |
| **FluentAssertions 8+** | — | Xceed commercial | **Yes, about US$130 per developer per year for commercial use.** Don't use it, or stay on 7.x |
| **QuestPDF** | Print-suite PDF (P2) | Community License | **Free under US$1M annual gross revenue**, paid above (from US$999) |
| **MediatR 13+ / AutoMapper 15+** | Not needed | Commercial (Lucky Penny) | Free community edition under US$5M revenue, **needs a license key**. Prefer plain services and Mapperly (MIT) |
| Serilog / Application Insights SDK | Logging | Apache 2.0 / MIT | No (Azure bills for log ingestion) |
| k6 | Load test | AGPL v3 (used as a tool only) | No |
| OWASP ZAP, Trivy | Security scans | Apache 2.0 | No |
| Dependabot | Dependency alerts | GitHub feature | No, free on every plan |
| **GitHub CodeQL** | Code scanning | GitHub Code Security | **Paid for private repositories** (GitHub Team + Code Security). Free alternative: Semgrep Community Edition or `dotnet list package --vulnerable` |

### 7.3 Assets

| Asset | License | Note |
| --- | --- | --- |
| Fonts: Inter, Literata, Playfair Display, Cormorant Garamond, Great Vibes, Cinzel, Lato, Raleway, DM Sans/Serif/Mono, Fraunces, Bodoni Moda, Crimson Pro | SIL Open Font License (Google Fonts) | Free. Self-host them (§2.7) for GDPR |
| Unsplash photos in templates and demos | Unsplash License | Free, commercial use allowed. Not allowed: collecting them into a competing photo service. Download the ones you keep and host them yourself, instead of linking to `images.unsplash.com` |
| shadcn/ui and MUI (Figma export only) | MIT | Not in the shipped app |
| Template SVGs and `hero.png` | Own work? | **Confirm who made them and that YIDO owns them** |

### 7.4 Developer tools (as far as I know, not checked)

- Docker Desktop: free for small businesses (under 250 employees and under US$10M revenue)
- Visual Studio Community: allowed for a small team. VS Code: free. JetBrains Rider: paid for commercial use
- SQL Server LocalDB/Express: free. Azure SQL is billed as a service

## 8. Gates

**Beta gate (mid-March 2027):** every P0 above is done, the restore test has passed, alerts are firing, the terms and privacy pages are
published, and isolation and core end-to-end tests are green.

**Launch gate (May–June 2027):** every P1 is done, there are 0 critical/high security findings, purchase → tax document → refund → credit
document is tested with the real provider, the load test has passed, at least 10 beta events ran without a critical bug, and support is ready.

---

## 9. Printed invitation to electronic invitation (admin) — 7–10d (P1/P2)

Added 29/11/2026 after analysis. Not counted in the 56–72 day total. Schedule it after the services queue (§2.4, §3): it is the delivery tool for the 59€ design and 79€ done-for-you services.

**Idea:** the admin uploads the PDF of a customer's printed invitation, picks that customer's event, and YIDO turns it into an electronic invitation that keeps the look of the print. Not in scope: rebuilding the PDF as an editable HTML template (fragile, and print fonts usually have no web license).

### 9.1 Level A: printed design as the invitation — 4–6d

- [ ] **P1** New section type `PrintedDesign` in `InvitationSection.ConfigurationJson`: ordered page images, alt text per page, rendering mode (flip card / swipe / envelope). Stored per event, so no per-customer template record is needed
- [ ] **P1** Admin upload screen: choose tenant and event, upload the PDF, see page previews, set alt text, publish to that event only
- [ ] **P1** Hangfire job `RenderPrintedDesign(mediaId)`: PDF → WebP pages at several widths. Limits: max pages (about 4), file size, render time and pixel size. Never render in the API request
- [ ] **P1** Treat the PDF as untrusted: run the render in the job only, validate the real file type from its first bytes, keep the original private, and strip metadata from the output images
- [ ] **P1** Generic "Printed Design" template: the artwork pages first, then the normal live sections (details, venue map, countdown, RSVP) with a theme taken from the artwork
- [ ] **P1** Extract a colour palette from the artwork and create a `Theme` for the event (admin can adjust)
- [ ] **P1** Layout for phones: portrait pages full width; landscape pages rotate or swipe; serve through the Cloudflare cache (§2.5)
- [ ] **P1** Apply the same deletion at the Deleted stage as other media (the PDF carries guests' and families' names)
- [ ] **P1** Link it to a `ServiceOrder` (§2.4): the admin attaches the conversion as the deliverable and the minutes logged feed the KPI page
- [ ] **P1** Admin confirms the customer or designer has the right to use the artwork (checkbox stored with the upload)

### 9.2 Level B: assisted prefill — 3–4d

- [ ] **P2** Read the text of the print (PDF text layer first, OCR for scanned prints) and propose event details: names, date, time, venue, parents' names. The admin reviews every field before saving
- [ ] **P2** Propose the nearest licensed web fonts and colours for the theme
- [ ] **P2** Cost note: OCR is a per-page Azure service and vision prefill is cents per invitation. Check the current prices before building

### 9.3 Open points

- [ ] Can the customer edit the live sections below the artwork, or only the admin? (Question to answer before 9.1)
- [ ] **Licenses (§7):** choose a PDF library. From memory, not checked: PDFium wrappers and PdfPig are permissive; MuPDF and Ghostscript are AGPL (avoid); Poppler is GPL (only as a separate command-line process). Verify before adding
- [ ] Tests: a malformed or oversized PDF is rejected, pages render within the limits, and tenant B cannot read tenant A's artwork

---

### Sources

- .NET support policy and the end of .NET 8/9 support: https://dotnet.microsoft.com/platform/support/policy/dotnet-core · https://devblogs.microsoft.com/dotnet/dotnet-8-9-end-of-support/
- ImageSharp Six Labors Split License: https://github.com/SixLabors/ImageSharp/blob/main/LICENSE
- Hangfire licensing: https://www.hangfire.io/pricing/
- FluentAssertions v8 license: https://www.infoq.com/news/2025/01/fluent-assertions-v8-license
- AutoMapper / MediatR commercial editions: https://www.jimmybogard.com/automapper-and-mediatr-commercial-editions-launch-today/
- QuestPDF license: https://questpdf.com/license/
- GitHub code scanning on private repositories: https://docs.github.com/en/code-security/reference/code-scanning/troubleshoot-analysis-errors/private-repository-enablement
- Unsplash License: https://unsplash.com/license
