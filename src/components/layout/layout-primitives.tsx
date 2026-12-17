import type { HTMLAttributes, ReactNode } from 'react';

import { cn } from '@lib/utils';

/** Full-viewport page shell composing the app header and scrollable body. */
export function PageShell({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('flex h-full flex-col bg-canvas', className)} {...props} />;
}

/** Fixed-height top bar driven by `--civo-app-header-height` (`h-app-header`). */
export function AppHeader({ className, ...props }: HTMLAttributes<HTMLElement>) {
  return (
    <header
      className={cn(
        'sticky top-0 z-40 flex h-app-header shrink-0 items-center',
        'border-b border-border bg-surface px-4',
        className,
      )}
      {...props}
    />
  );
}

/** Sticky secondary navigation bar directly under `AppHeader`, sized by `h-website-bar`. */
export function SectionBar({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'sticky top-app-header z-30 flex h-website-bar shrink-0 items-stretch',
        'border-b border-border bg-surface px-4',
        className,
      )}
      {...props}
    />
  );
}

/** Centered, width-capped content column (`max-w-7xl`). */
export function Container({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8', className)} {...props} />
  );
}

/** Shared admin content column (`max-w-5xl`) aligning navigation and page content. */
export function AdminContainer({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <Container className={cn('max-w-5xl', className)} {...props} />;
}

const SECTION_TONE_CLASSES = {
  default: '',
  muted: 'bg-surface',
} as const;

export type SectionTone = keyof typeof SECTION_TONE_CLASSES;

/** Background class of a section tone, for wrappers that group sections without being one. */
export function sectionToneClass(tone: SectionTone): string {
  return SECTION_TONE_CLASSES[tone];
}

const SECTION_DENSITY_CLASSES = {
  tight: 'density-tight',
  default: '',
  airy: 'density-airy',
} as const;

/** Vertical room of sections inside a wrapper: 0.6, 1, or 1.25 times the theme's section spacing. */
export type SectionDensity = keyof typeof SECTION_DENSITY_CLASSES;

/** Class that sets the density multiplier for every `Section` inside a wrapper. */
export function sectionDensityClass(density: SectionDensity): string {
  return SECTION_DENSITY_CLASSES[density];
}

/**
 * Inverse is deliberately not a `SectionTone`: only blocks built for light-on-primary text may
 * use it. Re-points the focus ring and falls back to plain paper in print.
 */
const INVERSE_CLASSES =
  'bg-primary text-primary-foreground [--civo-focus-ring:var(--civo-color-primary-foreground)] print:bg-transparent print:text-copy';

const OWN_VERTICAL_PADDING_RE = /(^|\s)!?p(?:y)?-/;

interface SectionProps extends HTMLAttributes<HTMLElement> {
  tone?: SectionTone | 'inverse';
}

/** Vertical section block with the standard section spacing token (`py-section`). */
export function Section({ tone = 'default', className, ...props }: SectionProps) {
  // `tailwind-merge` cannot recognize custom `py-section` colliding with `py-*` or `p-*`.
  const hasOwnPadding = className !== undefined && OWN_VERTICAL_PADDING_RE.test(className);
  return (
    <section
      className={cn(
        !hasOwnPadding && 'py-section',
        tone === 'inverse' ? INVERSE_CLASSES : sectionToneClass(tone),
        className,
      )}
      {...props}
    />
  );
}

interface PageHeadingProps extends HTMLAttributes<HTMLDivElement> {
  title: string;
  description?: string | undefined;
}

/** Canonical page-level heading group containing the page's single `<h1>` and optional lead text. */
export function PageHeading({ title, description, className, ...props }: PageHeadingProps) {
  return (
    <div className={cn('space-y-1', className)} {...props}>
      <h1 className="font-heading text-2xl font-semibold text-copy">{title}</h1>
      {description ? <p className="text-sm text-copy-muted">{description}</p> : null}
    </div>
  );
}

const EMPTY_STATE_VARIANTS = {
  plain: '',
  /** Inside a panel or list: a dashed outline marks where content will appear. */
  outlined: 'rounded-token border border-dashed border-border',
} as const;

interface EmptyStateProps extends HTMLAttributes<HTMLDivElement> {
  title: string;
  description?: string | undefined;
  action?: ReactNode;
  icon?: ReactNode;
  variant?: keyof typeof EMPTY_STATE_VARIANTS;
}

/** Centered empty-state placeholder with optional icon, description, and action. */
export function EmptyState({
  title,
  description,
  action,
  icon,
  variant = 'plain',
  className,
  ...props
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center gap-4 py-16 text-center',
        EMPTY_STATE_VARIANTS[variant],
        className,
      )}
      {...props}
    >
      {icon ? <span className="text-copy-muted">{icon}</span> : null}
      <div className="space-y-1">
        <p className="font-heading text-base font-semibold text-copy">{title}</p>
        {description ? <p className="max-w-sm text-sm text-copy-muted">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}

/** Shared by `SectionHeading` and `Rail`, so a section heading looks the same wherever it sits. */
export const SECTION_HEADING_CLASS = 'font-heading text-2xl font-semibold text-copy';

/** Heading of a content section on a public or canvas page (`<h2>`). */
export function SectionHeading({
  className,
  children,
  ...props
}: HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h2 className={cn('mb-6', SECTION_HEADING_CLASS, className)} {...props}>
      {children}
    </h2>
  );
}

const GRID_COLUMN_CLASSES = {
  1: 'grid-cols-1',
  2: 'grid-cols-1 @xl:grid-cols-2',
  3: 'grid-cols-1 @xl:grid-cols-2 @4xl:grid-cols-3',
  4: 'grid-cols-1 @xl:grid-cols-2 @4xl:grid-cols-4',
} as const;

export type GridColumns = keyof typeof GRID_COLUMN_CLASSES;

interface GridProps extends HTMLAttributes<HTMLElement> {
  columns: GridColumns;
  /** `ul`/`ol` when the children are `li` items of a list. */
  as?: 'div' | 'ul' | 'ol';
}

/** Container-query responsive card grid that adapts inside narrow builder canvases as well as viewports. */
export function Grid({ columns, as: Element = 'div', className, ...props }: GridProps) {
  return (
    <div className="@container">
      <Element className={cn('grid gap-4', GRID_COLUMN_CLASSES[columns], className)} {...props} />
    </div>
  );
}
