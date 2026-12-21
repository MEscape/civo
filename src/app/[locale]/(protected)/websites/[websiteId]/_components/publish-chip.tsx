import { loadPublicationStatus, PublishStatus } from '@modules/release';

import { I18nProvider } from '@components/providers/i18n-provider';

import { requireLocale } from '@i18n';

import { orNull } from '@lib/errors/or-null';
import { normalizeUuid } from '@lib/utils';

import { getWebsiteAccess } from '@/app/_lib/website-access';

/**
 * Streams live publication state beside the section tabs without blocking the page,
 * sharing the request-cached publication status read. Renders nothing when the actor
 * lacks access to this tenant or `release.read`, or when the status cannot be read.
 */
export async function PublishChip({
  params,
}: {
  readonly params: Promise<{ locale: string; websiteId: string }>;
}) {
  const { locale: rawLocale, websiteId } = await params;
  const locale = requireLocale(rawLocale);
  const access = await getWebsiteAccess();
  if (!access.matchesWebsite(websiteId) || !access.may('release.read')) {
    return null;
  }

  const canonicalWebsiteId = normalizeUuid(websiteId) ?? websiteId;
  const status = await orNull(loadPublicationStatus(canonicalWebsiteId));
  if (status === null) {
    return null;
  }

  return (
    <I18nProvider locale={locale} namespaces={['release']}>
      <PublishStatus
        locale={locale}
        websiteId={canonicalWebsiteId}
        status={status}
        mayPublish={access.may('release.publish')}
      />
    </I18nProvider>
  );
}
