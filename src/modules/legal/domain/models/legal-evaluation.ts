import type { ComponentLegalRequirementId } from '@modules/component-platform';

import { trimToNull } from '@lib/utils';

import {
  resolveSupervisoryAuthorities,
  type ResolvedSupervisoryAuthorities,
} from './bundesland-registry';
import {
  resolveApplicableJurisdictionLayers,
  type ApplicableJurisdictionLayers,
} from './jurisdiction';
import {
  collectRequiredActions,
  type RequiredLegalAction,
  type RequiredLegalActionSeverity,
} from './legal-required-actions';
import { LEGAL_CAPABILITY_RULES, type CapabilityLegalRule } from './legal-requirement-catalog';

import type { LegalProfileFields } from './legal-profile';

export type { RequiredLegalAction, RequiredLegalActionSeverity };

export const CONSENT_CATEGORY_KEYS = [
  'essential',
  'external_maps',
  'analytics',
  'telemetry_replay',
  'marketing',
] as const;
export type ConsentCategoryKey = (typeof CONSENT_CATEGORY_KEYS)[number];

export interface PageLegalCapabilities {
  readonly pageId: string;
  readonly path: string;
  readonly title: string;
  readonly capabilities: readonly ComponentLegalRequirementId[];
}

export interface ActiveLegalCapability {
  readonly capability: ComponentLegalRequirementId;
  readonly pagePaths: readonly string[];
  readonly rule: CapabilityLegalRule;
}

export interface DerivedConsentCategoryConfig {
  readonly key: ConsentCategoryKey;
  readonly required: boolean;
  readonly enabled: boolean;
  readonly providers: readonly string[];
}

export interface DerivedConsentConfig {
  readonly requiresConsentBanner: boolean;
  readonly consentVersionHash: string;
  readonly categories: readonly DerivedConsentCategoryConfig[];
}

export interface WebsiteLegalEvaluation {
  readonly jurisdiction: ApplicableJurisdictionLayers;
  readonly authorities: ResolvedSupervisoryAuthorities;
  readonly activeCapabilities: readonly ActiveLegalCapability[];
  readonly requiresMstvEditorialLead: boolean;
  readonly requiresBfsgDisclosure: boolean;
  readonly requiresExternalMapDisclosure: boolean;
  readonly consentConfig: DerivedConsentConfig;
  readonly requiredActions: readonly RequiredLegalAction[];
  readonly blockingCount: number;
  readonly warningCount: number;
}

const FNV_OFFSET_BASIS = 0x811c9dc5;
const FNV_PRIME = 0x01000193;
const HEX_RADIX = 16;
const HEX_PAD_WIDTH = 8;

function stableHash(input: string): string {
  // Pure FNV-1a 32-bit hex digest keeps domain evaluation free of `node:crypto`.
  let hash = FNV_OFFSET_BASIS;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, FNV_PRIME);
  }
  return `v1-${(hash >>> 0).toString(HEX_RADIX).padStart(HEX_PAD_WIDTH, '0')}`;
}

const MAP_CAPABILITIES: ReadonlySet<ComponentLegalRequirementId> = new Set([
  'external_map_tiles',
  'third_party_geolocation',
]);

function aggregateCapabilities(
  pages: readonly PageLegalCapabilities[],
): readonly ActiveLegalCapability[] {
  const byCapability = new Map<ComponentLegalRequirementId, Set<string>>();
  for (const page of pages) {
    for (const capability of page.capabilities) {
      const existing = byCapability.get(capability) ?? new Set<string>();
      existing.add(page.path);
      byCapability.set(capability, existing);
    }
  }
  return Array.from(byCapability.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([capability, paths]) => ({
      capability,
      pagePaths: Array.from(paths).sort(),
      rule: LEGAL_CAPABILITY_RULES[capability],
    }));
}

function resolveAnalyticsProviders(profile: LegalProfileFields): readonly string[] {
  if (!profile.analyticsEnabled) {
    return [];
  }
  const provider = trimToNull(profile.analyticsProvider);
  return provider !== null ? [provider] : [];
}

export interface LegalEvaluationOptions {
  readonly runtimeExternalMapsAllowed: boolean;
  readonly websiteScope?: string | undefined;
}

export function evaluateWebsiteLegalCompliance(
  profile: LegalProfileFields,
  pages: readonly PageLegalCapabilities[],
  options: LegalEvaluationOptions,
): WebsiteLegalEvaluation {
  const { runtimeExternalMapsAllowed, websiteScope } = options;
  const jurisdiction = resolveApplicableJurisdictionLayers(profile.bundesland);
  const authorities = resolveSupervisoryAuthorities({
    country: profile.country,
    bundesland: profile.bundesland,
    entityKind: profile.entityKind,
    supervisoryAuthorityOverride: profile.supervisoryAuthorityOverride,
  });
  const aggregatedCapabilities = aggregateCapabilities(pages);
  const rawCapabilitySet = new Set(aggregatedCapabilities.map((item) => item.capability));

  const hasMapComponent =
    rawCapabilitySet.has('external_map_tiles') || rawCapabilitySet.has('third_party_geolocation');
  const requiresExternalMaps =
    hasMapComponent && profile.externalMapsEnabled && runtimeExternalMapsAllowed;
  const activeCapabilities = aggregatedCapabilities.filter(
    (item) => requiresExternalMaps || !MAP_CAPABILITIES.has(item.capability),
  );
  const capabilitySet = new Set(activeCapabilities.map((item) => item.capability));
  const requiresMstv = capabilitySet.has('editorial_press_mstv');
  const requiresBfsg =
    capabilitySet.has('bfsg_electronic_booking') && profile.entityKind === 'private_organization';

  const categories: DerivedConsentCategoryConfig[] = [
    { key: 'essential', required: true, enabled: true, providers: [] },
    {
      key: 'external_maps',
      required: false,
      enabled: requiresExternalMaps,
      providers: requiresExternalMaps ? ['Mapbox Inc. (USA)'] : [],
    },
    {
      key: 'analytics',
      required: false,
      enabled: profile.analyticsEnabled,
      providers: resolveAnalyticsProviders(profile),
    },
    {
      key: 'telemetry_replay',
      required: false,
      enabled: profile.sessionReplayEnabled,
      providers: [],
    },
    {
      key: 'marketing',
      required: false,
      enabled: profile.marketingPixelsEnabled,
      providers: [],
    },
  ];

  const requiresConsentBanner = categories.some(
    (category) => !category.required && category.enabled,
  );
  const signaturePayload = JSON.stringify({
    websiteScope: websiteScope ?? null,
    country: profile.country,
    bundesland: profile.bundesland,
    entityKind: profile.entityKind,
    capabilities: activeCapabilities.map((item) => item.capability),
    customProcessors: profile.customProcessors.map((proc) => ({
      id: proc.id,
      name: proc.name,
      country: proc.country,
      legalBasis: proc.legalBasis,
    })),
    categories,
  });

  const requiredActions = collectRequiredActions(profile, {
    requiresMstv,
    requiresBfsg,
    requiresExternalMaps,
  });

  return {
    jurisdiction,
    authorities,
    activeCapabilities,
    requiresMstvEditorialLead: requiresMstv,
    requiresBfsgDisclosure: requiresBfsg,
    requiresExternalMapDisclosure: requiresExternalMaps,
    consentConfig: {
      requiresConsentBanner,
      consentVersionHash: stableHash(signaturePayload),
      categories,
    },
    requiredActions,
    blockingCount: requiredActions.filter((action) => action.severity === 'blocking').length,
    warningCount: requiredActions.filter((action) => action.severity === 'warning').length,
  };
}
