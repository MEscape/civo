import { Suspense } from 'react';

import type { Metadata } from 'next';

import { restoreStoredPageConfig } from '@modules/builder';
import { renderPageNodes } from '@modules/component-platform';
import { restoreStoredLegalSnapshot } from '@modules/legal';
import { restorePublishedMaps } from '@modules/map';
import { ReleasePreview } from '@modules/release';
import type { PublishedPageView, PublishedSnapshotView } from '@modules/release';
import { restoreStoredWebsiteTheme, ThemeProvider } from '@modules/website';

import { ReleasePreviewSkeleton } from '@components/skeletons/release-preview-skeleton';

import { requireLocale } from '@i18n';

import { getTranslations } from '@i18n/server';

import { buildPrivateMetadata } from '@lib/seo';

import { requireWebsiteAccess } from '@/app/_lib/website-access';

interface RouteProps {
  readonly params: Promise<{ locale: string; websiteId: string; releaseId: string }>;
  readonly searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export async function generateMetadata({ params }: RouteProps): Promise<Metadata> {
  const locale = requireLocale((await params).locale);
  const t = await getTranslations({ locale, namespace: 'release' });
  return buildPrivateMetadata(t('pages.releases.title'));
}

/**
 * Renders a frozen snapshot page identically to the public site, or returns null
 * if its stored configuration cannot be parsed. Wired here so `@modules/release`
 * stays decoupled from builder, component-platform, map, and website rendering.
 */
function renderFrozenPage(page: PublishedPageView, snapshot: PublishedSnapshotView) {
  const restored = restoreStoredPageConfig(page.config);
  if (restored.isErr()) {
    return null;
  }
  const legal = restoreStoredLegalSnapshot(snapshot.legal);
  const externalMapsEnabled =
    legal.isOk() && legal.value.documentContext.profile.externalMapsEnabled;
  return (
    <ThemeProvider theme={restoreStoredWebsiteTheme(snapshot.theme)} className="min-h-96">
      {/* Uses `renderPageNodes` rather than `renderPublishedSitePage` because the preview sits inside `<AdminPage>`'s own `<main>` landmark. */}
      {renderPageNodes(restored.value.children, {
        mode: 'published',
        websiteId: snapshot.website.id,
        publishedMaps: restorePublishedMaps(snapshot.maps),
        externalMapsEnabled,
      })}
    </ThemeProvider>
  );
}

async function ReleasePreviewContent({ params, searchParams }: RouteProps) {
  const { locale: rawLocale, websiteId, releaseId } = await params;
  const [access, query] = await Promise.all([requireWebsiteAccess(websiteId), searchParams]);

  return (
    <ReleasePreview
      locale={requireLocale(rawLocale)}
      websiteId={websiteId}
      releaseId={releaseId}
      searchParams={query}
      mayRollback={access.may('release.rollback')}
      renderPage={renderFrozenPage}
    />
  );
}

export default function ReleasePreviewPage(props: RouteProps) {
  return (
    <Suspense fallback={<ReleasePreviewSkeleton />}>
      <ReleasePreviewContent {...props} />
    </Suspense>
  );
}
