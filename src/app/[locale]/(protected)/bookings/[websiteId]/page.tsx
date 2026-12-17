import { Suspense } from 'react';

import type { Metadata } from 'next';

import { notFound } from 'next/navigation';

import { BookingOverviewAdministration } from '@modules/booking';
import { bookingRoutes } from '@modules/booking/client';

import { BookingOverviewSkeleton } from '@components/skeletons/booking-screens-skeleton';

import { redirect, requireLocale } from '@i18n';

import { getTranslations } from '@i18n/server';

import { buildPrivateMetadata } from '@lib/seo';

import { requireWebsiteAccess } from '@/app/_lib/website-access';

interface RouteProps {
  readonly params: Promise<{ locale: string; websiteId: string }>;
}

export async function generateMetadata({ params }: RouteProps): Promise<Metadata> {
  const locale = requireLocale((await params).locale);
  const t = await getTranslations({ locale, namespace: 'booking' });
  return buildPrivateMetadata(t('bookings.title'));
}

/** Opens the workspace overview for managers and redirects employee-only actors to `/me`. */
async function BookingsEntry({ params }: RouteProps) {
  const { locale: rawLocale, websiteId } = await params;
  const locale = requireLocale(rawLocale);
  const access = await requireWebsiteAccess(websiteId);

  if (access.may('booking.read')) {
    return <BookingOverviewAdministration locale={locale} websiteId={websiteId} may={access.may} />;
  }
  if (access.may('booking.read.own')) {
    return redirect({ href: bookingRoutes.me(websiteId), locale });
  }
  notFound();
}

export default function WebsiteBookingsPage({ params }: RouteProps) {
  return (
    <Suspense fallback={<BookingOverviewSkeleton />}>
      <BookingsEntry params={params} />
    </Suspense>
  );
}
