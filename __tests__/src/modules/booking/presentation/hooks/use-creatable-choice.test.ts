import type { KeyboardEvent } from 'react';

import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { useCreatableChoice } from '@modules/booking/presentation/hooks/use-creatable-choice';
import type { CreatableChoiceOptions } from '@modules/booking/presentation/hooks/use-creatable-choice';

function field(options: Partial<CreatableChoiceOptions> = {}) {
  const onCommit = vi.fn();
  const { result } = renderHook(() =>
    useCreatableChoice({
      draft: '',
      suggestions: ['Passport', 'Parking', 'Waste'],
      taken: [],
      normalize: (raw) => (raw.trim() === '' ? null : raw.trim()),
      isDisabled: false,
      onCommit,
      commitsOnEnter: false,
      ...options,
    }),
  );
  /** Presses a key; answers whether the field kept it from the form. */
  const press = (key: string): boolean => {
    const preventDefault = vi.fn();
    act(() => {
      result.current.onKeyDown({
        key,
        preventDefault,
      } as unknown as KeyboardEvent<HTMLInputElement>);
    });
    return preventDefault.mock.calls.length > 0;
  };
  return { result, press, onCommit };
}

const valuesOf = ({ result }: ReturnType<typeof field>) =>
  result.current.items.map(({ kind, value }) => `${kind}:${value}`);

describe('useCreatableChoice', () => {
  it('offers what matches and is not taken, and the typed text last as a new value', () => {
    expect(valuesOf(field())).toEqual(['existing:Passport', 'existing:Parking', 'existing:Waste']);
    expect(valuesOf(field({ draft: ' PA', taken: ['parking'] }))).toEqual([
      'existing:Passport',
      'create:PA',
    ]);
  });

  it.each([
    ['a suggestion', { draft: 'waste' }, ['existing:Waste']],
    ['a value the field holds', { draft: 'waste', taken: ['Waste'] }, []],
    ['a refused text', { draft: 'waste!', normalize: () => null }, []],
  ])('does not offer %s as new', (_name, options, expected) => {
    expect(valuesOf(field(options))).toEqual(expected);
  });

  it('moves through the list with the arrows, around its ends, and picks with Enter', () => {
    const { result, press, onCommit } = field();

    expect(press('ArrowDown')).toBe(true);
    expect(result.current.isShown).toBe(true);
    expect(result.current.highlighted).toBe(0);
    press('ArrowUp');
    expect(result.current.highlighted).toBe(2);
    press('ArrowDown');
    press('ArrowDown');

    expect(press('Enter')).toBe(true);
    expect(onCommit).toHaveBeenCalledExactlyOnceWith('Parking');
    expect(result.current.isShown).toBe(false);
  });

  it('leaves Enter to the form when nothing is highlighted, unless the field collects values', () => {
    const single = field({ draft: 'New' });
    expect(single.press('Enter')).toBe(false);
    expect(single.press(',')).toBe(false);
    expect(single.onCommit).not.toHaveBeenCalled();

    const list = field({ draft: 'New', commitsOnEnter: true });
    expect(list.press('Enter')).toBe(true);
    expect(list.press(',')).toBe(true);
    expect(list.onCommit.mock.calls).toEqual([['New'], ['New']]);
  });

  it('adds nothing when there is nothing to add', () => {
    const { press, onCommit } = field({ commitsOnEnter: true, suggestions: [] });

    press('ArrowDown');
    press('Enter');

    expect(onCommit).not.toHaveBeenCalled();
  });

  it('keeps Escape for itself only while the list is open', () => {
    const { result, press } = field();

    expect(press('Escape')).toBe(false);
    act(() => {
      result.current.open();
    });
    expect(press('Escape')).toBe(true);
    expect(result.current.isShown).toBe(false);
  });

  it('removes the last value with Backspace in an empty field only', () => {
    const onBackspaceEmpty = vi.fn();

    field({ draft: 'x', onBackspaceEmpty }).press('Backspace');
    expect(onBackspaceEmpty).not.toHaveBeenCalled();
    field({ onBackspaceEmpty }).press('Backspace');
    expect(onBackspaceEmpty).toHaveBeenCalledOnce();
  });

  it('forgets the highlighted row when the text changes or the list closes', () => {
    const { result, press } = field();

    press('ArrowDown');
    act(() => {
      result.current.typed();
    });
    expect([result.current.isShown, result.current.highlighted]).toEqual([true, -1]);
    press('ArrowDown');
    act(() => {
      result.current.close();
    });
    expect([result.current.isShown, result.current.highlighted]).toEqual([false, -1]);
  });

  it('never shows the list of a disabled field', () => {
    const { result, press } = field({ isDisabled: true });

    press('ArrowDown');

    expect(result.current.isShown).toBe(false);
  });
});
