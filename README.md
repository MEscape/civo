# Civo

A multi-tenant platform on which **municipalities build, publish and run their own websites**. Staff assemble pages from civic, content and smart-city components, connect live data (events, news, sensors, geodata), take bookings, and release changes to the public site, each municipality in its own isolated website.

Built with Next.js (App Router, React 19, Cache Components), TypeScript, PostgreSQL via Prisma, Better Auth, next-intl (English and German), Tailwind CSS and shadcn/ui.

## Core features

| Area             | What it does                                                                                                                                                                                              |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Websites**     | A platform administrator creates a website from a template (municipal, citizen services, smart city, tourism, association), sets its name, slug and theme.                                                |
| **Page builder** | Drag-and-drop editor with a component catalog, properties panel, undo/redo, unsaved-change guard and a restricted mode for staff who may only edit content.                                               |
| **Releases**     | Editing only writes drafts. A release is an immutable snapshot: preview it, publish it, roll back. Component versions are pinned; updates are proposed as migrations with conflict resolution.            |
| **Data sources** | Connect REST/JSON APIs, discover their structure, map fields to canonical kinds (events, news, services, geo features, smart-city metrics) and bind datasets to components. Credentials stay server-side. |
| **Smart-city**   | Map (Mapbox) with filters and legend, KPI grid, charts (trend, comparison, donut, gauge, table) and a dashboard grid, all fed by datasets.                                                                |
| **Booking**      | Appointments and resource booking: services, resources, locations, working hours, a public booking flow, manage-by-reference, e-mails with a calendar file.                                               |
| **Access**       | Roles (`platform_admin`, `admin`, `editor`, `contributor`, `viewer`, `employee`), single-use invitations, closed sign-up. Every use case authorizes; the UI only hides what a role cannot use.            |
| **Audit trail**  | A durable, retention-bound log of who did what in a website; platform-wide view for platform administrators.                                                                                              |

Published sites are served at `/<locale>/s/<site-slug>`. The admin area is at `/<locale>/websites`. There is deliberately no landing page at `/`.

## Quick start

You need **Node.js 24** (see `.nvmrc`), npm, and Docker for PostgreSQL and a local mail catcher.

```bash
npm ci
cp .env.example .env                 # then replace every REPLACE marker and the change-me values
cp .env.docker.example .env.docker   # credentials of the Compose services; the [docker] values in .env must equal them
docker compose up -d postgres redis-rest seaweedfs-init mailpit
npm run db:migrate                   # app schema (Prisma) + auth tables (SQL)
npm run dev
```

`.env.example` already points at the Compose services. The values it marks `[docker]` (the database password, `UPSTASH_REDIS_REST_TOKEN`, the `STORAGE_S3_*` credentials) must equal `POSTGRES_PASSWORD`, `SRH_TOKEN` and `STORAGE_S3_*` in `.env.docker`. A Mapbox _public_ token (`pk.…`) goes into `NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN`; Mapbox cannot be run locally.

Open <http://localhost:3000/en/websites>. `.env.example` ships with `AUTH_ENABLED=false`, so there is no sign-in: you act as a platform administrator (`AUTH_DEV_ACTOR_ROLE`). Create a website, open its builder, add components, publish a release, then view the site at `/en/s/<slug>`. This mode is refused in production.

Every environment variable is validated at startup; a missing or malformed one stops the app with a message naming it. [`.env.example`](./.env.example) documents all of them.

### With sign-in enabled

In `.env` set `AUTH_ENABLED=true`, `AUTH_SECRET` (32+ random characters), `AUTH_DATABASE_URL` (the `civo_auth` database Compose creates), `AUTH_PLATFORM_ADMIN_EMAILS=you@example.org`, `MAIL_PROVIDER=smtp`, `MAIL_SMTP_HOST=localhost`, `MAIL_SMTP_PORT=1025` and `MAIL_FROM`. On start the app mails each listed address a single-use link to create its account; read it in Mailpit at <http://localhost:8025>.

### Optional

- **Map:** set `NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN` to a Mapbox _public_ token. Without it the map degrades to a list.
- **Rate limits against Redis:** limits count in Redis, never in process memory. `docker compose up -d redis-rest` starts it, and section 5 of `.env.example` is already set up for it (`RATE_LIMIT_CLIENT_ADDRESS_SOURCE=proxies`, `AUTH_TRUSTED_PROXIES`, the REST URL and token). To work without Redis, set `RATE_LIMIT_ENABLED=false`; every attempt is then allowed, and production refuses this. Production uses an Upstash database; see [`docs/architecture/rate-limiting.md`](./docs/architecture/rate-limiting.md).
- **Database tools:** `npm run db:studio` (Prisma Studio), `npm run db:migrate:status`.

