import type { BookingChoicesDto } from '../dto/booking-choices-dto';

type BookingServiceChoice = BookingChoicesDto['services'][number];

export type StoredBookingServiceState =
  | { readonly status: 'matched' }
  | { readonly status: 'category_mismatch'; readonly service: BookingServiceChoice }
  | { readonly status: 'stale' };

/**
 * The services the booking component's service control offers: those of the chosen category when
 * one is chosen (a service of another category would never be shown under it), otherwise all, and
 * whether the stored service is in another category or no longer bookable.
 */
export function bookingServiceChoices(
  choices: BookingChoicesDto,
  request: { readonly category: unknown; readonly stored: string | null },
): {
  readonly options: readonly BookingServiceChoice[];
  readonly storedState: StoredBookingServiceState;
} {
  const category =
    typeof request.category === 'string' && request.category !== '' ? request.category : null;
  const options =
    category === null
      ? choices.services
      : choices.services.filter((service) => service.category === category);

  if (request.stored === null || options.some((service) => service.id === request.stored)) {
    return { options, storedState: { status: 'matched' } };
  }
  const inOtherCategory = choices.services.find((service) => service.id === request.stored);
  return {
    options,
    storedState:
      inOtherCategory === undefined
        ? { status: 'stale' }
        : { status: 'category_mismatch', service: inOtherCategory },
  };
}
