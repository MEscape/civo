import { AdminPage, AdminPageHeader } from '@components/layout/admin-page';
import { I18nProvider } from '@components/providers/i18n-provider';
import { UnsavedChangesProvider } from '@components/providers/unsaved-changes-provider';
import { Alert } from '@components/ui/alert';

import type { Locale } from '@i18n';

import { getTranslations } from '@i18n/server';

import { orNotFound } from '@lib/errors/or-not-found';

import { actorHasPermission } from '../../../application/contracts/auth-constraints';
import { getAuthQueries } from '../../../composition';
import { invitePageParamsSchema } from '../../schemas/invite-user-form-schema';

import { InviteUserForm } from './invite-user-form.client';

interface InviteUserAdministrationProps {
  readonly locale: Locale;
  readonly scope:
    { readonly kind: 'website'; readonly websiteId: string } | { readonly kind: 'global' };
  readonly listHref: string;
  readonly searchParams: Readonly<Record<string, string | string[] | undefined>>;
}

/**
 * Self-authorizes both scopes before rendering the invite wizard: inside one website requires
 * `user.manage` on that website; across websites requires at least one manageable website.
 */
async function readTargets(scope: InviteUserAdministrationProps['scope']) {
  const queries = getAuthQueries();
  if (scope.kind === 'website') {
    const { tenantId } = await orNotFound(
      queries.authorizeWebsiteAccess.execute('user.manage', scope.websiteId),
    );
    return {
      initialTenantId: tenantId,
      websites: undefined,
      isTruncated: false,
      canInvitePlatformAdmin: false,
      descriptionKey: 'users.invite.websiteDescription',
    } as const;
  }

  const [options, actorResult] = await Promise.all([
    queries.listManageableWebsites.execute(),
    queries.getCurrentActor.execute(),
  ]);
  const { websites, isTruncated } = orNotFound(options);
  const canInvitePlatformAdmin = actorHasPermission(
    orNotFound(actorResult),
    'platform.admin.manage',
  );

  return {
    initialTenantId: undefined,
    websites,
    isTruncated,
    canInvitePlatformAdmin,
    descriptionKey: canInvitePlatformAdmin
      ? 'users.invite.description'
      : 'users.invite.websitesDescription',
  } as const;
}

export async function InviteUserAdministration({
  locale,
  scope,
  listHref,
  searchParams,
}: InviteUserAdministrationProps) {
  const params = invitePageParamsSchema.parse(searchParams);
  const [t, targets] = await Promise.all([
    getTranslations({ locale, namespace: 'auth' }),
    readTargets(scope),
  ]);

  return (
    <AdminPage>
      <I18nProvider locale={locale} namespaces={['auth']}>
        <AdminPageHeader
          title={t('users.invite.title')}
          description={t(targets.descriptionKey)}
          breadcrumbLabel={t('users.navigation.breadcrumb')}
          crumbs={[
            {
              label: t(scope.kind === 'website' ? 'users.title' : 'users.global.title'),
              href: listHref,
            },
            { label: t('users.invite.title') },
          ]}
        />
        {targets.isTruncated && (
          <Alert variant="warning" role="status">
            {t('users.websites.truncated')}
          </Alert>
        )}
        <UnsavedChangesProvider
          title={t('users.invite.unsavedTitle')}
          description={t('users.invite.unsavedDescription')}
          confirmLabel={t('users.access.discard')}
          cancelLabel={t('users.access.keepEditing')}
        >
          <InviteUserForm
            step={params.step}
            listHref={listHref}
            initialRole={params.role ?? 'viewer'}
            initialTenantId={targets.initialTenantId}
            websites={targets.websites}
            canInvitePlatformAdmin={targets.canInvitePlatformAdmin}
          />
        </UnsavedChangesProvider>
      </I18nProvider>
    </AdminPage>
  );
}
