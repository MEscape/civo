'use client';

import { useEffect, useRef, useState } from 'react';

import { usePathname, useRouter } from '@i18n';

import type { FieldPath, FieldValues, UseFormReturn } from 'react-hook-form';

interface WizardStepsOptions<Values extends FieldValues, Step extends string> {
  readonly steps: readonly Step[];
  /** The fields each step owns: validated before moving on, and where an error sends the person. */
  readonly fields: Readonly<Record<Step, ReadonlyArray<FieldPath<Values>>>>;
  /** The step on screen, read from the address by the route (`?step=`). */
  readonly step: Step;
  readonly form: UseFormReturn<Values>;
}

/**
 * Navigation of a `Wizard` over one react-hook-form form. The step lives in the address, so Back
 * works and a reload keeps the place; existing query parameters are preserved. Next validates only
 * the step's own fields; an error sends the person to the first step that holds one and focuses
 * that field once the step renders without stealing focus during subsequent typing.
 */
export function useWizardSteps<Values extends FieldValues, Step extends string>({
  steps,
  fields,
  step,
  form,
}: WizardStepsOptions<Values, Step>) {
  const router = useRouter();
  const pathname = usePathname();
  const [errorFocusCount, setErrorFocusCount] = useState(0);

  const index = steps.indexOf(step);
  const previous = index > 0 ? steps[index - 1] : undefined;
  const next = index >= 0 ? steps[index + 1] : undefined;
  const stepFields = fields[step];

  const latestRef = useRef({ stepFields, form });
  useEffect(() => {
    latestRef.current = { stepFields, form };
  });

  useEffect(() => {
    const { stepFields: activeFields, form: activeForm } = latestRef.current;
    const invalid = activeFields.find(
      (field) => activeForm.getFieldState(field).error !== undefined,
    );
    if (invalid === undefined) {
      return undefined;
    }
    let isActive = true;
    // Run after `useStepFocus` moves focus to the new step's heading.
    queueMicrotask(() => {
      if (isActive) {
        activeForm.setFocus(invalid);
      }
    });
    return () => {
      isActive = false;
    };
  }, [step, errorFocusCount]);

  const goTo = (target: Step) => {
    const params = new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search);
    params.set('step', target);
    router.push(`${pathname}?${params.toString()}`);
  };

  return {
    step,
    previous,
    next,
    isLast: next === undefined,
    goTo,
    goBack: () => {
      if (previous !== undefined) {
        goTo(previous);
      }
    },
    goNext: async () => {
      if ((await form.trigger([...stepFields], { shouldFocus: true })) && next !== undefined) {
        goTo(next);
      }
    },
    /** Moves to the first step owning one of these invalid fields (names as react-hook-form reports them). */
    showErrors: (invalid: readonly string[]) => {
      const target = steps.find((candidate) =>
        fields[candidate].some((field) =>
          invalid.some(
            (name) =>
              name === field ||
              name.startsWith(`${field}.`) ||
              (field.startsWith(`${name}.`) && form.getFieldState(field).invalid),
          ),
        ),
      );
      if (target === undefined) {
        return;
      }
      if (target !== step) {
        goTo(target);
      } else {
        setErrorFocusCount((count) => count + 1);
      }
    },
  };
}
