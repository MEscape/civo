import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@components/ui/select';

/** Radix items cannot carry an empty value, so "unset" gets a sentinel no real option equals. */
const EMPTY_SENTINEL = '__none__';

export interface SelectOption {
  readonly value: string;
  readonly label: string;
}

interface NullableSelectControlProps {
  readonly id: string;
  readonly value: string | null;
  readonly emptyLabel: string;
  readonly options: readonly SelectOption[];
  /** Shown when `value` is not among `options`, so a stale stored value stays visible and changeable. */
  readonly staleLabel?: string | null;
  readonly onChange: (next: string | undefined) => void;
  readonly onCommit: () => void;
}

/**
 * Shared Radix Select for optional string-valued props with an "unset" choice
 * and optional stale-value preservation.
 */
export function NullableSelectControl({
  id,
  value,
  emptyLabel,
  options,
  staleLabel,
  onChange,
  onCommit,
}: NullableSelectControlProps) {
  return (
    <Select
      value={value ?? EMPTY_SENTINEL}
      onValueChange={(chosen) => {
        onChange(chosen === EMPTY_SENTINEL ? undefined : chosen);
        onCommit();
      }}
    >
      <SelectTrigger id={id}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={EMPTY_SENTINEL}>{emptyLabel}</SelectItem>
        {value !== null && staleLabel !== null && staleLabel !== undefined && (
          <SelectItem value={value}>{staleLabel}</SelectItem>
        )}
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
