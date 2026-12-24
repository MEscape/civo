import { actorHasPermission, toTenantId } from '@modules/auth';
import type { Actor, TenantId } from '@modules/auth';
import { toActorId } from '@modules/auth/domain/models/ids';
import type { BuilderDependencies } from '@modules/builder/application/builder-dependencies';
import { CreatePage } from '@modules/builder/application/commands/create-page';
import { CreateSystemPage } from '@modules/builder/application/commands/create-system-page';
import { SavePageConfig } from '@modules/builder/application/commands/save-page-config';
import { GetEditorSession } from '@modules/builder/application/queries/get-editor-session';
import { ListDatasetUsage } from '@modules/builder/application/queries/list-dataset-usage';
import { ListMapUsage } from '@modules/builder/application/queries/list-map-usage';
import { ListPages } from '@modules/builder/application/queries/list-pages';
import { ListPagesForRelease } from '@modules/builder/application/queries/list-pages-for-release';
import { RenderDraftPage } from '@modules/builder/application/queries/render-draft-page';
import { ResolvePageTitles } from '@modules/builder/application/queries/resolve-page-titles';
import { createComponentCatalog } from '@modules/builder/domain/models/component-catalog';
import { parseWebsiteId, toPageId, toWebsiteId } from '@modules/builder/domain/models/ids';
import type { Page } from '@modules/builder/domain/models/page';
import { EMPTY_PAGE_CONFIG } from '@modules/builder/domain/models/page-config';
import type { PageNode } from '@modules/builder/domain/models/page-node';
import type { BuilderAccess } from '@modules/builder/domain/ports/builder-access.port';
import type { BuilderEvent } from '@modules/builder/domain/ports/builder-audit-log.port';
import type { PageRepository } from '@modules/builder/domain/ports/page.repository';

import { conflictError, forbiddenError } from '@lib/errors';
import { offsetOf, toPage } from '@lib/pagination';
import type { RateLimiter } from '@lib/rate-limit';
import { errAsync, okAsync } from '@lib/result';

import { createTestRateLimiter } from '../../../support/rate-limiting';

export const SITE = '11111111-1111-4111-8111-111111111111';
export const OTHER_SITE = '22222222-2222-4222-8222-222222222222';

/** Deterministic canonical UUID for test pages so every page id satisfies `isUuid`. */
export function pageUuid(index: number): string {
  return `aaaaaaaa-aaaa-4aaa-8aaa-${String(index).padStart(12, '0')}`;
}

export function actorWithRole(tenantId: string, role: Actor['roles'][number]): Actor {
  return { id: toActorId(`actor-${role}`), tenantId: toTenantId(tenantId), roles: [role] };
}

/**
 * Website access for one actor, deciding like auth does: the actor must hold the permission in
 * the named website, whichever website the session has open.
 */
export function accessFor(actor: Actor | null): BuilderAccess {
  const resolveAllowed = (
    permission: Parameters<BuilderAccess['authorizeWebsite']>[0],
    rawWebsite: unknown,
  ) => {
    if (typeof rawWebsite !== 'string') {
      return null;
    }
    const parsed = parseWebsiteId(rawWebsite);
    if (parsed.isErr()) {
      return null;
    }
    const websiteId = parsed.value;
    return actor !== null &&
      actor.tenantId === toTenantId(websiteId) &&
      actorHasPermission(actor, permission)
      ? websiteId
      : null;
  };
  return {
    authorizeWebsite: (permission, website) => {
      if (typeof website !== 'string') {
        return errAsync(forbiddenError('auth.permission_denied', 'Not allowed.'));
      }
      const parsed = parseWebsiteId(website);
      if (parsed.isErr()) {
        return errAsync(parsed.error);
      }
      const websiteId = resolveAllowed(permission, website);
      return actor !== null && websiteId !== null
        ? okAsync({ actorId: actor.id, tenantId: actor.tenantId, websiteId })
        : errAsync(forbiddenError('auth.permission_denied', 'Not allowed.'));
    },
    mayInWebsite: (permission, website) => okAsync(resolveAllowed(permission, website) !== null),
  };
}

export const node = (id: string): PageNode =>
  ({ id, type: 'text', props: {}, children: [] }) as never;

/** Pages of every website in one map, matched on (id, tenant) exactly like the real table. */
export class InMemoryPageRepository implements PageRepository {
  readonly rows = new Map<string, Page>();
  readonly saved: string[] = [];

  /** Pages whose stored config the real table could not parse. */
  readonly unreadable = new Set<string>();

