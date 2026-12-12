import { I18nProvider } from '@components/providers/i18n-provider';
import { UnsavedChangesProvider } from '@components/providers/unsaved-changes-provider';

import type { Locale } from '@i18n';

import { getTranslations } from '@i18n/server';

import { CreateWebsiteForm } from './create-website-form';

import type { NewWebsiteStep } from '../forms/new-website-steps';

interface CreateWebsiteWizardProps {
  readonly locale: Locale;
  readonly step: NewWebsiteStep;
}

/** The "new website" wizard with its i18n and unsaved-work boundaries. The route supplies the page frame. */
export async function CreateWebsiteWizard({ locale, step }: CreateWebsiteWizardProps) {
  const t = await getTranslations({ locale, namespace: 'website' });

  return (
    <I18nProvider locale={locale} namespaces={['website', 'legal']}>
      <UnsavedChangesProvider
        title={t('pages.create.leave.title')}
        description={t('pages.create.leave.description')}
        confirmLabel={t('pages.create.leave.confirm')}
        cancelLabel={t('pages.create.leave.stay')}
      >
        <CreateWebsiteForm step={step} />
      </UnsavedChangesProvider>
    </I18nProvider>
  );
}
