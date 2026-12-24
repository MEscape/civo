'use client';

import { useTranslations } from '@i18n/client';

import { useZonedFormat } from '../../hooks/use-zoned-format';
import { impactItems } from '../../translation/phrases';
import { ImpactReviewDialog } from '../shared/impact-review-dialog.client';

import type { BookingImpactDto } from '../../dto/location-dto';

export interface ResourceImpactDialogProps {
  /** The bookings the waiting change reaches, or `null` when nothing waits. */
  readonly impact: BookingImpactDto | null;
  readonly confirmLabel: string;
  readonly isPending: boolean;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
  /** Where its words are: a change of a resource, or of an employee's calendar. */
  readonly words?: 'resources.block' | 'team.impact' | 'team.leave' | undefined;
}

/** The bookings a change of a resource would leave without it, in the location's own time, and why. */
export function ResourceImpactDialog({
  impact,
  confirmLabel,
  isPending,
  onConfirm,
  onCancel,
  words = 'resources.block',
}: ResourceImpactDialogProps) {
  const t = useTranslations('booking');
  const zoned = useZonedFormat();

  return (
    <ImpactReviewDialog
      open={impact !== null}
      total={impact?.affected.length ?? 0}
      isTruncated={impact?.isTruncated ?? false}
      changes={[]}
      items={impactItems(t, zoned, impact?.affected ?? [])}
      description={t(`${words}.impactDescription`)}
      note={t(`${words}.impactNote`)}
      confirmLabel={confirmLabel}
      isPending={isPending}
      onCancel={onCancel}
      onConfirm={onConfirm}
    />
  );
}
