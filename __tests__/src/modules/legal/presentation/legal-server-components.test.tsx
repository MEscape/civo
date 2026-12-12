import type { ReactNode } from 'react';

import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type {
  LegalProfileView,
  WebsiteLegalOverviewView,
} from '@modules/legal/application/contracts/legal-views';
import { resolveEffectiveProfile } from '@modules/legal/application/legal-view-mappers';
import { buildLegalDocumentContext } from '@modules/legal/domain/models/legal-document-context';
import { evaluateWebsiteLegalCompliance } from '@modules/legal/domain/models/legal-evaluation';
import { LegalAdministration } from '@modules/legal/presentation/components/legal-administration';
import { LegalComplianceCard } from '@modules/legal/presentation/components/legal-compliance-card';
import { LegalDocumentPreview } from '@modules/legal/presentation/components/legal-document-preview';
import { LegalOverviewTile } from '@modules/legal/presentation/components/legal-overview-tile';

import { createAppFormatters } from '@i18n/formatters/app-formatters';

import { infrastructureError, notFoundError } from '@lib/errors';
import { errAsync, okAsync } from '@lib/result';

import { resolveServerComponents } from '../../../support/server-components';

const overviewState = vi.hoisted(() => ({
  execute: vi.fn(),
}));

vi.mock('@i18n', async () => ({
  ...(await vi.importActual<object>('@i18n')),
  Link: ({
    href,
    children,
    ...rest
  }: {
    href: string;
    children: ReactNode;
    [key: string]: unknown;
  }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

vi.mock('@i18n/server', () => ({
  getTranslations: async () => (key: string, values?: Record<string, unknown>) =>
    values !== undefined ? `${key}:${JSON.stringify(values)}` : key,
  getAppFormatters: async () => createAppFormatters('de'),
}));

vi.mock('@components/providers/i18n-provider', () => ({
  I18nProvider: ({ children }: { children: ReactNode }) => <div data-testid="i18n">{children}</div>,
}));

vi.mock('@components/providers/unsaved-changes-provider', () => ({
  UnsavedChangesProvider: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

vi.mock('@modules/legal/composition', () => ({
  getLegalQueries: () => ({
    getWebsiteLegalOverview: {
      execute: overviewState.execute,
    },
  }),
}));

vi.mock('@modules/legal/presentation/components/legal-profile-form', () => ({
  LegalProfileForm: ({ websiteId }: { websiteId: string }) => (
    <div data-testid="legal-profile-form">{websiteId}</div>
  ),
}));

function makeTestProfile(overrides: Partial<LegalProfileView> = {}): LegalProfileView {
  return {
    id: '00000000-0000-4000-8000-000000000010',
    websiteId: 'site-wue',
    organizationName: 'Stadt Würzburg',
    legalForm: 'Körperschaft des öffentlichen Rechts',
    streetAddress: 'Rückermainstraße 2',
    postalCode: '97070',
    city: 'Würzburg',
    country: 'DE',
    bundesland: 'DE-BY',
    entityKind: 'public_body',
    representatives: 'Oberbürgermeister',
    email: 'info@wuerzburg.de',
    phone: '+49 931 370',
    fax: null,
    websiteUrl: 'https://www.wuerzburg.de',
    registerCourt: null,
    registerNumber: null,
    vatId: 'DE134180000',
    supervisoryAuthorityOverride: null,
    contentResponsibleName: 'Pressestelle',
    contentResponsibleAddress: 'Rückermainstraße 2, 97070 Würzburg',
    dpoName: 'Datenschutzbeauftragter',
    dpoEmail: 'datenschutz@wuerzburg.de',
    dpoPhone: '+49 931 372000',
    dpoAddress: 'Rückermainstraße 2, 97070 Würzburg',
    accessibilityStatus: 'partially_compliant',
    accessibilityMethod: 'self_assessment',
    accessibilityStatementDate: '2026-01-15',
    accessibilityReviewDate: '2026-06-01',
    nonAccessibleItems: null,
    accessibilityFeedbackName: null,
    accessibilityFeedbackEmail: 'barrierefrei@wuerzburg.de',
    accessibilityFeedbackPhone: null,
    accessibilityFeedbackAddress: null,
    accessibilityFeedbackUrl: null,
    externalMapsEnabled: true,
    analyticsEnabled: false,
    analyticsProvider: null,
    sessionReplayEnabled: false,
    marketingPixelsEnabled: false,
    customProcessors: [],
    updatedAt: new Date('2026-05-01T10:00:00.000Z'),
    ...overrides,
  };
}

const TEST_CAPABILITY_PAGES = [
  {
    pageId: 'p1',
    path: 'appointments',
    title: 'Termine',
    capabilities: ['external_map_tiles', 'bfsg_electronic_booking'] as const,
  },
];

function buildOverview(options?: {
  isPersistedProfile?: boolean;
  entityKind?: 'public_body' | 'private_organization';
  bundesland?: LegalProfileView['bundesland'];
  externalMapsEnabled?: boolean;
  withCapabilities?: boolean;
  blankOrganization?: boolean;
}): WebsiteLegalOverviewView {
  const {
    isPersistedProfile = true,
    entityKind = 'public_body',
    bundesland = 'DE-BY',
    externalMapsEnabled = true,
    withCapabilities = false,
    blankOrganization = false,
  } = options ?? {};
  const profile = makeTestProfile({
    entityKind,
    bundesland,
    externalMapsEnabled,
    organizationName: blankOrganization ? '' : 'Stadt Würzburg',
  });
  const pages = withCapabilities ? TEST_CAPABILITY_PAGES : [];
  const evaluation = evaluateWebsiteLegalCompliance(profile, pages, {
    runtimeExternalMapsAllowed: externalMapsEnabled,
  });
  const documentContext = buildLegalDocumentContext(profile, evaluation, {
    auditRetentionDays: 365,
    bookingRetentionDays: 90,
  });

  return {
    websiteId: profile.websiteId,
    websiteName: 'Stadt Würzburg',
    isPersistedProfile,
    profile,
    evaluation: {
      activeCapabilities: evaluation.activeCapabilities,
      requiresMstvEditorialLead: evaluation.requiresMstvEditorialLead,
      requiresBfsgDisclosure: evaluation.requiresBfsgDisclosure,
      requiresExternalMapDisclosure: evaluation.requiresExternalMapDisclosure,
      consentConfig: evaluation.consentConfig,
      requiredActions: evaluation.requiredActions,
      blockingCount: evaluation.blockingCount,
      warningCount: evaluation.warningCount,
      dataProtectionAuthority: evaluation.authorities.dataProtectionAuthority,
      accessibilityEnforcementBody: evaluation.authorities.accessibilityEnforcementBody,
      accessibilityConciliationBody: evaluation.authorities.accessibilityConciliationBody,
      bfsgMarketSurveillanceBody: evaluation.authorities.bfsgMarketSurveillanceBody,
    },
    documentContext,
  };
}

describe('legal server components', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders LegalComplianceCard with BFSG authority, capabilities, and required actions in German and English', async () => {
    const overview = buildOverview({
      entityKind: 'private_organization',
      externalMapsEnabled: true,
      withCapabilities: true,
      blankOrganization: true,
    });

    const { rerender } = render(
      await resolveServerComponents(
        await LegalComplianceCard({ locale: 'de', evaluation: overview.evaluation }),
      ),
    );
    expect(screen.getByText('compliance.consentRequired')).toBeInTheDocument();
    expect(screen.getByText('compliance.authorityBfsg')).toBeInTheDocument();
    expect(screen.getByText('capabilities.bfsg_electronic_booking.label')).toBeInTheDocument();

    const clearOverview = buildOverview({
      entityKind: 'public_body',
      bundesland: 'DE-BW',
      externalMapsEnabled: false,
      withCapabilities: false,
    });
    rerender(
      await resolveServerComponents(
        await LegalComplianceCard({ locale: 'en', evaluation: clearOverview.evaluation }),
      ),
    );
    expect(screen.getByText('compliance.noCapabilities')).toBeInTheDocument();
    expect(screen.getByText('compliance.allClear')).toBeInTheDocument();
    expect(screen.getByText('compliance.consentMinimal')).toBeInTheDocument();

    rerender(
      await resolveServerComponents(
        await LegalComplianceCard({
          locale: 'de',
          evaluation: {
            ...clearOverview.evaluation,
            infrastructure: {
              hostingProvider: 'Oracle Cloud Infrastructure',
              hostingRegion: 'eu-frankfurt-1',
              hostingCountry: 'DE',
              hostingSafeguards: 'Oracle DPA',
              cdnProvider: 'Cloudflare',
              cdnRegion: 'EU PoPs',
              cdnSafeguards: 'DPF',
              databaseProvider: 'Neon PostgreSQL',
              databaseRegion: 'aws-eu-central-1',
              storageProvider: 'Neon S3',
              storageRegion: 'aws-eu-central-1',
              redisProvider: 'Upstash Redis',
              redisRegion: 'eu-central-1',
              mailProviderName: 'Resend',
              mailRegion: 'eu-west-1',
            },
          },
        }),
      ),
    );
    expect(screen.getByText(/Oracle Cloud Infrastructure/)).toBeInTheDocument();
    expect(screen.getByText(/Neon PostgreSQL/)).toBeInTheDocument();
  });

  it('renders LegalDocumentPreview with all statutory document sections', async () => {
    const overview = buildOverview({ withCapabilities: true });
    render(
      await resolveServerComponents(
        await LegalDocumentPreview({ locale: 'de', documentContext: overview.documentContext }),
      ),
    );

    expect(screen.getByText(/documents\.kinds\.privacy/)).toBeInTheDocument();
    expect(screen.getByText(/documents\.kinds\.legalNotice/)).toBeInTheDocument();
    expect(screen.getByText(/documents\.kinds\.accessibility/)).toBeInTheDocument();
    expect(screen.getByText(/documents\.kinds\.cookiePolicy/)).toBeInTheDocument();
    expect(screen.getByText(/documents\.kinds\.terms/)).toBeInTheDocument();
  });

  it('renders LegalOverviewTile for error, clear defaults, and blocking configured profiles', async () => {
    overviewState.execute.mockReturnValueOnce(
      errAsync(notFoundError('legal.not_found', 'missing')),
    );
    const { container } = render(
      await resolveServerComponents(
        await LegalOverviewTile({ locale: 'de', websiteId: 'site-wue' }),
      ),
    );
    expect(container).toBeEmptyDOMElement();

    overviewState.execute.mockReturnValueOnce(
      errAsync(infrastructureError('legal.source_failed', 'down')),
    );
    await expect(LegalOverviewTile({ locale: 'de', websiteId: 'site-wue' })).rejects.toThrow(
      'legal.source_failed',
    );

    const blockingOverview = buildOverview({
      isPersistedProfile: true,
      blankOrganization: true,
    });
    overviewState.execute.mockReturnValueOnce(okAsync(blockingOverview));
    render(
      await resolveServerComponents(
        await LegalOverviewTile({ locale: 'de', websiteId: 'site-wue' }),
      ),
    );
    expect(screen.getByText(/overview\.configured/)).toBeInTheDocument();

    const defaultsOverview = buildOverview({
      isPersistedProfile: false,
      externalMapsEnabled: false,
    });
    overviewState.execute.mockReturnValueOnce(okAsync(defaultsOverview));
    render(
      await resolveServerComponents(
        await LegalOverviewTile({ locale: 'en', websiteId: 'site-wue' }),
      ),
    );
    expect(screen.getByText(/overview\.defaults/)).toBeInTheDocument();
  });

  it('renders LegalAdministration editable vs read-only views', async () => {
    const overview = buildOverview();
    overviewState.execute.mockReturnValue(okAsync(overview));

    const { rerender } = render(
      await resolveServerComponents(
        await LegalAdministration({ locale: 'de', websiteId: 'site-wue', canEdit: true }),
      ),
    );
    expect(screen.getByTestId('legal-profile-form')).toHaveTextContent('site-wue');

    rerender(
      await resolveServerComponents(
        await LegalAdministration({ locale: 'de', websiteId: 'site-wue', canEdit: false }),
      ),
    );
    expect(screen.getByText('admin.readOnlyNotice')).toBeInTheDocument();
    expect(screen.queryByTestId('legal-profile-form')).not.toBeInTheDocument();
  });
});

describe('resolveEffectiveProfile fallback', () => {
  it('marks unpersisted default views cleanly', () => {
    const view = resolveEffectiveProfile({
      stored: null,
      websiteId: 'site-new' as never,
      tenantId: 'tenant-1' as never,
      hints: { websiteName: 'Neue Gemeinde' },
    });
    expect(view.isPersisted).toBe(false);
    expect(view.profile.organizationName).toBe('Neue Gemeinde');
  });
});
