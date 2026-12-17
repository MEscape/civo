import { hasOwnKey } from '@lib/utils';

import { Icons } from './icons';

import type { IconName, IconProps } from '../../types/icons';

export interface DynamicIconProps extends IconProps {
  /** Icon name from content (`arrow-right`, `ArrowRight`, or `arrowRight`); untrusted, so unknown names fall back. */
  readonly name: string | undefined;
  readonly fallback: IconName;
}

function resolveIconKey(name: string | undefined, fallback: IconName): IconName {
  if (name === undefined) {
    return fallback;
  }
  const trimmed = name.trim();
  if (trimmed === '') {
    return fallback;
  }
  if (hasOwnKey(Icons, trimmed)) {
    return trimmed;
  }
  const fromKebab = trimmed
    .toLowerCase()
    .replace(/-([a-z0-9])/g, (_, char: string) => char.toUpperCase());
  if (hasOwnKey(Icons, fromKebab)) {
    return fromKebab;
  }
  const fromPascal = trimmed.charAt(0).toLowerCase() + trimmed.slice(1);
  if (hasOwnKey(Icons, fromPascal)) {
    return fromPascal;
  }
  return fallback;
}

/**
 * Renders an icon chosen by data rather than by code, e.g. a municipality's service list. Only
 * icons of this design system can be named, so content never injects markup.
 */
export function DynamicIcon({ name, fallback, ...props }: DynamicIconProps) {
  const Icon = Icons[resolveIconKey(name, fallback)];
  return <Icon {...props} />;
}
