'use client';

import { TextField } from '@components/shared/field';

import { useTranslations } from '@i18n/client';

import type { LegalProfileFormValues } from '../schemas/save-legal-profile-schema';
import type { UseFormReturn } from 'react-hook-form';

export interface LegalSubFieldProps {
  readonly idPrefix: string;
  readonly form: UseFormReturn<LegalProfileFormValues>;
  readonly errorText: (code: string | undefined) => string | undefined;
}

export function RegistryAndEditorialFields({ idPrefix, form, errorText }: LegalSubFieldProps) {
  const t = useTranslations('legal');
  const { errors } = form.formState;

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <TextField
        id={`${idPrefix}-vatId`}
        label={t('form.fields.vatId')}
        error={errorText(errors.vatId?.message)}
        {...form.register('vatId')}
      />
      <TextField
        id={`${idPrefix}-registerCourt`}
        label={t('form.fields.registerCourt')}
        error={errorText(errors.registerCourt?.message)}
        {...form.register('registerCourt')}
      />
      <TextField
        id={`${idPrefix}-registerNumber`}
        label={t('form.fields.registerNumber')}
        error={errorText(errors.registerNumber?.message)}
        {...form.register('registerNumber')}
      />
      <TextField
        id={`${idPrefix}-supervisoryOverride`}
        label={t('form.fields.supervisoryAuthorityOverride')}
        error={errorText(errors.supervisoryAuthorityOverride?.message)}
        {...form.register('supervisoryAuthorityOverride')}
      />
      <TextField
        id={`${idPrefix}-contentResponsibleName`}
        label={t('form.fields.contentResponsibleName')}
        error={errorText(errors.contentResponsibleName?.message)}
        {...form.register('contentResponsibleName')}
      />
      <TextField
        id={`${idPrefix}-contentResponsibleAddress`}
        label={t('form.fields.contentResponsibleAddress')}
        error={errorText(errors.contentResponsibleAddress?.message)}
        {...form.register('contentResponsibleAddress')}
      />
    </div>
  );
}
