import type { ContentOf } from '../../../../application/contracts/component-platform-constraints';

type Goal = ContentOf<'SmartCityGoal'>;

/** The goal with the given id, else the first one; `null` when there is none or its target is zero, which no progress reaches. */
export function pickGoal(items: readonly Goal[], goalId: string | undefined): Goal | null {
  const goal = goalId === undefined ? items[0] : items.find((item) => item.id === goalId);
  return goal === undefined || goal.target === 0 ? null : goal;
}
