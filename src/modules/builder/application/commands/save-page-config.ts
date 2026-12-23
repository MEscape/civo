import type { ConflictAppError, ForbiddenAppError, ValidationAppError } from '@lib/errors';
import { err, ok } from '@lib/result';
import type { AppResult, AppResultAsync } from '@lib/result';

import { parsePageVersion } from '../../domain/models/page';
import { parsePageConfig } from '../../domain/models/page-config';
import { checkComposition, checkEditScope } from '../../domain/rules/page-save-checks';
import { countPageNodes } from '../../domain/tree/tree-queries';
import { toSavedRevisionView } from '../builder-view-mappers';
import { BUILDER_RATE_LIMITS } from '../rate-limits';
import { findPage } from '../services/find-page';
import { mayRestructure } from '../services/may-restructure';
import { withinActorLimit } from '../services/within-actor-limit';

import type { Page } from '../../domain/models/page';
import type { PageConfig } from '../../domain/models/page-config';
import type { BuilderAccessError, BuilderScope } from '../../domain/ports/builder-access.port';
import type { SavePageDependencies } from '../builder-dependencies';
import type { SavePageConfigInput } from '../contracts/page-inputs';
import type { SavedRevisionView } from '../contracts/page-views';
import type { FindPageError } from '../services/find-page';
import type { ActorLimitError } from '../services/within-actor-limit';

export type SavePageConfigError =
  BuilderAccessError | FindPageError | ConflictAppError | ActorLimitError;

/** What a save is judged against: the stored page and who is saving it, in which mode. */
interface SaveContext {
  readonly page: Page;
  readonly scope: BuilderScope;
  readonly canRestructure: boolean;
}

interface ValidatedSave {
  readonly config: PageConfig;
  readonly expectedVersion: number;
}

/**
 * Saves the editor's draft as a new revision.
 *
 * What the actor may change is decided HERE, from their permissions in the page's website, and
 * checked against the stored page: hiding a control in the UI is not authorization. A save is
 * refused when it exceeds what the actor may change (and recorded as a security signal), or when
 * someone saved a newer revision since this editor loaded the page (`expectedVersion`). Each
 * editor has a budget of saves, spent after authorization.
 */
export class SavePageConfig {
  constructor(private readonly deps: SavePageDependencies) {}

  execute(input: SavePageConfigInput): AppResultAsync<SavedRevisionView, SavePageConfigError> {
    return this.deps.access
      .authorizeWebsite('page.update', input.websiteId)
      .andThen(withinActorLimit(this.deps, BUILDER_RATE_LIMITS.savePage))
      .andThen((scope) => this.loadContext(scope, input.pageId))
      .andThen((context) =>
        this.validate(input, context).asyncAndThen((validated) => this.persist(context, validated)),
      );
  }

  private loadContext(
    scope: BuilderScope,
    rawPageId: string,
  ): AppResultAsync<SaveContext, BuilderAccessError | FindPageError> {
    return findPage(this.deps.pages, scope, rawPageId).andThen((page) =>
      mayRestructure(this.deps.access, scope.websiteId).map((canRestructure) => ({
        page,
        scope,
        canRestructure,
      })),
    );
  }

  private validate(
    input: SavePageConfigInput,
    { page, scope, canRestructure }: SaveContext,
  ): AppResult<ValidatedSave, ValidationAppError | ForbiddenAppError> {
    const version = parsePageVersion(input.expectedVersion);
    if (version.isErr()) {
      return err(version.error);
    }

    const parsedConfig = parsePageConfig(input.config);
    if (parsedConfig.isErr()) {
      return err(parsedConfig.error);
    }
    const config = parsedConfig.value;

    const editScope = checkEditScope({
      previous: page.config,
      next: config,
      canRestructure,
      catalog: this.deps.components,
    });
    if (editScope.isErr()) {
      this.deps.audit.record({
        type: 'page.edit_scope_violation',
        actorId: scope.actorId,
        tenantId: scope.tenantId,
        pageId: page.id,
        errorCode: editScope.error.code,
      });
      return err(editScope.error);
    }

    // Without `page.restructure`, `checkEditScope` already proved the structure identical to the
    // stored page; re-validating it would lock restricted editors out of pages with removed types.
    if (canRestructure) {
      const composition = checkComposition(config, this.deps.components);
      if (composition.isErr()) {
        return err(composition.error);
      }
    }

    return ok({ config, expectedVersion: version.value });
  }

  private persist({ page, scope }: SaveContext, { config, expectedVersion }: ValidatedSave) {
    return this.deps.pages
      .saveConfig({ id: page.id, tenantId: scope.tenantId, config, expectedVersion })
      .map((revision) => {
        this.deps.audit.record({
          type: 'page.config_saved',
          actorId: scope.actorId,
          tenantId: scope.tenantId,
          pageId: page.id,
          websiteId: page.websiteId,
          version: revision.version,
          nodeCount: countPageNodes(config.children),
        });
        return toSavedRevisionView(revision, page);
      });
  }
}
