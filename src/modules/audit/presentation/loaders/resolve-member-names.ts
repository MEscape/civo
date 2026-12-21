import type {
  MemberNamesResolver,
  MemberNamesScope,
} from '../../application/contracts/audit-views';

interface ResolvedMemberNames {
  readonly names: Readonly<Record<string, string>>;
  readonly isTruncated: boolean;
}

/**
 * Optional member-name enrichment shared by audit administration and overview loaders.
 * Returns `null` when no resolver is wired, no ids are requested, or enrichment fails so an
 * authorized audit view degrades to unnamed member labels instead of failing.
 */
export async function resolveMemberNameMap(
  resolver: MemberNamesResolver | undefined,
  actorIds: readonly string[],
  scope: MemberNamesScope,
): Promise<ResolvedMemberNames | null> {
  if (actorIds.length === 0 || resolver === undefined) {
    return null;
  }
  const outcome = await resolver(actorIds, scope);
  if (outcome.isErr()) {
    return null;
  }
  return {
    names: Object.fromEntries(outcome.value.names.map((member) => [member.id, member.name])),
    isTruncated: outcome.value.isTruncated === true,
  };
}
