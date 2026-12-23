import { unique } from '@lib/utils';

import { useBuilderSession } from '../state/builder-session-context';

import type { ControlProps } from '../components/properties/controls/control-props';
import type { DatasetOptionDto } from '../dto/dataset-options-dto';

const NO_OPTIONS: readonly DatasetOptionDto[] = [];

function selectedIds(value: ControlProps['value']): readonly string[] {
  return Array.isArray(value)
    ? unique(value.filter((entry): entry is string => typeof entry === 'string' && entry !== ''))
    : [];
}

type DatasetsControlInput = Omit<ControlProps, 'id' | 'labelId'>;

/**
 * What the datasets control offers and chooses: the options of the
 * component's kind except its primary dataset (unless already selected here,
 * so it remains removable under its real name), any stale stored selections
 * kept checkable so the editor can remove them, and the toggle that keeps an
 * empty selection as an unset prop.
 */
export function useDatasetsControl({
  field,
  value,
  nodeProps,
  onChange,
  onCommit,
}: DatasetsControlInput) {
  const { datasetOptions } = useBuilderSession();
  const kind = field.canonicalKind;
  const selected = selectedIds(value);
  const max = field.bounds?.max ?? null;
  const options =
    kind === null
      ? NO_OPTIONS
      : ((Object.hasOwn(datasetOptions, kind) ? datasetOptions[kind] : undefined) ?? NO_OPTIONS);
  const allOptionIds = new Set(options.map((option) => option.id));
  const choices = options.filter(
    (option) => option.id !== nodeProps['datasetId'] || selected.includes(option.id),
  );
  const staleSelected = selected.filter((id) => !allOptionIds.has(id));

  function toggle(datasetId: string, isChecked: boolean): void {
    let next: readonly string[];
    if (!isChecked) {
      next = selected.filter((existing) => existing !== datasetId);
    } else if (selected.includes(datasetId)) {
      next = selected;
    } else {
      next = [...selected, datasetId];
    }
    onChange(next.length === 0 ? undefined : [...next]);
    onCommit();
  }

  return {
    kind,
    selected,
    staleSelected,
    max,
    isFull: max !== null && selected.length >= max,
    choices,
    toggle,
  };
}
