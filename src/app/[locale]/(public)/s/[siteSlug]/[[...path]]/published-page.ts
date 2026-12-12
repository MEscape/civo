import { cache } from 'react';

import { notFound } from 'next/navigation';
import { connection } from 'next/server';

import { BOOKING_MANAGE_PARAM, BOOKING_SECTION_ANCHOR } from '@modules/booking/client';
import { findBookingPagePath, restoreStoredPageConfig } from '@modules/builder';
import {
  composePublishedLegalDocument,
  resolvePublicLegalDocumentKind,
  restoreStoredLegalSnapshot,
  type LegalDocumentKind,
  type SnapshotLegal,
} from '@modules/legal';
import { getReleaseQueries } from '@modules/release';
import { releaseRoutes } from '@modules/release/client';
import { getWebsiteQueries } from '@modules/website';

import { redirect } from '@i18n';
import type { Locale } from '@i18n';

import { orFail } from '@/app/_lib/or-fail';

export const toPublishedPath = (segments: readonly string[] | undefined): string =>
  (segments ?? []).join('/');

/**
 * One published page or statutory legal disclosure: slug → website → LIVE release.
 * Statutory legal subpaths resolve from the release's frozen `SnapshotLegal` before custom
 * builder pages so draft/manual pages never shadow frozen statutory disclosures.
 */
export const loadPublishedPage = cache(async (siteSlug: string, path: string) => {
  await connection();
  const website = await orFail(getWebsiteQueries().getPublicWebsiteBySlug.execute(siteSlug));
  const snapshot = await orFail(getReleaseQueries().getPublishedSnapshot.execute(website.id));
  const legal = await orFail(restoreStoredLegalSnapshot(snapshot.legal));

  const documentKind = resolvePublicLegalDocumentKind(path);
  if (documentKind !== null) {
    return { kind: 'legal' as const, snapshot, documentKind, legal };
  }

  const page = snapshot.pages.find((candidate) => candidate.path === path);
  if (page === undefined) {
    notFound();
  }

  // The builder is the only module that knows what a valid tree is. A snapshot it
  // cannot read is a fault of ours (corrupted storage), never of the visitor.
  const config = await orFail(restoreStoredPageConfig(page.config));
  return { kind: 'page' as const, snapshot, page, config, legal };
});

/** Request-memoized composition so `generateMetadata` and the page body share one document build. */
export const loadPublishedLegalDocument = cache(
  (legal: SnapshotLegal, documentKind: LegalDocumentKind, locale: Locale) =>
    composePublishedLegalDocument(legal, documentKind, locale),
);

/**
 * A link from a booking e-mail names the website, not a page: the editor put
 * the booking wherever they liked. This page, or the one that holds the
 * booking, answers it; the booking then opens on its own (`manage`).
 */
export function redirectToBooking(
  snapshot: Awaited<ReturnType<typeof loadPublishedPage>>['snapshot'],
  locale: Locale,
  {
    siteSlug,
    currentPath,
    reference,
  }: { siteSlug: string; currentPath: string; reference: string },
): void {
  const target = findBookingPagePath(snapshot.pages, currentPath);
  if (target !== null && target !== currentPath) {
    const href = `${releaseRoutes.publicSite(siteSlug, target)}?${BOOKING_MANAGE_PARAM}=${encodeURIComponent(reference)}#${BOOKING_SECTION_ANCHOR}`;
    redirect({ href, locale });
  }
}
