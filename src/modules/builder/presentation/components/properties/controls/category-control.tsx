import { useTranslations } from '@i18n/client';

import { categoryChoices } from '../../../properties/category-choices';
import { storedText, storedTexts } from '../../../properties/stored-values';
import { useBuilderSession } from '../../../state/builder-session-context';

import { NullableSelectControl } from './nullable-select-control';

import type { ControlProps } from './control-props';

function boundDatasetIds(nodeProps: ControlProps['nodeProps']): readonly string[] {
  const primary = storedText(nodeProps['datasetId']);
  const further = storedTexts(nodeProps['additionalDatasetIds']);
  return primary === null ? further : [primary, ...further];
}

/**
 * Picks one of the categories the bound datasets contain (or, while nothing
 * is bound, those of the sample data the canvas shows). A stored value the
 * data no longer offers stays selectable so it is visible and can be changed.
 */
export function CategoryControl({ id, field, value, nodeProps, onChange, onCommit }: ControlProps) {
  const t = useTranslations('builder');
  const { categoryOptions } = useBuilderSession();
  const kind = field.canonicalKind;
  const choices =
    kind === null
      ? []
      : categoryChoices(categoryOptions, { kind, datasetIds: boundDatasetIds(nodeProps) });
  const stored = storedText(value);
  const staleLabel =
    stored !== null && !choices.includes(stored)
      ? t('properties.category.storedValue', { value: stored })
      : null;

  return (
    <NullableSelectControl
      id={id}
      value={stored}
      emptyLabel={t('properties.category.placeholder')}
      staleLabel={staleLabel}
      options={choices.map((choice) => ({ value: choice, label: choice }))}
      onChange={onChange}
      onCommit={onCommit}
    />
  );
}
