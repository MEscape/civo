import { Suspense } from 'react';

import type { Metadata } from 'next';

import { ServiceFormAdministration } from '@modules/booking';

import { BookingFormPageSkeleton } from '@components/skeletons/booking-form-page-skeleton';

import { requireLocale } from '@i18n';

import { getTranslations } from '@i18n/server';

import { buildPrivateMetadata } from '@lib/seo';

import { requireWebsiteAccess } from '@/app/_lib/website-access';

interface RouteProps {
  readonly params: Promise<{ locale: string; websiteId: string; locationId: string }>;
  readonly searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export async function generateMetadata({ params }: RouteProps): Promise<Metadata> {
  const locale = requireLocale((await params).locale);
  const t = await getTranslations({ locale, namespace: 'booking' });
  return buildPrivateMetadata(t('services.form.createTitle'));
}

async function CreateServiceContent({ params, searchParams }: RouteProps) {
  const { locale: rawLocale, websiteId, locationId } = await params;
  const [, query] = await Promise.all([requireWebsiteAccess(websiteId), searchParams]);

  return (
    <ServiceFormAdministration
      locale={requireLocale(rawLocale)}
      websiteId={websiteId}
      locationId={locationId}
      searchParams={query}
    />
  );
}

export default function CreateServicePage(props: RouteProps) {
  return (
    <Suspense fallback={<BookingFormPageSkeleton hasDescription={false} />}>
      <CreateServiceContent {...props} />
    </Suspense>
  );
}
