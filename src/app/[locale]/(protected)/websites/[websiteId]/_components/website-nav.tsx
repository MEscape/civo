import { getAuthQueries } from '@modules/auth';
import { loadWebsite, WebsiteSwitcher } from '@modules/website';

import { AppNav } from '@components/layout/app-nav';
import { I18nProvider } from '@components/providers/i18n-provider';

import { requireLocale } from '@i18n';

import { getTranslations } from '@i18n/server';

import { orFail } from '@/app/_lib/or-fail';
import { requireWebsiteAccess } from '@/app/_lib/website-access';

/**
 * Displays the active website switcher and section tabs. Sections are shown only
 * when the actor holds permission to use them, and tenant scope is enforced before
 * rendering navigation.
 */
export async function WebsiteNav({
  params,
}: {
  readonly params: Promise<{ locale: string; websiteId: string }>;
}) {
  const { locale: rawLocale, websiteId } = await params;
  const locale = requireLocale(rawLocale);
  const [t, access, website, switchable] = await Promise.all([
    getTranslations({ locale, namespace: 'website' }),
    requireWebsiteAccess(websiteId),
    orFail(loadWebsite(websiteId)),
    orFail(getAuthQueries().listAccessibleWebsites.execute('website.read')),
  ]);

  return (
    <>
      <I18nProvider locale={locale} namespaces={['website']}>
        <WebsiteSwitcher
          current={{ id: website.id, name: website.name }}
          websites={switchable.websites}
          keepSection={access.may('website.list.all')}
          offerList
          isTruncated={switchable.isTruncated}
        />
      </I18nProvider>
      <AppNav
        variant="section"
        label={t('nav.label')}
        compactLabel={t('nav.sections')}
        moreLabel={t('nav.more')}
        links={access.sections(websiteId).map(({ key, href, label, isAdministration }) => ({
          href,
          label: t(label),
          isExact: key === 'overview',
          ...(isAdministration ? { group: t('nav.administration') } : {}),
        }))}
      />
    </>
  );
}
