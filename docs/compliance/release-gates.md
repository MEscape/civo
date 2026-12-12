# Production Release Gates

Deploying Civo into municipal or public-facing production requires passing **both** automated repository gates and mandatory legal/organizational sign-off gates.

## 1. Automated Code & Architecture Gates (CI-Enforceable)

| Gate                         | Command                                              | Requirement                                                                                                                   |
| ---------------------------- | ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| TypeScript Strict Check      | `npm run typecheck`                                  | Zero compiler errors                                                                                                          |
| ESLint + Architecture Plugin | `npm run lint`                                       | Zero errors (incl. module boundaries, DDD layers, privacy SDK restrictions, page metadata, heading hierarchy, UI composition) |
| Dead Code Audit              | `npm run dead-code`                                  | Zero dead exported symbols                                                                                                    |
| Documentation Sync           | `npm run ai-rules:check`                             | `AI_RULES.md` matches canonical `docs/rules/*.md` with valid internal links                                                   |
| Formatting Check             | `npm run format:check`                               | All files conform to Prettier formatting                                                                                      |
| i18n Completeness            | `npm run i18n:check`                                 | Balanced catalogs across all locales (`de`, `en`), complete module message code coverage, complete component catalog keys     |
| Architecture & Script Suites | `npm run test:architecture` & `npm run test:scripts` | Clean pass                                                                                                                    |
| Coverage Gate                | `npm run test:coverage`                              | **100% Stmts/Branches/Funcs/Lines** across `src/lib/**`, module tests pass                                                    |
| Production Build             | `npm run build`                                      | Clean Next.js production compilation                                                                                          |

## 2. Mandatory Legal, Privacy & Accessibility Blockers (`BLOCKER`)

These gates **cannot** be satisfied automatically by code changes and remain release blockers for the operating controller:

1. **Controller Identity & Impressum (`REQ-DDG-001`):** Complete and approve the website legal profile in `/websites/[websiteId]/legal` (resolving any `missing_controller_identity`, `missing_controller_contact`, and `missing_mstv_responsible` blocking actions) and publish a release to freeze `SnapshotLegal`.
2. **Privacy Policy & DPO Contact (`REQ-GDPR-005`, `REQ-LAND-ALL`):** Verify controller identity, DPO contact, active subprocessors, and selected German Land / entity classification (`@modules/legal` resolves all 16 Länder incl. `DE-BY` BayLfD/BayLDA) before public release.
3. **Art. 28 DPAs & Non-EU Transfers (`REQ-GDPR-005`):** Execute DPAs with PostgreSQL, Object Storage, Redis, Mail, and any explicitly enabled map/telemetry provider; complete TIAs if non-EU access applies.
4. **DPIA Sign-Off (`REQ-GDPR-007`):** Review and co-sign [`dpia-screening.md`](./dpia-screening.md) before enabling live citizen bookings.
5. **Retention Purge Scheduling (`REQ-GDPR-006`):** Implement scheduled archival/deletion jobs matching municipal statutory periods documented in [`retention-schedule.md`](./retention-schedule.md).
6. **External Accessibility / BITV Audit (`REQ-A11Y-001`):** Complete an independent WCAG 2.2 AA / BITV 2.0 / EN 301 549 audit and record verified feedback contacts, assessment dates, and Land enforcement details in `/websites/[websiteId]/legal` (reflected in `/accessibility`).
