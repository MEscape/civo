# TODO

Active engineering backlog, architectural refinements, and known product limitations.

---

## 1. Architecture & Code Quality

- [ ] **Remove all remaining legacy compatibility code:** Since there has been no production rollout or live database release yet, remove any leftover legacy migration paths, fallback schemas, and backwards-compatibility shims across all modules.
- [ ] **Simplify application-layer orchestration:** Review deeply nested `andThen()`, `andThenAsync()`, and `combineAsync()` chains across the codebase. Flatten execution flows where possible to reduce cognitive complexity while preserving existing behavior, module conventions, and the Ponytail-style implementation philosophy (no speculative abstractions or helper layers).
- [ ] **Eliminate dead conditions and implicit defaults:** Audit for dead branches and default/fallback values that mask missing configuration or duplicate a real single source of truth; prefer one canonical definition and explicit data flow.
- [ ] **Standardize branded IDs on UUID (`isUuid`):** Make every module's branded ID parsing/validation consistent using `isUuid` from `@lib/utils`.
- [ ] **Review cross-module calls & composition structures:** Audit all module-to-module dependencies and `composition.ts` wiring for cleaner structure and tighter boundaries.
- [ ] **Evaluate `legal-profile-validators.ts` pattern for other modules:** Assess whether the pre-normalization domain validator structure in `src/modules/legal/domain/models/legal-profile-validators.ts` should be adopted in sibling modules.
- [ ] **Decouple `website` from `builder` (for `booking` brand theme):** Currently `website/composition.ts` depends on `@modules/builder` (`createSystemPage`), which blocks `booking -> website` due to the cycle `booking -> website -> builder -> component-platform -> booking`.
  - Option A (recommended): Provision the home page lazily when the builder first opens a website (small; loses atomic create + rollback).
  - Option B: Keep it atomic and move orchestration up a layer.
  - Follow-up: Booking emails should use the published theme color rather than the draft theme.
- [ ] **Trim unneeded exports:** `npm run dead-code -- --all` currently reports `0 unused`, `86 test-only`, and `926 unneeded export(s)` (mostly internal props types). Drop unneeded `export` keywords opportunistically as files are touched.

---

## 2. Security, Privacy & Legal Verification

- [ ] **Investigate password visibility in sign-in Server Action:** Verify whether the password appearing in sign-in action payloads/logs is normal React/Next.js dev tooling behavior or an actual leak/issue.
- [ ] **Validate legal & cookie consent flow end to end:** Verify cookie consent persistence, consent-gated external maps/telemetry, public statutory routes, and legal release snapshot enforcement in a real browser.
- [ ] **Harden Content Security Policy (CSP):** `src/lib/security/content-security-policy.ts` currently omits `script-src` and `default-src`. Evaluate a nonce-based policy compatible with Next.js Cache Components.
- [ ] **Review unauthenticated redirect behavior on protected routes:** Confirm whether returning `200` with a streamed redirect to sign-in (containing only the shell/title, no data) is acceptable or should be hardened.

---

## 3. Features, UX & Platform Polish

- [ ] **Status page:** Add a status page showing what services/subsystems are up or down.
- [ ] **Website & page delete/edit flows:** Audit and complete website deletion and page edit/delete UX and edge cases.
- [ ] **Media deletion when in use:** Check whether deleting a media asset referenced by pages/components is handled with the same usage-protection pattern as `data-sources` (or already covered).
- [ ] **Extend website templates:** Expand the available website templates.
- [ ] **SEO, metadata & accessibility polish (`jev-seo`):**
  - Complete `manifest.ts` and `robots.ts` details.
  - Add a default Open Graph image (favicon already exists).
  - Decide whether `/en` / `/de` (no site) should have a public landing page instead of 404.
  - Fine-grained SEO and accessibility audit across public and protected pages.
