'use client';

import { RouteErrorPanel } from '@components/page-states/route-error-panel';

import { useTranslations } from '@i18n/client';

import type { RouteErrorBoundaryProps } from '@/app/_components/app-route-error';

export default function AuthError({ retry }: RouteErrorBoundaryProps) {
  const t = useTranslations('auth');

  return (
    <RouteErrorPanel
      title={t('pageError.title')}
      description={t('pageError.description')}
      retryLabel={t('pageError.retry')}
      onRetry={retry}
    />
  );
}
