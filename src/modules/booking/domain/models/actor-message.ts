import { isDefined, unique } from '@lib/utils';

import type { Booking } from './booking';
import type { ManagerChangePart } from './employee-calendar';
import type {
  ActorMessageId,
  BookableResourceId,
  BookableServiceId,
  BookingId,
  BookingLocationId,
} from './ids';
import type { Instant } from '../time/instant';

export const MESSAGE_KINDS = ['assigned', 'unassigned', 'cancelled', 'rescheduled'] as const;
export type MessageKind = (typeof MESSAGE_KINDS)[number];

export const CALENDAR_CHANGED = 'calendar_changed';

export interface AssignmentNotice {
  readonly resourceId: BookableResourceId;
  readonly type: MessageKind;
}

export interface CalendarNotice {
  readonly resourceId: BookableResourceId;
  readonly locationId: BookingLocationId;
  readonly parts: readonly ManagerChangePart[];
}

interface MessageBase {
  readonly id: ActorMessageId;
  readonly locationId: BookingLocationId;
  readonly createdAt: Instant;
  readonly readAt: Instant | null;
}

export interface BookingMessage extends MessageBase {
  readonly type: MessageKind;
  readonly bookingId: BookingId;
  readonly serviceId: BookableServiceId;
  readonly start: Instant;
  readonly end: Instant;
}

export interface CalendarMessage extends MessageBase {
  readonly type: typeof CALENDAR_CHANGED;
  readonly parts: readonly ManagerChangePart[];
}

export type ActorMessage = BookingMessage | CalendarMessage;

const employeesOf = (booking: Booking): BookableResourceId[] =>
  unique(
    booking.assignments
      .filter((unit) => unit.resourceType === 'employee')
      .map((unit) => unit.resourceId)
      .filter(isDefined),
  );

/**
 * Derives employee inbox notices from the booking diff before and after a write so messages
 * always match committed state transitions.
 */
export function assignmentNoticesOf(before: Booking | null, after: Booking): AssignmentNotice[] {
  if (before === null || before.status === 'held') {
    return after.status === 'confirmed'
      ? employeesOf(after).map((resourceId) => ({ resourceId, type: 'assigned' }))
      : [];
  }
  if (before.status !== 'confirmed') {
    return [];
  }
  const was = employeesOf(before);
  if (after.status === 'cancelled') {
    return was.map((resourceId) => ({ resourceId, type: 'cancelled' }));
  }
  if (after.status !== 'confirmed') {
    return [];
  }
  const is = employeesOf(after);
  const isMoved = before.start !== after.start || before.end !== after.end;
  return [
    ...is
      .filter((id) => !was.includes(id))
      .map((resourceId): AssignmentNotice => ({ resourceId, type: 'assigned' })),
    ...was
      .filter((id) => !is.includes(id))
      .map((resourceId): AssignmentNotice => ({ resourceId, type: 'unassigned' })),
    ...(isMoved
      ? is
          .filter((id) => was.includes(id))
          .map((resourceId): AssignmentNotice => ({ resourceId, type: 'rescheduled' }))
      : []),
  ];
}
