'use client';

import { ChevronDown } from '@components/icons/icons';
import { Container } from '@components/layout/layout-primitives';
import { buttonVariants } from '@components/ui/button';
import { ContentLink } from '@components/ui/content-link';

import { I18N_ROUTING, usePathname } from '@i18n';

import { cn, stripTrailingSlash } from '@lib/utils';

import { useSiteMenu } from '../../../hooks/use-site-menu';

interface SiteMenuProps {
  readonly links: ReadonlyArray<{ readonly label: string; readonly href: string }>;
  readonly label: string;
  readonly menuLabel: string;
}

function normalizeRoute(path: string): string {
  return stripTrailingSlash(path) || '/';
}

/** Matches both unprefixed paths and locale-prefixed paths (including locale roots like `/de`). */
function isCurrentPage(pathname: string | null, href: string): boolean {
  if (pathname === null || pathname === '') {
    return false;
  }
  const target = normalizeRoute(href);
  const current = normalizeRoute(pathname);
  if (target === current) {
    return true;
  }
  return I18N_ROUTING.locales.some(
    (locale) =>
      target === normalizeRoute(`/${locale}${current === '/' ? '' : current}`) ||
      current === normalizeRoute(`/${locale}${target === '/' ? '' : target}`),
  );
}

function MenuLinks({
  links,
  vertical = false,
  onNavigate,
}: {
  readonly links: SiteMenuProps['links'];
  readonly vertical?: boolean;
  readonly onNavigate?: () => void;
}) {
  const pathname = usePathname();
  return (
    <ul className={cn('flex', vertical ? 'flex-col' : 'flex-wrap justify-end gap-x-6')}>
      {links.map((link, index) => (
        <li key={`${String(index)}-${link.href}`}>
          <ContentLink
            href={link.href}
            aria-current={isCurrentPage(pathname, link.href) ? 'page' : undefined}
            onClick={onNavigate}
            className={cn(
              'flex min-h-11 items-center text-sm font-medium text-copy hover:text-primary-copy aria-[current=page]:border-primary aria-[current=page]:text-primary-copy [overflow-wrap:anywhere]',
              // A bar beside the row in the list, under the word in the bar: the current page is not marked by colour alone.
              vertical
                ? 'border-s-2 border-transparent px-3 hover:bg-canvas aria-[current=page]:bg-canvas'
                : 'border-b-2 border-transparent not-aria-[current=page]:hover:border-border',
            )}
          >
            {link.label}
          </ContentLink>
        </li>
      ))}
    </ul>
  );
}

/** Native disclosure keeps mobile navigation keyboard accessible without a modal or a delayed menu mount. */
export function SiteMenu({ links, label, menuLabel }: SiteMenuProps) {
  const { detailsRef, summaryRef, close } = useSiteMenu();

  return (
    <nav aria-label={label} className="shrink-0 lg:min-w-0 lg:shrink">
      <div className="hidden lg:block">
        <MenuLinks links={links} />
      </div>
      {/* The panel hangs from the (relative) header so the toggle can sit beside the brand. */}
      <details ref={detailsRef} className="group lg:hidden">
        <summary
          ref={summaryRef}
          className={cn(
            buttonVariants({ variant: 'outline', size: 'lg' }),
            'h-11 cursor-pointer list-none group-open:bg-canvas [&::-webkit-details-marker]:hidden',
          )}
        >
          {menuLabel}
          <ChevronDown
            className="transition-transform group-open:rotate-180 motion-reduce:transition-none"
            aria-hidden="true"
          />
        </summary>
        <div className="absolute inset-x-0 top-full z-40 border-b border-border bg-surface py-2 shadow-lg">
          <Container>
            <MenuLinks links={links} vertical onNavigate={close} />
          </Container>
        </div>
      </details>
    </nav>
  );
}
