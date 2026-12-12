'use client';

import { Alert, AlertDescription, AlertTitle } from '@components/ui/alert';
import { Button } from '@components/ui/button';

export function ExternalMapConsentBanner({
  title,
  description,
  actionLabel,
  onAllow,
}: {
  readonly title: string;
  readonly description: string;
  readonly actionLabel: string;
  readonly onAllow: () => void;
}) {
  return (
    <Alert variant="info" role="status">
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription className="mt-1 space-y-3">
        <p>{description}</p>
        <Button type="button" variant="outline" size="sm" onClick={onAllow}>
          {actionLabel}
        </Button>
      </AlertDescription>
    </Alert>
  );
}
