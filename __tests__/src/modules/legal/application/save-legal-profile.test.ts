import { describe, expect, it } from 'vitest';

import { SaveLegalProfile } from '@modules/legal/application/commands/save-legal-profile';

import { rateLimitedError } from '@lib/errors';
import { errAsync } from '@lib/result';

import {
  TEST_WEBSITE_ID,
  makeAllowLimiter,
  makeLegalAccess,
  makeLegalAuditLog,
  makeProfileRepository,
  makeStoredLegalProfile,
} from '../support/legal-fixtures';

describe('SaveLegalProfile', () => {
  const validDraft = makeStoredLegalProfile({
    organizationName: 'Stadt Würzburg',
    country: 'DE',
    bundesland: 'DE-BY',
    entityKind: 'public_body',
  });

  it('authorizes website.update, persists validated legal fields, and records an audit event', async () => {
    const repo = makeProfileRepository(null);
    const audit = makeLegalAuditLog();
    const cmd = new SaveLegalProfile({
      access: makeLegalAccess(true),
      profiles: repo,
      audit,
      rateLimiter: makeAllowLimiter(),
    });

    const result = await cmd.execute({
      ...validDraft,
      websiteId: TEST_WEBSITE_ID,
      email: 'info@testburg.de',
    });

    expect(result.isOk()).toBe(true);
    expect(repo.current()?.email).toBe('info@testburg.de');
    expect(audit.events).toHaveLength(1);
    expect(audit.events[0]?.type).toBe('legal.profile_updated');
  });

  it('refuses unauthorized actors without persisting or auditing', async () => {
    const repo = makeProfileRepository(null);
    const audit = makeLegalAuditLog();
    const cmd = new SaveLegalProfile({
      access: makeLegalAccess(false),
      profiles: repo,
      audit,
      rateLimiter: makeAllowLimiter(),
    });

    const result = await cmd.execute({ ...validDraft, websiteId: TEST_WEBSITE_ID });

    expect(result.isErr()).toBe(true);
    if (result.isErr()) {
      expect(result.error.kind).toBe('forbidden');
    }
    expect(repo.current()).toBeNull();
    expect(audit.events).toHaveLength(0);
  });

  it('rejects rate-limited writes and validation failures before persistence', async () => {
    const repo = makeProfileRepository(null);
    const audit = makeLegalAuditLog();
    const limited = new SaveLegalProfile({
      access: makeLegalAccess(true),
      profiles: repo,
      audit,
      rateLimiter: {
        enforce: () => errAsync(rateLimitedError('legal.rate_limited', 'Slow down', 30)),
        enforceAll: () => errAsync(rateLimitedError('legal.rate_limited', 'Slow down', 30)),
      },
    });
    const rlResult = await limited.execute({ ...validDraft, websiteId: TEST_WEBSITE_ID });
    expect(rlResult.isErr()).toBe(true);
    if (rlResult.isErr()) {
      expect(rlResult.error.kind).toBe('rate_limited');
    }

    const invalid = new SaveLegalProfile({
      access: makeLegalAccess(true),
      profiles: repo,
      audit,
      rateLimiter: makeAllowLimiter(),
    });
    const valResult = await invalid.execute({
      ...validDraft,
      websiteId: TEST_WEBSITE_ID,
      organizationName: '',
    });
    expect(valResult.isErr()).toBe(true);
    if (valResult.isErr()) {
      expect(valResult.error.kind).toBe('validation');
    }
    expect(audit.events).toHaveLength(0);
  });
});
