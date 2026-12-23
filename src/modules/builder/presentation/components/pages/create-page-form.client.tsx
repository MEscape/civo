'use client';

import { useId } from 'react';

import { useWatch } from 'react-hook-form';

import { FieldMessage, TextField } from '@components/shared/field';
import { Wizard, WizardActions } from '@components/shared/wizard';
import { Alert } from '@components/ui/alert';

import { useTranslations } from '@i18n/client';

import { NEW_PAGE_STEP_LABELS, NEW_PAGE_STEPS } from '../../forms/new-page-steps';
import { useCreatePageForm } from '../../hooks/use-create-page-form';
import { MESSAGE_PARAMS, messageKeyForCode } from '../../messages/message-keys';
import { builderRoutes } from '../../routes';

import type { NewPageStep } from '../../forms/new-page-steps';
import type { NewPage } from '../../schemas/new-page-schema';
import type { Control } from 'react-hook-form';

interface CreatePageFormProps {
  readonly websiteId: string;
  readonly step: NewPageStep;
}

/** Isolated so `useWatch` only subscribes during review and never re-renders step 1 on keystrokes. */
function ReviewStep({ control }: { readonly control: Control<NewPage> }) {
  const t = useTranslations('builder');
  const values = useWatch({ control });

  return (
    <div className="space-y-6">
      <dl className="grid gap-4 sm:grid-cols-2">
        <div>
          <dt className="text-xs text-copy-muted">{t('pages.createForm.title')}</dt>
          <dd className="font-medium text-copy [overflow-wrap:anywhere]">{values.title}</dd>
        </div>
        <div>
          <dt className="text-xs text-copy-muted">{t('pages.createForm.path')}</dt>
          <dd className="font-mono text-sm text-copy [overflow-wrap:anywhere]">/{values.path}</dd>
        </div>
      </dl>
      <Alert variant="info">{t('pages.createForm.afterCreate')}</Alert>
    </div>
  );
}

/** The "new page" wizard: title and path, then review. Success opens the empty page in the editor. */
export function CreatePageForm({ websiteId, step }: CreatePageFormProps) {
  const t = useTranslations('builder');
  const id = useId();
  const screen = useCreatePageForm(websiteId, step);
  const { wizard } = screen;

  return (
    <form noValidate aria-busy={screen.isPending} onSubmit={screen.onSubmit}>
      <Wizard
        steps={NEW_PAGE_STEPS.map((key) => ({ key, label: t(NEW_PAGE_STEP_LABELS[key]) }))}
        currentKey={step}
        status={
          <FieldMessage
            id={`${id}-error`}
            message={
              screen.formErrorCode === null
                ? undefined
                : t(messageKeyForCode(screen.formErrorCode), MESSAGE_PARAMS)
            }
          />
        }
        actions={
          <WizardActions
            cancelHref={builderRoutes.pages(websiteId)}
            hasPrevious={wizard.previous !== undefined}
            nextLabel={
              wizard.next === undefined
                ? undefined
                : t('pages.createForm.next', { step: t(NEW_PAGE_STEP_LABELS[wizard.next]) })
            }
            saveLabel={
              screen.isPending ? t('pages.createForm.submitting') : t('pages.createForm.submit')
            }
            isPending={screen.isPending}
            onBack={wizard.goBack}
            onNext={() => {
              void wizard.goNext();
            }}
          />
        }
      >
        {step === 'page' ? (
          <>
            <TextField
              id={`${id}-title`}
              label={t('pages.createForm.title')}
              placeholder={t('pages.createForm.titlePlaceholder')}
              autoComplete="off"
              error={screen.errorText(screen.errors.title?.message)}
              {...screen.form.register('title', { onChange: screen.handleTitleChange })}
            />
            <TextField
              id={`${id}-path`}
              label={t('pages.createForm.path')}
              placeholder={t('pages.createForm.pathPlaceholder')}
              hint={t('pages.createForm.pathHint')}
              autoComplete="off"
              error={screen.errorText(screen.errors.path?.message)}
              {...screen.form.register('path', { onBlur: screen.handlePathBlur })}
            />
          </>
        ) : (
          <ReviewStep control={screen.form.control} />
        )}
      </Wizard>
    </form>
  );
}
