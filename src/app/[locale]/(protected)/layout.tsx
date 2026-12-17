import { Suspense } from 'react';
import type { ReactNode } from 'react';

import type { Metadata } from 'next';

import { AccountNavigation, isAuthEnabled, requireSignedIn } from '@modules/auth';
import { websiteRoutes } from '@modules/website/client';

import { AppBrand } from '@components/brand/app-brand';
import { AppHeader, PageShell } from '@components/layout/layout-primitives';
import { RefreshOnFocus } from '@components/providers/refresh-on-focus';
import { JavaScriptRequired } from '@components/shared/javascript-required';
import { Skeleton } from '@components/ui/skeleton';

import { requireLocale } from '@i18n';
import type { Locale } from '@i18n';

import { getTranslations } from '@i18n/server';

import { APP_IDENTITY } from '@lib/config';

export const metadata: Metadata = { robots: { index: false, follow: false } };

/**
 * Entering the protected area checks the session and redirects anonymous visitors to sign-in,
 * so this layout cannot prerender an instant shell without blocking on auth.
 */
export const instant = false;

/**
 * Reading the session is runtime data, and a segment's `loading.tsx` wraps
 * its page but not the layout beside it, so the check runs under its own
 * sibling boundary without blocking page skeletons or instant validation of
 * child segments.
 * This is navigation convenience; every query authorizes for itself.
 */
async function SignedInGate() {
  await requireSignedIn();
  return <RefreshOnFocus />;
}

/**
 * The admin area's frame: the brand linking back to the website list and the authenticated
 * account menu. Area-specific navigation lives in each area's own section bar below.
 */
function ProtectedHeader({ locale, byline }: { readonly locale: Locale; readonly byline: string }) {
  return (
    <AppHeader className="justify-between gap-4">
      <AppBrand href={websiteRoutes.list()} byline={byline} />
      {isAuthEnabled && (
        <Suspense fallback={<Skeleton className="size-9 rounded-full" />}>
          <AccountNavigation locale={locale} />
        </Suspense>
      )}
    </AppHeader>
  );
}

export default async function ProtectedLayout({
  children,
  params,
}: {
  readonly children: ReactNode;
  readonly params: Promise<{ locale: string }>;
}) {
  // Segments prerender on their own, so the locale comes from the URL rather than the request.
  const locale = requireLocale((await params).locale);
  const t = await getTranslations({ locale, namespace: 'app' });

  return (
    <PageShell>
      <ProtectedHeader
        locale={locale}
        byline={t('brand.byline', { company: APP_IDENTITY.company })}
      />
      <main className="flex min-h-0 flex-1 flex-col">
        <JavaScriptRequired message={t('javascriptRequired')} />
        <Suspense fallback={null}>
          <SignedInGate />
        </Suspense>
        {children}
      </main>
    </PageShell>
  );
}
