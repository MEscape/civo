# Data Protection Impact Assessment (DPIA) Screening — GDPR Art. 35

> **Gate (`REQUIRES DPO / LEGAL REVIEW` / `BLOCKER`):** This document provides an engineering pre-screening for Civo. Before processing live citizen personal data, the municipal controller and its appointed Data Protection Officer (DPO) must determine whether a formal Art. 35 DPIA is triggered under the DSK (Datenschutzkonferenz) positive list or applicable Land data protection act and approve the signed assessment.

## 1. Systematic Processing Factors Checked

| Screening Criterion (WP248 / DSK)                   | Applicability to Civo                                                                                                                   | Engineering Assessment                                                                                                                                                       |
| --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Public Authority / Sovereign Citizen Interface**  | Yes (municipal websites & citizen appointment booking)                                                                                  | High duty of care under GDPR Arts. 6(1)(e), 25, 32 and state LDSG statutes                                                                                                   |
| **Large Scale / Multi-Tenant Scope**                | Potential (multi-website platform serving multiple municipal departments or entities)                                                   | Tenant isolation enforced via `x-civo-tenant` validation + server-side membership/role authorization                                                                         |
| **Special Categories of Data (Art. 9 GDPR)**        | Avoided by design; **possible if** free-text booking notes or unmoderated service names imply health/social-welfare office appointments | **REQUIRES CONTROLLER DECISION:** Prohibit sensitive free-text collection unless explicitly covered by DPIA & statutory basis                                                |
| **Vulnerable Data Subjects**                        | Citizens interacting with public administration                                                                                         | Enforces WCAG 2.2 AA / BITV 2.0 accessibility patterns and complete non-JS public HTML                                                                                       |
| **Innovative Tech / Behavioral Profiling / Replay** | Mitigated: **Disabled by default**                                                                                                      | All telemetry flags default `false`; analytics & session replay strictly blocked on `citizen_booking`, `auth_account`, `protected_admin`, `api_internal`, and tenant content |

## 2. Primary Technical Risks & Mitigations in Code

1. **Cross-Tenant Data Exposure:** Mitigated via server-derived session identity, strict tenant authorization at application/repository boundaries, and `x-civo-tenant` validation in `@lib/tenancy` + `proxy.ts`.
2. **Third-Party Tracker Leakage of Citizen Booking URLs/Tokens:** Mitigated via default-off feature flags in `@lib/config`, `classifyRouteSensitivity`, and `scrubUrlForTelemetry` / `scrubTelemetryPayload` in `@lib/privacy`.
3. **PII Exposure in Application Logs:** Mitigated via automatic key redaction in `@lib/logger/redact.ts` and `docs/rules/observability.md` prohibitions on logging credentials or sensitive personal data.
4. **Bearer Credential / Upload Leak:** Mitigated via public/private bucket separation (`@lib/storage`), filename sanitization, magic-byte file verification, and short-lived pre-signed URLs never logged to output.

## 3. Mandatory DPO Sign-Off Checklist (Pre-Production)

- [ ] Controller verifies booking service catalog excludes unapproved Art. 9 sensitive workflows (or documents Art. 9(2) lawful basis in formal DPIA).
- [ ] Controller completes retention schedule purge configuration (`retention-schedule.md`).
- [ ] Controller reviews subprocessor list & signs Art. 28 DPAs (`vendor-register.md`).
- [ ] Appointed DPO reviews and co-signs DPIA determination prior to go-live.
