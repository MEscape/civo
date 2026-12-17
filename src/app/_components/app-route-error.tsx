'use client';

import { RouteErrorPanel } from '@components/page-states/route-error-panel';

import { useTranslations } from '@i18n/client';

export interface RouteErrorBoundaryProps {
  readonly error: unknown;
  readonly retry: () => void;
}

/** Shared error boundary presentation for routes using the `app` message namespace. */
export function AppRouteError({ retry }: RouteErrorBoundaryProps) {
  const t = useTranslations('app');

  return (
    <RouteErrorPanel
      title={t('routeError.title')}
      description={t('routeError.description')}
      retryLabel={t('routeError.retry')}
      onRetry={retry}
    />
  );
}
