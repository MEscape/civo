import { trimToNull } from '@lib/utils';

import {
  NORTH_BUNDESLAND_FRAMEWORKS,
  type AuthorityContact,
  type BundeslandLegalFramework,
} from './bundesland-authorities-north';
import { FEDERAL_AUTHORITIES, SOUTH_BUNDESLAND_FRAMEWORKS } from './bundesland-authorities-south';

import type { BundeslandCode, JurisdictionCountry, LegalEntityKind } from './jurisdiction';

export type { AuthorityContact, BundeslandLegalFramework };

export const BUNDESLAND_AUTHORITIES: Readonly<Record<BundeslandCode, BundeslandLegalFramework>> = {
  ...NORTH_BUNDESLAND_FRAMEWORKS,
  ...SOUTH_BUNDESLAND_FRAMEWORKS,
};

export function getBundeslandAuthority(code: BundeslandCode): BundeslandLegalFramework {
  return BUNDESLAND_AUTHORITIES[code];
}

export interface ResolvedSupervisoryAuthorities {
  readonly dataProtectionAuthority: AuthorityContact;
  readonly accessibilityEnforcementBody: AuthorityContact;
  readonly accessibilityConciliationBody: AuthorityContact | null;
  readonly bfsgMarketSurveillanceBody: AuthorityContact | null;
  readonly federalDataProtectionAuthority: AuthorityContact | null;
  readonly supervisoryNoteOverride: string | null;
}

export interface SupervisoryAuthorityQuery {
  readonly country: JurisdictionCountry;
  readonly bundesland: BundeslandCode;
  readonly entityKind: LegalEntityKind;
  readonly supervisoryAuthorityOverride: string | null;
}

/**
 * Resolves the statutory German data protection authority and accessibility enforcement /
 * market-surveillance authorities for a Bundesland and entity-kind combination.
 *
 * In Bavaria (`DE-BY`), public authorities fall under BayLfD while private organizations fall under BayLDA.
 */
export function resolveSupervisoryAuthorities(
  query: SupervisoryAuthorityQuery,
): ResolvedSupervisoryAuthorities {
  const { bundesland, entityKind, supervisoryAuthorityOverride } = query;
  const override = trimToNull(supervisoryAuthorityOverride);
  const land = getBundeslandAuthority(bundesland);
  const isPrivate = entityKind === 'private_organization';
  const dataProtectionAuthority =
    isPrivate && land.privateDpa !== null ? land.privateDpa : land.publicDpa;

  return {
    dataProtectionAuthority,
    accessibilityEnforcementBody: land.accessibilityEnforcementBody,
    accessibilityConciliationBody: isPrivate ? FEDERAL_AUTHORITIES.schlichtungsstelleBgg : null,
    bfsgMarketSurveillanceBody: isPrivate ? FEDERAL_AUTHORITIES.mlbfBfsg : null,
    federalDataProtectionAuthority: FEDERAL_AUTHORITIES.bfdi,
    supervisoryNoteOverride: override,
  };
}
