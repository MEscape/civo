import { deAudit as audit } from '@modules/audit';
import { deAuth as auth } from '@modules/auth';
import { deBooking as booking } from '@modules/booking';
import { deBuilder as builder } from '@modules/builder';
import { deComponentPlatform as componentPlatform } from '@modules/component-platform';
import { deDataSource as dataSources } from '@modules/data-sources';
import { deLegal as legal } from '@modules/legal';
import { deMap as map } from '@modules/map';
import { deMedia as media } from '@modules/media';
import { deRelease as release } from '@modules/release';
import { deWebsite as website } from '@modules/website';

import deApp from '../messages/de.json';

import type { MessageCatalog } from './en';

/**
 * The German catalog, statically verified against the English `MessageCatalog`.
 * Missing or structurally mismatched keys at any depth (and extraneous top-level
 * namespaces) fail TypeScript compilation; bidirectional leaf parity is enforced
 * by `npm run i18n:check`.
 */
const messages = {
  app: deApp,
  audit: audit.audit,
  auth: auth.auth,
  booking: booking.booking,
  builder: builder.builder,
  componentPlatform: componentPlatform.componentPlatform,
  dataSources: dataSources.dataSources,
  legal: legal.legal,
  map: map.map,
  media: media.media,
  release: release.release,
  website: website.website,
} as const satisfies MessageCatalog;

export default messages;
