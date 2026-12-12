'use client';

import { TextareaField, TextField } from '@components/shared/field';
import { FormSelectField, type SelectFieldOption } from '@components/shared/select-field';

import { useTranslations } from '@i18n/client';

import { DpoFieldset, TelemetryFieldset } from './legal-dpo-telemetry-fields';

import type { LegalSubFieldProps } from './legal-registry-fields';
import type { LegalProfileFormValues } from '../schemas/save-legal-profile-schema';
import type { UseFormReturn } from 'react-hook-form';

interface LegalPrivacyA11yFieldsProps {
  readonly idPrefix: string;
  readonly form: UseFormReturn<LegalProfileFormValues>;
  readonly analyticsEnabled: boolean;
  readonly accessibilityStatuses: readonly SelectFieldOption[];
  readonly accessibilityMethods: readonly SelectFieldOption[];
  readonly errorText: (code: string | undefined) => string | undefined;
}

function AccessibilityFeedbackFields({ idPrefix, form, errorText }: LegalSubFieldProps) {
  const t = useTranslations('legal');
  const { errors } = form.formState;

  return (
    <div className="space-y-4 border-t border-border pt-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <TextField
          id={`${idPrefix}-a11yFeedbackName`}
          label={t('form.fields.accessibilityFeedbackName')}
          error={errorText(errors.accessibilityFeedbackName?.message)}
          {...form.register('accessibilityFeedbackName')}
        />
        <TextField
          id={`${idPrefix}-a11yFeedbackEmail`}
          type="email"
          label={t('form.fields.accessibilityFeedbackEmail')}
          error={errorText(errors.accessibilityFeedbackEmail?.message)}
          {...form.register('accessibilityFeedbackEmail')}
        />
        <TextField
          id={`${idPrefix}-a11yFeedbackPhone`}
          label={t('form.fields.accessibilityFeedbackPhone')}
          error={errorText(errors.accessibilityFeedbackPhone?.message)}
          {...form.register('accessibilityFeedbackPhone')}
        />
        <TextField
          id={`${idPrefix}-a11yFeedbackUrl`}
          type="url"
          label={t('form.fields.accessibilityFeedbackUrl')}
          error={errorText(errors.accessibilityFeedbackUrl?.message)}
          {...form.register('accessibilityFeedbackUrl')}
        />
      </div>
      <TextField
        id={`${idPrefix}-a11yFeedbackAddress`}
        label={t('form.fields.accessibilityFeedbackAddress')}
        error={errorText(errors.accessibilityFeedbackAddress?.message)}
        {...form.register('accessibilityFeedbackAddress')}
      />
      <TextareaField
        id={`${idPrefix}-nonAccessibleItems`}
        label={t('form.fields.nonAccessibleItems')}
        rows={3}
        error={errorText(errors.nonAccessibleItems?.message)}
        {...form.register('nonAccessibleItems')}
      />
    </div>
  );
}

function AccessibilityFieldset({
  idPrefix,
  form,
  accessibilityStatuses,
  accessibilityMethods,
  errorText,
}: Omit<LegalPrivacyA11yFieldsProps, 'analyticsEnabled'>) {
  const t = useTranslations('legal');
  const { errors } = form.formState;

  return (
    <fieldset className="min-w-0 space-y-6 p-4 sm:p-6">
      <legend className="sr-only">{t('form.sections.accessibility')}</legend>
      <h3
        aria-hidden="true"
        className="text-xs font-semibold uppercase tracking-wide text-copy-muted"
      >
        {t('form.sections.accessibility')}
      </h3>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <FormSelectField
          control={form.control}
          name="accessibilityStatus"
          id={`${idPrefix}-accessibilityStatus`}
          label={t('form.fields.accessibilityStatus')}
          options={accessibilityStatuses}
          errorText={errorText}
        />
        <FormSelectField
          control={form.control}
          name="accessibilityMethod"
          id={`${idPrefix}-accessibilityMethod`}
          label={t('form.fields.accessibilityMethod')}
          options={accessibilityMethods}
          errorText={errorText}
        />
        <TextField
          id={`${idPrefix}-accessibilityStatementDate`}
          label={t('form.fields.accessibilityStatementDate')}
          placeholder="2026-01-15"
          error={errorText(errors.accessibilityStatementDate?.message)}
          {...form.register('accessibilityStatementDate')}
        />
        <TextField
          id={`${idPrefix}-accessibilityReviewDate`}
          label={t('form.fields.accessibilityReviewDate')}
          placeholder="2026-10-01"
          error={errorText(errors.accessibilityReviewDate?.message)}
          {...form.register('accessibilityReviewDate')}
        />
      </div>
      <AccessibilityFeedbackFields idPrefix={idPrefix} form={form} errorText={errorText} />
    </fieldset>
  );
}

export function LegalPrivacyA11yFields({
  idPrefix,
  form,
  analyticsEnabled,
  accessibilityStatuses,
  accessibilityMethods,
  errorText,
}: LegalPrivacyA11yFieldsProps) {
  return (
    <>
      <DpoFieldset idPrefix={idPrefix} form={form} errorText={errorText} />
      <AccessibilityFieldset
        idPrefix={idPrefix}
        form={form}
        accessibilityStatuses={accessibilityStatuses}
        accessibilityMethods={accessibilityMethods}
        errorText={errorText}
      />
      <TelemetryFieldset
        idPrefix={idPrefix}
        form={form}
        analyticsEnabled={analyticsEnabled}
        errorText={errorText}
      />
    </>
  );
}
