import { ROOT_FIELD } from '@lib/errors';
import type { SerializedActionError } from '@lib/result';

import type { FieldPath, FieldValues, UseFormSetError } from 'react-hook-form';

/**
 * Puts a failed action's field errors onto the form (focusing the first)
 * so input is preserved and the user lands on the problem.
 *
 * `codeFields` routes a form-level code to a field (for example "slug
 * taken" belongs on the slug input). Returns the code to show as a
 * form-level message, or `null` when at least one error was placed on a field.
 */
export function applyActionError<TValues extends FieldValues>(
  error: SerializedActionError,
  setError: UseFormSetError<TValues>,
  codeFields: Readonly<Record<string, FieldPath<TValues>>> = {},
): string | null {
  const routedField = Object.hasOwn(codeFields, error.code) ? codeFields[error.code] : undefined;
  if (routedField !== undefined) {
    setError(routedField, { type: 'server', message: error.code }, { shouldFocus: true });
    return null;
  }

  const applicableEntries: Array<readonly [string, string]> = [];
  for (const [path, codes] of Object.entries(error.fieldErrors ?? {})) {
    const [first] = codes;
    if (path !== ROOT_FIELD && first !== undefined) {
      applicableEntries.push([path, first]);
    }
  }

  applicableEntries.forEach(([path, code], index) => {
    // The server names fields by dotted path; react-hook-form cannot verify that at compile time.
    setError(
      path as FieldPath<TValues>,
      { type: 'server', message: code },
      { shouldFocus: index === 0 },
    );
  });

  return applicableEntries.length > 0 ? null : error.code;
}
