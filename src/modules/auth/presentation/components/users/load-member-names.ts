import 'server-only';

import { getAuthQueries } from '../../../composition';
import { resolveMemberLabels } from '../../loaders/resolve-member-labels';

import type { ResolveMemberNamesScope } from '../../../application/contracts/user-views';

/** Presentation enrichment uses the same authorized directory query as member screens. */
export const loadMemberNames = (
  ids: ReadonlyArray<string | null | undefined>,
  scope?: ResolveMemberNamesScope,
) =>
  resolveMemberLabels(ids, (wanted) => getAuthQueries().resolveMemberNames.execute(wanted, scope));
