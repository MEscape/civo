import { useTranslations } from '@i18n/client';

import { bookingServiceChoices } from '../../../properties/booking-choices';
import { storedText } from '../../../properties/stored-values';
import { useBuilderSession } from '../../../state/builder-session-context';

import { NullableSelectControl } from './nullable-select-control';

import type { ControlProps } from './control-props';

/**
 * Narrows the booking component to one of the website's running services, filtered by the chosen
 * category. A stored service that belongs to another category or no longer runs stays selectable,
 * marked clearly so the editor sees why it is not in the current list.
 */
export function BookingServiceControl({ id, value, nodeProps, onChange, onCommit }: ControlProps) {
  const t = useTranslations('builder');
  const { bookingChoices } = useBuilderSession();
  const stored = storedText(value);
  const { options, storedState } = bookingServiceChoices(bookingChoices, {
    category: nodeProps['category'],
    stored,
  });
  let staleLabel: string | null = null;
  if (storedState.status === 'category_mismatch') {
    staleLabel = t('properties.booking.categoryMismatch', { name: storedState.service.name });
  } else if (storedState.status === 'stale') {
    staleLabel = t('properties.booking.staleService');
  }

  return (
    <NullableSelectControl
      id={id}
      value={stored}
      emptyLabel={t('properties.booking.allServices')}
      staleLabel={staleLabel}
      options={options.map((service) => ({
        value: service.id,
        label:
          service.category === null
            ? service.name
            : t('properties.booking.serviceOption', {
                name: service.name,
                category: service.category,
              }),
      }))}
      onChange={onChange}
      onCommit={onCommit}
    />
  );
}
