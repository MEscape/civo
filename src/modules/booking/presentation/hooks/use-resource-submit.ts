import { useRouter } from '@i18n';

import { deepEqual } from '@lib/utils';

import { BOOKING_ERROR_CODES as ERRORS } from '../../application/contracts/booking-constraints';
import { createBookableResourceAction } from '../actions/create-bookable-resource-action';
import { previewResourceChangeAction } from '../actions/preview-resource-change-action';
import { updateBookableResourceAction } from '../actions/update-bookable-resource-action';
import { toResourceInput } from '../forms/resource-form-values';
import { resourceListNavigation } from '../forms/resource-list-navigation';
import { bookingRoutes } from '../routes';

import { useImpactSave } from './use-impact-save';

import type { ResourceDto } from '../dto/resource-dto';
import type { ResourceFormValues } from '../schemas/resource-schema';
import type { UseFormSetError } from 'react-hook-form';

export interface ResourceSubmitOptions {
  readonly websiteId: string;
  readonly locationId: string;
  /** The resource being changed, or `null` while creating one. */
  readonly resource: ResourceDto | null;
  /** What the form started from: less time or fewer places is a difference from it. */
  readonly initial: ResourceFormValues;
  readonly setError: UseFormSetError<ResourceFormValues>;
  /** Called with the field paths a refused save named. */
  readonly onFieldErrors: (paths: readonly string[]) => void;
  readonly listOrigin?: string | undefined;
}

/** Whether a change can take something away from existing bookings, so they have to be looked at first. */
function canAffectBookings(values: ResourceFormValues, initial: ResourceFormValues): boolean {
  return (
    values.capacity < initial.capacity ||
    values.followsLocation !== initial.followsLocation ||
    !deepEqual(values.openingHours, initial.openingHours)
  );
}

/**
 * Saving a resource. A new one is created; a change that gives it less time or fewer places first
 * shows the bookings it would leave without it. Arrives at the saved resource.
 */
export function useResourceSubmit({
  websiteId,
  locationId,
  resource,
  initial,
  setError,
  onFieldErrors,
  listOrigin,
}: ResourceSubmitOptions) {
  const router = useRouter();
  return useImpactSave<ResourceFormValues, ResourceDto>({
    staleCode: ERRORS.resourceStale,
    setError,
    onFieldErrors,
    preview: (values) =>
      resource === null || !canAffectBookings(values, initial)
        ? null
        : previewResourceChangeAction({
            websiteId,
            resourceId: resource.id,
            resource: toResourceInput(values),
          }),
    save: (values, acknowledgeImpact) =>
      resource === null
        ? createBookableResourceAction({ ...values, websiteId, locationId })
        : updateBookableResourceAction({
            ...toResourceInput(values),
            websiteId,
            resourceId: resource.id,
            expectedVersion: resource.version,
            acknowledgeImpact,
          }),
    onSaved: (saved) => {
      router.push(
        resourceListNavigation.withOrigin(
          `${bookingRoutes.resource(websiteId, locationId, saved.id)}?saved=1`,
          listOrigin,
        ),
      );
    },
  });
}
