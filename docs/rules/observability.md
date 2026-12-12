# Observability Rules

- Use structured logging; do not use console.log for application observability.
- Log at application and infrastructure boundaries, never in domain code.
- Never log secrets, credentials, tokens, session secrets, or sensitive personal data. See [security.md](security.md).
- Preserve error causes when translating errors. See [errors.md](errors.md).
- Include request/correlation IDs when available.
- Record unexpected failures with enough context to diagnose them.
- Instrument external integrations and important persistence operations.
- Use log levels consistently: error for unexpected failures, warn for recoverable anomalies, info for significant events, debug for diagnostics.
- Send audit events through the module's audit port with explicit event types and levels. See [../architecture/audit.md](../architecture/audit.md).
- Audit entries may contain IDs, counts, and event codes, never sensitive personal data.
- Keep optional client/server telemetry, analytics, and session-replay flags disabled (`false`) by default in `@lib/config`.
- Scrub URLs and telemetry payloads of query tokens, session identifiers, booking codes, and PII through `@lib/privacy` before forwarding to any external telemetry sink.
- Gate client analytics and session replay on `@lib/privacy` route-sensitivity classification (`classifyRouteSensitivity` / `allowsOptionalAnalyticsOnRoute`) and explicit prior user consent.
- Never import telemetry or analytics SDKs directly in modules, pages, or UI components; keep integrations behind `@lib/logger` and `@lib/privacy` (docs and evidence: [`../compliance/evidence-index.md`](../compliance/evidence-index.md)).
