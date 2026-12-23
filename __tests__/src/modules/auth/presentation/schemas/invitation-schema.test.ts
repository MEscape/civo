import { describe, expect, it } from 'vitest';

import {
  acceptInvitationActionSchema,
  acceptInvitationSchema,
} from '@modules/auth/presentation/schemas/accept-invitation-schema';
import {
  parseAcceptInvitationPageParams,
  parseEmailVerifiedPageParams,
  parseResetPasswordPageParams,
  parseSignInPageParams,
} from '@modules/auth/presentation/schemas/page-params-schema';
import {
  inviteUserSchema,
  removeUserAccessSchema,
  revokeInvitationSchema,
  setUserAccessSchema,
  userListParamsSchema,
} from '@modules/auth/presentation/schemas/user-admin-schema';

const SITE_1 = '00000000-0000-4000-8000-000000000001';
const INVITE = {
  scope: 'website' as const,
  email: 'ada@example.org',
  role: 'viewer',
  tenantId: SITE_1,
};

describe('invitation boundary validation', () => {
  it('accepts token-only confirmation for an authenticated existing account', () => {
    expect(acceptInvitationSchema.safeParse({ token: 'token' }).success).toBe(true);
  });
  it('accepts the current website flow and normalizes uppercase website UUIDs to lowercase', () => {
    expect(inviteUserSchema.safeParse(INVITE).success).toBe(true);
    const parsed = inviteUserSchema.parse({ ...INVITE, tenantId: SITE_1.toUpperCase() });
    if (parsed.scope === 'website') {
      expect(parsed.tenantId).toBe(SITE_1);
    }
    expect(
      setUserAccessSchema.parse({
        userId: 'u1',
        tenantId: SITE_1.toUpperCase(),
        roles: ['viewer'],
        expectedRoles: [],
      }).tenantId,
    ).toBe(SITE_1);
    expect(
      removeUserAccessSchema.parse({
        userId: 'u1',
        tenantId: SITE_1.toUpperCase(),
        expectedRoles: ['viewer'],
      }).tenantId,
    ).toBe(SITE_1);
    expect(userListParamsSchema.parse({ website: SITE_1.toUpperCase() }).website).toBe(SITE_1);
  });

  it('refuses an invitation or a revocation that names no target', () => {
    const { tenantId, ...withoutTarget } = INVITE;
    expect(inviteUserSchema.safeParse(withoutTarget).success).toBe(false);
    expect(revokeInvitationSchema.safeParse({ invitationId: 'inv-1' }).success).toBe(false);
    expect(revokeInvitationSchema.safeParse({ invitationId: 'inv-1', tenantId }).success).toBe(
      true,
    );
    expect(
      revokeInvitationSchema.safeParse({ invitationId: 'inv-1', tenantId: 'platform' }).success,
    ).toBe(true);
  });

  it('accepts platform invitations without role or tenantId', () => {
    const platformInvite = { scope: 'platform' as const, email: 'ada@example.org' };
    expect(inviteUserSchema.safeParse(platformInvite).success).toBe(true);
  });

  it('rejects unknown or platform-wide roles', () => {
    for (const role of ['platform_admin', 'root', '', 'viewer,admin']) {
      expect(inviteUserSchema.safeParse({ ...INVITE, role }).success).toBe(false);
    }
  });

  it('rejects malformed target identifiers instead of truncating or normalizing them', () => {
    for (const tenantId of [
      '',
      'a'.repeat(64),
      ' site-1',
      'site-1 ',
      'site/1',
      ['site-1'],
      null,
      'platform',
      'unassigned',
    ]) {
      expect(inviteUserSchema.safeParse({ ...INVITE, tenantId }).success).toBe(false);
    }
  });

  it('bounds invitation tokens and keeps the submitted secret byte-for-byte', () => {
    const input = {
      token: 'Case_Sensitive-Token',
      name: 'Ada',
      password: 'a-long-password-1',
      confirmPassword: 'a-long-password-1',
    };
    expect(acceptInvitationSchema.parse(input).token).toBe(input.token);
    expect(acceptInvitationSchema.safeParse({ ...input, token: '' }).success).toBe(false);
    expect(acceptInvitationSchema.safeParse({ ...input, token: 'a'.repeat(513) }).success).toBe(
      false,
    );
    expect(acceptInvitationSchema.safeParse({ ...input, token: 'bad/token!' }).success).toBe(false);
    expect(acceptInvitationSchema.safeParse({ token: 'token', name: 'Ada' }).success).toBe(false);
    expect(
      acceptInvitationActionSchema.safeParse({ token: 'token', password: 'a-long-password-1' })
        .success,
    ).toBe(false);
    expect(
      acceptInvitationActionSchema.safeParse({
        token: 'Case_Sensitive-Token',
        name: 'Ada',
        password: 'a-long-password-1',
      }).success,
    ).toBe(true);
  });

  it('falls back safely when page params are not plain objects', () => {
    for (const raw of [null, undefined, 'bad', 42, []]) {
      expect(parseSignInPageParams(raw)).toEqual({ returnTo: undefined });
      expect(parseResetPasswordPageParams(raw)).toEqual({ token: undefined });
      expect(parseAcceptInvitationPageParams(raw)).toEqual({ token: undefined });
      expect(parseEmailVerifiedPageParams(raw)).toEqual({
        hasFailed: false,
        invitationToken: undefined,
      });
    }
  });
});
