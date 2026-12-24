import { useRouter } from '@i18n';

import { BOOKING_ERROR_CODES as ERRORS } from '../../application/contracts/booking-constraints';
import { previewOwnProfileChangeAction } from '../actions/preview-own-profile-change-action';
import { previewTeamMemberChangeAction } from '../actions/preview-team-member-change-action';
import { saveOwnProfileAction } from '../actions/save-own-profile-action';
import { updateTeamMemberAction } from '../actions/update-team-member-action';
import { changesTime } from '../forms/team-form-values';

import { useImpactSave } from './use-impact-save';

import type { TeamMemberDto } from '../dto/team-dto';
import type { TeamMemberFormValues } from '../schemas/team-schema';
import type { UseFormSetError } from 'react-hook-form';

/** Whose calendar the form changes: a manager's view of an employee, or the employee's own. */
export type TeamFormMode = 'manager' | 'own';

export interface TeamMemberSubmitOptions {
  readonly mode: TeamFormMode;
  readonly member: TeamMemberDto;
  readonly initial: TeamMemberFormValues;
  /** Where to go once saved. */
  readonly savedHref: string;
  readonly setError: UseFormSetError<TeamMemberFormValues>;
}

function save(
  { mode, member }: Pick<TeamMemberSubmitOptions, 'mode' | 'member'>,
  values: TeamMemberFormValues,
  acknowledgeImpact: boolean,
) {
  const common = {
    websiteId: member.websiteId,
    openingHours: values.openingHours,
    expectedVersion: member.version,
    acknowledgeImpact,
  };
  return mode === 'manager'
    ? updateTeamMemberAction({
        ...common,
        employeeId: member.id,
        qualifications: values.qualifications,
        coverage: values.coverage,
      })
    : saveOwnProfileAction(common);
}

function preview(mode: TeamFormMode, member: TeamMemberDto, values: TeamMemberFormValues) {
  const calendar = { openingHours: values.openingHours };
  return mode === 'manager'
    ? previewTeamMemberChangeAction({
        websiteId: member.websiteId,
        employeeId: member.id,
        calendar,
        coverage: values.coverage,
      })
    : previewOwnProfileChangeAction({ websiteId: member.websiteId, calendar });
}

/** Saving a calendar: a change of the week or the absences first shows the bookings it reaches. */
export function useTeamMemberSubmit({
  mode,
  member,
  initial,
  savedHref,
  setError,
}: TeamMemberSubmitOptions) {
  const router = useRouter();
  return useImpactSave<TeamMemberFormValues, unknown>({
    staleCode: ERRORS.resourceStale,
    setError,
    preview: (values) => (changesTime(values, initial) ? preview(mode, member, values) : null),
    save: (values, acknowledgeImpact) => save({ mode, member }, values, acknowledgeImpact),
    onSaved: () => {
      router.push(savedHref);
    },
  });
}
