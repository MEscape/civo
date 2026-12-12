'use client';

import { useId } from 'react';

import { DataPanel, DataPanelSaveFooter } from '@components/shared/data-panel';

import { useTranslations } from '@i18n/client';

import { useLegalProfileForm } from '../hooks/use-legal-profile-form';

import { LegalIdentityFields } from './legal-identity-fields';
import { LegalPrivacyA11yFields } from './legal-privacy-a11y-fields';
import { LegalProcessorsFieldset } from './legal-processors-fields';

import type { LegalProfileView } from '../../application/contracts/legal-views';

interface LegalProfileFormProps {
  readonly websiteId: string;
  readonly initialProfile: LegalProfileView;
}

export function LegalProfileForm({ websiteId, initialProfile }: LegalProfileFormProps) {
  const t = useTranslations('legal');
  const idPrefix = useId();
  const state = useLegalProfileForm(websiteId, initialProfile);

  return (
    <DataPanel title={t('form.title')} description={t('form.description')}>
      <form onSubmit={state.onSubmit} noValidate aria-busy={state.isPending}>
        <div className="divide-y divide-border">
          <LegalIdentityFields
            idPrefix={idPrefix}
            form={state.form}
            countries={state.options.countries}
            bundeslaender={state.options.bundeslaender}
            entityKinds={state.options.entityKinds}
            errorText={state.errorText}
          />
          <LegalPrivacyA11yFields
            idPrefix={idPrefix}
            form={state.form}
            analyticsEnabled={state.analyticsEnabled}
            accessibilityStatuses={state.options.accessibilityStatuses}
            accessibilityMethods={state.options.accessibilityMethods}
            errorText={state.errorText}
          />
          <LegalProcessorsFieldset
            idPrefix={idPrefix}
            form={state.form}
            errorText={state.errorText}
          />
        </div>
        <DataPanelSaveFooter
          id={idPrefix}
          isPending={state.isPending}
          isDirty={state.isDirty}
          showSaved={state.showSaved}
          savedLabel={t('form.saved')}
          unsavedLabel={t('form.unsaved')}
          submitLabel={state.isPending ? t('form.saving') : t('form.save')}
          error={state.formError}
        />
      </form>
    </DataPanel>
  );
}
