import { Skeleton } from '@components/ui/skeleton';

import { cn } from '@lib/utils';

import { PANEL, ScreenSkeleton } from './booking-skeleton-parts';

const FIELDS = ['a', 'b', 'c', 'd'] as const;

/**
 * Booking form placeholder: breadcrumb, heading, optional wizard step bar (`steps`: 5 for a
 * location or service, 3 for a resource, 0 for single-part edit), and two-column field panel.
 */
export function BookingFormPageSkeleton({
  steps = 5,
  hasDescription = true,
}: {
  readonly steps?: number;
  /** Making a new location or service has no line of text under its heading. */
  readonly hasDescription?: boolean;
}) {
  const stepCount = Math.max(0, Math.floor(steps));
  return (
    <ScreenSkeleton hasCrumbs hasDescription={hasDescription}>
      <div className="space-y-6">
        {stepCount > 0 && (
          <div className="@container">
            <div className="flex items-center">
              {Array.from({ length: stepCount }, (_, index) => (
                <div
                  key={index}
                  className="flex min-w-0 flex-1 items-center gap-2 after:mx-2 after:h-0.5 after:flex-1 after:bg-border last:flex-none last:after:hidden"
                >
                  <Skeleton className="size-8 shrink-0 rounded-full" />
                  <Skeleton className={cn('h-4 min-w-0 w-20', index > 0 && 'hidden @2xl:block')} />
                </div>
              ))}
            </div>
          </div>
        )}
        <div className={PANEL}>
          <div className="space-y-3 border-b border-border bg-canvas px-4 py-3">
            <div className="flex items-center justify-between">
              <Skeleton className="h-6 w-32" />
              {stepCount > 0 && <Skeleton className="h-4 w-20" />}
            </div>
            {stepCount > 0 && <Skeleton className="h-1 w-full" />}
          </div>
          <div className="grid gap-x-8 gap-y-6 p-4 sm:p-6 lg:grid-cols-2">
            {[0, 1].map((column) => (
              <div key={column} className="space-y-6">
                <Skeleton className="h-4 w-28" />
                {FIELDS.map((field) => (
                  <div key={field} className="space-y-2">
                    <Skeleton className="h-4 w-32" />
                    <Skeleton className="h-9 w-full" />
                    <Skeleton className="h-3 w-3/4" />
                  </div>
                ))}
              </div>
            ))}
          </div>
          <div className="flex justify-end gap-3 border-t border-border bg-canvas px-4 py-3">
            <Skeleton className="h-9 w-20" />
            <Skeleton className="h-9 w-32" />
          </div>
        </div>
      </div>
    </ScreenSkeleton>
  );
}
