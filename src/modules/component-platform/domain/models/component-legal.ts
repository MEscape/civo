/**
 * Declarative legal capability identifiers emitted by page components.
 * Components declare *what* technical/personal-data capability they introduce;
 * the Legal module owns statutory interpretation, lawful bases, disclosures,
 * consent requirements, and compliance actions.
 */
export const COMPONENT_LEGAL_REQUIREMENT_IDS = [
  'citizen_booking_form',
  'transactional_email_notifications',
  'citizen_data_retention',
  'bfsg_electronic_booking',
  'external_map_tiles',
  'third_party_geolocation',
  'live_telemetry_feed',
  'editorial_press_mstv',
  'employee_contact_directory',
  'public_officials_directory',
  'external_media_load',
  'external_links_notice',
  'open_data_attribution',
] as const;

export type ComponentLegalRequirementId = (typeof COMPONENT_LEGAL_REQUIREMENT_IDS)[number];

const REQUIREMENT_SET: ReadonlySet<string> = new Set(COMPONENT_LEGAL_REQUIREMENT_IDS);

export function isComponentLegalRequirementId(
  value: unknown,
): value is ComponentLegalRequirementId {
  return typeof value === 'string' && REQUIREMENT_SET.has(value);
}

/** True when a configured prop value targets an external HTTP(S) origin rather than a site-relative path. */
export function isExternalHttpUrl(value: unknown): boolean {
  return typeof value === 'string' && /^https?:\/\//i.test(value.trim());
}
