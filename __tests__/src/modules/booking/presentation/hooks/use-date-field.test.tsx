import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useDateField } from '@modules/booking/presentation/hooks/use-date-field';

type Options = Parameters<typeof useDateField>[0];

const field = (options: Options = {}) =>
  renderHook((props: Options) => useDateField(props), { initialProps: options }).result;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2030, 5, 15, 12));
});
afterEach(() => {
  vi.useRealTimers();
});

describe('useDateField', () => {
  it('keeps what is typed, also while it is not a date yet', () => {
    const onValueChange = vi.fn();
    const result = field({ defaultValue: '2030-01-02', onValueChange });

    expect(result.current.chosenDay).toBe('2030-01-02');
    act(() => {
      result.current.change('2030-02-3');
    });

    expect(result.current.value).toBe('2030-02-3');
    expect(result.current.chosenDay).toBeNull();
    expect(onValueChange).toHaveBeenCalledExactlyOnceWith('2030-02-3');
  });

  it('leaves a controlled value to its owner', () => {
    const onValueChange = vi.fn();
    const result = field({ value: '2030-01-02', onValueChange });

    act(() => {
      result.current.change('2030-01-03');
    });

    expect(result.current.value).toBe('2030-01-02');
    expect(onValueChange).toHaveBeenCalledOnce();
  });

  it.each([
    ['the chosen day', { value: '2031-03-04' }, '2031-03'],
    ['today without one', {}, '2030-06'],
    ['the first day allowed', { min: '2030-09-10' }, '2030-09'],
    ['the last day allowed', { max: '2029-02-01' }, '2029-02'],
  ])('opens at the month of %s', (_name, options, month) => {
    const result = field(options);

    act(() => {
      result.current.toggle();
    });

    expect(result.current.isOpen).toBe(true);
    expect(result.current.month).toBe(month);
  });

  it('offers and accepts only days inside its bounds', () => {
    const result = field({ min: '2030-06-28', max: '2030-06-29' });

    act(() => {
      result.current.toggle();
    });
    expect(result.current.freeDays).toEqual(['2030-06-28', '2030-06-29']);

    for (const refused of ['2030-06-27', '2030-06-30', '2030-06-28x']) {
      act(() => {
        result.current.choose(refused);
      });
    }
    expect(result.current.value).toBe('');
    expect(result.current.isOpen).toBe(true);

    act(() => {
      result.current.choose('2030-06-28');
    });
    expect(result.current.value).toBe('2030-06-28');
    expect(result.current.isOpen).toBe(false);
  });

  it('does nothing while disabled', () => {
    const onValueChange = vi.fn();
    const result = field({ disabled: true, onValueChange });

    act(() => {
      result.current.toggle();
      result.current.change('2030-01-01');
      result.current.choose('2030-01-01');
    });

    expect(result.current.isOpen).toBe(false);
    expect(onValueChange).not.toHaveBeenCalled();
  });
});
