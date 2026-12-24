import { useState } from 'react';

import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';

import { useReportUnsavedChanges } from '@hooks/use-unsaved-changes';

import { newResourceValues, toResourceFormValues } from '../forms/resource-form-values';
import { resourceFormSchema } from '../schemas/resource-schema';

import { useFormMessages } from './use-form-messages';

import type { DayDto } from '../dto/location-dto';
import type { ResourceDto } from '../dto/resource-dto';
import type { ResourceFormValues } from '../schemas/resource-schema';

/**
 * The form of a resource: one react-hook-form value checked by the rules the server applies, with
 * what it started from (the change is judged against it) and the error codes turned into the words
 * of the current language. Reports unsaved work to the surrounding guard.
 */
export function useResourceForm(resource: ResourceDto | null, locationWeekly: readonly DayDto[]) {
  const messages = useFormMessages();
  const [initial] = useState(() =>
    resource === null ? newResourceValues(locationWeekly) : toResourceFormValues(resource),
  );
  const form = useForm<ResourceFormValues>({
    resolver: zodResolver(resourceFormSchema),
    defaultValues: initial,
  });
  useReportUnsavedChanges(form.formState.isDirty);

  return { form, initial, ...messages };
}
