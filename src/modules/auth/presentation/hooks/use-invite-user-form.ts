'use client';

import { useRef, useState, useTransition } from 'react';
import type { SyntheticEvent } from 'react';

import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, useWatch } from 'react-hook-form';

import { useReportUnsavedChanges } from '@hooks/use-unsaved-changes';
import { useWizardSteps } from '@hooks/use-wizard-steps';

import { useRouter } from '@i18n';

import { useTranslations } from '@i18n/client';

import { applyActionError } from '@lib/actions';

import {
  AUTH_ERROR_CODES,
  AUTH_VALIDATION_CODES,
  ROLES,
} from '../../application/contracts/auth-constraints';
import { inviteUserAction } from '../actions/invite-user-action';
import { ROLE_MESSAGE_KEYS } from '../messages/message-keys';
import {
  INVITE_STEPS,
  INVITE_STEP_FIELDS,
  PLATFORM_TARGET,
  inviteFormSchema,
} from '../schemas/invite-user-form-schema';

import { useAuthErrorText } from './use-auth-error-text';

import type { TenantRole } from '../../application/contracts/auth-constraints';
import type { InviteStep, InviteValues } from '../schemas/invite-user-form-schema';
import type { inviteUserSchema } from '../schemas/user-admin-schema';
import type { z } from 'zod';

type InviteInput = z.infer<typeof inviteUserSchema>;

export interface InviteUserFormOptions {
  readonly step: InviteStep;
  readonly listHref: string;
  readonly initialRole: TenantRole;
  readonly initialTenantId?: string | undefined;
  readonly websites?: ReadonlyArray<{ readonly id: string; readonly name: string }> | undefined;
  readonly canInvitePlatformAdmin?: boolean;
}

export function useInviteUserForm({
  step,
  listHref,
  initialRole,
  initialTenantId,
  websites,
  canInvitePlatformAdmin = false,
}: InviteUserFormOptions) {
  const t = useTranslations('auth');
  const errorText = useAuthErrorText();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [formErrorCode, setFormErrorCode] = useState<string | null>(null);
  const submitting = useRef(false);
  const form = useForm<InviteValues>({
    resolver: zodResolver(inviteFormSchema),
    defaultValues: { email: '', role: initialRole, tenantId: initialTenantId ?? '' },
  });
  useReportUnsavedChanges(form.formState.isDirty);
  const wizard = useWizardSteps({ steps: INVITE_STEPS, fields: INVITE_STEP_FIELDS, step, form });
  const tenantId = useWatch({ control: form.control, name: 'tenantId' });

  function toInput(values: InviteValues): InviteInput | null {
    if (websites !== undefined) {
      if (canInvitePlatformAdmin && values.tenantId === PLATFORM_TARGET) {
        return { scope: 'platform', email: values.email };
      }
      if (!websites.some((website) => website.id === values.tenantId)) {
        form.setError('tenantId', { message: AUTH_VALIDATION_CODES.tenantInvalid });
        wizard.showErrors(['tenantId']);
        return null;
      }
    }
    return { scope: 'website', email: values.email, role: values.role, tenantId: values.tenantId };
  }

  function send(values: InviteValues) {
    const input = toInput(values);
    if (input === null || submitting.current) {
      return;
    }
    submitting.current = true;
    setFormErrorCode(null);
    startTransition(async () => {
      try {
        const result = await inviteUserAction(input);
        if (!result.ok) {
          setFormErrorCode(applyActionError(result.error, form.setError));
          wizard.showErrors(Object.keys(result.error.fieldErrors ?? {}));
          submitting.current = false;
          return;
        }
        form.reset();
        router.replace(`${listHref}?invited=1`);
      } catch {
        setFormErrorCode(AUTH_ERROR_CODES.invitationFailed);
        submitting.current = false;
      }
    });
  }

  return {
    form,
    wizard,
    isPending,
    errorText,
    formError: errorText(formErrorCode),
    isPlatformTarget: websites !== undefined && tenantId === PLATFORM_TARGET,
    roleOptions: ROLES.map((role) => ({ value: role, label: t(ROLE_MESSAGE_KEYS[role]) })),
    targetOptions: [
      ...(websites !== undefined && canInvitePlatformAdmin
        ? [{ value: PLATFORM_TARGET, label: t('users.invite.platformTarget') }]
        : []),
      ...(websites ?? []).map((website) => ({ value: website.id, label: website.name })),
    ],
    targetName:
      tenantId === PLATFORM_TARGET
        ? t('users.invite.platformTarget')
        : websites?.find((website) => website.id === tenantId)?.name,
    onSubmit: (event: SyntheticEvent<HTMLFormElement>) => {
      event.preventDefault();
      if (!wizard.isLast) {
        void wizard.goNext();
        return;
      }
      void form.handleSubmit(send, (invalid) => {
        wizard.showErrors(Object.keys(invalid));
      })(event);
    },
  };
}
