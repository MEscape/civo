import { CheckboxField } from '@components/shared/field';

import { useTranslations } from '@i18n/client';

import { useDatasetsControl } from '../../../hooks/use-datasets-control';

import type { ControlProps } from './control-props';

/**
 * Further datasets of the component's kind, read together with its primary
 * dataset (one per district or waste type, for example). Any stale stored ids
 * stay checkable so the editor can remove them. An empty selection clears the prop.
 */
export function DatasetsControl({ id, labelId, ...control }: ControlProps) {
  const t = useTranslations('builder');
  const { kind, choices, selected, staleSelected, max, isFull, toggle } =
    useDatasetsControl(control);

  if (kind === null) {
    return (
      <p className="rounded-token-sm border border-dashed border-border p-2 text-xs text-copy-muted">
        {t('properties.dataset.unavailable')}
      </p>
    );
  }
  if (choices.length === 0 && staleSelected.length === 0) {
    return <p className="text-xs text-copy-muted">{t('properties.datasets.empty')}</p>;
  }

  return (
    <div role="group" aria-labelledby={labelId} className="space-y-2">
      {staleSelected.map((staleId) => (
        <CheckboxField
          key={staleId}
          id={`${id}-${staleId}`}
          label={t('properties.dataset.staleValue')}
          checked
          onChange={(event) => {
            toggle(staleId, event.target.checked);
          }}
        />
      ))}
      {choices.map((option) => {
        const isChecked = selected.includes(option.id);
        return (
          <CheckboxField
            key={option.id}
            id={`${id}-${option.id}`}
            label={t('properties.dataset.option', { name: option.name, source: option.sourceName })}
            checked={isChecked}
            disabled={!isChecked && isFull}
            onChange={(event) => {
              toggle(option.id, event.target.checked);
            }}
          />
        );
      })}
      {max !== null && (
        <p className="text-xs text-copy-muted">{t('properties.datasets.limit', { max })}</p>
      )}
    </div>
  );
}
