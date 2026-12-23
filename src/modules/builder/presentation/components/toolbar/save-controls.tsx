import { Button } from '@components/ui/button';

import { useTranslations } from '@i18n/client';

import { BUILDER_ERROR_CODES } from '../../../application/contracts/builder-constraints';
import { useBuilderDispatch, useBuilderSelector } from '../../state/builder-hooks';
import {
  selectIsDirty,
  selectSaveErrorCode,
  selectSaveStatus,
} from '../../state/builder-selectors';
import { useBuilderSession } from '../../state/builder-session-context';
import { saveDraft } from '../../state/save-thunk';
import { ErrorMessage } from '../feedback/error-message';

import type { SaveStatus } from '../../state/save-reducer';

/** On a phone the words are read out, not shown: the save button already says what is left to do. */
const MUTED = 'text-xs text-copy-muted max-sm:sr-only';

interface SaveStatusTextProps {
  readonly status: SaveStatus;
  readonly isDirty: boolean;
}

/** Polite status text for non-error states; errors announce through their own alert region. */
function SaveStatusText({ status, isDirty }: SaveStatusTextProps) {
  const t = useTranslations('builder');

  if (status === 'saving') {
    return <span className={MUTED}>{t('save.saving')}</span>;
  }
  if (isDirty) {
    return <span className="text-xs text-accent-copy max-sm:sr-only">{t('save.unsaved')}</span>;
  }
  if (status === 'saved') {
    return <span className={MUTED}>{t('save.saved')}</span>;
  }
  return null;
}

/** Persistent polite status region, error alert with optional reload, and the save button. */
export function SaveControls() {
  const t = useTranslations('builder');
  const dispatch = useBuilderDispatch();
  const { reloadPage } = useBuilderSession();
  const status = useBuilderSelector(selectSaveStatus);
  const errorCode = useBuilderSelector(selectSaveErrorCode);
  const isDirty = useBuilderSelector(selectIsDirty);
  const isSaving = status === 'saving';
  const hasError = status === 'error' && errorCode !== null;

  return (
    <>
      <div role="status" className="flex items-center gap-2">
        {!hasError && <SaveStatusText status={status} isDirty={isDirty} />}
      </div>
      {hasError && (
        <div className="flex min-w-0 items-center gap-2">
          <ErrorMessage code={errorCode} className="truncate" />
          {errorCode === BUILDER_ERROR_CODES.pageVersionConflict && (
            // A full reload is deliberate: the stale draft is discarded in favour of the stored revision.
            <Button type="button" variant="outline" size="sm" onClick={reloadPage}>
              {t('save.reload')}
            </Button>
          )}
        </div>
      )}
      <Button
        type="button"
        size="sm"
        disabled={isSaving || !isDirty}
        onClick={() => void dispatch(saveDraft())}
      >
        {isSaving ? t('toolbar.saving') : t('toolbar.save')}
      </Button>
    </>
  );
}
