import { useTranslations } from '@i18n/client';

import { optionsByKey } from '../../../properties/options-by-key';
import { storedText } from '../../../properties/stored-values';
import { useBuilderSession } from '../../../state/builder-session-context';

import { NullableSelectControl } from './nullable-select-control';

import type { ControlProps } from './control-props';

/**
 * Picks a dataset for a data-aware component. The options were loaded on
 * the server for this page's own website, so there is nothing to fetch and
 * no client-supplied website to trust. "No dataset" clears the prop and
 * the component falls back to sample data. A stored id outside the loaded
 * list (deleted or truncated) stays visible so it can be replaced.
 */
export function DatasetControl({ id, field, value, onChange, onCommit }: ControlProps) {
  const t = useTranslations('builder');
  const { datasetOptions } = useBuilderSession();
  const type = field.canonicalKind;

  if (type === null) {
    return (
      <p className="rounded-token-sm border border-dashed border-border p-2 text-xs text-copy-muted">
        {t('properties.dataset.unavailable')}
      </p>
    );
  }

  const options = optionsByKey(datasetOptions, type);
  const stored = storedText(value);
  const staleLabel =
    stored !== null && !options.some((option) => option.id === stored)
      ? t('properties.dataset.staleValue')
      : null;

  return (
    <NullableSelectControl
      id={id}
      value={stored}
      emptyLabel={t('properties.dataset.placeholder')}
      staleLabel={staleLabel}
      options={options.map((option) => ({
        value: option.id,
        label: t('properties.dataset.option', { name: option.name, source: option.sourceName }),
      }))}
      onChange={onChange}
      onCommit={onCommit}
    />
  );
}
