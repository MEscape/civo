import { I18nProvider } from '@components/providers/i18n-provider';
import { UnsavedChangesProvider } from '@components/providers/unsaved-changes-provider';
import { Alert } from '@components/ui/alert';

import type { Locale } from '@i18n';

import { getTranslations } from '@i18n/server';

import { orNotFound } from '@lib/errors/or-not-found';

import { getLegalQueries } from '../../composition';

import { LegalComplianceCard } from './legal-compliance-card';
import { LegalDocumentPreview } from './legal-document-preview';
import { LegalProfileForm } from './legal-profile-form';

interface LegalAdministrationProps {
  readonly locale: Locale;
  readonly websiteId: string;
  readonly websiteName?: string | undefined;
  readonly canEdit: boolean;
}

export async function LegalAdministration({
  locale,
  websiteId,
  websiteName,
  canEdit,
}: LegalAdministrationProps) {
  const [overview, t] = await Promise.all([
    orNotFound(getLegalQueries().getWebsiteLegalOverview.execute(websiteId, websiteName)),
    getTranslations({ locale, namespace: 'legal' }),
  ]);

  return (
    <I18nProvider locale={locale} namespaces={['legal']}>
      <UnsavedChangesProvider
        title={t('admin.leave.title')}
        description={t('admin.leave.description')}
        confirmLabel={t('admin.leave.confirm')}
        cancelLabel={t('admin.leave.stay')}
      >
        <div className="space-y-6">
          <LegalComplianceCard locale={locale} evaluation={overview.evaluation} />
          {!canEdit && <Alert variant="info">{t('admin.readOnlyNotice')}</Alert>}
          {canEdit && (
            <LegalProfileForm websiteId={overview.websiteId} initialProfile={overview.profile} />
          )}
          <LegalDocumentPreview locale={locale} documentContext={overview.documentContext} />
        </div>
      </UnsavedChangesProvider>
    </I18nProvider>
  );
}
