import type { DayPlanDto, DayPlanItemDto } from '../dto/employee-dto';

/** How many bookings of the day are done: the progress the plan shows. */
export function doneCount(items: readonly DayPlanItemDto[]): number {
  return items.filter((item) => item.phase === 'done').length;
}

/** The break (if any) that lies between two appointments of the day, as it is entered in the working hours. */
export function breakBetween(
  plan: Pick<DayPlanDto, 'workday'>,
  previous: DayPlanItemDto | undefined,
  next: DayPlanItemDto,
) {
  if (previous === undefined || plan.workday === null) {
    return undefined;
  }
  const from = Date.parse(previous.booking.end);
  const to = Date.parse(next.booking.start);
  return plan.workday.breaks.find(
    (pause) => Date.parse(pause.start) >= from && Date.parse(pause.end) <= to,
  );
}