  add(overrides: Partial<Omit<Page, 'id'>> & { id: string }): Page {
    const tenantId = overrides.tenantId ?? toTenantId(SITE);
    const page: Page = {
      tenantId,
      websiteId: toWebsiteId(tenantId),
      path: overrides.id,
      title: `Page ${overrides.id}`,
      version: 1,
      createdAt: new Date(0),
      updatedAt: new Date(0),
      config: EMPTY_PAGE_CONFIG,
      ...overrides,
      id: toPageId(overrides.id),
    };
    this.rows.set(overrides.id, page);
    return page;
  }

  private owned(id: string, tenantId: TenantId): Page | null {
    const row = this.rows.get(id);
    return row?.tenantId === tenantId ? row : null;
  }

  findById(id: string, tenantId: TenantId) {
    return okAsync(this.owned(id, tenantId));
  }
  findSummaryById(id: string, tenantId: TenantId) {
    return okAsync(this.owned(id, tenantId));
  }
  findTitles(websiteId: string, tenantId: TenantId, ids: readonly string[]) {
    return okAsync(
      ids.flatMap((id) => {
        const row = this.owned(id, tenantId);
        return row !== null && row.websiteId === websiteId
          ? [{ id: row.id, title: row.title }]
          : [];
      }),
    );
  }
  listByWebsite(
    websiteId: string,
    tenantId: TenantId,
    page: Parameters<PageRepository['listByWebsite']>[2],
  ) {
    const all = [...this.rows.values()]
      .filter((row) => row.tenantId === tenantId && row.websiteId === websiteId)
      .map((row) => (this.unreadable.has(row.id) ? { ...row, config: null } : row));
    const start = offsetOf(page);
    return okAsync(toPage(all.slice(start, start + page.pageSize), all.length, page));
  }
  listReleasePages(websiteId: string, limit: number) {
    const matching = [...this.rows.values()]
      .filter((row) => row.websiteId === websiteId)
      .slice(0, limit)
      .map((row) => ({
        pageId: row.id,
        version: row.version,
        path: row.path,
        title: row.title,
        state: { status: 'ready' as const, config: row.config },
      }));
    return okAsync(matching);
  }
  create({ tenantId, draft }: Parameters<PageRepository['create']>[0]) {
    return okAsync(
      this.add({
        id: pageUuid(10_000 + this.rows.size),
        tenantId,
        websiteId: draft.websiteId,
        path: draft.path,
        title: draft.title,
        config: draft.config,
      }),
    );
  }
  saveConfig({
    id,
    tenantId,
    config,
    expectedVersion,
  }: Parameters<PageRepository['saveConfig']>[0]) {
    const row = this.owned(id, tenantId);
    if (row?.version !== expectedVersion) {
      return errAsync(conflictError('builder.page_version_conflict', 'Stale.'));
    }
    this.saved.push(id);
    this.rows.set(id, { ...row, config, version: row.version + 1 });
    return okAsync({ version: row.version + 1, savedAt: new Date(0) });
  }
}

export function builderWorld(
  actor: Actor | null,
  parts: {
    pages?: InMemoryPageRepository;
    rateLimiter?: RateLimiter;
    components?: BuilderDependencies['components'];
  } = {},
) {
  const pages = parts.pages ?? new InMemoryPageRepository();
  const events: BuilderEvent[] = [];
  const rendered: Array<{ websiteId: string; isPreview: boolean }> = [];
  const rateLimiter = parts.rateLimiter ?? createTestRateLimiter();
  const deps: BuilderDependencies = {
    access: accessFor(actor),
    pages,
    components: parts.components ?? createComponentCatalog([]),
    audit: { record: (event) => events.push(event) },
  };
  return {
    websiteId: actor?.tenantId ?? SITE,
    pages,
    events,
    rendered,
    createPage: new CreatePage(deps),
    createSystemPage: new CreateSystemPage({
      pages,
      components: deps.components,
      audit: deps.audit,
    }),
    savePageConfig: new SavePageConfig({ ...deps, rateLimiter }),
    getEditorSession: new GetEditorSession(deps),
    listPages: new ListPages(deps),
    listPagesForRelease: new ListPagesForRelease({
      pages,
      legalInspector: { inspect: () => [] },
    }),
    listDatasetUsage: new ListDatasetUsage(deps),
    listMapUsage: new ListMapUsage(deps),
    resolvePageTitles: new ResolvePageTitles(deps),
    renderDraftPage: new RenderDraftPage<string>({
      access: deps.access,
      rateLimiter,
      pages,
      renderer: {
        render: ({ websiteId, isPreview }) => {
          rendered.push({ websiteId, isPreview });
          return 'rendered';
        },
      },
    }),
  };
}
