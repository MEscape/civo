'use client';

import { useId } from 'react';

import { SelectField } from '@components/shared/select-field';

import { useTranslations } from '@i18n/client';

import {
  BUNDESLAND_CODES,
  JURISDICTION_COUNTRIES,
  LEGAL_ENTITY_KINDS,
  type BundeslandCode,
  type JurisdictionCountry,
  type LegalEntityKind,
} from '../../application/contracts/legal-constraints';
import {
  BUNDESLAND_MESSAGE_KEYS,
  COUNTRY_MESSAGE_KEYS,
  ENTITY_KIND_MESSAGE_KEYS,
} from '../messages/message-keys';

export interface NewWebsiteLegalSelection {
  readonly country: JurisdictionCountry;
  readonly bundesland: BundeslandCode;
  readonly entityKind: LegalEntityKind;
}

interface NewWebsiteLegalPanelProps {
  readonly value: NewWebsiteLegalSelection;
  readonly onChange?: ((next: NewWebsiteLegalSelection) => void) | undefined;
  readonly mode?: 'edit' | 'summary' | undefined;
}

function JurisdictionSummaryList({ value }: { readonly value: NewWebsiteLegalSelection }) {
  const t = useTranslations('legal');
  const items = [
    { label: t('form.fields.country'), text: t(COUNTRY_MESSAGE_KEYS[value.country]) },
    {
      label: t('form.fields.bundesland'),
      text: `${t(BUNDESLAND_MESSAGE_KEYS[value.bundesland])} (${value.bundesland})`,
    },
    { label: t('form.fields.entityKind'), text: t(ENTITY_KIND_MESSAGE_KEYS[value.entityKind]) },
  ];

  return (
    <dl className="grid gap-4 sm:grid-cols-3">
      {items.map((item) => (
        <div key={item.label}>
          <dt className="text-xs text-copy-muted">{item.label}</dt>
          <dd className="text-sm font-medium text-copy">{item.text}</dd>
        </div>
      ))}
    </dl>
  );
}

function JurisdictionSelectGrid({
  idPrefix,
  value,
  onChange,
}: {
  readonly idPrefix: string;
  readonly value: NewWebsiteLegalSelection;
  readonly onChange?: ((next: NewWebsiteLegalSelection) => void) | undefined;
}) {
  const t = useTranslations('legal');
  const change =
    <K extends keyof NewWebsiteLegalSelection>(
      key: K,
      allowed: ReadonlyArray<NewWebsiteLegalSelection[K]>,
    ) =>
    (candidate: string) => {
      const matched = allowed.find((item) => item === candidate);
      if (matched !== undefined) {
        onChange?.({ ...value, [key]: matched });
      }
    };
  const fields = [
    {
      key: 'country' as const,
      label: t('form.fields.country'),
      value: value.country,
      options: JURISDICTION_COUNTRIES.map((c) => ({ value: c, label: t(COUNTRY_MESSAGE_KEYS[c]) })),
      onValueChange: change('country', JURISDICTION_COUNTRIES),
    },
    {
      key: 'bundesland' as const,
      label: t('form.fields.bundesland'),
      value: value.bundesland,
      options: BUNDESLAND_CODES.map((c) => ({
        value: c,
        label: `${t(BUNDESLAND_MESSAGE_KEYS[c])} (${c})`,
      })),
      onValueChange: change('bundesland', BUNDESLAND_CODES),
    },
    {
      key: 'entityKind' as const,
      label: t('form.fields.entityKind'),
      value: value.entityKind,
      options: LEGAL_ENTITY_KINDS.map((k) => ({ value: k, label: t(ENTITY_KIND_MESSAGE_KEYS[k]) })),
      onValueChange: change('entityKind', LEGAL_ENTITY_KINDS),
    },
  ];

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
      {fields.map(({ key, label, options, value: fieldValue, onValueChange }) => (
        <SelectField
          key={key}
          id={`${idPrefix}-${key}`}
          label={label}
          options={options}
          value={fieldValue}
          onValueChange={onValueChange}
        />
      ))}
    </div>
  );
}

/** Jurisdiction section rendered inside the new-website wizard (`basics` edit / `review` summary). */
export function NewWebsiteLegalPanel({
  value,
  onChange,
  mode = 'edit',
}: NewWebsiteLegalPanelProps) {
  const t = useTranslations('legal');
  const idPrefix = useId();
  const title = t('form.sections.jurisdiction');

  if (mode === 'summary') {
    return (
      <section
        aria-labelledby={`${idPrefix}-heading`}
        className="space-y-4 border-t border-border pt-6"
      >
        <div className="space-y-1">
          <h3
            id={`${idPrefix}-heading`}
            className="text-xs font-semibold uppercase tracking-wide text-copy-muted"
          >
            {title}
          </h3>
          <p className="text-xs text-copy-muted">{t('createPanel.summaryDescription')}</p>
        </div>
        <JurisdictionSummaryList value={value} />
      </section>
    );
  }

  return (
    <fieldset className="min-w-0 space-y-4 border-t border-border pt-6">
      <legend className="sr-only">{title}</legend>
      <div className="space-y-1">
        <h3
          aria-hidden="true"
          className="text-xs font-semibold uppercase tracking-wide text-copy-muted"
        >
          {title}
        </h3>
        <p className="text-xs text-copy-muted">{t('createPanel.description')}</p>
      </div>
      <JurisdictionSelectGrid idPrefix={idPrefix} value={value} onChange={onChange} />
    </fieldset>
  );
}
