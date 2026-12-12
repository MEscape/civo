import {
  isLegalDocumentKind,
  type LegalDocumentKind,
} from '../application/contracts/legal-constraints';

/** Admin and public routes owned by the legal compliance module. */
export const legalRoutes = {
  /** The layout every website area sits under; saving legal settings marks it stale. */
  websiteLayout: '/[locale]/(protected)/websites/[websiteId]',
  admin: (websiteId: string) => `/websites/${websiteId}/legal`,
  publicSite: (siteSlug: string) => `/s/${siteSlug}`,
  publicDocument: (siteSlug: string, kind: LegalDocumentKind) => `/s/${siteSlug}/${kind}`,
} as const;

/** Resolves a canonical public statutory subpath (case-insensitive) to its document kind. */
export function resolvePublicLegalDocumentKind(path: string): LegalDocumentKind | null {
  const normalized = path.toLowerCase();
  return isLegalDocumentKind(normalized) ? normalized : null;
}
