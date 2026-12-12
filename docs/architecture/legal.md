# Legal Platform

## 1. Overview

The `legal` module (`@modules/legal`) owns statutory compliance evaluation, jurisdiction resolution, dynamic localization, publication freezing, and bilingual disclosure composition for both published tenant websites (`/s/[siteSlug]/...`) and the Civo platform routes (`/privacy`, `/legal-notice`, `/accessibility`, `/cookie-policy`, `/terms`).

Neither the [builder](./builder.md), the [component platform](./component-platform.md), nor the [release](./release.md) domain embeds legal business logic or legal prose. Component definitions declare opaque `ComponentLegalRequirementId` capabilities and prop-aware resolvers; the legal module interprets those identifiers against the operator's stored jurisdiction, entity classification, accessibility configuration, and telemetry flags to produce deterministic, versioned disclosures and actionable pre-publish obligations.

## 2. Architecture and layer responsibilities

`@modules/legal` follows the repository's DDD / Hexagonal / Module Architecture with `index.ts` (server API), `client.ts` (browser-safe helpers and defaults), and `server-only` `composition.ts`:

- **Domain (`domain/`).**
  - `models/jurisdiction.ts`: Multi-layer statutory framework (`globalBaseline`, `euFramework`, `federalGermany`, `bundesland`) across `DE`, `AT`, `CH`, `EU_OTHER`, `GLOBAL_OTHER`, all 16 German `BundeslandCode` entries (`DE-BW` .. `DE-TH`), entity kinds (`public_body` vs `private_organization`), accessibility statuses/methods, and the five statutory document kinds (`privacy`, `legal-notice`, `accessibility`, `cookie-policy`, `terms`).
  - `models/bundesland-authorities-{north,south}.ts` & `models/bundesland-registry.ts`: Authoritative directory of German Federal (`BfDI`, plus `Schlichtungsstelle BGG` / `MLBF AöR` scoped to `DE` `private_organization`), `AT` (`DSB Austria`, `FFG`), `CH` (`EDÖB`, `EBGB`), and all 16 Land data-protection statutes (`LDSG BW` .. `ThürDSG` / `SächsDSDG`), Land DPAs (including Bavaria `DE-BY`'s split between `BayLfD` for public bodies and `BayLDA` for private entities), and Land digital accessibility statutes & enforcement/conciliation bodies (`BayDiV`, `HessBGG & HVBIT`, `LGGBehM & BITV RP`, `SBGG & BITV SL`, `BfWebG & SächsBITVO`, `BGG LSA & BITV LSA`, `ThürBarrWebG & ThürBITVO`, `BremBGG & BremBITV`, `NBGG & NBITV`, `LBGG SH & BITV SH`).
  - `models/legal-requirement-catalog.ts`: Maps the 13 `ComponentLegalRequirementId` identifiers declared by `@modules/component-platform` (`citizen_booking_form`, `transactional_email_notifications`, `citizen_data_retention`, `bfsg_electronic_booking`, `external_map_tiles`, `third_party_geolocation`, `live_telemetry_feed`, `editorial_press_mstv`, `employee_contact_directory`, `public_officials_directory`, `external_media_load`, `external_links_notice`, `open_data_attribution`) to entity-specific GDPR/revDSG/TDDDG/MStV/BFSG legal bases, consent needs, and third-country transfer notices. Note: `open_data_attribution` is resolved dynamically by `defineComponent` only when a component actually binds dataset props, `hero` emits `external_media_load` only when `image === undefined` and `imageUrl` targets external HTTP(S), and `map` requires `external_map_tiles` gated by runtime `externalMapsEnabled` and browser consent.
  - `models/legal-required-actions.ts` & `models/legal-evaluation.ts`: Aggregates active component capabilities per page path, evaluates missing controller/DPO/§ 18 Abs. 2 MStV (`DE` only)/accessibility disclosures, derives cookie-banner requirements (`externalMapsEnabled` gated to actual map components), and generates a deterministic 32-bit FNV-1a hex `consentVersionHash` (`v1-xxxxxxxx` incorporating `customProcessors`).
  - `models/legal-profile.ts`, `legal-profile-types.ts`: Controller/DPO/accessibility/tracking invariants, validation limits, real Gregorian calendar date validation (`isValidIsoDate`), custom processor ID deduplication (`resolveUniqueProcessorId`), and conservative initial creation defaults (no demo tenant data lives inside `src/`).
  - `models/legal-document-context.ts`: Defines the language-neutral `LegalDocumentContext` (including country statutory acts for `DE`, `AT`, `CH`, `EU_OTHER`, `GLOBAL_OTHER`) and frozen `SnapshotLegal` payloads carried into releases (`schemaVersion: 3`) and public routes; bilingual (`de` / `en`) statutory prose is rendered dynamically in `presentation/documents/{compose-localized-documents,render-privacy-document,render-notice-a11y-documents,render-accessibility-document,render-cookies-terms-documents,privacy-document-sections,document-formatting}.ts` using `formatCalendarDate` and localized infrastructure defaults via `presentation/translation/{disclosure-helpers,translator}.ts`.
  - `errors/` & `ports/`: `LegalAccess`, `LegalAuditLog`, `LegalProfileRepository`, and `WebsitePageLegalSource`.
- **Application (`application/`).**
  - Commands: `SaveLegalProfile`, `ProvisionInitialLegalProfile` (`@authorization system`, called by `@modules/website` during `CreateWebsite`).
  - Queries: `GetWebsiteLegalOverview`, `BuildLegalReleaseSnapshot`, `GetPlatformLegalDocument`.
  - Services: `restoreSnapshotLegal` (runtime shape verification when reading frozen releases).
  - Contracts & mapping: `legal-inputs`, `legal-views`, `legal-snapshot`, `legal-constraints`, `legal-dependencies`, `rate-limits`, and `legal-view-mappers` (`toSnapshotLegal`, `resolveEffectiveProfile`).
- **Infrastructure (`infrastructure/`).**
  - `access/auth-legal-access.ts`: Delegates to `@modules/auth` (`authorizeWebsiteAccess`).
  - `audit/logger-legal-audit-log.ts`: Emits redacted `legal.profile_updated` and `legal.profile_provisioned` structured audit events via `@lib/logger`.
  - `prisma/prisma-legal-profile.repository.ts` & `legal-profile-record-mapper.ts`: Persists website-scoped `LegalProfile` rows (`legal_profiles` table) with retryable transactions and field serialization (`toLegalProfilePersistenceFields`).
  - `source/builder-legal-source.ts`: Reads pre-collected component legal requirements per page from `@modules/builder`.
- **Presentation (`presentation/`).** Actions (`saveLegalProfileAction`), Zod validation schemas (`save-legal-profile-schema.ts`, `parse-legal-input.ts`), form hook (`use-legal-profile-form.ts`), manager administration screens (`LegalAdministration`, `LegalOverviewTile`, `LegalProfileForm`, field groups, compliance card, document preview), public renderer components (`PublicLegalDocumentView`, `PublicSiteLegalFooter`), routes (`legalRoutes`), and bilingual `i18n/{de,en}.json`.

## 3. Architecture diagram

```mermaid
flowchart LR
  PlatformRoutes["Platform Public Routes (/privacy, ...)"] --> PlatformQuery[GetPlatformLegalDocument]
  SiteRoute["Tenant Public Route (/s/[siteSlug]/...)"] --> Restore[restoreStoredLegalSnapshot]
  Restore --> PublicViews["PublicLegalDocumentView / PublicSiteLegalFooter"]
  AdminRoute["Manager Legal Screen (/websites/[id]/legal)"] --> OverviewQuery[GetWebsiteLegalOverview]
  AdminRoute --> SaveAction[saveLegalProfileAction]
  SaveAction --> SaveCmd[SaveLegalProfile]
  OverviewQuery & SaveCmd --> Access["LegalAccess (Auth)"]
  OverviewQuery --> PageSource["WebsitePageLegalSource (Builder)"]
  PageSource --> ComponentPlatform["component-platform collectNodesLegalRequirements"]
  SaveCmd & OverviewQuery & BuildSnap[BuildLegalReleaseSnapshot] --> Repo["LegalProfileRepository (Prisma)"]
  ReleasePublish["Release PublishRelease"] --> LegalSource["LegalSnapshotSource (Release Infra)"]
  LegalSource --> BuildSnap
```

### Release freeze workflow

```mermaid
sequenceDiagram
  participant Release as PublishRelease (release)
  participant Adapter as LegalModuleSource (release/infra)
  participant Legal as BuildLegalReleaseSnapshot (legal)
  participant PageSrc as BuilderLegalSource (builder)
  participant DB as PostgreSQL (legal_profiles / WebsiteRelease)

  Release->>Adapter: buildForWebsite({ websiteId, tenantId, websiteName, pages })
  Adapter->>Legal: execute({ websiteId, tenantId, websiteName, pages })
  Legal->>DB: findByWebsiteId(websiteId)
  opt pages omitted by caller
    Legal->>PageSrc: listPageCapabilities(websiteId)
    PageSrc-->>Legal: PageLegalCapabilities[] (from ready builder pages)
  end
  Legal->>Legal: evaluateWebsiteLegalCompliance + composeSnapshotLegal
  Legal-->>Adapter: SnapshotLegal
  Adapter-->>Release: opaque SnapshotLegalConfig (JSON)
  Release->>DB: Store frozen snapshot inside WebsiteRelease
```

## 4. Main workflows

1. **Website onboarding (`/websites/new`):** `CreateWebsiteForm` renders `NewWebsiteLegalPanel` directly inside the wizard (`basics` edit / `review` summary) as part of the single `newWebsiteSchema` form. Submitting calls `createWebsiteAction` once; `CreateWebsite` creates the website, provisions the home page (`@modules/builder`), and provisions the initial legal profile (`provisionInitialLegalProfile` in `@modules/legal`), rolling back the website (cascading deletes) if either provisioning step fails.
2. **Manager compliance administration (`/websites/[websiteId]/legal`):** Requires `website.read` to view and `website.update` to edit. Shows real-time compliance status (`blocking` / `warning` / `info` actions), active component legal capabilities per page, jurisdiction-resolved DPA & accessibility authorities, consent category status, and live preview tabs for all five documents (`de` and `en`).
3. **Release freezing (`PublishRelease`, `GetPublicationStatus`, `RollbackRelease`):** Passes the already-fetched publishable pages into `LegalModuleSource` to capture the exact component capabilities present across ready pages at publish time, merges them with the website's `LegalProfile` and runtime environment flags, embeds `SnapshotLegal` inside `WebsiteRelease.snapshot.legal` (`schemaVersion: 3`), tracks `legalChanged` independently across draft diffs and release history, and validates stored `snapshot.legal` via `LegalSnapshotSource.isValidStored` before activating a rollback. Draft builder edits and reserved legal subpaths (`RESERVED_LEGAL_PAGE_PATHS`) never leak to public statutory pages.
4. **Public statutory routes:** Case-insensitive legal subpaths under `/[locale]/s/[siteSlug]/{privacy,legal-notice,accessibility,cookie-policy,terms}` (plus localized aliases `/datenschutz`, `/impressum`, `/barrierefreiheit`, `/cookies`, `/nutzungsbedingungen`) always resolve dynamically from the website's frozen `SnapshotLegal` document server-side (`instant = false`) before custom builder paths (failing closed if non-null `snapshot.legal` is corrupted). Tenant public routes wrap content in `<CookieConsentProvider config={...} />` (`scopeKey: 'site:<websiteId>'`) and pass `externalMapsEnabled` via `RenderContext` to `<MapBlock />`; platform routes wrap content with `scopeKey: 'platform'` and canonicalize `/cookies` to `/cookie-policy`. `<PublicSiteLegalFooter />` links all statutory routes (plus Cookie Settings `#cookie-settings` when consent is required), `<CookieConsentPreferencesManager />` exposes active optional toggles keyed to `policyHash`, and `<CookieConsentBanner />` renders only when `consentConfig.requiresConsentBanner === true`.

## 5. State and data flow

- **`legal_profiles` table (`prisma/schema/legal.prisma`):** One row per website (`websiteId @unique`, `@@unique([websiteId, tenantId])`, `onDelete: Cascade` to `Website`) with DB-enforced CHECK constraints on `country`, `bundesland`, `entityKind`, `accessibilityStatus`, `accessibilityMethod`, and `jsonb_typeof("customProcessorsJson") = 'array'`, plus repository advisory locks around `upsert` and strict `Result`-based `toLegalProfile` validation.
- **Frozen `WebsiteRelease.snapshot.legal`:** Stored as opaque `SnapshotLegalConfig` (`Readonly<Record<string, JsonValue>>`) inside the release module (`schemaVersion: 3`) so `release/domain` has zero compile-time coupling to `@modules/legal`, then verified at read and rollback time by `restoreStoredLegalSnapshot`.
- **Stadt Würzburg reference seed (`prisma/seed/wuerzburg-persistence.ts` & `prisma/seed/wuerzburg-legal-profile.ts`):** Deterministically seeds `LegalProfile` with a deterministic UUID derived from the website id and embeds `toSnapshotLegal(...)` derived from `collectNodesLegalRequirements` across Würzburg's non-legal pages (keeping `/impressum`, `/datenschutz`, `/barrierefreiheit`, `/cookie-policy`, and `/terms` 100% dynamically composed from `SnapshotLegal`).

## 6. Business rules and invariants

- **Strict layer resolution (`resolveApplicableJurisdictionLayers`):** Always enables Global transparency baselines (`globalBaseline: true`), activates EU rules (`GDPR`, `ePrivacy`, `DSA Art. 25`, `Web Accessibility Directive`) for EU states, German Federal rules (`DDG`, `MStV`, `TDDDG`, `BDSG`, `BGG/BITV 2.0`, `BFSG`) for `DE`, Land-specific statutes (`LDSG` + `Landes-BGG/BITV`) for `DE` `BundeslandCode`, and national frameworks (`DSG`/`TKG 2021`/`WZG` for `AT`, `revDSG`/`UWG`/`BehiG` for `CH`).
- **Bavaria (`DE-BY`) DPA split (`resolveSupervisoryAuthorities`):** Automatically assigns **BayLfD** (Munich) for `public_body` websites and **BayLDA** (Ansbach) for `private_organization` websites.
- **No-cookie-banner-by-accident & privacy by default:** Essential citizen booking, server telemetry status feeds, and offline/list maps produce strictly necessary disclosures without forcing an optional consent banner unless external maps tiles (when `externalMapsEnabled` and a map component is active), analytics, session replay, marketing pixels, or consenting custom processors are enabled.
- **Boundary-safe legacy releases:** `release-record-mapper.ts` accepts `schemaVersion` `1`, `2`, and `3`, treats omitted or `null` `legal` as absent on legacy snapshots, defaults missing pre-v3 `legalChanged` change flags to `false`, and rejects corrupted `legal` objects.

## 7. Errors and edge cases

| Situation                                             | Result                                                                                 |
| ----------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Actor lacks `website.read` / `website.update`         | Fails authorization via `LegalAccess` (`AuthError`) before any profile read/write      |
| Save rate limit exceeded                              | Returns rate-limit error via `LEGAL_RATE_LIMITS.saveProfile` (`audit` unaffected)      |
| Unconfigured / unpersisted website legal profile      | `resolveEffectiveProfile` synthesizes conservative `DE-BY` fallback marked draft       |
| Malformed `customProcessorsJson` in DB or custom list | `parseCustomProcessors` / schema validation rejects invalid entries cleanly            |
| Corrupted `snapshot.legal` in stored release JSON     | `restoreStoredLegalSnapshot` rejects non-conforming structure (`null`), failing closed |
| Missing MStV contact when editorial `news` blocks run | Evaluation emits `blocking` action (`missing_mstv_responsible`) surfaced in admin      |

## 8. Security and access control

- Manager reads/writes authorize explicitly through `LegalAccess.authorizeWebsite` (`website.read` for overview, `website.update` for persistence) scoped to `(websiteId, tenantId)`.
- `SaveLegalProfile` is rate-limited per `(tenantId, actorId)` and emits redacted `legal.profile_updated` audit records (never logging personal email/phone/form secrets).
- `GetPlatformLegalDocument` is tagged `@authorization public` and `@rate-limit none` because it performs pure in-memory composition from immutable platform operator defaults without querying tenant storage.
- `BuildLegalReleaseSnapshot` is tagged `@authorization system` for trusted server invocation inside `PublishRelease`.

## 9. Testing and verification

Tests live under `__tests__/src/modules/legal/`:

- `domain/`: jurisdiction layer resolution, complete 16-Bundesländer & Bavaria split coverage (`bundesland-registry.test.ts`), capability aggregation & `consentVersionHash` stability (`legal-evaluation.test.ts`), bilingual 5-document composition (`legal-document-composer.test.ts`), and profile validation (`legal-profile.test.ts`).
- `application/`: snapshot restore guard (`restore-snapshot-legal.test.ts`), platform legal composition (`get-platform-legal-document.test.ts`), release snapshot builder (`build-legal-release-snapshot.test.ts`), save command authorization & auditing (`save-legal-profile.test.ts`), and overview query (`get-website-legal-overview.test.ts`).
- `infrastructure/`: source adapters (`sources.test.ts`), release adapter (`__tests__/src/modules/release/infrastructure/source/legal-module-source.test.ts`), and Prisma record mapping (`legal-profile-record-mapper.test.ts`).
- `presentation/`: Zod save schema validation (`save-legal-profile-schema.test.ts`), wizard legal onboarding panel (`new-website-legal-panel.test.tsx`), compliance card & document preview, and form interaction tests (`legal-profile-form.test.tsx`).

## 10. Extension points and constraints

- **New builder component legal obligation:** Declare `legalRequirements` (or `resolveLegalRequirements`) on the component definition in `@modules/component-platform`. If introducing a new `ComponentLegalRequirementId`, add its statutory rules to `LEGAL_CAPABILITY_RULES` in `src/modules/legal/domain/models/legal-requirement-catalog.ts` (TypeScript exhaustiveness checks enforce completeness).
- **Zero reverse dependencies:** `@modules/builder`, `@modules/component-platform`, `@modules/release/domain`, and `@modules/website` must never import `@modules/legal` directly; cross-module integration flows exclusively through adapters in `release/infrastructure` and composition roots in `src/app/`.
