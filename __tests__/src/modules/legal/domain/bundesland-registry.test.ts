import { describe, expect, it } from 'vitest';

import {
  BUNDESLAND_AUTHORITIES,
  getBundeslandAuthority,
  resolveSupervisoryAuthorities,
} from '@modules/legal/domain/models/bundesland-registry';
import { BUNDESLAND_CODES } from '@modules/legal/domain/models/jurisdiction';

describe('16-Bundesländer authority & statute registry', () => {
  it('contains complete primary-source metadata for all 16 German Bundesländer', () => {
    expect(BUNDESLAND_CODES).toHaveLength(16);
    for (const code of BUNDESLAND_CODES) {
      const framework = getBundeslandAuthority(code);
      expect(framework.code).toBe(code);
      expect(framework.dataProtectionAct.length).toBeGreaterThan(2);
      expect(framework.accessibilityAct.length).toBeGreaterThan(2);
      expect(framework.publicBodyLegalBasisSection.length).toBeGreaterThan(2);
      expect(framework.publicDpa.email).toContain('@');
      expect(framework.accessibilityEnforcementBody.email).toContain('@');
      expect(BUNDESLAND_AUTHORITIES[code]).toEqual(framework);
    }
    expect(BUNDESLAND_AUTHORITIES['DE-BY'].accessibilityAct).toBe('BayBGG & BayDiV');
    expect(BUNDESLAND_AUTHORITIES['DE-HE'].accessibilityAct).toBe('HessBGG & HVBIT');
    expect(BUNDESLAND_AUTHORITIES['DE-SN'].dataProtectionAct).toBe('SächsDSDG');
    expect(BUNDESLAND_AUTHORITIES['DE-TH'].accessibilityAct).toBe('ThürBarrWebG & ThürBITVO');
  });

  it('splits Bavarian supervision (DE-BY) between BayLfD for public bodies and BayLDA for private organizations', () => {
    const publicAuthorities = resolveSupervisoryAuthorities({
      country: 'DE',
      bundesland: 'DE-BY',
      entityKind: 'public_body',
      supervisoryAuthorityOverride: null,
    });
    expect(publicAuthorities.dataProtectionAuthority.shortName).toBe('BayLfD');
    expect(publicAuthorities.accessibilityEnforcementBody.shortName).toBe(
      'LDBV Durchsetzungsstelle Bayern',
    );
    expect(publicAuthorities.accessibilityConciliationBody).toBeNull();
    expect(publicAuthorities.bfsgMarketSurveillanceBody).toBeNull();

    const privateAuthorities = resolveSupervisoryAuthorities({
      country: 'DE',
      bundesland: 'DE-BY',
      entityKind: 'private_organization',
      supervisoryAuthorityOverride: '  Regierung von Unterfranken  ',
    });
    expect(privateAuthorities.dataProtectionAuthority.shortName).toBe('BayLDA');
    expect(privateAuthorities.supervisoryNoteOverride).toBe('Regierung von Unterfranken');
    expect(privateAuthorities.bfsgMarketSurveillanceBody?.shortName).toBe('MLBF AöR');
    expect(privateAuthorities.accessibilityConciliationBody?.shortName).toBe(
      'Schlichtungsstelle BGG',
    );
  });
});
