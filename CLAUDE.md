@AGENTS.md

# YIDO - Your Important Day Online

Multi-tenant SaaS platform for digital invitations (weddings, baptisms, parties, corporate events). Greek market focus.

## Tech Stack
- **Frontend:** Next.js 16 (App Router) + TypeScript + Tailwind CSS v4 + Radix UI
- **Backend:** ASP.NET Core Web API (.NET 10, modular monolith) + C# + Entity Framework Core 10
- **Database:** SQL Server (LocalDB for development)
- **Payments:** Stripe
- **Background Jobs:** Hangfire (SQL Server storage), hosted in the API
- **File Storage:** Azure Blob Storage in Staging/Production, local filesystem in Development
- **Email:** SendGrid in production, SMTP locally (`scripts/mail-catcher.mjs`, inbox at http://localhost:8025)
- **Hosting:** Azure (Container Apps, Azure SQL, Blob Storage, Key Vault)

## Architecture
- Modular monolith: Domain → Application → Infrastructure → Api (Hangfire runs background jobs in the API)
- Multi-tenant: shared database with TenantId discriminator + EF Core query filters
- BFF auth pattern: ASP.NET Core Identity with HttpOnly cookies
- Next.js is the frontend only — all business logic in ASP.NET Core

## Solution Structure
```
src/
  InvitationPlatform.Domain/        # Entities, value objects, domain rules (no infra deps)
  InvitationPlatform.Application/   # Use cases, commands, queries, DTOs (empty, to be built)
  InvitationPlatform.Infrastructure/ # EF Core, Identity, storage, email, Stripe
  InvitationPlatform.Api/           # REST API, auth, OpenAPI/Swagger
  InvitationPlatform.Web/           # Next.js 16 frontend (Tailwind v4)
tests/
  InvitationPlatform.Domain.Tests/
  InvitationPlatform.Application.Tests/
  InvitationPlatform.Api.Tests/      # Sql/ = real SQL Server tests (LocalDB locally, container in CI)
```

## Key Conventions
- Every tenant-owned entity has TenantId — never trust client-sent TenantId
- Event slugs for public URLs: `/e/{slug}`
- Package tiers: Free (0), Silver (49 EUR), Gold (119 EUR), Platinum (199 EUR); limits 30/100/300/1,000 invited people (guest + allowed companions). Catalog lives in `Domain/Catalog/PackageCatalog.cs` and is synced by the seeder
- Every new event gets an active Free subscription. Free stays published 30 days from first publish; paid access ends at event date + 3 months (`EventLifecycle`)
- Event dates at most 12 months ahead; owners get 2 date changes, then support
- Greek locale default, English supported
- All API errors use ProblemDetails (RFC 7807)
- Feature entitlements checked server-side, never only in frontend
- Three distinct UI contexts: public invitation (editorial), customer portal (guided), admin portal (operational)
- Brand colours: burgundy (#4A1221, sidebars #3A1112) and gold (#C4993D) on off-white (#FBF9F4 / #F9F8F6). The sage green tokens in `globals.css` (#2E5A4C) are older and remain only in some admin buttons and basic pages; do not use them for new screens
- Fonts: Inter (sans, Greek) + Literata (display/serif, Greek)

## Local Development (no Docker)
- **Everything at once:** `scripts/start-local.ps1` (website, API, local email inbox)
- **Database:** SQL Server LocalDB — connection string in `src/InvitationPlatform.Api/appsettings.Development.json`
- **API:** `dotnet run --project src/InvitationPlatform.Api --urls "http://localhost:5000"`
- **Frontend:** `cd src/InvitationPlatform.Web && npm run dev`
- **Swagger:** http://localhost:5000/swagger
- **Migrations:** `dotnet ef database update --project src/InvitationPlatform.Infrastructure --startup-project src/InvitationPlatform.Api`
- **Reset DB:** `scripts/reset-database.sh`
- Seed data runs automatically on API startup in Development mode
- **Tests:** `dotnet test`; end-to-end: `cd src/InvitationPlatform.Web && npm run test:e2e` (own database `InvitationPlatform_E2E`, stop the local app first)

## Seed Data
- Admin: admin@yido.gr / Admin123!
- Customer: maria@example.com / Demo123!
- Tenant: "Μαρία & Γιώργος" (slug: maria-giorgos)
- Event: Wedding, 2027-09-18, Published (slug: maria-giorgos-gamos)
- Venues: Ιερός Ναός Αγίου Νικολάου, Κτήμα Ελαιών
- Event persons: Bride, Groom, Best Man, Maid of Honor

## Documentation
- Technical plan: `docs/TECHNICAL-PLAN.md`
