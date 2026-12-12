import { describe, expect, it } from 'vitest';

import { ProvisionInitialLegalProfile } from '@modules/legal/application/commands/provision-initial-legal-profile';

import {
  TEST_TENANT_ID,
  TEST_WEBSITE_ID,
  makeLegalAuditLog,
  makeProfileRepository,
} from '../support/legal-fixtures';

describe('ProvisionInitialLegalProfile', () => {
  it('persists conservative jurisdiction defaults and records a system audit event', async () => {
    const profiles = makeProfileRepository(null);
    const audit = makeLegalAuditLog();
    const command = new ProvisionInitialLegalProfile({
      profiles,
      audit,
    });

    const result = await command.execute({
      tenantId: TEST_TENANT_ID,
      websiteId: TEST_WEBSITE_ID,
      organizationName: 'Test GmbH',
      country: 'DE',
      bundesland: 'DE-BE',
      entityKind: 'private_organization',
    });

    expect(result.isOk()).toBe(true);
    if (result.isOk()) {
      expect(result.value.organizationName).toBe('Test GmbH');
      expect(result.value.legalForm).toBe('GmbH');
      expect(result.value.bundesland).toBe('DE-BE');
      expect(result.value.externalMapsEnabled).toBe(false);
    }
    expect(profiles.current()).not.toBeNull();
    expect(audit.events).toEqual([
      {
        type: 'legal.profile_provisioned',
        websiteId: TEST_WEBSITE_ID,
        tenantId: TEST_TENANT_ID,
        country: 'DE',
        bundesland: 'DE-BE',
        entityKind: 'private_organization',
      },
    ]);
  });

  it('rejects an invalid website id without writing', async () => {
    const profiles = makeProfileRepository(null);
    const audit = makeLegalAuditLog();
    const command = new ProvisionInitialLegalProfile({
      profiles,
      audit,
    });

    const result = await command.execute({
      tenantId: TEST_TENANT_ID,
      websiteId: '',
      organizationName: 'Gemeinde Test',
      country: 'DE',
      bundesland: 'DE-BY',
      entityKind: 'public_body',
    });

    expect(result.isErr()).toBe(true);
    expect(profiles.current()).toBeNull();
    expect(audit.events).toEqual([]);
  });
});
