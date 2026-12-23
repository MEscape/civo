import { createContext, useContext } from 'react';
import type { RefObject } from 'react';

import { invariant } from '@lib/utils';

import type { ComponentCatalog } from '../../application/contracts/editor-model';
import type { BookingChoicesDto } from '../dto/booking-choices-dto';
import type { CategoryOptionsDto } from '../dto/category-options-dto';
import type { DatasetOptionsByKind } from '../dto/dataset-options-dto';

export interface BuilderSession {
  readonly catalog: ComponentCatalog;
  readonly datasetOptions: DatasetOptionsByKind;
  readonly categoryOptions: CategoryOptionsDto;
  readonly bookingChoices: BookingChoicesDto;
  /** Shared bypass ref so explicit reload / confirmed leave skip the native beforeunload prompt. */
  readonly bypassBeforeUnloadRef: RefObject<boolean>;
  /** Drops unsaved edits: the session starts again from the last saved revision. */
  readonly discard: () => void;
  /** Reloads the current page after bypassing the unsaved-changes beforeunload prompt. */
  readonly reloadPage: () => void;
}

export const BuilderSessionContext = createContext<BuilderSession | null>(null);

export function useBuilderSession(): BuilderSession {
  const session = useContext(BuilderSessionContext);
  invariant(session !== null, 'useBuilderSession must be used inside BuilderSessionProvider.');
  return session;
}
