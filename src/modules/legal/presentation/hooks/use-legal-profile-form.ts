'use client';

import { useState, useTransition } from 'react';

import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, useWatch } from 'react-hook-form';

import { useReportUnsavedChanges } from '@hooks/use-unsaved-changes';

import { useTranslations } from '@i18n/client';

import { applyActionError } from '@lib/actions';

import {
  ACCESSIBILITY_METHODS,
  ACCESSIBILITY_STATUSES,
  BUNDESLAND_CODES,
  JURISDICTION_COUNTRIES,
  LEGAL_ENTITY_KINDS,
} from '../../application/contracts/legal-constraints';
import { saveLegalProfileAction } from '../actions/save-legal-profile-action';
import {
  ACCESSIBILITY_METHOD_MESSAGE_KEYS,
  ACCESSIBILITY_STATUS_MESSAGE_KEYS,
  BUNDESLAND_MESSAGE_KEYS,
  COUNTRY_MESSAGE_KEYS,
  ENTITY_KIND_MESSAGE_KEYS,
  messageKeyForCode,
} from '../messages/message-keys';
import {
  legalProfileFormSchema,
  type LegalProfileFormValues,
} from '../schemas/save-legal-profile-schema';

import type { LegalProfileView } from '../../application/contracts/legal-views';
import type { LegalProfileDto } from '../dto/legal-dto';

function identityNullableFields(profile: LegalProfileView | LegalProfileDto) {
  return {
    fax: profile.fax ?? '',
    websiteUrl: profile.websiteUrl ?? '',
    registerCourt: profile.registerCourt ?? '',
    registerNumber: profile.registerNumber ?? '',
    vatId: profile.vatId ?? '',
    supervisoryAuthorityOverride: profile.supervisoryAuthorityOverride ?? '',
    contentResponsibleName: profile.contentResponsibleName ?? '',
    contentResponsibleAddress: profile.contentResponsibleAddress ?? '',
  };
}

function dpoNullableFields(profile: LegalProfileView | LegalProfileDto) {
  return {
    dpoName: profile.dpoName ?? '',
    dpoEmail: profile.dpoEmail ?? '',
    dpoPhone: profile.dpoPhone ?? '',
    dpoAddress: profile.dpoAddress ?? '',
    analyticsProvider: profile.analyticsProvider ?? '',
  };
}

function accessibilityNullableFields(profile: LegalProfileView | LegalProfileDto) {
  return {
    accessibilityStatementDate: profile.accessibilityStatementDate ?? '',
    accessibilityReviewDate: profile.accessibilityReviewDate ?? '',
    nonAccessibleItems: profile.nonAccessibleItems ?? '',
    accessibilityFeedbackName: profile.accessibilityFeedbackName ?? '',
    accessibilityFeedbackEmail: profile.accessibilityFeedbackEmail ?? '',
    accessibilityFeedbackPhone: profile.accessibilityFeedbackPhone ?? '',
    accessibilityFeedbackAddress: profile.accessibilityFeedbackAddress ?? '',
    accessibilityFeedbackUrl: profile.accessibilityFeedbackUrl ?? '',
  };
}

export function toLegalProfileFormValues(
  profile: LegalProfileView | LegalProfileDto,
): LegalProfileFormValues {
  return {
    organizationName: profile.organizationName,
    legalForm: profile.legalForm,
    streetAddress: profile.streetAddress,
    postalCode: profile.postalCode,
    city: profile.city,
    country: profile.country,
    bundesland: profile.bundesland,
    entityKind: profile.entityKind,
    representatives: profile.representatives,
    email: profile.email,
    phone: profile.phone,
    accessibilityStatus: profile.accessibilityStatus,
    accessibilityMethod: profile.accessibilityMethod,
    externalMapsEnabled: profile.externalMapsEnabled,
    analyticsEnabled: profile.analyticsEnabled,
    sessionReplayEnabled: profile.sessionReplayEnabled,
    marketingPixelsEnabled: profile.marketingPixelsEnabled,
    customProcessors: profile.customProcessors.map((item) => ({ ...item })),
    ...identityNullableFields(profile),
    ...dpoNullableFields(profile),
    ...accessibilityNullableFields(profile),
  };
}

export function useLegalProfileForm(websiteId: string, initialProfile: LegalProfileView) {
  const t = useTranslations('legal');
  const [isPending, startTransition] = useTransition();
  const [formErrorCode, setFormErrorCode] = useState<string | null>(null);
  const [hasSaved, setHasSaved] = useState(false);

  const form = useForm<LegalProfileFormValues>({
    resolver: zodResolver(legalProfileFormSchema),
    defaultValues: toLegalProfileFormValues(initialProfile),
  });
  const { isDirty } = form.formState;
  useReportUnsavedChanges(isDirty);
  const analyticsEnabled = useWatch({ control: form.control, name: 'analyticsEnabled' });

  const errorText = (code: string | undefined) =>
    code === undefined ? undefined : t(messageKeyForCode(code));

  const options = {
    countries: JURISDICTION_COUNTRIES.map((code) => ({
      value: code,
      label: t(COUNTRY_MESSAGE_KEYS[code]),
    })),
    bundeslaender: BUNDESLAND_CODES.map((code) => ({
      value: code,
      label: `${t(BUNDESLAND_MESSAGE_KEYS[code])} (${code})`,
    })),
    entityKinds: LEGAL_ENTITY_KINDS.map((kind) => ({
      value: kind,
      label: t(ENTITY_KIND_MESSAGE_KEYS[kind]),
    })),
    accessibilityStatuses: ACCESSIBILITY_STATUSES.map((status) => ({
      value: status,
      label: t(ACCESSIBILITY_STATUS_MESSAGE_KEYS[status]),
    })),
    accessibilityMethods: ACCESSIBILITY_METHODS.map((method) => ({
      value: method,
      label: t(ACCESSIBILITY_METHOD_MESSAGE_KEYS[method]),
    })),
  };

  function handleSubmit(values: LegalProfileFormValues) {
    setFormErrorCode(null);
    setHasSaved(false);
    startTransition(async () => {
      const result = await saveLegalProfileAction({
        websiteId,
        ...values,
      });
      if (!result.ok) {
        setFormErrorCode(applyActionError(result.error, form.setError));
        return;
      }
      form.reset(toLegalProfileFormValues(result.data));
      setHasSaved(true);
    });
  }

  return {
    form,
    analyticsEnabled,
    isPending,
    isDirty,
    options,
    errorText,
    formError: errorText(formErrorCode ?? undefined),
    showSaved: hasSaved && !isDirty,
    onSubmit: form.handleSubmit(handleSubmit),
  };
}
