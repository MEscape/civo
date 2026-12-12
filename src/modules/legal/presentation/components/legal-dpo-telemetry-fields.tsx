'use client';

import { CheckboxField, TextField } from '@components/shared/field';

import { useTranslations } from '@i18n/client';

import type { LegalSubFieldProps } from './legal-registry-fields';

export function DpoFieldset({ idPrefix, form, errorText }: LegalSubFieldProps) {
  const t = useTranslations('legal');
  const { errors } = form.formState;

  return (
    <fieldset className="min-w-0 space-y-4 p-4 sm:p-6">
      <legend className="sr-only">{t('form.sections.privacy')}</legend>
      <h3
        aria-hidden="true"
        className="text-xs font-semibold uppercase tracking-wide text-copy-muted"
      >
        {t('form.sections.privacy')}
      </h3>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <TextField
          id={`${idPrefix}-dpoName`}
          label={t('form.fields.dpoName')}
          error={errorText(errors.dpoName?.message)}
          {...form.register('dpoName')}
        />
        <TextField
          id={`${idPrefix}-dpoEmail`}
          type="email"
          label={t('form.fields.dpoEmail')}
          error={errorText(errors.dpoEmail?.message)}
          {...form.register('dpoEmail')}
        />
        <TextField
          id={`${idPrefix}-dpoPhone`}
          label={t('form.fields.dpoPhone')}
          error={errorText(errors.dpoPhone?.message)}
          {...form.register('dpoPhone')}
        />
        <TextField
          id={`${idPrefix}-dpoAddress`}
          label={t('form.fields.dpoAddress')}
          error={errorText(errors.dpoAddress?.message)}
          {...form.register('dpoAddress')}
        />
      </div>
    </fieldset>
  );
}

export function TelemetryFieldset({
  idPrefix,
  form,
  analyticsEnabled,
  errorText,
}: LegalSubFieldProps & { readonly analyticsEnabled: boolean }) {
  const t = useTranslations('legal');
  const { errors } = form.formState;

  return (
    <fieldset className="min-w-0 space-y-4 p-4 sm:p-6">
      <legend className="sr-only">{t('form.sections.telemetry')}</legend>
      <h3
        aria-hidden="true"
        className="text-xs font-semibold uppercase tracking-wide text-copy-muted"
      >
        {t('form.sections.telemetry')}
      </h3>
      <div className="space-y-3">
        <CheckboxField
          id={`${idPrefix}-externalMaps`}
          label={t('form.fields.externalMapsEnabled')}
          {...form.register('externalMapsEnabled')}
        />
        <CheckboxField
          id={`${idPrefix}-analytics`}
          label={t('form.fields.analyticsEnabled')}
          {...form.register('analyticsEnabled')}
        />
        {analyticsEnabled && (
          <div className="pl-6">
            <TextField
              id={`${idPrefix}-analyticsProvider`}
              label={t('form.fields.analyticsProvider')}
              error={errorText(errors.analyticsProvider?.message)}
              {...form.register('analyticsProvider')}
            />
          </div>
        )}
        <CheckboxField
          id={`${idPrefix}-sessionReplay`}
          label={t('form.fields.sessionReplayEnabled')}
          {...form.register('sessionReplayEnabled')}
        />
        <CheckboxField
          id={`${idPrefix}-marketingPixels`}
          label={t('form.fields.marketingPixelsEnabled')}
          {...form.register('marketingPixelsEnabled')}
        />
      </div>
    </fieldset>
  );
}
