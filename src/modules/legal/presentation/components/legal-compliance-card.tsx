import { DataPanel } from '@components/shared/data-panel';
import { Badge } from '@components/ui/badge';

import type { Locale } from '@i18n';

import { getTranslations } from '@i18n/server';

import {
  CAPABILITY_MESSAGE_KEYS,
  REQUIRED_ACTION_MESSAGE_KEYS,
  SEVERITY_MESSAGE_KEYS,
} from '../messages/message-keys';
import { localizeInfrastructureDefaults } from '../translation/disclosure-helpers';

import type {
  LegalEvaluationSummaryView,
  LegalHostingDisclosure,
  RequiredLegalActionSeverity,
} from '../../application/contracts/legal-views';
import type { LegalTranslator } from '../translation/translator';

const BADGE_VARIANT_BY_SEVERITY = {
  blocking: 'danger',
  warning: 'warning',
  info: 'info',
} as const satisfies Record<RequiredLegalActionSeverity, 'danger' | 'warning' | 'info'>;

interface LegalComplianceCardProps {
  readonly locale: Locale;
  readonly evaluation: LegalEvaluationSummaryView;
}

function InfrastructureGrid({
  infra,
  t,
}: {
  readonly infra: LegalHostingDisclosure;
  readonly t: LegalTranslator;
}) {
  const rows = [
    {
      label: t('compliance.infraHosting'),
      value: `${infra.hostingProvider} (${infra.hostingRegion}, ${infra.hostingCountry})`,
    },
    { label: t('compliance.infraCdn'), value: `${infra.cdnProvider} (${infra.cdnRegion})` },
    {
      label: t('compliance.infraDatabase'),
      value: `${infra.databaseProvider} (${infra.databaseRegion})`,
    },
    {
      label: t('compliance.infraStorage'),
      value: `${infra.storageProvider} (${infra.storageRegion})`,
    },
    { label: t('compliance.infraRedis'), value: `${infra.redisProvider} (${infra.redisRegion})` },
    {
      label: t('compliance.infraMail'),
      value: `${infra.mailProviderName} (${infra.mailRegion})`,
    },
  ];

  return (
    <div className="space-y-3 p-4 sm:p-6">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-copy-muted">
        {t('compliance.infrastructureTitle')}
      </h3>
      <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
        {rows.map((row) => (
          <div key={row.label} className="min-w-0">
            <dt className="text-xs font-medium text-copy-muted">{row.label}</dt>
            <dd className="mt-0.5 text-copy [overflow-wrap:anywhere]">{row.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export async function LegalComplianceCard({ locale, evaluation }: LegalComplianceCardProps) {
  const t = await getTranslations({ locale, namespace: 'legal' });
  const dpa = evaluation.dataProtectionAuthority;
  const a11yBody = evaluation.accessibilityEnforcementBody;
  const conciliation = evaluation.accessibilityConciliationBody;
  const bfsgBody = evaluation.bfsgMarketSurveillanceBody;
  const localizedInfra =
    evaluation.infrastructure !== undefined
      ? localizeInfrastructureDefaults(evaluation.infrastructure, t)
      : null;

  return (
    <DataPanel
      title={t('compliance.title')}
      description={t('compliance.description')}
      actions={
        <Badge variant={evaluation.consentConfig.requiresConsentBanner ? 'warning' : 'success'}>
          {evaluation.consentConfig.requiresConsentBanner
            ? t('compliance.consentRequired')
            : t('compliance.consentMinimal')}
        </Badge>
      }
    >
      <div className="divide-y divide-border">
        <div className="space-y-3 p-4 sm:p-6">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-copy-muted">
            {t('compliance.actionsTitle')}
          </h3>
          {evaluation.requiredActions.length === 0 ? (
            <p className="text-sm font-medium text-success">{t('compliance.allClear')}</p>
          ) : (
            <ul className="space-y-2.5 text-sm">
              {evaluation.requiredActions.map((action) => (
                <li key={action.id} className="flex items-start gap-2.5">
                  <Badge variant={BADGE_VARIANT_BY_SEVERITY[action.severity]} className="shrink-0">
                    {t(SEVERITY_MESSAGE_KEYS[action.severity])}
                  </Badge>
                  <span className="min-w-0 text-copy [overflow-wrap:anywhere]">
                    {t(REQUIRED_ACTION_MESSAGE_KEYS[action.code])}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="p-4 sm:p-6">
          <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="min-w-0">
              <dt className="text-xs font-medium text-copy-muted">
                {t('compliance.authorityDpa')}
              </dt>
              <dd className="mt-1 text-sm text-copy [overflow-wrap:anywhere]">
                {dpa.name} ({dpa.shortName})
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-xs font-medium text-copy-muted">
                {t('compliance.authorityA11y')}
              </dt>
              <dd className="mt-1 text-sm text-copy [overflow-wrap:anywhere]">{a11yBody.name}</dd>
            </div>
            {conciliation !== null && (
              <div className="min-w-0">
                <dt className="text-xs font-medium text-copy-muted">
                  {t('compliance.authorityConciliation')}
                </dt>
                <dd className="mt-1 text-sm text-copy [overflow-wrap:anywhere]">
                  {conciliation.name}
                </dd>
              </div>
            )}
            {evaluation.requiresBfsgDisclosure && bfsgBody !== null && (
              <div className="min-w-0">
                <dt className="text-xs font-medium text-copy-muted">
                  {t('compliance.authorityBfsg')}
                </dt>
                <dd className="mt-1 text-sm text-copy [overflow-wrap:anywhere]">{bfsgBody.name}</dd>
              </div>
            )}
          </dl>
        </div>

        <div className="space-y-3 p-4 sm:p-6">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-copy-muted">
            {t('compliance.activeCapabilitiesTitle')}
          </h3>
          {evaluation.activeCapabilities.length === 0 ? (
            <p className="text-sm text-copy-muted">{t('compliance.noCapabilities')}</p>
          ) : (
            <ul className="space-y-2.5 text-sm">
              {evaluation.activeCapabilities.map((item) => (
                <li
                  key={item.capability}
                  className="flex flex-col gap-1 sm:flex-row sm:items-start sm:gap-2.5"
                >
                  <Badge variant="muted" className="w-fit shrink-0">
                    {t(CAPABILITY_MESSAGE_KEYS[item.capability].label)}
                  </Badge>
                  <span className="min-w-0 text-copy-muted [overflow-wrap:anywhere]">
                    {t(CAPABILITY_MESSAGE_KEYS[item.capability].summary)}
                    {item.pagePaths.length > 0 ? ` (${item.pagePaths.join(', ')})` : ''}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {localizedInfra !== null && <InfrastructureGrid infra={localizedInfra} t={t} />}
      </div>
    </DataPanel>
  );
}
