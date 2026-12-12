import type { ComponentLegalRequirementId } from '@modules/component-platform';

import type { PageConfigJson } from '../../domain/models/page-config';

/**
 * A page as a publisher sees it: either usable, with its config as plain
 * JSON, component types, and legal requirements, or the reason it is not.
 */
export type ReleasePageView =
  | {
      readonly status: 'ready';
      readonly pageId: string;
      readonly version: number;
      readonly path: string;
      readonly title: string;
      readonly config: PageConfigJson;
      readonly componentTypes: readonly string[];
      readonly legalRequirements: readonly ComponentLegalRequirementId[];
    }
  | {
      readonly status: 'config_missing' | 'config_invalid';
      readonly pageId: string;
      readonly version: number;
      readonly path: string;
      readonly title: string;
    };
