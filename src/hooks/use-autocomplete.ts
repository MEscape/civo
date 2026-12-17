'use client';

import { useId, useState } from 'react';
import type { ChangeEvent, KeyboardEvent } from 'react';

import { isBlank } from '@lib/utils';

export interface AutocompleteChoice {
  /** What is written into the field when the choice is picked. */
  readonly value: string;
}

interface AutocompleteOptions<T extends AutocompleteChoice> {
  readonly value: string;
  readonly options: readonly T[];
  readonly isSearching: boolean;
  readonly isDisabled: boolean;
  readonly onValueChange: (value: string) => void;
  readonly onPick: ((choice: T) => void) | undefined;
}

function stepHighlight(current: number, key: 'ArrowDown' | 'ArrowUp', count: number): number {
  if (current === -1) {
    return key === 'ArrowDown' ? 0 : count - 1;
  }
  const step = key === 'ArrowDown' ? 1 : -1;
  return (current + step + count) % count;
}

/**
 * The behaviour of a combobox that only suggests: the list opens while someone types or focuses the
 * field, arrows move through it, Enter picks, Escape closes, and whatever is typed stays as typed.
 */
export function useAutocomplete<T extends AutocompleteChoice>({
  value,
  options,
  isSearching,
  isDisabled,
  onValueChange,
  onPick,
}: AutocompleteOptions<T>) {
  const listId = useId();
  const [isOpen, setIsOpen] = useState(false);
  const [rawHighlighted, setRawHighlighted] = useState(-1);

  const showList = isOpen && !isDisabled && !isBlank(value) && (options.length > 0 || isSearching);
  // Clamp against the current options length so `aria-activedescendant` never points to a missing node.
  const highlighted = rawHighlighted >= 0 && rawHighlighted < options.length ? rawHighlighted : -1;

  const choose = (choice: T) => {
    onValueChange(choice.value);
    onPick?.(choice);
    setIsOpen(false);
    setRawHighlighted(-1);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape' && isOpen) {
      event.preventDefault();
      setIsOpen(false);
      setRawHighlighted(-1);
      return;
    }

    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (options.length > 0) {
        setIsOpen(true);
        setRawHighlighted(stepHighlight(highlighted, event.key, options.length));
      }
      return;
    }

    const selected = event.key === 'Enter' && showList ? options[highlighted] : undefined;
    if (selected !== undefined) {
      event.preventDefault();
      choose(selected);
    }
  };

  return {
    showList,
    highlighted,
    listId,
    optionId: (index: number) => `${listId}-${String(index)}`,
    choose,
    inputHandlers: {
      onChange: (event: ChangeEvent<HTMLInputElement>) => {
        onValueChange(event.target.value);
        setIsOpen(true);
        setRawHighlighted(-1);
      },
      onFocus: () => {
        setIsOpen(true);
      },
      onBlur: () => {
        setIsOpen(false);
        setRawHighlighted(-1);
      },
      onKeyDown,
    },
  };
}
