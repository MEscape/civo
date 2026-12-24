import { unique } from '@lib/utils';

import { optionsByKey } from '../properties/options-by-key';
import { storedTexts } from '../properties/stored-values';
import { useBuilderSession } from '../state/builder-session-context';

import type { ControlProps } from '../components/properties/controls/control-props';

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
  const selected = unique(storedTexts(value));
  const max = field.bounds?.max ?? null;
  const options = kind === null ? [] : optionsByKey(datasetOptions, kind);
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