- [ ] **Map GeoJSON pagination & viewport area restriction:** Validate GeoJSON pagination and zoom/position-based area filtering to minimize payload size (currently sources without a per-source area filter are read whole up to `READ_WINDOW_LIMITS.maxLimit`).
- [ ] **Chart windows & category filtering:**
  - Add zoom/pan chart windows for dataset-scale components beyond the trend chart (donut, dashboard grid).
  - Revisit window semantics when a category filter is active (currently filters inside the fetched window; consider fetching more).
- [ ] **Fix builder palette hover rerender:** Investigate and fix unnecessary rerenders when hovering over the component palette for preview.
- [ ] **Form & responsive UX fixes:**
  - Decide on a consistent required-field marker convention and align client-side validation in the location wizard so missing required fields surface on step 1 instead of at final save.
  - Add mobile column labels on stacked booking table rows so empty staff cells do not render as a lone `–`.

---

## 4. Testing, Coverage & Verification

- [ ] **Reach >= 80% test coverage & improve test structure:** `npm run test:coverage` measures all of `src` against 80% (previously ~54%, with `src/lib` at 100%). Add tests across booking, `src/app`, builder/component-platform presentation, and release — do not lower the threshold silently.
- [ ] **Run full integration suite against real services:** Verify end-to-end against real Postgres, SMTP (`MAIL_SMTP_USER`/`MAIL_SMTP_PASSWORD` / MailHog), Upstash Redis (`RATE_LIMIT_TEST_REST_URL`/`_TOKEN`), and S3-compatible storage (`s3-object-store`, `media-end-to-end`, `npm run test:integration`, invitation flow, user directory, employee scoping).
- [ ] **Add E2E browser tests for critical journeys:** Cover accept invitation, booking public journey + "my booking", employee calendar (including 390 px mobile viewport), chart zoom/pan, and refactored forms (auth, website, data sources, media, release).
- [ ] **Investigate slow auth composition import in parallel tests:** `composition-dev-actor.test.ts` can hit the 30 s timeout under parallel full-suite runs while passing alone; make the import cheaper or set an explicit timeout.

---

## 5. Documentation & Repository Hygiene

- [ ] **Update root `README.md`:** Refresh overview, setup, architecture links, and scripts.
- [ ] **Keep `src/lib/README.md` and `src/components/` docs in sync** with the actual exports and structure.
- [ ] **Add open-source & collaboration files:** `LICENSE`, `CODE_OF_CONDUCT.md`, `CONTRIBUTING.md`, and `.github/PULL_REQUEST_TEMPLATE.md`.
- [ ] **Convert backlog into GitHub Issues:** Create structured GitHub Issues from the backlog via `gh` using `.github/ISSUE_TEMPLATE/`, then prune migrated items from this file.

---

## 6. Booking Module — Open Backlog & Known Limitations

### Technical Improvements

- [ ] **Scope `resource-context.ts` blocking query:** Pass the location's `resourceIds` to `listBlocking` instead of reading the whole website's blocking bookings up to `MAX_BLOCKING_BOOKINGS_PER_QUERY`.
- [ ] **Push `GetOpenBookings` filters to SQL:** Currently only `locationId` is filtered in SQL; day, part-of-day, and qualification run in memory after `MAX_OPEN_BOOKINGS`, so an employee can miss a bookable slot behind many ineligible ones.
- [ ] **Guaranteed delivery outbox (when needed):** Audit and mail currently run post-commit (repository convention); a crash between commit and dispatch drops the message. Introduce an outbox if guaranteed delivery is required (P10).
- [ ] **Hold abuse protection:** Holds are bounded per address by the rate limiter (fail-open if store is down) with a website cap as last line; add a per-location cap or keyed client hash on the hold if needed.
- [ ] **Unify booking wizard step hooks:** Locations, services, and resources each have their own step hook; merge into a shared hook if a fourth wizard is added.
- [ ] **Prove team setup advisory lock under concurrency:** The setup race test currently passes without the advisory lock; add a test that actually exercises the contention path.

