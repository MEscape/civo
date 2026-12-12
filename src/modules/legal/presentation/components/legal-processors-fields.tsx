'use client';

import { useFieldArray } from 'react-hook-form';

import { TextField } from '@components/shared/field';
import { Button } from '@components/ui/button';

import { useTranslations } from '@i18n/client';

import { fieldPath } from '@lib/errors';

import type { LegalSubFieldProps } from './legal-registry-fields';

type ProcessorFieldKey = 'name' | 'country' | 'purpose' | 'legalBasis' | 'safeguards';

const GRID_PROCESSOR_FIELDS: ReadonlyArray<{
  readonly key: Exclude<ProcessorFieldKey, 'safeguards'>;
  readonly idSuffix: string;
  readonly labelKey:
    | 'form.fields.processorName'
    | 'form.fields.processorCountry'
    | 'form.fields.processorPurpose'
    | 'form.fields.processorBasis';
}> = [
  { key: 'name', idSuffix: 'name', labelKey: 'form.fields.processorName' },
  { key: 'country', idSuffix: 'country', labelKey: 'form.fields.processorCountry' },
  { key: 'purpose', idSuffix: 'purpose', labelKey: 'form.fields.processorPurpose' },
  { key: 'legalBasis', idSuffix: 'basis', labelKey: 'form.fields.processorBasis' },
];

function ProcessorRow({
  index,
  idPrefix,
  form,
  errorText,
  onRemove,
}: LegalSubFieldProps & {
  readonly index: number;
  readonly onRemove: () => void;
}) {
  const t = useTranslations('legal');
  const safeguardsPath = fieldPath('customProcessors', index, 'safeguards');
  const safeguardsError = form.getFieldState(safeguardsPath, form.formState).error?.message;

  return (
    <div className="min-w-0 space-y-3 rounded-token border border-border bg-canvas p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-copy-muted">{`#${index + 1}`}</span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label={`${t('form.removeProcessor')} #${String(index + 1)}`}
          onClick={onRemove}
        >
          {t('form.removeProcessor')}
        </Button>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {GRID_PROCESSOR_FIELDS.map((field) => {
          const path = fieldPath('customProcessors', index, field.key);
          const errorMessage = form.getFieldState(path, form.formState).error?.message;
          return (
            <TextField
              key={field.key}
              id={`${idPrefix}-proc-${index}-${field.idSuffix}`}
              label={t(field.labelKey)}
              error={errorText(errorMessage)}
              {...form.register(path)}
            />
          );
        })}
      </div>
      <TextField
        id={`${idPrefix}-proc-${index}-safeguards`}
        label={t('form.fields.processorSafeguards')}
        error={errorText(safeguardsError)}
        {...form.register(safeguardsPath)}
      />
    </div>
  );
}

/** Dynamic CRUD fieldset for per-website third-party subprocessors (Art. 13(1)(e), Art. 28 GDPR). */
export function LegalProcessorsFieldset({ idPrefix, form, errorText }: LegalSubFieldProps) {
  const t = useTranslations('legal');
  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: 'customProcessors',
  });

  return (
    <fieldset className="min-w-0 p-4 sm:p-6">
      <legend className="sr-only">{t('form.sections.processors')}</legend>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h3
          aria-hidden="true"
          className="text-xs font-semibold uppercase tracking-wide text-copy-muted"
        >
          {t('form.sections.processors')}
        </h3>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            append({
              id: crypto.randomUUID(),
              name: '',
              purpose: '',
              country: t('form.defaults.processorCountry'),
              legalBasis: t('form.defaults.processorBasis'),
              safeguards: '',
            });
          }}
        >
          {t('form.addProcessor')}
        </Button>
      </div>

      {fields.length === 0 ? (
        <p className="text-sm text-copy-muted">{t('form.processorsEmpty')}</p>
      ) : (
        <div className="space-y-4">
          {fields.map((field, index) => (
            <ProcessorRow
              key={field.id}
              index={index}
              idPrefix={idPrefix}
              form={form}
              errorText={errorText}
              onRemove={() => {
                remove(index);
              }}
            />
          ))}
        </div>
      )}
    </fieldset>
  );
}
