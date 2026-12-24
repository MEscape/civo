import { useTranslations } from '@i18n/client';

import { storedText } from '../../../properties/stored-values';
import { useBuilderSession } from '../../../state/builder-session-context';

import { NullableSelectControl } from './nullable-select-control';

import type { ControlProps } from './control-props';

/**
 * Narrows the booking component to one category of the website's services. A stored category no
 * service uses any more stays selectable, so it is visible and can be changed.
 */
export function BookingCategoryControl({ id, value, onChange, onCommit }: ControlProps) {
  const t = useTranslations('builder');
  const { categories } = useBuilderSession().bookingChoices;
  const stored = storedText(value);
  const staleLabel =
    stored !== null && !categories.includes(stored)
      ? t('properties.booking.staleCategory', { value: stored })
      : null;

  return (
    <NullableSelectControl
      id={id}
      value={stored}
      emptyLabel={t('properties.booking.allCategories')}
      staleLabel={staleLabel}
      options={categories.map((category) => ({ value: category, label: category }))}
      onChange={onChange}
      onCommit={onCommit}
    />
  );
}
