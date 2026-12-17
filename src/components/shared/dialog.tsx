'use client';

import { useId } from 'react';
import type { ReactNode } from 'react';

import { ArrowRight } from '@components/icons/icons';
import { Alert, AlertDescription } from '@components/ui/alert';
import { Button } from '@components/ui/button';
import { PortalContainerContext } from '@components/ui/portal-container';

import { useModalDialog } from '@hooks/use-modal-dialog';

import { Link, useRouter } from '@i18n';

import { cn } from '@lib/utils';

/* -------------------------------------------------------------------------- */
/* DialogNotice                                                               */
/* -------------------------------------------------------------------------- */

/**
 * Dialog-level state feedback: refusal (`alert`) or status/warning/success (`status`).
 */
export function DialogNotice({
  tone,
  children,
}: {
  readonly tone: 'danger' | 'warning' | 'success' | 'info';
  readonly children: ReactNode;
}) {
  return (
    <Alert variant={tone} role={tone === 'danger' ? 'alert' : 'status'} className="p-3">
      <AlertDescription>{children}</AlertDescription>
    </Alert>
  );
}

/* -------------------------------------------------------------------------- */
/* ConfirmDialog                                                              */
/* -------------------------------------------------------------------------- */

/** Shared frame for all platform `<dialog>` modals. Never apply `flex`/`grid` on `<dialog>` itself. */
function dialogClass(size: 'md' | 'lg'): string {
  return cn(
    'm-auto max-h-dialog-max w-[calc(100%-2rem)] overflow-y-auto rounded-token border border-border bg-surface p-6 text-start text-copy backdrop:bg-copy/50',
    size === 'lg' ? 'max-w-lg' : 'max-w-md',
  );
}

const DIALOG_ACTION_BUTTON_CLASS =
  'h-auto min-h-8 max-w-full py-1 whitespace-normal [overflow-wrap:anywhere]';

interface ConfirmDialogProps {
  readonly open: boolean;
  readonly title: string;
  readonly description?: string | undefined;
  /** The action that goes ahead. */
  readonly confirmLabel: string;
  /** `destructive` (default) when giving something up; `default` when simply proceeding. */
  readonly confirmVariant?: 'destructive' | 'default';
  /** Supporting details or fields beside the question. */
  readonly children?: ReactNode;
  /** Both answers, Escape included, are disabled while the confirmed action runs. */
  readonly isPending?: boolean;
  /** Disables confirmation until prerequisites are met; Cancel stays available. */
  readonly isConfirmDisabled?: boolean;
  readonly size?: 'md' | 'lg';
  /** Holds initial focus so an accidental Enter keeps the visitor's work. */
  readonly cancelLabel: string;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}

/**
 * Two-answer modal on native `<dialog>`. Visual and DOM button order always match (WCAG 2.4.3):
 * `[Cancel, Confirm]` for ordinary confirmation, `[Confirm, Cancel]` for destructive confirmation.
 */
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  confirmVariant = 'destructive',
  children,
  isPending = false,
  isConfirmDisabled = false,
  size = 'md',
  cancelLabel,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const { dialog, setDialog, cancelRef, handlers } = useModalDialog({ open, isPending, onCancel });
  const titleId = useId();
  const descriptionId = useId();

  const confirmButton = (
    <Button
      type="button"
      variant={confirmVariant}
      disabled={isPending || isConfirmDisabled}
      onClick={onConfirm}
      className={DIALOG_ACTION_BUTTON_CLASS}
    >
      {confirmLabel}
    </Button>
  );

  const cancelButton = (
    <Button
      ref={cancelRef}
      type="button"
      variant="outline"
      disabled={isPending}
      onClick={onCancel}
      className={DIALOG_ACTION_BUTTON_CLASS}
    >
      {cancelLabel}
    </Button>
  );

  return (
    <dialog
      ref={setDialog}
      role={confirmVariant === 'destructive' ? 'alertdialog' : 'dialog'}
      aria-labelledby={titleId}
      aria-describedby={description === undefined ? undefined : descriptionId}
      aria-busy={isPending}
      {...handlers}
      className={dialogClass(size)}
    >
      <h2
        id={titleId}
        className="font-heading text-lg font-semibold text-copy [overflow-wrap:anywhere]"
      >
        {title}
      </h2>
      {description !== undefined && (
        <p
          id={descriptionId}
          // Long file names and URLs wrap instead of pushing the dialog wider.
          className="mt-2 text-sm text-copy-muted [overflow-wrap:anywhere]"
        >
          {description}
        </p>
      )}
      {children !== undefined && (
        <PortalContainerContext value={dialog}>
          <div className="mt-4">{children}</div>
        </PortalContainerContext>
      )}
      <div className="mt-6 flex flex-wrap justify-end gap-2 border-t border-border pt-4">
        {confirmVariant === 'default' ? (
          <>
            {cancelButton}
            {confirmButton}
          </>
        ) : (
          <>
            {confirmButton}
            {cancelButton}
          </>
        )}
      </div>
    </dialog>
  );
}

/* -------------------------------------------------------------------------- */
/* InfoDialog                                                                 */
/* -------------------------------------------------------------------------- */

interface InfoDialogProps {
  readonly open: boolean;
  readonly title: string;
  /** One quiet line under the title (when and where). */
  readonly description?: string | undefined;
  /** What the dialog shows, e.g. labelled facts. */
  readonly children: ReactNode;
  /** The actions on what is shown, at the foot beside "close". */
  readonly actions?: ReactNode;
  /** Above the title: a state chip or the like. */
  readonly status?: ReactNode;
  readonly closeLabel: string;
  readonly onClose: () => void;
  readonly size?: 'md' | 'lg';
}

