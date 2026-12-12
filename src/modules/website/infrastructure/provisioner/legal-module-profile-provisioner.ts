import {
  isBundeslandCode,
  isJurisdictionCountry,
  isLegalEntityKind,
  type LegalProfileView,
  type ProvisionInitialLegalProfileError,
  type ProvisionInitialLegalProfileInput,
} from '@modules/legal';

import { errAsync, type AppResultAsync } from '@lib/result';

import { legalProfileProvisioningFailed } from '../../domain/errors/website-errors';

import type {
  LegalProfileProvisioner,
  LegalProfileProvisioningError,
  LegalProfileProvisioningInput,
} from '../../domain/ports/legal-profile-provisioner.port';

/**
 * The website module's ONLY server dependency on `@modules/legal`, through its
 * public API. Legal defaults, validation, and storage stay inside `@modules/legal`.
 */
export class LegalModuleProfileProvisioner implements LegalProfileProvisioner {
  constructor(
    private readonly provisionProfile: (
      input: ProvisionInitialLegalProfileInput,
    ) => AppResultAsync<LegalProfileView, ProvisionInitialLegalProfileError>,
  ) {}

  provision(
    input: LegalProfileProvisioningInput,
  ): AppResultAsync<void, LegalProfileProvisioningError> {
    const { country, bundesland, entityKind } = input.legal;
    if (
      !isJurisdictionCountry(country) ||
      !isBundeslandCode(bundesland) ||
      !isLegalEntityKind(entityKind)
    ) {
      return errAsync(legalProfileProvisioningFailed('Invalid initial legal jurisdiction.'));
    }

    return this.provisionProfile({
      tenantId: input.tenantId,
      websiteId: input.websiteId,
      organizationName: input.organizationName,
      country,
      bundesland,
      entityKind,
    })
      .map(() => undefined)
      .mapErr((cause) => legalProfileProvisioningFailed(cause));
  }
}
