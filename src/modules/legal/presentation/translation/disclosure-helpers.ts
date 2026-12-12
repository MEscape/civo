import type { ComponentLegalRequirementId } from '@modules/component-platform';

import { CAPABILITY_MESSAGE_KEYS } from '../messages/message-keys';

import type { LegalTranslator } from './translator';
import type { LegalEntityKind } from '../../application/contracts/legal-constraints';
import type { LegalHostingDisclosure } from '../../application/contracts/legal-views';

export type CapabilityBasisMessageKey =
  (typeof CAPABILITY_MESSAGE_KEYS)[ComponentLegalRequirementId]['basisPublic' | 'basisPrivate'];

/** Resolves legal basis translation key for one capability and organization legal status. */
export function capabilityBasisKey(
  capability: ComponentLegalRequirementId,
  entityKind: LegalEntityKind,
): CapabilityBasisMessageKey {
  const keys = CAPABILITY_MESSAGE_KEYS[capability];
  return entityKind === 'public_body' ? keys.basisPublic : keys.basisPrivate;
}

/** Returns explicitly configured infrastructure disclosures, or localized defaults when unset. */
export function localizeInfrastructureDefaults(
  infrastructure: LegalHostingDisclosure | null,
  translate: LegalTranslator,
): LegalHostingDisclosure {
  if (infrastructure !== null) {
    return infrastructure;
  }
  return {
    hostingProvider: translate('infrastructure.defaults.hostingProvider'),
    hostingRegion: translate('infrastructure.defaults.hostingRegion'),
    hostingCountry: translate('infrastructure.defaults.hostingCountry'),
    hostingSafeguards: translate('infrastructure.defaults.hostingSafeguards'),
    cdnProvider: translate('infrastructure.defaults.cdnProvider'),
    cdnRegion: translate('infrastructure.defaults.cdnRegion'),
    cdnSafeguards: translate('infrastructure.defaults.cdnSafeguards'),
    databaseProvider: translate('infrastructure.defaults.databaseProvider'),
    databaseRegion: translate('infrastructure.defaults.databaseRegion'),
    storageProvider: translate('infrastructure.defaults.storageProvider'),
    storageRegion: translate('infrastructure.defaults.storageRegion'),
    redisProvider: translate('infrastructure.defaults.redisProvider'),
    redisRegion: translate('infrastructure.defaults.redisRegion'),
    mailProviderName: translate('infrastructure.defaults.mailProviderName'),
    mailRegion: translate('infrastructure.defaults.mailRegion'),
  };
}
