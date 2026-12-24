import { useRouter } from '@i18n';

import { useReturnsToReview, withReviewReturn } from './use-returns-to-review';

import type { FieldPath, FieldValues, UseFormTrigger } from 'react-hook-form';

export interface FormStepsOptions<TStep extends string, TValues extends FieldValues> {
  /** The steps this wizard walks through, in order; `review` comes last and has no fields. */
  readonly steps: ReadonlyArray<TStep | 'review'>;
  readonly step: TStep | 'review';
  /** Whether the form walks through its steps; otherwise one part is edited on its own. */
  readonly isWizard: boolean;
  /** The fields a step shows, which are checked before the wizard moves on. */
  readonly fieldsOf: Readonly<Record<TStep, ReadonlyArray<FieldPath<TValues>>>>;
  /** The step a field path belongs to. */
  readonly stepOf: (path: string) => TStep;
  readonly hrefOf: (step: TStep | 'review') => string;
  readonly trigger: UseFormTrigger<TValues>;
}

/**
 * Moving through the steps of a wizard. The step lives in the address, so a step is reached by
 * navigating; the form's values stay in memory across steps. Going on checks the fields of the step
 * first.
 */
export function useFormSteps<TStep extends string, TValues extends FieldValues>({
  steps,
  step,
  isWizard,
  fieldsOf,
  stepOf,
  hrefOf,
  trigger,
}: FormStepsOptions<TStep, TValues>) {
  const router = useRouter();
  const index = steps.indexOf(step);
  // Opened from the review: the one way on is back to it.
  const returnsToReview = useReturnsToReview() && step !== 'review';
  const previous = returnsToReview ? undefined : steps[index - 1];
  const next = returnsToReview ? 'review' : steps[index + 1];

  const goTo = (key: TStep | 'review') => {
    const href = hrefOf(key);
    router.push(step === 'review' ? withReviewReturn(href) : href);
  };

  return {
    previous,
    next,
    returnsToReview,
    goTo,
    goBack: () => {
      if (previous !== undefined) {
        router.push(hrefOf(previous));
      }
    },
    goNext: async () => {
      const isValid =
        step === 'review' || (await trigger([...fieldsOf[step]], { shouldFocus: true }));
      if (isValid && next !== undefined) {
        router.push(hrefOf(next));
      }
    },
    /**
     * Takes a wizard to the first step that holds one of these fields, when it is not this one. A
     * part edited on its own stays: leaving it would drop the person into a wizard they never opened.
     */
    showFirstStepWith: (paths: readonly string[]) => {
      const failed = new Set<string>(paths.map(stepOf));
      const first = steps.find((key) => failed.has(key));
      if (isWizard && first !== undefined && first !== step) {
        goTo(first);
      }
    },
  };
}
