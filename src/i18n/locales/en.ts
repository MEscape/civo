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
 * Recursive structural constraint for valid message catalogs:
 * every leaf value must be a string, and every nested node must be a record.
 */
export interface MessageTree {
  readonly [key: string]: string | MessageTree;
}

/**
 * Recursively maps a reference message catalog (English) to a structural shape
 * where every leaf must be a string and every nested object must preserve the
 * reference key structure.
 */
export type TranslationSchema<T> = {
  readonly [K in keyof T]: T[K] extends string
    ? string
    : T[K] extends Record<string, unknown>
      ? TranslationSchema<T[K]>
      : never;
};

/**
 * The English catalog (canonical source of truth for schema and types):
 * the app shell's own namespace plus one namespace per module, each owned
 * and completed by its module.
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
  map: map.map,
  media: media.media,
  release: release.release,
  website: website.website,
} as const satisfies MessageTree;

export type MessageCatalog = TranslationSchema<typeof messages>;
export type Namespace = keyof MessageCatalog;

export default messages;
