'use client';

import { useRef, useState, useTransition } from 'react';

import { Button } from '@components/ui/button';
import type { ButtonProps } from '@components/ui/button';

import { useRouter } from '@i18n';

import { useTranslations } from '@i18n/client';

import { signOutAction } from '../../actions/sign-out-action';
import { authRoutes } from '../../routes';

export function SignOutButton({
  onClick,
  ...props
}: Pick<ButtonProps, 'variant' | 'className' | 'onClick'>) {
  const t = useTranslations('auth');
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [hasFailed, setHasFailed] = useState(false);
  const submitting = useRef(false);
  const label = isPending ? t('signOut.pending') : t('signOut.label');

  function handleClick() {
    if (submitting.current) {
      return;
    }
    submitting.current = true;
    setHasFailed(false);
    startTransition(async () => {
      try {
        const result = await signOutAction();
        // A failed sign-out must not look like a successful one: stay put so the user can retry.
        if (!result.ok) {
          setHasFailed(true);
          submitting.current = false;
          return;
        }
        // The action revalidated the layout, so the sign-in page is fetched fresh: no extra refresh.
        router.push(authRoutes.signIn());
      } catch {
        setHasFailed(true);
        submitting.current = false;
      }
    });
  }

  return (
    <Button
      type="button"
      variant="outline"
      {...props}
      disabled={isPending}
      aria-busy={isPending}
      // Ends the visit, so a page with unsaved work asks first (`useUnsavedNavigationGuard`).
      data-navigation-guard-leaves=""
      onClick={(event) => {
        onClick?.(event);
        if (event.defaultPrevented) {
          return;
        }
        handleClick();
      }}
    >
      {hasFailed ? t('signOut.failed') : label}
    </Button>
  );
}
