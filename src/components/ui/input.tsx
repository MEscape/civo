import type { ComponentProps } from 'react';

import { cn } from '@lib/utils';

/**
 * Shared visual contract for text controls. Border uses `border-strong` (3:1 WCAG 1.4.11
 * non-text contrast) while decorative separators use `border-border`.
 */
const FIELD_CONTROL_BASE = [
  'flex w-full rounded-token border border-border-strong bg-surface px-3 text-sm text-copy',
  'placeholder:text-copy-muted',
  'ring-offset-surface transition-colors motion-reduce:transition-none',
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2',
  'disabled:cursor-not-allowed disabled:opacity-50',
  'aria-invalid:border-danger aria-invalid:ring-2 aria-invalid:ring-danger/30',
] as const;

function Input({ className, type, ...props }: ComponentProps<'input'>) {
  return <input type={type} className={cn(FIELD_CONTROL_BASE, 'h-9 py-1', className)} {...props} />;
}

/** Textarea shares the same visual contract as Input. */
function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return <textarea className={cn(FIELD_CONTROL_BASE, 'min-h-20 py-2', className)} {...props} />;
}

/** Form label associated with its control via `htmlFor`. */
function Label({ className, ...props }: ComponentProps<'label'>) {
  return (
    <label
      className={cn(
        'text-sm font-medium leading-none text-copy',
        'peer-disabled:cursor-not-allowed peer-disabled:opacity-70',
        className,
      )}
      {...props}
    />
  );
}

export { Input, Label, Textarea };
