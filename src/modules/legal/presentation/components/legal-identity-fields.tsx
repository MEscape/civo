'use client';

import { TextField } from '@components/shared/field';
import { FormSelectField, type SelectFieldOption } from '@components/shared/select-field';

import { useTranslations } from '@i18n/client';

import { RegistryAndEditorialFields, type LegalSubFieldProps } from './legal-registry-fields';

import type { LegalProfileFormValues } from '../schemas/save-legal-profile-schema';
import type { UseFormReturn } from 'react-hook-form';

interface LegalIdentityFieldsProps {
  readonly idPrefix: string;
  readonly form: UseFormReturn<LegalProfileFormValues>;
  readonly countries: readonly SelectFieldOption[];
  readonly bundeslaender: readonly SelectFieldOption[];
  readonly entityKinds: readonly SelectFieldOption[];
  readonly errorText: (code: string | undefined) => string | undefined;
}

function JurisdictionFieldset({
  idPrefix,
  form,
  countries,
  bundeslaender,
  entityKinds,
  errorText,
}: LegalIdentityFieldsProps) {
  const t = useTranslations('legal');

  return (
    <fieldset className="min-w-0 space-y-4 p-4 sm:p-6">
      <legend className="sr-only">{t('form.sections.jurisdiction')}</legend>
      <h3
        aria-hidden="true"
        className="text-xs font-semibold uppercase tracking-wide text-copy-muted"
      >
        {t('form.sections.jurisdiction')}
      </h3>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <FormSelectField
          control={form.control}
          name="country"
          id={`${idPrefix}-country`}
          label={t('form.fields.country')}
          options={countries}
          errorText={errorText}
        />
        <FormSelectField
          control={form.control}
          name="bundesland"
          id={`${idPrefix}-bundesland`}
          label={t('form.fields.bundesland')}
          options={bundeslaender}
          errorText={errorText}
        />
        <FormSelectField
          control={form.control}
          name="entityKind"
          id={`${idPrefix}-entityKind`}
          label={t('form.fields.entityKind')}
          options={entityKinds}
          errorText={errorText}
        />
      </div>
    </fieldset>
  );
}

function PrimaryControllerFields({ idPrefix, form, errorText }: LegalSubFieldProps) {
  const t = useTranslations('legal');
  const { errors } = form.formState;

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <TextField
        id={`${idPrefix}-organizationName`}
        label={t('form.fields.organizationName')}
        error={errorText(errors.organizationName?.message)}
        {...form.register('organizationName')}
      />
      <TextField
        id={`${idPrefix}-legalForm`}
        label={t('form.fields.legalForm')}
        error={errorText(errors.legalForm?.message)}
        {...form.register('legalForm')}
      />
      <TextField
        id={`${idPrefix}-representatives`}
        label={t('form.fields.representatives')}
        error={errorText(errors.representatives?.message)}
        {...form.register('representatives')}
      />
      <TextField
        id={`${idPrefix}-streetAddress`}
        label={t('form.fields.streetAddress')}
        error={errorText(errors.streetAddress?.message)}
        {...form.register('streetAddress')}
      />
      <TextField
        id={`${idPrefix}-postalCode`}
        label={t('form.fields.postalCode')}
        error={errorText(errors.postalCode?.message)}
        {...form.register('postalCode')}
      />
      <TextField
        id={`${idPrefix}-city`}
        label={t('form.fields.city')}
        error={errorText(errors.city?.message)}
        {...form.register('city')}
      />
      <TextField
        id={`${idPrefix}-email`}
        type="email"
        label={t('form.fields.email')}
        error={errorText(errors.email?.message)}
        {...form.register('email')}
      />
      <TextField
        id={`${idPrefix}-phone`}
        label={t('form.fields.phone')}
        error={errorText(errors.phone?.message)}
        {...form.register('phone')}
      />
      <TextField
        id={`${idPrefix}-fax`}
        label={t('form.fields.fax')}
        error={errorText(errors.fax?.message)}
        {...form.register('fax')}
      />
      <TextField
        id={`${idPrefix}-websiteUrl`}
        type="url"
        label={t('form.fields.websiteUrl')}
        error={errorText(errors.websiteUrl?.message)}
        {...form.register('websiteUrl')}
      />
    </div>
  );
}

export function LegalIdentityFields(props: LegalIdentityFieldsProps) {
  const t = useTranslations('legal');

  return (
    <>
      <JurisdictionFieldset {...props} />
      <fieldset className="min-w-0 space-y-6 p-4 sm:p-6">
        <legend className="sr-only">{t('form.sections.controller')}</legend>
        <h3
          aria-hidden="true"
          className="text-xs font-semibold uppercase tracking-wide text-copy-muted"
        >
          {t('form.sections.controller')}
        </h3>
        <PrimaryControllerFields
          idPrefix={props.idPrefix}
          form={props.form}
          errorText={props.errorText}
        />
        <div className="border-t border-border pt-6">
          <RegistryAndEditorialFields
            idPrefix={props.idPrefix}
            form={props.form}
            errorText={props.errorText}
          />
        </div>
      </fieldset>
    </>
  );
}
