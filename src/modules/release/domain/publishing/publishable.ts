import type { WebsiteId } from '../models/ids';
import type { ReleaseTheme, SnapshotMap, SnapshotPageConfig } from '../models/release-snapshot';

/**
 * The input shapes below are what the release module needs from other
 * modules, stated in its own terms. Adapters in infrastructure translate
 * to them, so no foreign type ever enters domain or application.
 */
export interface PublishableWebsite {
  readonly id: WebsiteId;
  readonly name: string;
  readonly slug: string;
  readonly description: string | null;
  readonly theme: ReleaseTheme;
}

interface PublishablePageBase {
  /** Present when the source can identify the current editor page. Older source adapters may omit it. */
  readonly pageId?: string;
  readonly path: string;
  readonly title: string;
  /** Declarative component legal requirements reported by `@modules/builder` for ready pages. */
  readonly legalRequirements?: readonly string[];
}

/** The page has a configuration the builder accepted. */
export interface ReadyPublishablePage extends PublishablePageBase {
  readonly status: 'ready';
  readonly config: SnapshotPageConfig;
  /** Distinct component types used anywhere in the page tree. */
  readonly componentTypes: readonly string[];
}

/** The page was never saved. */
export interface ConfigMissingPublishablePage extends PublishablePageBase {
  readonly status: 'config_missing';
}

/** The latest saved configuration fails the builder's validation. */
export interface ConfigInvalidPublishablePage extends PublishablePageBase {
  readonly status: 'config_invalid';
}

export type PublishablePage =
  ReadyPublishablePage | ConfigMissingPublishablePage | ConfigInvalidPublishablePage;

/** A saved map as the map module holds it today. */
export type PublishableMap = SnapshotMap;

export interface ComponentContract {
  readonly contract: string;
  /** What the component needs. */
  readonly minVersion: number;
  /** What is available right now. */
  readonly currentVersion: number;
}

export interface ResolvedComponent {
  readonly type: string;
  readonly version: number;
  readonly contracts: readonly ComponentContract[];
}

/** `null` for a type that is not registered at all. */
export type ComponentResolver = (type: string) => ResolvedComponent | null;
