import type { ComponentProps } from 'react';

import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';

import { cn } from '@lib/utils';

/**
 * Button variants mapped entirely to Civo design tokens.
 *
 * Variant map:
 *   default           -> primary brand fill
 *   secondary         -> secondary brand fill
 *   accent            -> accent brand fill, for a CTA on a primary-filled surface
 *   outline           -> transparent with border, fills on hover
 *   ghost             -> no border or fill, canvas on hover
 *   destructive       -> danger semantic tokens (soft, not alarming by default)
 *   destructive-ghost -> trigger of any delete/remove/withdraw (red text, no fill)
 *   link              -> inline text link style using primary-copy for readability
 */
const buttonVariants = cva(
  [
    'group/button inline-flex shrink-0 items-center justify-center',
    'rounded-token border border-transparent bg-clip-padding',
    'text-sm font-medium whitespace-nowrap transition-all outline-none select-none motion-reduce:transition-none',
    'focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-canvas',
    'active:not-aria-[haspopup]:translate-y-px motion-reduce:active:translate-y-0',
    'disabled:pointer-events-none disabled:opacity-50',
    'aria-invalid:border-danger aria-invalid:ring-2 aria-invalid:ring-danger/20',
    "[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  ],
  {
    variants: {
      variant: {
        /** Primary brand fill — main CTA on a surface. */
        default: 'bg-primary text-primary-foreground hover:bg-primary/80',
        /** Secondary brand fill. */
        secondary: 'bg-secondary text-secondary-foreground hover:bg-secondary/80',
        /** Accent brand fill — CTA placed on a primary-filled surface. */
        accent: 'bg-accent text-accent-foreground hover:bg-accent/80',
        /** Transparent with border; fills to canvas on hover. */
        outline: [
          'border-border bg-surface',
          'hover:bg-canvas hover:text-copy',
          'aria-expanded:bg-canvas aria-expanded:text-copy',
        ],
        /** No border or fill; canvas on hover. For icon buttons and nav items. */
        ghost: [
          'hover:bg-canvas hover:text-copy',
          'aria-expanded:bg-canvas aria-expanded:text-copy',
        ],
        /** Soft danger — background uses danger-subtle, text uses danger. */
        destructive: [
          'bg-danger-subtle text-danger border-danger-border',
          'hover:bg-danger-subtle/80',
        ],
        /** Trigger of a delete, remove or withdraw: red text on no fill, soft red wash on hover. */
        'destructive-ghost': ['text-danger hover:bg-danger-subtle hover:text-danger'],
        /** Inline text link using `text-primary-copy` (4.5:1 contrast). */
        link: 'text-primary-copy underline-offset-4 hover:underline',
      },
      size: {
        /** Standard touch target (h-8 = 32 px). */
        default:
          'h-8 gap-1.5 px-3 has-data-[icon=inline-end]:pe-2 has-data-[icon=inline-start]:ps-2',
        /** Compact, for dense UIs. */
        sm: 'h-7 gap-1 rounded-token-sm px-2.5 text-xs has-data-[icon=inline-end]:pe-1.5 has-data-[icon=inline-start]:ps-1.5',
        /** Prominent CTA. */
        lg: 'h-10 gap-2 px-4',
        /** Square icon-only button. */
        icon: 'size-8',
        'icon-sm': 'size-7 rounded-token-sm',
        'icon-lg': 'size-10',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

export interface ButtonProps extends ComponentProps<'button'>, VariantProps<typeof buttonVariants> {
  /** Renders the single child (e.g. a `Link`) with the button's look instead of a `<button>`. */
  readonly asChild?: boolean;
}

function Button({ className, variant, size, asChild = false, ...props }: ButtonProps) {
  const Component = asChild ? Slot : 'button';
  return (
    <Component
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
