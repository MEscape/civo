import type { ReactElement, SVGProps } from 'react';

import type { Icons } from '@components/icons/icons';

/**
 * Props for a raw SVG icon element.
 *
 * Spread onto every `<svg>` element in `components/icons/icons.tsx` so callers
 * can pass `className`, `aria-label`, `aria-hidden`, `width`, `height`, etc.
 * without a separate prop type per icon.
 *
 * Rule §13: `IconProps` is intentionally a thin alias — do not add custom
 * fields here. If a specific icon variant needs extra behavior, define a
 * richer component in `components/icons/icons.tsx` instead.
 */
export type IconProps = SVGProps<SVGSVGElement>;

/**
 * Callable type for any entry in the `Icons` map, e.g. `const icon: IconComponent = Icons.check`.
 * Prefer `IconComponent` over `React.FC<IconProps>` to keep icon signatures minimal and explicit.
 */
export type IconComponent = (props: IconProps) => ReactElement;

/**
 * Union of every icon key exported from `components/icons/icons.tsx`.
 *
 * Derived automatically so adding an icon broadens the union without editing this file.
 */
export type IconName = keyof typeof Icons;
