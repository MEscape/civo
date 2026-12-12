# Data Flow Inventory (Verarbeitungsübersicht — Art. 30 GDPR Basis)

This inventory maps personal and pseudonymous data flows observed directly in Civo's codebase.

## 1. Ingress & Request Processing

- **Next.js Proxy (`src/proxy.ts`):** Processes incoming localized HTTP requests, applies security response headers (`@lib/security`), and extracts website tenant UUIDs into `x-civo-tenant` (`@lib/tenancy`) strictly from validated URL patterns.
- **Validation & Server Actions (`@lib/actions`, `zod`):** Client inputs are validated at module presentation boundaries before entering application use cases.

## 2. Browser Storage & Client Cookies

| Name                                      | Storage Type                                         | Purpose                                                                                                            | Personal Data                          | Legal Basis                                | Source of Truth              |
| ----------------------------------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | -------------------------------------- | ------------------------------------------ | ---------------------------- |
| `auth_session` (HTTP-only session cookie) | Cookie                                               | Authenticates staff/platform sessions                                                                              | Session token linked to user ID        | Art. 6(1)(b)/(e) GDPR, TDDDG § 25(2) No. 2 | `src/modules/auth/`          |
| `NEXT_LOCALE`                             | Cookie                                               | Preserves active UI locale (`de`/`en`)                                                                             | Locale preference only                 | Art. 6(1)(b)/(e) GDPR, TDDDG § 25(2) No. 2 | `src/proxy.ts`, `@i18n`      |
| `civo_privacy_consent_v1`                 | `localStorage`                                       | Records explicit consent categories (`necessary`, `analytics`, `externalMedia`), timestamp, source, schema version | Consent choice state only (no user ID) | Art. 6(1)(c)/(f) GDPR, TDDDG § 25(2) No. 2 | `src/lib/privacy/consent.ts` |
| Editor / map UI workspace preferences     | React state / `localStorage` (non-tracking UI state) | Viewport & non-identifying UI ergonomics                                                                           | Non-identifying workspace UI state     | TDDDG § 25(2) No. 2                        | Module client components     |

## 3. Server Persistence (PostgreSQL via Prisma 8)

- **Identity & Access (`auth` module):** User accounts, hashed credentials (`argon2`/crypto hashes), sessions with expiry, invitations, password reset tokens, email verification tokens, website memberships & roles.
- **Audit Trail (`audit` module):** Website/platform security and editorial events storing IDs, counts, and event codes (`docs/rules/observability.md` forbids sensitive PII in audit entries).
- **Legal Profiles & Frozen Legal Snapshots (`legal` module, `legal_profiles`, `WebsiteRelease.snapshot.legal`):** Website-scoped controller, DPO, accessibility, and tracking disclosures scoped by `(websiteId, tenantId)`, evaluated alongside `@modules/component-platform` capabilities (`collectNodesLegalRequirements`), and frozen per release as bilingual `SnapshotLegal` payloads.
- **Citizen Booking (`booking` module):** Service definitions, locations, staff resources, appointment bookings (visitor contact/booking details stored under municipal website tenant isolation).
- **Content, Media & Maps (`website`, `builder`, `release`, `media`, `map`, `data-sources`):** Website configuration, draft/published page snapshots, uploaded media metadata, saved map configurations, REST data source configurations.

## 4. External Transfers & Optional Integrations

- **Object Storage (S3 / Neon Object Storage):** Stores public published assets in a public bucket and protected uploads in a private bucket accessible only via short-lived pre-signed URLs (`@lib/storage`).
- **Rate Limiting (Upstash Redis over HTTP):** Stores keyed cryptographic hashes of client identifiers (`@lib/rate-limit`) rather than raw IP addresses or emails.
- **Transactional E-Mail (SMTP / Resend):** Sends authentication, invitation, password reset, and booking notification emails over STARTTLS/HTTPS (`@lib/mail`).
- **External Maps / Geocoding (`map` / `@lib/geocoding`):** Gated by `NEXT_PUBLIC_EXTERNAL_MAPS_ALLOWED` (default `false`) and consent category `externalMedia`.
- **Optional Error Telemetry / Analytics (Sentry / PostHog / Cloudflare Web Analytics):** Gated off by default (`NEXT_PUBLIC_*_ENABLED=false`), blocked on auth/booking/admin/API routes via `classifyRouteSensitivity`, and stripped of tokens/PII via `@lib/privacy`.
