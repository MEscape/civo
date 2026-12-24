import { useRouter } from '@i18n';

import { deepEqual } from '@lib/utils';

import { BOOKING_ERROR_CODES as ERRORS } from '../../application/contracts/booking-constraints';
import { adoptServiceAction } from '../actions/adopt-service-action';
import { createBookingLocationAction } from '../actions/create-booking-location-action';
import { previewLocationChangeAction } from '../actions/preview-location-change-action';
import { updateBookingLocationAction } from '../actions/update-booking-location-action';
import { locationListNavigation } from '../forms/location-list-navigation';
import { NOT_TAKEN_OVER_PARAM } from '../forms/take-over-param';
import { bookingRoutes } from '../routes';

import { useImpactSave } from './use-impact-save';

import type { Offer } from './use-location-offer';
import type { LocationDto } from '../dto/location-dto';
import type { AdoptableServiceDto } from '../dto/service-dto';
import type { LocationFormValues } from '../schemas/location-schema';
import type { FieldPath, UseFormSetError } from 'react-hook-form';

/** A code the server answers for one field, so it is shown on that field and not as a form message. */
const CODE_FIELDS: Readonly<Record<string, FieldPath<LocationFormValues>>> = {
  [ERRORS.timeZoneLocked]: 'timeZone',
};

export interface LocationSubmitOptions {
  readonly websiteId: string;
  /** The location being changed, or `null` while creating one. */
  readonly location: LocationDto | null;
  /** What the form started from: a change of the hours is a difference from it. */
  readonly initial: LocationFormValues;
  readonly setError: UseFormSetError<LocationFormValues>;
  /** Called with the field paths a refused save named. */
  readonly onFieldErrors: (paths: readonly string[]) => void;
  readonly listOrigin?: string | undefined;
  /** A new location only: the services of other locations it takes over once it exists. */
  readonly offer?: { readonly choice: Offer; readonly services: readonly AdoptableServiceDto[] };
}

/**
 * Takes over the chosen services at the location just made, one after the other (the server applies
 * its rules to each). Returns how many were refused; the location itself stands either way.
 */
async function takeOver(
  websiteId: string,
  locationId: string,
  offer: NonNullable<LocationSubmitOptions['offer']>,
): Promise<number> {
  let refused = 0;
  for (const service of offer.services) {
    if (!offer.choice.isChosen(service.id) || service.source === null) {
      continue;
    }
    const result = await adoptServiceAction({
      websiteId,
      locationId,
      serviceId: service.id,
      sourceLocationId: service.source.id,
      mode: offer.choice.mode,
    });
    if (!result.ok) {
      refused += 1;
    }
  }
  return refused;
}

/**
 * Saving a location. A new one is created; a change of the hours first shows the bookings it would
 * leave outside them. Arrives at the saved location.
 */
export function useLocationSubmit({
  websiteId,
  location,
  initial,
  setError,
  onFieldErrors,
  listOrigin,
  offer,
}: LocationSubmitOptions) {
  const router = useRouter();
  return useImpactSave<LocationFormValues, LocationDto>({
    staleCode: ERRORS.locationStale,
    codeFields: CODE_FIELDS,
    setError,
    onFieldErrors,
    preview: (values) =>
      location === null || deepEqual(values.openingHours, initial.openingHours)
        ? null
        : previewLocationChangeAction({ websiteId, locationId: location.id, location: values }),
    save: (values, acknowledgeImpact) =>
      location === null
        ? createBookingLocationAction({ ...values, websiteId })
        : updateBookingLocationAction({
            ...values,
            websiteId,
            locationId: location.id,
            expectedVersion: location.version,
            acknowledgeImpact,
          }),
    onSaved: async (saved) => {
      const refused =
        location === null && offer !== undefined ? await takeOver(websiteId, saved.id, offer) : 0;
      const notTaken = refused === 0 ? '' : `&${NOT_TAKEN_OVER_PARAM}=${String(refused)}`;
      router.push(
        locationListNavigation.withOrigin(
          `${bookingRoutes.location(websiteId, saved.id)}?saved=1${notTaken}`,
          listOrigin,
        ),
      );
    },
  });
}
