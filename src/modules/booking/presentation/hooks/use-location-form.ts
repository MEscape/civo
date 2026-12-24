import { useState } from 'react';

import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';

import { useReportUnsavedChanges } from '@hooks/use-unsaved-changes';

import { newLocationValues, toFormValues } from '../forms/location-form-values';
import { locationInputSchema } from '../schemas/location-schema';

import { useFormMessages } from './use-form-messages';

import type { LocationDto } from '../dto/location-dto';
import type { LocationFormValues } from '../schemas/location-schema';

/**
 * The form of a location: one react-hook-form value checked by the rules the server applies, with
 * what it started from (the change is judged against it) and a way to turn the error codes of a
 * part of it into the words of the current language. Reports unsaved work to the surrounding guard.
 */
export function useLocationForm(location: LocationDto | null) {
  const { translateErrors } = useFormMessages();
  const [initial] = useState(() =>
    location === null ? newLocationValues() : toFormValues(location),
  );
  const form = useForm<LocationFormValues>({
    resolver: zodResolver(locationInputSchema),
    defaultValues: initial,
  });
  useReportUnsavedChanges(form.formState.isDirty);

  return { form, initial, translateErrors };
}
