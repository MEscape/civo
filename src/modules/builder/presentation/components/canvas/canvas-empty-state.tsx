import { EmptyState } from '@components/layout/layout-primitives';

import { useTranslations } from '@i18n/client';

interface CanvasEmptyStateProps {
  readonly canRestructure: boolean;
}

/** Explains an empty page, tailoring the hint to whether this editor may add components. */
export function CanvasEmptyState({ canRestructure }: CanvasEmptyStateProps) {
  const t = useTranslations('builder');
  return (
    <EmptyState
      variant="outlined"
      className="min-h-96 gap-2"
      title={t('canvas.empty.title')}
      description={canRestructure ? t('canvas.empty.hint') : t('canvas.empty.restrictedHint')}
    />
  );
}
