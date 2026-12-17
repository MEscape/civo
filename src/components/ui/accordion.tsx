'use client';

import type { ComponentProps } from 'react';

import * as AccordionPrimitive from '@radix-ui/react-accordion';

import { Icons } from '@components/icons/icons';

import { cn } from '@lib/utils';

/**
 * Accordion — Radix implementation mapped to Civo design tokens.
 * Relies on the `accordion-down` / `accordion-up` keyframes in `globals.css`.
 */
const Accordion = AccordionPrimitive.Root;

function AccordionItem({ className, ...props }: ComponentProps<typeof AccordionPrimitive.Item>) {
  return (
    <AccordionPrimitive.Item
      className={cn('border-b border-border last:border-b-0', className)}
      {...props}
    />
  );
}

function AccordionTrigger({
  className,
  children,
  ...props
}: ComponentProps<typeof AccordionPrimitive.Trigger>) {
  return (
    <AccordionPrimitive.Header className="flex">
      <AccordionPrimitive.Trigger
        className={cn(
          'flex flex-1 items-center justify-between gap-4 py-4 text-start',
          'text-base font-medium text-copy transition-all motion-reduce:transition-none',
          'hover:text-primary-copy',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2',
          'disabled:pointer-events-none disabled:opacity-50',
          '[&[data-state=open]>svg]:rotate-180',
          className,
        )}
        {...props}
      >
        {children}
        <Icons.chevronDown
          className="size-4 shrink-0 text-copy-muted transition-transform duration-200 motion-reduce:transition-none"
          aria-hidden="true"
        />
      </AccordionPrimitive.Trigger>
    </AccordionPrimitive.Header>
  );
}

function AccordionContent({
  className,
  children,
  ...props
}: ComponentProps<typeof AccordionPrimitive.Content>) {
  return (
    <AccordionPrimitive.Content
      className={cn(
        'overflow-hidden text-sm text-copy-muted',
        'data-[state=closed]:animate-[accordion-up_200ms_ease-out]',
        'data-[state=open]:animate-[accordion-down_200ms_ease-out]',
        'motion-reduce:animate-none',
      )}
      {...props}
    >
      <div className={cn('pb-4 pt-0', className)}>{children}</div>
    </AccordionPrimitive.Content>
  );
}

export { Accordion, AccordionContent, AccordionItem, AccordionTrigger };
