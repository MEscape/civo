import type { Metadata } from 'next';

import { websiteRoutes } from '@modules/website/client';

import { NotFoundPanel } from '@components/page-states/not-found-panel';

import { getTranslations } from '@i18n/server';

/*
 * A 404 is never indexed. Its metadata is static on purpose: a not-found page
 * receives no route params, so a translated title would have to read the
 * request, and that keeps the whole route from being prerendered.
 */
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function NotFound() {
  const t = await getTranslations('app');

  return (
    <NotFoundPanel
      title={t('notFound.title')}
      description={t('notFound.description')}
      action={{ href: websiteRoutes.list(), label: t('notFound.backToWebsites') }}
    />
  );
}
