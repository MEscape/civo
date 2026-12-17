import { Suspense } from 'react';

import type { Metadata } from 'next';

import { BookingWorkspaces, loadBookingWorkspaces } from '@modules/booking';

import { BookingCardsSkeleton } from '@components/skeletons/booking-page-skeleton';

import { requireLocale } from '@i18n';

import { getTranslations } from '@i18n/server';

import { buildPrivateMetadata } from '@lib/seo';

interface RouteProps {
  readonly params: Promise<{ locale: string }>;
}

export async function generateMetadata({ params }: RouteProps): Promise<Metadata> {
  const locale = requireLocale((await params).locale);
  const t = await getTranslations({ locale, namespace: 'booking' });
  return buildPrivateMetadata(t('bookings.title'));
}

async function BookingWorkspacesContent({ params }: RouteProps) {
  const [{ locale }, { websites, isTruncated }] = await Promise.all([
    params,
    loadBookingWorkspaces(),
  ]);

  return (
    <BookingWorkspaces
      locale={requireLocale(locale)}
      websites={websites}
      isTruncated={isTruncated}
    />
  );
}

export default function BookingWorkspacesPage(props: RouteProps) {
  return (
    <Suspense fallback={<BookingCardsSkeleton />}>
      <BookingWorkspacesContent {...props} />
    </Suspense>
  );
}
