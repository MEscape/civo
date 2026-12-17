'use client';

import { AppRouteError, type RouteErrorBoundaryProps } from '@/app/_components/app-route-error';

export default function PublicError({ error, retry }: RouteErrorBoundaryProps) {
  return <AppRouteError error={error} retry={retry} />;
}
