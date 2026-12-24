'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';

import { detailsSchemaOf, detailsValuesOf } from '../forms/details-schema';

import { useFormMessages } from './use-form-messages';

import type { CatalogServiceDto } from '../dto/catalog-dto';
import type { JourneyDetails } from '../forms/journey-state';

/**
 * The visitor's details for one service: the fields it asks for, filled with what they typed
 * before (a lost time does not empty the form). A failed submit focuses the first field in error.
 */
export function useDetailsForm(
  service: CatalogServiceDto,
  details: JourneyDetails,
  onDone: (details: JourneyDetails) => void,
) {
  const { errorText } = useFormMessages();
  const form = useForm<Record<string, string>>({
    resolver: zodResolver(detailsSchemaOf(service)),
    defaultValues: detailsValuesOf(service, details),
  });
  const errorOf = (field: string) => errorText(form.formState.errors[field]?.message);

  return { form, errorOf, submit: form.handleSubmit(onDone) };
}
