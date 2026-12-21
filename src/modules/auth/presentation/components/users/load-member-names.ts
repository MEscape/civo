import 'server-only';

import { unique } from '@lib/utils';

import { getAuthQueries } from '../../../composition';

import type { ResolveMemberNamesScope } from '../../../application/contracts/user-views';

/**
 * Resolves display names of members by id through the authorized directory query.
 * Returns `null` when authentication is disabled or the directory cannot answer so screens fall
 * back without guessing.
 */
export async function loadMemberNames(
  ids: ReadonlyArray<string | null | undefined>,
  scope?: ResolveMemberNamesScope,
): Promise<Readonly<Record<string, string>> | null> {
  const wanted = unique(ids.filter((id): id is string => typeof id === 'string' && id !== ''));
  if (wanted.length === 0) {
    return {};
  }
  const resolved = await getAuthQueries().resolveMemberNames.execute(wanted, scope);
  return resolved.isOk()
    ? Object.fromEntries(resolved.value.names.map(({ id, name }) => [id, name]))
    : null;
}
