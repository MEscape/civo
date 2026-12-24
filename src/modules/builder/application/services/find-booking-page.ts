import { HOME_PAGE_PATH } from '../../domain/models/page';
import { restorePageConfig } from '../../domain/models/page-config';
import { collectNodeTypes } from '../../domain/tree/tree-queries';

interface StoredPage {
  readonly path: string;
  readonly config: unknown;
}

/** The component type the platform registers for booking an appointment. */
const BOOKING_COMPONENT_TYPE = 'booking';

/** Whether a stored page places the booking component, at any depth. A page that cannot be read shows nothing. */
function holdsBooking({ config }: StoredPage): boolean {
  return restorePageConfig(config).match(
    ({ children }) => collectNodeTypes(children).includes(BOOKING_COMPONENT_TYPE),
    () => false,
  );
}

/**
 * Where the booking is, for a link in an e-mail that names the website and not a page: the page
 * asked for when it holds the booking, else the home page, else the first page that does, else
 * nowhere (`null`: the editor never placed one).
 */
export function findBookingPagePath(
  pages: readonly StoredPage[],
  currentPath: string,
): string | null {
  const holders = pages.filter(holdsBooking);
  const preferred =
    holders.find((page) => page.path === currentPath) ??
    holders.find((page) => page.path === HOME_PAGE_PATH) ??
    holders[0];
  return preferred?.path ?? null;
}
