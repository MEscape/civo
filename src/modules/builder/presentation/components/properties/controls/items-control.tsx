import { useId } from 'react';

import { Close } from '@components/icons/icons';
import { Button } from '@components/ui/button';
import { Input, Label, Textarea } from '@components/ui/input';

import { useTranslations } from '@i18n/client';

import { isJsonRecord, removeAt, replaceAt } from '@lib/utils';
import type { JsonValue } from '@lib/utils';

import { useComponentText } from '../../../hooks/use-component-text';

import type { ControlProps } from './control-props';
import type { PropItemFieldDescriptor } from '../../../../application/contracts/builder-constraints';

type Entry = Readonly<Record<string, JsonValue>>;

function toEntries(value: JsonValue | undefined): readonly Entry[] {
  return Array.isArray(value) ? value.filter((item): item is Entry => isJsonRecord(item)) : [];
}

interface ItemFieldInputProps {
  readonly itemField: PropItemFieldDescriptor;
  readonly value: JsonValue | undefined;
  readonly onChange: (value: string) => void;
  readonly onCommit: () => void;
}

function ItemFieldInput({ itemField, value, onChange, onCommit }: ItemFieldInputProps) {
  const text = useComponentText();
  const id = useId();
  const shared = {
    id,
    value: typeof value === 'string' ? value : '',
    onBlur: onCommit,
  };

  return (
    <div className="space-y-1">
      <Label htmlFor={id} className="text-xs">
        {text.itemFieldLabel(itemField)}
      </Label>
      {itemField.multiline ? (
        <Textarea
          {...shared}
          onChange={(event) => {
            onChange(event.target.value);
          }}
        />
      ) : (
        <Input
          type="text"
          {...shared}
          onChange={(event) => {
            onChange(event.target.value);
          }}
        />
      )}
    </div>
  );
}

/**
 * Edits a bounded list of small records (FAQ entries, tabs, cards, links).
 * Every entry is a fieldset of the platform's item fields; the remove button
 * sits beside the visible heading rather than inside `<legend>` so the
 * fieldset's accessible name stays clean.
 */
export function ItemsControl({ labelId, field, value, onChange, onCommit }: ControlProps) {
  const t = useTranslations('builder');
  const entries = toEntries(value);
  const min = field.bounds?.min ?? 0;
  const max = field.bounds?.max ?? null;
  const isAtMax = max !== null && entries.length >= max;

  const replace = (next: readonly Entry[]) => {
    onChange([...next]);
  };

  return (
    <div role="group" aria-labelledby={labelId} className="space-y-3">
      {entries.length === 0 && (
        <p className="text-xs text-copy-muted">{t('properties.items.empty')}</p>
      )}
      <ol className="space-y-3">
        {entries.map((entry, index) => {
          const number = index + 1;
          const heading = t('properties.items.entry', { number });
          return (
            // Entries have no identity of their own; their position is what the editor edits.
            // eslint-disable-next-line react/no-array-index-key -- see above
            <li key={index}>
              <fieldset className="space-y-2 rounded-token-sm border border-border p-3">
                <legend className="sr-only">{heading}</legend>
                <div className="flex items-center justify-between gap-2 text-xs font-medium text-copy">
                  <span aria-hidden="true">{heading}</span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    disabled={entries.length <= min}
                    aria-label={t('properties.items.remove', { number })}
                    onClick={() => {
                      replace(removeAt(entries, index));
                      onCommit();
                    }}
                  >
                    <Close aria-hidden="true" />
                  </Button>
                </div>
                {field.itemFields.map((itemField) => (
                  <ItemFieldInput
                    key={itemField.key}
                    itemField={itemField}
                    value={entry[itemField.key]}
                    onChange={(next) => {
                      replace(replaceAt(entries, index, { ...entry, [itemField.key]: next }));
                    }}
                    onCommit={onCommit}
                  />
                ))}
              </fieldset>
            </li>
          );
        })}
      </ol>
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={isAtMax}
        onClick={() => {
          replace([...entries, {}]);
          onCommit();
        }}
      >
        {t('properties.items.add')}
      </Button>
      {isAtMax && <p className="text-xs text-copy-muted">{t('properties.items.limit', { max })}</p>}
    </div>
  );
}
