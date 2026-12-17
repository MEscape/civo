import { toActorId } from '@modules/auth';
import type { getAuthQueries } from '@modules/auth';

import { errAsync, okAsync } from '@lib/result';

import { scheduleTooLarge } from '../../domain/errors/booking-errors';

import type { TeamDirectory } from '../../domain/ports/team-directory.port';

export function createAuthTeamDirectory(deps: {
  readonly isEnabled: boolean;
  readonly getQueries: () => {
    readonly listEmployees: Pick<ReturnType<typeof getAuthQueries>['listEmployees'], 'execute'>;
  };
}): TeamDirectory {
  const listEmployees: TeamDirectory['listEmployees'] = (websiteId) =>
    deps.isEnabled
      ? deps
          .getQueries()
          .listEmployees.execute(websiteId)
          .map(({ employees, isTruncated }) => ({
            members: employees.map(({ id, name }) => ({ id: toActorId(id), name })),
            isTruncated,
          }))
      : okAsync({ members: [], isTruncated: false });

  return {
    listEmployees,
    findEmployee: (websiteId, actorId) =>
      listEmployees(websiteId).andThen(({ members, isTruncated }) => {
        const found = members.find((member) => member.id === actorId) ?? null;
        if (found !== null || !isTruncated) {
          return okAsync(found);
        }
        return errAsync(scheduleTooLarge());
      }),
  };
}
