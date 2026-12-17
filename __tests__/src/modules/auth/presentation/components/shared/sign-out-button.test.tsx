import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { signOutAction } from '@modules/auth/presentation/actions/sign-out-action';
import { SignOutButton } from '@modules/auth/presentation/components/shared/sign-out-button';
import en from '@modules/auth/presentation/i18n/en.json';

const push = vi.hoisted(() => vi.fn());
vi.mock('@i18n', () => ({ useRouter: () => ({ push }) }));
vi.mock('@modules/auth/presentation/actions/sign-out-action', () => ({ signOutAction: vi.fn() }));

beforeEach(() => {
  vi.resetAllMocks();
});

function show() {
  render(
    <NextIntlClientProvider locale="en" messages={en} timeZone="UTC">
      <SignOutButton />
    </NextIntlClientProvider>,
  );
}

describe('SignOutButton', () => {
  it('ignores rapid repeat clicks while sign-out is in flight', async () => {
    let finish: ((value: { ok: true; data: undefined }) => void) | undefined;
    vi.mocked(signOutAction).mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );

    show();
    const button = screen.getByRole('button', { name: en.auth.signOut.label });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(signOutAction).toHaveBeenCalledTimes(1);

    finish?.({ ok: true, data: undefined });
    await waitFor(() => {
      expect(push).toHaveBeenCalledWith('/sign-in');
    });
  });

  it('shows failure label without nesting an invalid alert role inside the button and allows retry', async () => {
    vi.mocked(signOutAction)
      .mockResolvedValueOnce({
        ok: false,
        error: { code: 'auth.provider_failed', message: 'Failed' },
      })
      .mockResolvedValueOnce({ ok: true, data: undefined });

    show();
    const button = screen.getByRole('button', { name: en.auth.signOut.label });
    fireEvent.click(button);

    await waitFor(() => expect(button).toHaveTextContent(en.auth.signOut.failed));
    expect(button.querySelector('[role="alert"]')).toBeNull();
    expect(push).not.toHaveBeenCalled();

    fireEvent.click(button);
    await waitFor(() => {
      expect(push).toHaveBeenCalledWith('/sign-in');
    });
    expect(signOutAction).toHaveBeenCalledTimes(2);
  });
});
