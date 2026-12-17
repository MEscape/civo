import { Suspense } from 'react';

import type { Metadata } from 'next';

import { LocationFormAdministration } from '@modules/booking';

import { BookingFormPageSkeleton } from '@components/skeletons/booking-form-page-skeleton';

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
  return buildPrivateMetadata(t('form.createTitle'));
}

async function CreateLocationContent({ params, searchParams }: RouteProps) {
  const { locale: rawLocale, websiteId } = await params;
  const [, query] = await Promise.all([requireWebsiteAccess(websiteId), searchParams]);

  return (
    <LocationFormAdministration
      locale={requireLocale(rawLocale)}
      websiteId={websiteId}
      searchParams={query}
    />
  );
}

export default function CreateLocationPage(props: RouteProps) {
  return (
    <Suspense fallback={<BookingFormPageSkeleton hasDescription={false} />}>
      <CreateLocationContent {...props} />
    </Suspense>
  );
}
