import { describe, expect, it } from 'vitest';

import {
  ACCESSIBILITY_METHODS,
  ACCESSIBILITY_STATUSES,
  BUNDESLAND_CODES,
  isAccessibilityMethod,
  isAccessibilityStatus,
  isBundeslandCode,
  isJurisdictionCountry,
  isLegalDocumentKind,
  isLegalEntityKind,
  JURISDICTION_COUNTRIES,
  LEGAL_DOCUMENT_KINDS,
  LEGAL_ENTITY_KINDS,
  resolveApplicableJurisdictionLayers,
} from '@modules/legal/domain/models/jurisdiction';

describe('legal jurisdiction resolution', () => {
  it('activates global, EU, federal Germany, and Bundesland layers for DE', () => {
    expect(resolveApplicableJurisdictionLayers('DE-BY')).toEqual({
      globalBaseline: true,
      euFramework: true,
      federalGermany: true,
      bundesland: 'DE-BY',
    });
  });

  it('validates all enum type guards strictly', () => {
    for (const c of JURISDICTION_COUNTRIES) {
      expect(isJurisdictionCountry(c)).toBe(true);
    }
    for (const b of BUNDESLAND_CODES) {
      expect(isBundeslandCode(b)).toBe(true);
    }
    for (const k of LEGAL_ENTITY_KINDS) {
      expect(isLegalEntityKind(k)).toBe(true);
    }
    for (const s of ACCESSIBILITY_STATUSES) {
      expect(isAccessibilityStatus(s)).toBe(true);
    }
    for (const m of ACCESSIBILITY_METHODS) {
      expect(isAccessibilityMethod(m)).toBe(true);
    }
    for (const d of LEGAL_DOCUMENT_KINDS) {
      expect(isLegalDocumentKind(d)).toBe(true);
    }

    expect(isJurisdictionCountry('FR')).toBe(false);
    expect(isBundeslandCode('DE-XX')).toBe(false);
    expect(isLegalEntityKind('ngo')).toBe(false);
    expect(isAccessibilityStatus('unknown')).toBe(false);
    expect(isAccessibilityMethod('guess')).toBe(false);
    expect(isLegalDocumentKind('faq')).toBe(false);
    expect(isBundeslandCode(42)).toBe(false);
  });
});
