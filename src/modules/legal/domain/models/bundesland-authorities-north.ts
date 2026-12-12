import type { BundeslandCode } from './jurisdiction';

export interface AuthorityContact {
  readonly name: string;
  readonly shortName: string;
  readonly streetAddress: string;
  readonly phone: string;
  readonly email: string;
  readonly websiteUrl: string;
}

export interface BundeslandLegalFramework {
  readonly code: BundeslandCode;
  readonly dataProtectionAct: string;
  readonly publicBodyLegalBasisSection: string;
  readonly accessibilityAct: string;
  readonly publicDpa: AuthorityContact;
  readonly privateDpa: AuthorityContact | null;
  readonly accessibilityEnforcementBody: AuthorityContact;
}

export const NORTH_BUNDESLAND_FRAMEWORKS: Readonly<
  Record<
    'DE-BB' | 'DE-BE' | 'DE-HB' | 'DE-HH' | 'DE-MV' | 'DE-NI' | 'DE-NW' | 'DE-SH',
    BundeslandLegalFramework
  >
> = {
  'DE-BB': {
    code: 'DE-BB',
    dataProtectionAct: 'BbgDSG',
    publicBodyLegalBasisSection: '§ 5 Abs. 1 BbgDSG',
    accessibilityAct: 'BbgBGG & BbgBITV',
    publicDpa: {
      name: 'Die Landesbeauftragte für den Datenschutz und für das Recht auf Akteneinsicht Brandenburg',
      shortName: 'LDA Brandenburg',
      streetAddress: 'Stahnsdorfer Damm 77, 14532 Kleinmachnow',
      phone: '+49 33203 356-0',
      email: 'poststelle@lda.brandenburg.de',
      websiteUrl: 'https://www.lda.brandenburg.de',
    },
    privateDpa: null,
    accessibilityEnforcementBody: {
      name: 'Ministerium für Soziales, Gesundheit, Integration und Verbraucherschutz — Durchsetzungsstelle BbgBGG',
      shortName: 'Durchsetzungsstelle BbgBGG',
      streetAddress: 'Henning-von-Tresckow-Straße 2–13, 14467 Potsdam',
      phone: '+49 331 866-5048',
      email: 'Durchsetzungsstelle.BbgBGG@MSGIV.Brandenburg.de',
      websiteUrl: 'https://msgiv.brandenburg.de',
    },
  },
  'DE-BE': {
    code: 'DE-BE',
    dataProtectionAct: 'BlnDSG',
    publicBodyLegalBasisSection: '§ 3 BlnDSG',
    accessibilityAct: 'BIKTG Bln',
    publicDpa: {
      name: 'Berliner Beauftragte für Datenschutz und Informationsfreiheit',
      shortName: 'BlnBDI',
      streetAddress: 'Alt-Moabit 59–61, 10555 Berlin',
      phone: '+49 30 13889-0',
      email: 'mailbox@datenschutz-berlin.de',
      websiteUrl: 'https://www.datenschutz-berlin.de',
    },
    privateDpa: null,
    accessibilityEnforcementBody: {
      name: 'Senatskanzlei Berlin — Landesbeauftragte für digitale Barrierefreiheit',
      shortName: 'Landesbeauftragte digitale Barrierefreiheit Berlin',
      streetAddress: 'Jüdenstraße 1, 10178 Berlin',
      phone: '+49 30 9026-2672',
      email: 'digitale-barrierefreiheit@senatskanzlei.berlin.de',
      websiteUrl: 'https://www.berlin.de/moderne-verwaltung/barrierefreie-it/',
    },
  },
  'DE-HB': {
    code: 'DE-HB',
    dataProtectionAct: 'BremDSGVOAG',
    publicBodyLegalBasisSection: '§ 3 Abs. 1 BremDSGVOAG',
    accessibilityAct: 'BremBGG & BremBITV',
    publicDpa: {
      name: 'Die Landesbeauftragte für Datenschutz und Informationsfreiheit der Freien Hansestadt Bremen',
      shortName: 'LfDI Bremen',
      streetAddress: 'Arndtstraße 1, 27570 Bremerhaven',
      phone: '+49 471 596-2010',
      email: 'office@datenschutz.bremen.de',
      websiteUrl: 'https://www.datenschutz.bremen.de',
    },
    privateDpa: null,
    accessibilityEnforcementBody: {
      name: 'Zentralstelle für barrierefreie Informationstechnik Bremen — Durchsetzungsstelle BremBGG',
      shortName: 'Durchsetzungsstelle BremBGG',
      streetAddress: 'Contrescarpe 72, 28195 Bremen',
      phone: '+49 421 361-18187',
      email: 'barrierefreie-it@lbb.bremen.de',
      websiteUrl: 'https://www.behindertenbeauftragter.bremen.de',
    },
  },
  'DE-HH': {
    code: 'DE-HH',
    dataProtectionAct: 'HmbDSG',
    publicBodyLegalBasisSection: '§ 4 HmbDSG',
    accessibilityAct: 'HmbBGG & HmbBITVO',
    publicDpa: {
      name: 'Der Hamburgische Beauftragte für Datenschutz und Informationsfreiheit',
      shortName: 'HmbBfDI',
      streetAddress: 'Ludwig-Erhard-Straße 22, 20459 Hamburg',
      phone: '+49 40 42854-4040',
      email: 'mailbox@datenschutz.hamburg.de',
      websiteUrl: 'https://datenschutz-hamburg.de',
    },
    privateDpa: null,
    accessibilityEnforcementBody: {
      name: 'Senatskanzlei Hamburg — Ombudsstelle und Überwachungsstelle für barrierefreie IT (HmbBGG)',
      shortName: 'Ombudsstelle HmbBGG',
      streetAddress: 'Osterbekstraße 96, 22083 Hamburg',
      phone: '+49 40 42823-2057',
      email: 'ombudsstelle.barrierefreie-it@sk.hamburg.de',
      websiteUrl: 'https://www.hamburg.de/politik-und-verwaltung/beauftragte/barrierefreie-it',
    },
  },
  'DE-MV': {
    code: 'DE-MV',
    dataProtectionAct: 'DSG M-V',
    publicBodyLegalBasisSection: '§ 4 Abs. 1 DSG M-V',
    accessibilityAct: 'LBGG M-V & BITVO M-V',
    publicDpa: {
      name: 'Der Landesbeauftragte für Datenschutz und Informationsfreiheit Mecklenburg-Vorpommern',
      shortName: 'LfDI M-V',
      streetAddress: 'Schloss Schwerin, Lennéstraße 1, 19053 Schwerin',
      phone: '+49 385 59494-0',
      email: 'info@datenschutz-mv.de',
      websiteUrl: 'https://www.datenschutz-mv.de',
    },
    privateDpa: null,
    accessibilityEnforcementBody: {
      name: 'Ministerium für Soziales, Gesundheit und Sport M-V — Überwachungsstelle digitale Barrierefreiheit',
      shortName: 'Überwachungsstelle M-V',
      streetAddress: 'Werderstraße 124, 19055 Schwerin',
      phone: '+49 385 588-19346',
      email: 'ueberwachungsstelle@sm.mv-regierung.de',
      websiteUrl: 'https://www.regierung-mv.de',
    },
  },
  'DE-NI': {
    code: 'DE-NI',
    dataProtectionAct: 'NDSG',
    publicBodyLegalBasisSection: '§ 3 NDSG',
    accessibilityAct: 'NBGG & NBITV',
    publicDpa: {
      name: 'Die Landesbeauftragte für den Datenschutz Niedersachsen',
      shortName: 'LfD Niedersachsen',
      streetAddress: 'Prinzenstraße 5, 30159 Hannover',
      phone: '+49 511 120-4500',
      email: 'poststelle@lfd.niedersachsen.de',
      websiteUrl: 'https://lfd.niedersachsen.de',
    },
    privateDpa: null,
    accessibilityEnforcementBody: {
      name: 'Schlichtungsstelle nach § 9d NBGG (Landesbeauftragte für Menschen mit Behinderungen NI)',
      shortName: 'Schlichtungsstelle NBGG',
      streetAddress: 'Hannah-Arendt-Platz 2, 30159 Hannover',
      phone: '+49 511 120-4010',
      email: 'schlichtungsstelle@ms.niedersachsen.de',
      websiteUrl: 'https://www.behindertenbeauftragte-niedersachsen.de',
    },
  },
  'DE-NW': {
    code: 'DE-NW',
    dataProtectionAct: 'DSG NRW',
    publicBodyLegalBasisSection: '§ 3 Abs. 1 DSG NRW',
    accessibilityAct: 'BGG NRW & BITV NRW',
    publicDpa: {
      name: 'Landesbeauftragte für Datenschutz und Informationsfreiheit Nordrhein-Westfalen',
      shortName: 'LDI NRW',
      streetAddress: 'Kavalleriestraße 2–4, 40213 Düsseldorf',
      phone: '+49 211 38424-0',
      email: 'poststelle@ldi.nrw.de',
      websiteUrl: 'https://www.ldi.nrw.de',
    },
    privateDpa: null,
    accessibilityEnforcementBody: {
      name: 'Ombudsstelle für barrierefreie Informationstechnik des Landes Nordrhein-Westfalen',
      shortName: 'Ombudsstelle BITV NRW',
      streetAddress: 'Fürstenwall 25, 40219 Düsseldorf',
      phone: '+49 211 855-3451',
      email: 'ombudsstelle-barrierefreie-it@mags.nrw.de',
      websiteUrl: 'https://www.mags.nrw',
    },
  },
  'DE-SH': {
    code: 'DE-SH',
    dataProtectionAct: 'LDSG SH',
    publicBodyLegalBasisSection: '§ 3 Abs. 1 LDSG SH',
    accessibilityAct: 'LBGG SH & BITV SH',
    publicDpa: {
      name: 'Unabhängiges Landeszentrum für Datenschutz Schleswig-Holstein',
      shortName: 'ULD Schleswig-Holstein',
      streetAddress: 'Holstenstraße 98, 24103 Kiel',
      phone: '+49 431 988-1200',
      email: 'mail@datenschutzzentrum.de',
      websiteUrl: 'https://www.datenschutzzentrum.de',
    },
    privateDpa: null,
    accessibilityEnforcementBody: {
      name: 'Beschwerdestelle für Barrieren bei Informationstechnik (Landesbeauftragter für Menschen mit Behinderungen SH)',
      shortName: 'Beschwerdestelle LBGG SH',
      streetAddress: 'Karolinenweg 1, 24105 Kiel',
      phone: '+49 431 988-1620',
      email: 'bbit@landtag.ltsh.de',
      websiteUrl: 'https://www.schleswig-holstein.de',
    },
  },
};
