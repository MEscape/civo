import { trimToNull } from '@lib/utils';

import {
  CAPABILITY_MESSAGE_KEYS,
  PRIVACY_CONSENT_LAW_KEYS,
  THIRD_COUNTRY_TRANSFER_KEYS,
} from '../messages/message-keys';
import {
  capabilityBasisKey,
  localizeInfrastructureDefaults,
} from '../translation/disclosure-helpers';

import { formatPagePaths } from './document-formatting';

import type { ComposedLegalSection } from './legal-document-types';
import type {
  CustomProcessor,
  LegalDocumentContext,
} from '../../application/contracts/legal-views';
import type { AppFormatters, LegalTranslator } from '../translation/translator';

/** Builds the hosting, CDN, database, storage, rate-limit, and mail infrastructure section. */
export function buildPrivacyInfraSection(
  ctx: LegalDocumentContext,
  t: LegalTranslator,
  format: AppFormatters,
): ComposedLegalSection {
  const infra = localizeInfrastructureDefaults(ctx.runtime.infrastructure, t);
  const auditDays = format.number(ctx.runtime.auditRetentionDays);

  return {
    id: 'platform-infrastructure',
    heading: t('documents.privacy.infra.heading'),
    paragraphs: [
      t('documents.privacy.infra.hostingLogs', {
        provider: infra.hostingProvider,
        region: infra.hostingRegion,
        country: infra.hostingCountry,
        auditDays,
        safeguards: infra.hostingSafeguards,
      }),
      t('documents.privacy.infra.cdn', {
        provider: infra.cdnProvider,
        region: infra.cdnRegion,
        safeguards: infra.cdnSafeguards,
      }),
      t('documents.privacy.infra.databaseStorage', {
        databaseProvider: infra.databaseProvider,
        databaseRegion: infra.databaseRegion,
        storageProvider: infra.storageProvider,
        storageRegion: infra.storageRegion,
      }),
      t('documents.privacy.infra.redisMail', {
        redisProvider: infra.redisProvider,
        redisRegion: infra.redisRegion,
        mailProvider: infra.mailProviderName,
        mailRegion: infra.mailRegion,
      }),
      t('documents.privacy.infra.subprocessors'),
    ],
  };
}

/** Builds active page-component processing disclosures, or returns null when none apply. */
export function buildPrivacyComponentSection(
  ctx: LegalDocumentContext,
  t: LegalTranslator,
): ComposedLegalSection | null {
  if (ctx.obligations.activeCapabilities.length === 0) {
    return null;
  }

  return {
    id: 'component-processing',
    heading: t('documents.privacy.components.heading'),
    paragraphs: ctx.obligations.activeCapabilities.map((item) => {
      const summary = t(CAPABILITY_MESSAGE_KEYS[item.capability].summary);
      const basis = t(capabilityBasisKey(item.capability, ctx.profile.entityKind));
      const pages = formatPagePaths(item.pagePaths);
      if (item.thirdCountryTransferKind !== null) {
        return t('documents.privacy.components.entryWithTransfer', {
          summary,
          basis,
          pages,
          transfer: t(THIRD_COUNTRY_TRANSFER_KEYS[item.thirdCountryTransferKind]),
        });
      }
      return t('documents.privacy.components.entry', { summary, basis, pages });
    }),
  };
}

/** Builds storage retention & session duration disclosures. */
export function buildPrivacyRetentionSection(
  ctx: LegalDocumentContext,
  t: LegalTranslator,
  format: AppFormatters,
): ComposedLegalSection {
  const { count, unit } = ctx.runtime.sessionDuration;
  const sessionDuration =
    unit === 'day' ? t('documents.units.days', { count }) : t('documents.units.hours', { count });

  return {
    id: 'retention',
    heading: t('documents.privacy.retention.heading'),
    paragraphs: [
      t('documents.privacy.retention.bookings', {
        days: format.number(ctx.runtime.bookingRetentionDays),
      }),
      t('documents.privacy.retention.auditAndSessions', {
        auditDays: format.number(ctx.runtime.auditRetentionDays),
        sessionDuration,
      }),
    ],
  };
}

function formatProcessorLine(proc: CustomProcessor, t: LegalTranslator): string {
  const country = trimToNull(proc.country);
  const purpose = trimToNull(proc.purpose);
  const legalBasis = trimToNull(proc.legalBasis);
  const safeguards = trimToNull(proc.safeguards);

  return t('documents.privacy.optional.processor', {
    name: proc.name.trim(),
    countryPart: country !== null ? ` (${country})` : '',
    purposePart: purpose !== null ? `: ${purpose}` : '',
    basisPart: legalBasis !== null ? ` — ${legalBasis}` : '',
    safeguardsPart: safeguards !== null ? ` (${safeguards})` : '',
  });
}

/** Builds optional telemetry & additional custom subprocessors section, or returns null when unused. */
export function buildPrivacyOptionalSection(
  ctx: LegalDocumentContext,
  t: LegalTranslator,
): ComposedLegalSection | null {
  const { profile } = ctx;
  const items: string[] = [];

  if (profile.analyticsEnabled) {
    items.push(
      t('documents.privacy.optional.analytics', {
        provider:
          trimToNull(profile.analyticsProvider) ??
          t('documents.privacy.optional.analyticsDefaultProvider'),
        law: t(PRIVACY_CONSENT_LAW_KEYS[profile.country]),
      }),
    );
  }
  if (profile.sessionReplayEnabled) {
    items.push(t('documents.privacy.optional.sessionReplay'));
  }
  if (profile.marketingPixelsEnabled) {
    items.push(t('documents.privacy.optional.marketingPixels'));
  }
  for (const proc of profile.customProcessors) {
    items.push(formatProcessorLine(proc, t));
  }

  if (items.length === 0) {
    return null;
  }

  return {
    id: 'optional-processors',
    heading: t('documents.privacy.optional.heading'),
    paragraphs: items,
  };
}
