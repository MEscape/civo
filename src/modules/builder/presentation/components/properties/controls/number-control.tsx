import { useState } from 'react';

import { Input } from '@components/ui/input';

import type { ControlProps } from './control-props';

/**
 * A whole number within the platform's bounds. The shown value is the
 * effective one (the stored number or the prop's default). While the field is
 * emptied or out of bounds during typing, the prop keeps its last valid number;
 * leaving the field restores the stored value.
 */
export function NumberControl({ id, field, value, onChange, onCommit }: ControlProps) {
  const [draftText, setDraftText] = useState<string | null>(null);
  const shown = draftText ?? (typeof value === 'number' ? String(value) : '');
  const min = field.bounds?.min;
  const max = field.bounds?.max;

  return (
    <Input
      id={id}
      type="number"
      step={1}
      min={min}
      max={max}
      value={shown}
      onChange={(event) => {
        const parsed = event.target.valueAsNumber;
        const isWithinBounds =
          Number.isSafeInteger(parsed) &&
          (min === undefined || parsed >= min) &&
          (max === undefined || parsed <= max);
        if (isWithinBounds) {
          setDraftText(null);
          onChange(parsed);
          return;
        }
        setDraftText(event.target.value);
      }}
      onBlur={() => {
        setDraftText(null);
        onCommit();
      }}
    />
  );
}
