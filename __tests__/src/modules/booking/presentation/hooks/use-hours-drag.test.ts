import type { KeyboardEvent, PointerEvent } from 'react';

import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { DayDto } from '@modules/booking/presentation/dto/location-dto';
import { useHoursDrag } from '@modules/booking/presentation/hooks/use-hours-drag';

const DAY = {
  weekday: 'MONDAY',
  intervals: [
    { start: '08:00', end: '12:00' },
    { start: '14:00', end: '18:00' },
  ],
  breaks: [{ start: '10:00', end: '10:15' }],
} as unknown as DayDto;
/** 06:00 to 20:00 on a bar of 840 px: a pixel is a minute. */
const RANGE = { from: 360, to: 1200, step: 120 };
const WIDTH = 840;

type Options = Parameters<typeof useHoursDrag>[0];

function bar(options: Partial<Options> = {}) {
  const onChange = vi.fn<(day: DayDto) => void>();
  const { result } = renderHook(() =>
    useHoursDrag({ day: DAY, onChange, disabled: false, range: RANGE, ...options }),
  );
  return { result, onChange, last: () => onChange.mock.lastCall?.[0] };
}

const target = {
  focus: vi.fn(),
  setPointerCapture: vi.fn(),
  releasePointerCapture: vi.fn(),
  parentElement: { getBoundingClientRect: () => ({ width: WIDTH, left: 0 }) },
  getBoundingClientRect: () => ({ width: WIDTH, left: 0 }),
};
const pointer = (clientX: number, extra: object = {}) =>
  ({
    button: 0,
    pointerId: 1,
    clientX,
    currentTarget: target,
    target,
    preventDefault: vi.fn(),
    ...extra,
  }) as unknown as PointerEvent<HTMLElement>;
const press = (key: string, shiftKey = false) =>
  ({ key, shiftKey, preventDefault: vi.fn() }) as unknown as KeyboardEvent<HTMLElement>;

describe('dragging a range', () => {
  it('moves in steps of a quarter hour, reporting each step once', () => {
    const { result, onChange, last } = bar();
    const handle = result.current.bind('intervals', 0, 'end');

    handle.onPointerDown(pointer(0));
    handle.onPointerMove(pointer(5));
    expect(onChange).not.toHaveBeenCalled();
    handle.onPointerMove(pointer(31));
    handle.onPointerMove(pointer(33));

    expect(onChange).toHaveBeenCalledOnce();
    expect(last()?.intervals[0]).toEqual({ start: '08:00', end: '12:30' });
  });

  it('carries the breaks of the range it moves, and stops at the next range', () => {
    const { result, last } = bar();
    const body = result.current.bind('intervals', 0, 'move');

    body.onPointerDown(pointer(0));
    body.onPointerMove(pointer(600));

    expect(last()?.intervals[0]).toEqual({ start: '10:00', end: '14:00' });
    expect(last()?.breaks[0]).toEqual({ start: '12:00', end: '12:15' });
  });

  it('never leaves what the bar shows', () => {
    const { result, last } = bar();

    const start = result.current.bind('intervals', 0, 'start');
    start.onPointerDown(pointer(500));
    start.onPointerMove(pointer(0));
    expect(last()?.intervals[0]?.start).toBe('06:00');
    start.onPointerUp(pointer(0));

    const end = result.current.bind('intervals', 1, 'end');
    end.onPointerDown(pointer(0));
    end.onPointerMove(pointer(800));
    expect(last()?.intervals[1]?.end).toBe('20:00');
  });

  it('keeps a break inside its opening range', () => {
    const { result, last } = bar();
    const body = result.current.bind('breaks', 0, 'move');

    body.onPointerDown(pointer(0));
    body.onPointerMove(pointer(400));

    expect(last()?.breaks[0]).toEqual({ start: '11:45', end: '12:00' });
  });

  it('puts the day back when the gesture is cancelled, and keeps it when it ends', () => {
    const { result, onChange, last } = bar();
    const handle = result.current.bind('intervals', 0, 'end');

    handle.onPointerDown(pointer(0));
    handle.onPointerMove(pointer(30));
    handle.onPointerCancel(pointer(30));
    expect(last()).toBe(DAY);

    onChange.mockClear();
    handle.onPointerUp(pointer(30));
    handle.onPointerMove(pointer(90));
    expect(onChange).not.toHaveBeenCalled();
  });

  it.each([
    ['a second finger', {}, pointer(90, { pointerId: 2 })],
    ['a bar without width', { target: { parentElement: null } }, pointer(90)],
    ['the right button', { button: 2 }, pointer(90)],
  ])('ignores %s', (_name, down, move) => {
    const { result, onChange } = bar();
    const handle = result.current.bind('intervals', 0, 'end');
    const { target: other, ...rest } = down as { target?: object };

    handle.onPointerDown(pointer(0, other ? { ...rest, currentTarget: other } : rest));
    handle.onPointerMove(move);

    expect(onChange).not.toHaveBeenCalled();
  });
});

describe('the keys on a handle', () => {
  it('move it a quarter hour, or an hour with Shift', () => {
    const { result, last } = bar();
    const handle = result.current.bind('intervals', 0, 'end');

    handle.onKeyDown(press('ArrowRight'));
    expect(last()?.intervals[0]?.end).toBe('12:15');
    handle.onKeyDown(press('ArrowDown', true));
    expect(last()?.intervals[0]?.end).toBe('11:00');
  });

  it('leave every other key alone', () => {
    const { result, onChange } = bar();
    const event = press('Tab');

    result.current.bind('intervals', 0, 'end').onKeyDown(event);

    expect(onChange).not.toHaveBeenCalled();
    expect(event.preventDefault).not.toHaveBeenCalled();
  });
});

describe('a press on the empty bar', () => {
  it('opens a range there that the same gesture stretches', () => {
    const { result, last } = bar({ day: { ...DAY, intervals: [], breaks: [] } });

    result.current.track.onPointerDown(pointer(241));
    expect(last()?.intervals).toEqual([{ start: '10:00', end: '11:00' }]);
    result.current.track.onPointerMove(pointer(301));
    expect(last()?.intervals).toEqual([{ start: '10:00', end: '12:00' }]);
    result.current.track.onPointerUp(pointer(301));
  });

  it.each([
    ['inside a range', {}, pointer(200)],
    ['on a child of the bar', {}, pointer(20, { target: {} })],
    ['outside the hours of the place', { limits: [{ start: 480, end: 720 }] }, pointer(20)],
    ['while disabled', { disabled: true }, pointer(20)],
    ['on a bar that only shows', { onChange: undefined }, pointer(20)],
  ])('does nothing %s', (_name, options, event) => {
    const { result, onChange } = bar(options);

    result.current.track.onPointerDown(event);
    result.current.track.onPointerCancel(event);

    expect(onChange).not.toHaveBeenCalled();
  });
});

it('changes nothing while disabled', () => {
  const { result, onChange } = bar({ disabled: true });
  const handle = result.current.bind('intervals', 0, 'end');

  handle.onPointerDown(pointer(0));
  handle.onPointerMove(pointer(60));
  handle.onKeyDown(press('ArrowRight'));

  expect(onChange).not.toHaveBeenCalled();
});
