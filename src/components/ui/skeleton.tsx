import type { HTMLAttributes } from 'react';

import { cn } from '@lib/utils';

/**
 * Animated loading placeholder in the theme's border token. Decorative and hidden from assistive
 * technology; the enclosing region marks itself `aria-busy` and announces loading once.
 */
function Skeleton({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('animate-pulse rounded-token bg-border motion-reduce:animate-none', className)}
      aria-hidden="true"
      {...props}
    />
  );
}

export { Skeleton };
