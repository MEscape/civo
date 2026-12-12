import type { ComponentLegalRequirementId } from '@modules/component-platform';

export type ConsentCategory =
  'strictly_necessary' | 'external_media_maps' | 'analytics' | 'marketing';

export const THIRD_COUNTRY_TRANSFER_KINDS = ['mapbox_tiles', 'external_media'] as const;
export type ThirdCountryTransferKind = (typeof THIRD_COUNTRY_TRANSFER_KINDS)[number];

export interface CapabilityLegalRule {
  readonly capability: ComponentLegalRequirementId;
  readonly category: ConsentCategory;
  readonly requiresConsent: boolean;
  readonly requiresMstvResponsible: boolean;
  readonly requiresBfsgIfPrivate: boolean;
  readonly thirdCountryTransferKind: ThirdCountryTransferKind | null;
}

export const LEGAL_CAPABILITY_RULES: Readonly<
  Record<ComponentLegalRequirementId, CapabilityLegalRule>
> = {
  citizen_booking_form: {
    capability: 'citizen_booking_form',
    category: 'strictly_necessary',
    requiresConsent: false,
    requiresMstvResponsible: false,
    requiresBfsgIfPrivate: true,
    thirdCountryTransferKind: null,
  },
  transactional_email_notifications: {
    capability: 'transactional_email_notifications',
    category: 'strictly_necessary',
    requiresConsent: false,
    requiresMstvResponsible: false,
    requiresBfsgIfPrivate: false,
    thirdCountryTransferKind: null,
  },
  citizen_data_retention: {
    capability: 'citizen_data_retention',
    category: 'strictly_necessary',
    requiresConsent: false,
    requiresMstvResponsible: false,
    requiresBfsgIfPrivate: false,
    thirdCountryTransferKind: null,
  },
  bfsg_electronic_booking: {
    capability: 'bfsg_electronic_booking',
    category: 'strictly_necessary',
    requiresConsent: false,
    requiresMstvResponsible: false,
    requiresBfsgIfPrivate: true,
    thirdCountryTransferKind: null,
  },
  external_map_tiles: {
    capability: 'external_map_tiles',
    category: 'external_media_maps',
    requiresConsent: true,
    requiresMstvResponsible: false,
    requiresBfsgIfPrivate: false,
    thirdCountryTransferKind: 'mapbox_tiles',
  },
  third_party_geolocation: {
    capability: 'third_party_geolocation',
    category: 'external_media_maps',
    requiresConsent: true,
    requiresMstvResponsible: false,
    requiresBfsgIfPrivate: false,
    thirdCountryTransferKind: 'mapbox_tiles',
  },
  live_telemetry_feed: {
    capability: 'live_telemetry_feed',
    category: 'strictly_necessary',
    requiresConsent: false,
    requiresMstvResponsible: false,
    requiresBfsgIfPrivate: false,
    thirdCountryTransferKind: null,
  },
  editorial_press_mstv: {
    capability: 'editorial_press_mstv',
    category: 'strictly_necessary',
    requiresConsent: false,
    requiresMstvResponsible: true,
    requiresBfsgIfPrivate: false,
    thirdCountryTransferKind: null,
  },
  employee_contact_directory: {
    capability: 'employee_contact_directory',
    category: 'strictly_necessary',
    requiresConsent: false,
    requiresMstvResponsible: false,
    requiresBfsgIfPrivate: false,
    thirdCountryTransferKind: null,
  },
  external_media_load: {
    capability: 'external_media_load',
    category: 'external_media_maps',
    requiresConsent: false,
    requiresMstvResponsible: false,
    requiresBfsgIfPrivate: false,
    thirdCountryTransferKind: 'external_media',
  },
  external_links_notice: {
    capability: 'external_links_notice',
    category: 'strictly_necessary',
    requiresConsent: false,
    requiresMstvResponsible: false,
    requiresBfsgIfPrivate: false,
    thirdCountryTransferKind: null,
  },
  open_data_attribution: {
    capability: 'open_data_attribution',
    category: 'strictly_necessary',
    requiresConsent: false,
    requiresMstvResponsible: false,
    requiresBfsgIfPrivate: false,
    thirdCountryTransferKind: null,
  },
  public_officials_directory: {
    capability: 'public_officials_directory',
    category: 'strictly_necessary',
    requiresConsent: false,
    requiresMstvResponsible: false,
    requiresBfsgIfPrivate: false,
    thirdCountryTransferKind: null,
  },
};
