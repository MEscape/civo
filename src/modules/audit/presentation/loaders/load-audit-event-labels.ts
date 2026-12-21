import type { Locale } from '@i18n';

import { getMessages } from '@i18n/server';

import { isJsonRecord, unique } from '@lib/utils';

/** The namespace that words the audit events of a kind (`release.published` -> kind `release`). */
const NAMESPACE_OF_KIND = {
  authorization: 'auth',
  membership: 'auth',
  invitation: 'auth',
  booking: 'booking',
  page: 'builder',
  data_source: 'dataSources',
  dataset: 'dataSources',
  legal: 'legal',
  media: 'media',
  map: 'map',
  release: 'release',
  website: 'website',
} as const satisfies Readonly<Record<string, string>>;

function namespaceOf(kind: string): string | undefined {
  return Object.hasOwn(NAMESPACE_OF_KIND, kind)
    ? NAMESPACE_OF_KIND[kind as keyof typeof NAMESPACE_OF_KIND]
    : undefined;
}

function ownProperty(record: Readonly<Record<string, unknown>>, key: string): unknown {
  return Object.hasOwn(record, key) ? record[key] : undefined;
}

/**
 * The words for the audit events a screen shows, from the `auditEvents` of the module that records
 * them. An event nobody worded is absent, and the screen shows its code instead.
 */
export async function loadAuditEventLabels(
  locale: Locale,
  entries: ReadonlyArray<{ readonly type: string }>,
): Promise<Readonly<Record<string, string>>> {
  const types = unique(entries.map((entry) => entry.type));
  if (types.length === 0) {
    return {};
  }

  const messages: unknown = await getMessages({ locale });
  if (!isJsonRecord(messages)) {
    return {};
  }

  const labels: Record<string, string> = {};
  for (const type of types) {
    const parts = type.split('.');
    if (parts.length !== 2) {
      continue;
    }
    const [kind = '', name = ''] = parts;
    const namespace = namespaceOf(kind);
    const words = namespace === undefined ? undefined : ownProperty(messages, namespace);
    const events = isJsonRecord(words) ? ownProperty(words, 'auditEvents') : undefined;
    const ofKind = isJsonRecord(events) ? ownProperty(events, kind) : undefined;
    const label = isJsonRecord(ofKind) ? ownProperty(ofKind, name) : undefined;
    if (typeof label === 'string') {
      labels[type] = label;
    }
  }
  return labels;
}
