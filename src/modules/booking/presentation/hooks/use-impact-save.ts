import { useState, useTransition } from 'react';

import { applyActionError } from '@lib/actions';
import type { ActionResult, SerializedActionError } from '@lib/result';

import type { BookingImpactDto } from '../dto/location-dto';
import type { FieldPath, FieldValues, UseFormSetError } from 'react-hook-form';

/** A change that waits for the person to have seen which bookings it reaches. */
export interface PendingImpact<TValues> {
  readonly values: TValues;
  readonly data: BookingImpactDto;
}

export interface ImpactSaveOptions<TValues extends FieldValues, TSaved> {
  /** The code that says somebody else saved first. */
  readonly staleCode: string;
  /** Codes the server answers for one field, so they are shown on it and not as a form message. */
  readonly codeFields?: Readonly<Record<string, FieldPath<TValues>>>;
  readonly setError: UseFormSetError<TValues>;
  /** Called with the field paths a refused save named. */
  readonly onFieldErrors?: (paths: readonly string[]) => void;
  /** Asks which bookings the change reaches; `null` when it cannot reach any, so nothing is asked. */
  readonly preview: (values: TValues) => Promise<ActionResult<BookingImpactDto>> | null;
  readonly save: (values: TValues, acknowledgeImpact: boolean) => Promise<ActionResult<TSaved>>;
  /** Success is shown by arriving somewhere, only after the server confirmed it. */
  readonly onSaved: (saved: TSaved) => Promise<void> | void;
}

/**
 * Saving a change that can leave existing bookings without what they were made with: it first asks
 * which those are, and is saved only after the person has seen them. A refusal is put on its field,
 * shown as the form's message, or (when somebody else saved first) as a notice that keeps the input.
 */
export function useImpactSave<TValues extends FieldValues, TSaved>({
  staleCode,
  codeFields,
  setError,
  onFieldErrors,
  preview,
  save,
  onSaved,
}: ImpactSaveOptions<TValues, TSaved>) {
  const [isPending, startTransition] = useTransition();
  const [formCode, setFormCode] = useState<string | null>(null);
  const [isStale, setIsStale] = useState(false);
  const [impact, setImpact] = useState<PendingImpact<TValues> | null>(null);

  function failedWith(error: SerializedActionError) {
    if (error.code === staleCode) {
      setIsStale(true);
      return;
    }
    setFormCode(applyActionError(error, setError, codeFields));
    onFieldErrors?.(Object.keys(error.fieldErrors ?? {}));
  }

  async function commit(values: TValues, acknowledgeImpact: boolean) {
    const result = await save(values, acknowledgeImpact);
    setImpact(null);
    if (result.ok) {
      await onSaved(result.data);
    } else {
      failedWith(result.error);
    }
  }

  function submit(values: TValues) {
    setFormCode(null);
    setIsStale(false);
    startTransition(async () => {
      const found = await preview(values);
      if (found?.ok === false) {
        failedWith(found.error);
        return;
      }
      if (found !== null && (found.data.affected.length > 0 || found.data.isTruncated)) {
        setImpact({ values, data: found.data });
        return;
      }
      await commit(values, false);
    });
  }

  return {
    isPending,
    formCode,
    isStale,
    impact,
    submit,
    confirmImpact: () => {
      if (impact !== null) {
        startTransition(() => commit(impact.values, true));
      }
    },
    dismissImpact: () => {
      setImpact(null);
    },
  };
}
