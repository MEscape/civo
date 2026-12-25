import { Badge } from '@components/ui/badge';

import { getTranslations } from '@i18n/server';

import { originMessageKey } from '../../messages/message-keys';

import { SourceAttribution } from './source-attribution';

import type { ContentOrigin } from '../../../application/contracts/content-views';

/** `corner` floats over the section's top corner; `inline` sits in the flow, above the content. */
export type ContentOriginPlacement = 'corner' | 'inline';

const PLACEMENT_CLASSES = {
  corner: 'absolute end-4 top-4 z-10',
  inline: 'mb-4 w-fit max-w-full whitespace-normal',
} as const satisfies Record<ContentOriginPlacement, string>;

export interface ContentOriginBadgeProps {
  readonly origin: ContentOrigin;
  readonly placement?: ContentOriginPlacement;
}

/**
 * Where the records above come from: the sources' evidence for live data,
 * and for placeholder records on the canvas why they are shown. A published
 * page never carries sample data, so a visitor never sees that badge.
 */
export async function ContentOriginBadge({
  origin,
  placement = 'corner',
}: ContentOriginBadgeProps) {
  if (origin.kind === 'live') {
    return origin.sources.length === 0 && origin.rejected === 0 ? null : (
      <SourceAttribution
        sources={origin.sources}
        rejected={origin.rejected}
        isContained={placement === 'inline'}
      />
    );
  }
  if (origin.kind === 'unbound') {
    return null;
  }
  const t = await getTranslations('componentPlatform');

  return (
    <Badge variant="warning" className={PLACEMENT_CLASSES[placement]}>
      {t(originMessageKey(origin.cause))}
    </Badge>
  );
}
