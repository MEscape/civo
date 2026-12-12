import { enAudit as audit } from '@modules/audit';
import { enAuth as auth } from '@modules/auth';
import { enBooking as booking } from '@modules/booking';
import { enBuilder as builder } from '@modules/builder';
import { enComponentPlatform as componentPlatform } from '@modules/component-platform';
import { enDataSource as dataSources } from '@modules/data-sources';
import { enLegal as legal } from '@modules/legal';
import { enMap as map } from '@modules/map';
import { enMedia as media } from '@modules/media';
import { enRelease as release } from '@modules/release';
import { enWebsite as website } from '@modules/website';

import enApp from '../messages/en.json';

/**
 * The English catalog (source of truth for schema & types):
 * The app shell's own namespace plus one namespace per module, each owned
 * and completed by its module. Nothing is merged across namespaces, so a
 * module's message map can only point at keys it owns.
 */
const messages = {
  app: enApp,
  audit: audit.audit,
  auth: auth.auth,
  booking: booking.booking,
  builder: builder.builder,
  componentPlatform: componentPlatform.componentPlatform,
  dataSources: dataSources.dataSources,
  legal: legal.legal,
  media: media.media,
  map: map.map,
  release: release.release,
  website: website.website,
} as const;

export default messages;