## Commands

| Command                       | Does                                                                                                                                  |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`                 | Development server                                                                                                                    |
| `npm run check`               | Everything CI checks: typecheck, lint, dead code, format, i18n catalogs, unit and integration tests with coverage, architecture tests |
| `npm test`                    | Unit tests (`__tests__/src`)                                                                                                          |
| `npm run test:architecture`   | Architecture and lint-rule policy tests                                                                                               |
| `npm run dead-code`           | Exports nothing uses (`--all`: also those only tests or their own file use)                                                           |
| `npm run test:integration`    | Integration tests against a real database                                                                                             |
| `npm run lint:fix` / `format` | Fix what the tools own                                                                                                                |
| `npm run db:migrate`          | Apply Prisma and auth migrations                                                                                                      |
| `npm run build` / `start`     | Production build and server                                                                                                           |

## How the code is organized

```text
src/
├── app/          routes only: [locale]/(auth | protected | public), api/auth, api/health
├── modules/      one folder per business capability
│   ├── audit  auth  booking  builder  component-platform
│   └── data-sources  map  release  website
├── lib/          shared infrastructure (config, db, result, errors, logger, mail, security, seo…)
├── components/   shared UI (ui primitives, layout, shared composites, brand)
├── hooks/  i18n/ shared client hooks and locale plumbing
└── proxy.ts      locale routing and the website an admin address names
prisma/           schema and migrations      migrations/auth/   SQL for the Better Auth tables
eslint/           lint config, architecture policy and custom rules (see eslint/README.md)   __tests__/         unit, architecture and lint-rule tests
```

Each module has `domain` (models, errors, ports), `application` (commands and queries returning `Result`), `infrastructure` (Prisma, mail, HTTP adapters) and `presentation` (actions, DTOs, components), wired together in its `composition.ts`. Dependencies point inward and are enforced by lint, so a wrong import fails `npm run check` rather than review.

A website _is_ a tenant: every row below a website carries the pair `(websiteId, tenantId)`, and an actor's tenant comes from their memberships, never from the request.

## Documentation

| Read                                                                                                               | When                                                                                                                       |
| ------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------- |
| [`docs/rules/`](./docs/rules/README.md)                                                                            | What is allowed. Mandatory.                                                                                                |
| [`docs/conventions/`](./docs/conventions/README.md)                                                                | Step-by-step checklists: add a module, use case, migration, translation, component…                                        |
| [`docs/architecture/`](./docs/architecture/)                                                                       | How a subsystem works: audit, booking, component platform, i18n, map, pagination, rate limiting, release, route protection |
| [`docs/ux/UX_AUDIT.md`](./docs/ux/UX_AUDIT.md)                                                                     | Product UX findings, canonical navigation/UI decisions, implementation progress and verification limits                    |
| [`src/lib/README.md`](./src/lib/README.md), [`src/components/README.md`](./src/components/README.md)               | Index of shared code. Check before writing a utility or component.                                                         |
| [`docs/agents/`](./docs/agents/README.md)                                                                          | Specifications for review agents                                                                                           |
| [`BACKLOG.md`](./BACKLOG.md), [`TODO.md`](./TODO.md)                                                               | Planned features; small fixes and findings                                                                                 |
| [`AGENTS.md`](./AGENTS.md), [`CLAUDE.md`](./CLAUDE.md), [`GEMINI.md`](./GEMINI.md), [`AI_RULES.md`](./AI_RULES.md) | Instructions for AI assistants                                                                                             |

## Deployment

Production runs as a container on an Oracle Cloud Always Free Ampere host behind Cloudflare, deployed by GitHub Actions (`.github/workflows/production.yml`): CI on the exact commit, an arm64 image tagged with the commit and deployed by digest, database migrations, then a health-checked swap on the host with automatic rollback. Every pull request gets its own preview at `pr-<number>.<domain>` with its own Neon database branch, removed when the pull request closes. Setup and operation: [`docs/deployment/`](./docs/deployment/README.md); design and limits: [`docs/architecture/deployment.md`](./docs/architecture/deployment.md). The `app` service in `docker-compose.yml` (`--profile production`) is a local demo with throwaway secrets, not a production configuration. `GET /api/health` is the liveness probe.

## Contributing

1. Read the [rules](./docs/rules/README.md) and the [convention](./docs/conventions/README.md) for your task.
2. Make the change; a bug fix ships with a test that fails without it, and a rule change updates its rule file in the same change.
3. Run `npm run check`.
4. Commit with a Conventional Commit message (`feat(auth): …`, `fix(booking): …`).