/**
 * Detail modal on native `<dialog>` displaying structured facts and a single footer action row.
 */
export function InfoDialog({
  open,
  title,
  description,
  children,
  actions,
  status,
  closeLabel,
  onClose,
  size = 'md',
}: InfoDialogProps) {
  const { dialog, setDialog, cancelRef, handlers } = useModalDialog({
    open,
    isPending: false,
    onCancel: onClose,
  });
  const titleId = useId();
  const descriptionId = useId();

  return (
    <dialog
      ref={setDialog}
      aria-labelledby={titleId}
      aria-describedby={description !== undefined ? descriptionId : undefined}
      {...handlers}
      className={dialogClass(size)}
    >
      <header className="space-y-1">
        {status}
        <h2
          id={titleId}
          className="font-heading text-lg font-semibold text-copy [overflow-wrap:anywhere]"
        >
          {title}
        </h2>
        {description !== undefined && (
          <p id={descriptionId} className="text-sm text-copy-muted [overflow-wrap:anywhere]">
            {description}
          </p>
        )}
      </header>
      <PortalContainerContext value={dialog}>
        <div className="mt-4">{children}</div>
        <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
          <div className="flex flex-wrap gap-2">{actions}</div>
          <Button ref={cancelRef} type="button" variant="outline" onClick={onClose}>
            {closeLabel}
          </Button>
        </div>
      </PortalContainerContext>
    </dialog>
  );
}

/* -------------------------------------------------------------------------- */
/* DeleteWhenUnusedDialog                                                     */
/* -------------------------------------------------------------------------- */

/** One place that still shows what would be deleted, opening where it can be switched. */
export interface UnusedCheckUse {
  readonly href: string;
  /** What uses it: a component, or a page. */
  readonly label: string;
  /** Where that is, e.g. the page a component sits on. */
  readonly detail?: string | undefined;
}

/** Translated copy for in-use, live-use, and unknown-usage states. */
export type DeleteWhenUnusedLabels = Readonly<
  Record<
    | 'inUseTitle'
    | 'inUseDescription'
    | 'liveDescription'
    | 'unknownDescription'
    | 'openFirst'
    | 'openLive'
    | 'close',
    string
  >
>;

interface DeleteWhenUnusedDialogProps {
  readonly open: boolean;
  /** Drafts still using it; `null` when that is unknown. */
  readonly uses: readonly UnusedCheckUse[] | null;
  /** Where live usage is resolved (publishing); set only when the live site still uses it. */
  readonly liveHref?: string | undefined;
  /** The ordinary question, asked when nothing uses it. */
  readonly title: string;
  readonly description: string;
  readonly confirmLabel: string;
  readonly labels: DeleteWhenUnusedLabels;
  readonly isPending: boolean;
  readonly onDelete: () => void;
  readonly onClose: () => void;
}

/**
 * Deletes an item when unused, or blocks deletion and links directly to each draft/live reference.
 */
export function DeleteWhenUnusedDialog({
  open,
  uses,
  liveHref,
  title,
  description,
  confirmLabel,
  labels,
  isPending,
  onDelete,
  onClose,
}: DeleteWhenUnusedDialogProps) {
  const router = useRouter();
  const baseProps = { open, cancelLabel: labels.close, onCancel: onClose };
  const firstDraftUse = uses?.[0];

  if (firstDraftUse !== undefined && uses !== null) {
    return (
      <ConfirmDialog
        {...baseProps}
        size="lg"
        confirmVariant="default"
        title={labels.inUseTitle}
        description={labels.inUseDescription}
        confirmLabel={labels.openFirst}
        onConfirm={() => {
          onClose();
          router.push(firstDraftUse.href);
        }}
      >
        <ul className="divide-y divide-border rounded-token border border-border">
          {uses.map((use, index) => (
            <li key={`${use.href}\0${use.label}\0${String(index)}`}>
              <Link
                href={use.href}
                onClick={onClose}
                className="flex items-center justify-between gap-3 px-3 py-2 text-sm hover:bg-canvas focus-visible:ring-2 focus-visible:ring-focus focus-visible:outline-none focus-visible:ring-inset"
              >
                <span className="min-w-0 truncate">
                  <span className="font-medium text-copy">{use.label}</span>
                  {use.detail !== undefined && (
                    <span className="ms-2 text-xs text-copy-muted">{use.detail}</span>
                  )}
                </span>
                <ArrowRight
                  className="size-3.5 shrink-0 text-copy-muted rtl:rotate-180"
                  aria-hidden="true"
                />
              </Link>
            </li>
          ))}
        </ul>
      </ConfirmDialog>
    );
  }

  if (liveHref !== undefined) {
    return (
      <ConfirmDialog
        {...baseProps}
        size="lg"
        confirmVariant="default"
        title={labels.inUseTitle}
        description={labels.liveDescription}
        confirmLabel={labels.openLive}
        onConfirm={() => {
          onClose();
          router.push(liveHref);
        }}
      />
    );
  }

  return (
    <ConfirmDialog
      {...baseProps}
      title={title}
      description={uses === null ? labels.unknownDescription : description}
      confirmLabel={confirmLabel}
      isPending={isPending}
      onConfirm={onDelete}
    />
  );
}