### Features Not Built Yet (P06–P17)

- [ ] **Locations (P06):** `acceptsOnlineBookings` ("active but not bookable", BD-12); unfinished wizard drafts; map/address suggestions on the form; atomic `ApplyAvailabilityChange` to move/cancel affected bookings instead of only "leave open" (BD-09); exception labels and active flags; listing bookings created between impact preview and save.
- [ ] **Services (P07):** 86-service catalog (BD-17); wizard drafts; "new resource" link from the form; "move" option when closing a service (needs alternatives query); reserving optional resources in the engine; adopted services starting online-bookable if desired; handling >500 services per location in SQL instead of in-memory filtering.
- [ ] **Resources (P08):** Reusing/copying a resource from another location (mockup 30; conflicts with 1-location-per-resource rule 9.2g); switching a resource off; wizard drafts; block labels ("Wartung"); impact review move/cancel (BD-09).
- [ ] **Team (P09):** Moving a calendar to another location (after settling upcoming bookings); switching a calendar off; partial-day or labeled absences; qualifications beyond those already held at the location; directory listing beyond the first 100 employees.
- [ ] **Public Booking Journey (P10–P12):** Group size, shared sessions, and participant capacity; "book another" flow; releasing abandoned holds early; `SuggestAlternativeSlots`; fixing the `freeDaysOf` shortcut when a month exceeds `MAX_SLOTS_PER_QUERY`; notifying an assigned employee when a citizen moves/cancels (BD-11) and defining assignment cleanup; attaching `.ics` `CANCEL` to cancellation emails.
- [ ] **Manager Bookings & Calendar (P13–P14):** Conflict state and "Lösen" resolution flow; export (BD-19) and settings (BD-20); "Mitzubringen" and "Verlauf" sections in the detail panel; field-level validation errors in the create dialog; calendar holiday banner, closed-hours background, service/employee filter and search, and popover entry dialog instead of modal.
- [ ] **Employee Area (P15–P17):** Lunch-break band in day plan (from P09 breaks); bottom navigation bar on mobile; category filter on open bookings; "Neue Buchung verfügbar" broadcast; reminders (BD-11).
- [ ] **Ended open bookings policy:** Decide whether a manager may assign an employee after an `open` service booking has ended or complete it without an employee (currently refused with `booking.assignment_incomplete`, leaving only no-show/cancel).

### Provisional Rules to Confirm (P02 — `docs/booking/booking-decisions.md`)

- Three change actors (customer, employee, manager; BD-10) — deadline binds the customer only.
- Assignment modes: `automatic` (default for existing services), `manual`, `open` (BD-07).
- Completion requires no open employee units; no-show can always be recorded after start.
- Rescheduling takes engine resources for `automatic` services and re-opens employee units for `manual`/`open`.
- Qualification = holds every skill of the requirement; per-service opt-in (`svc-<id>` skills) is not modeled (BD-06).
- Hand-back, removal, and replacement are allowed until booking start (`booking.started` afterward; BD-08 leaves an earlier hand-back deadline open). Candidate "recommended" threshold is not formalized beyond ranked eligible candidates.

### Engine & Concurrency Characteristics (By Design)

- One writer at a time per resource via advisory locks (prevents deadlocks; high-contention resources queue). Transaction retry (3 attempts -> `booking.persistence_failed`) is tested at `@lib/db`.
- Sessions are distinguished by a `session:` key prefix (application-layer convention).
- `expireHold` precondition is duplicated in SQL for the background sweep — keep both in sync if the rule changes.
- Daylight saving: repeated wall-clock fall-back hours are never offered; `resolveLocalTime` assumes at most one offset change within two days; multi-timezone websites span earliest to latest midnight.
- Engine fills employee requirements in ID order (ranking is not yet fed back into `automatic` selection); worst-case bounds (6 x 500 candidates over 62 days) can take seconds.
- Impact analysis lists affected bookings but does not yet propose replacement slots.
