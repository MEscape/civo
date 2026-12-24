import { weekdayId } from '../forms/week/draft';
import { summarizeWeek } from '../forms/week/summary';
import { IMPACT_REASON_MESSAGE_KEYS } from '../messages/message-keys';

import type { BookingTranslator } from './translator';
import type { BookingImpactDto } from '../dto/location-dto';
import type { WeekDraft } from '../forms/week/draft';
import type { ZonedFormat } from '../hooks/use-zoned-format';

/** The days a spell covers, both included: one day by itself, or from the first to the last. */
export const periodText = (
  t: BookingTranslator,
  format: ZonedFormat,
  { from, to }: { readonly from: string; readonly to: string },
): string =>
  from === to
    ? format.calendarDate(from)
    : t('exceptions.range', { from: format.calendarDate(from), to: format.calendarDate(to) });

/** A week in a few lines of the current language ("Mo–Fr 08:00–17:00"), as the forms show it. */
export const weekLines = (t: BookingTranslator, week: WeekDraft): string[] =>
  summarizeWeek(week, {
    none: t('overview.hoursNone'),
    day: (index) => t(`weekdays.short.${weekdayId(index)}`),
    range: (from, to) => t('week.range', { from, to }),
    group: (days, hours) => t('week.group', { days, hours }),
    withBreak: (hours, breaks) => t('week.withBreak', { hours, breaks }),
    total: (hours, minutes) => t('week.total', { hours, minutes }),
  });

/** The bookings a change reaches as the rows of its dialog: when each is, in its location's own time, and why it is reached. */
export const impactItems = (
  t: BookingTranslator,
  format: ZonedFormat,
  affected: BookingImpactDto['affected'],
) =>
  affected.map(({ bookingId, start, end, timeZone, reason }) => ({
    id: bookingId,
    label: `${format.longDate(start, timeZone)}, ${format.timeRange(start, end, timeZone)}`,
    detail: t(IMPACT_REASON_MESSAGE_KEYS[reason]),
  }));
