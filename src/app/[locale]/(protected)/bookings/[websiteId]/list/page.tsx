import { Suspense } from 'react';

import type { Metadata } from 'next';

import { BookingsAdministration } from '@modules/booking';

import { BookingPageSkeleton } from '@components/skeletons/booking-page-skeleton';

import { requireLocale } from '@i18n';

import { getTranslations } from '@i18n/server';

import { buildPrivateMetadata } from '@lib/seo';

import { requireWebsiteAccess } from '@/app/_lib/website-access';

interface RouteProps {
  readonly params: Promise<{ locale: string; websiteId: string }>;
  readonly searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export async function generateMetadata({ params }: RouteProps): Promise<Metadata> {
  const locale = requireLocale((await params).locale);
  const t = await getTranslations({ locale, namespace: 'booking' });
  return buildPrivateMetadata(t('bookings.title'));
}

async function BookingsListContent({ params, searchParams }: RouteProps) {
  const { locale: rawLocale, websiteId } = await params;
  const [access, query] = await Promise.all([requireWebsiteAccess(websiteId), searchParams]);

  return (
    <BookingsAdministration
      locale={requireLocale(rawLocale)}
      websiteId={websiteId}
      searchParams={query}
      may={access.may}
    />
  );
}

export default function BookingsListPage(props: RouteProps) {
  return (
    <Suspense fallback={<BookingPageSkeleton />}>
      <BookingsListContent {...props} />
    </Suspense>
  );
}
