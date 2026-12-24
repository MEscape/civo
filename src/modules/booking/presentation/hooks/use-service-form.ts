import { useState } from 'react';

import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';

import { useReportUnsavedChanges } from '@hooks/use-unsaved-changes';

import { newServiceValues, toServiceFormValues } from '../forms/service-form-values';
import { serviceInputSchema } from '../schemas/service-schema';

import { useFormMessages } from './use-form-messages';

import type { ServiceDto } from '../dto/service-dto';
import type { ServiceFormValues } from '../schemas/service-schema';

/**
 * The form of a service: one react-hook-form value checked by the rules the server applies, with what
 * it started from (a change to what locations share is a difference from it) and a way to turn the
 * error codes into the words of the current language. Reports unsaved work to the surrounding guard.
 */
export function useServiceForm(service: ServiceDto | null) {
  const messages = useFormMessages();
  const [initial] = useState(() =>
    service === null ? newServiceValues() : toServiceFormValues(service),
  );
  const form = useForm<ServiceFormValues>({
    resolver: zodResolver(serviceInputSchema),
    defaultValues: initial,
  });
  useReportUnsavedChanges(form.formState.isDirty);

  return { form, initial, ...messages };
}
