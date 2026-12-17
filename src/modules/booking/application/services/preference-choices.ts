import type { InfrastructureAppError } from '@lib/errors';
import type { AppResultAsync } from '@lib/result';

import { MAX_SERVICES_PER_LOCATION } from '../booking-limits';

import type { BookingScope } from '../../domain/ports/booking.repository';
import type { EmployeeAreaDependencies } from '../booking-dependencies';
import type { PreferenceServiceOptionView } from '../contracts/employee-views';

export interface PreferenceOptions {
  readonly services: readonly PreferenceServiceOptionView[];
}

const byCategoryThenName = (a: PreferenceServiceOptionView, b: PreferenceServiceOptionView) =>
  (a.category ?? '').localeCompare(b.category ?? '') || a.name.localeCompare(b.name);

export function loadPreferenceOptions(
  deps: Pick<EmployeeAreaDependencies, 'serviceAdmin'>,
  scope: BookingScope,
): AppResultAsync<PreferenceOptions, InfrastructureAppError> {
  return deps.serviceAdmin.listOfferedServices(scope, MAX_SERVICES_PER_LOCATION).map((offered) => ({
    services: offered
      .map(({ id, name, category }) => ({ id, name, category }))
      .sort(byCategoryThenName),
  }));
}
