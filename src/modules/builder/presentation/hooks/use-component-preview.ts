import { startTransition, useEffect, useState } from 'react';
import type { ReactNode } from 'react';

import { useMessages } from '@i18n/client';

import { createNodeFromBlueprint } from '../../application/contracts/editor-model';
import { buildPreviewBlueprint, readPreviewSample } from '../properties/preview-blueprint';
import { requestDraftRender } from '../render/request-draft-render';
import { useBuilderSelector } from '../state/builder-hooks';
import { selectPageId, selectWebsiteId } from '../state/builder-selectors';
import { useBuilderSession } from '../state/builder-session-context';

const HOVER_INTENT_MS = 300;
/** Fixed, valid seed: a preview node's id never reaches the document. */
const PREVIEW_ID_SEED = 'preview';

interface PreviewState {
  readonly node: ReactNode;
  readonly isLoading: boolean;
  readonly errorCode: string | null;
}

const IDLE: PreviewState = { node: null, isLoading: false, errorCode: null };
const LOADING: PreviewState = { node: null, isLoading: true, errorCode: null };

/**
 * A live preview of one component, rendered by the same pipeline as the
 * canvas from the component's default blueprint plus its translated sample
 * content. Successful results are cached for the lifetime of the palette;
 * failures are cleared when leaving the item so the next hover shows the
 * loading state while retrying.
 */
export function useComponentPreview(componentType: string | null): PreviewState {
  const websiteId = useBuilderSelector(selectWebsiteId);
  const pageId = useBuilderSelector(selectPageId);
  const { catalog } = useBuilderSession();
  const messages = useMessages();
  const [cachedNodes, setCachedNodes] = useState<ReadonlyMap<string, ReactNode>>(new Map());
  const [failed, setFailed] = useState<{ readonly type: string; readonly code: string } | null>(
    null,
  );
  const cachedNode = componentType === null ? undefined : cachedNodes.get(componentType);
  const needsFetch = componentType !== null && cachedNode === undefined;

  useEffect(() => {
    if (componentType === null || !needsFetch) {
      return undefined;
    }
    let isCurrent = true;

    const timeout = setTimeout(() => {
      const descriptor = catalog.describe(componentType);
      if (descriptor === null) {
        return;
      }

      const blueprint = buildPreviewBlueprint(
        descriptor,
        readPreviewSample(messages, descriptor.sampleKey),
        (type) => catalog.describe(type),
      );

      createNodeFromBlueprint(blueprint, PREVIEW_ID_SEED).match(
        (node) => {
          void requestDraftRender({ websiteId, pageId }, [node]).then((outcome) => {
            if (!isCurrent) {
              return;
            }
            startTransition(() => {
              if (outcome.ok) {
                setCachedNodes((previous) => new Map(previous).set(componentType, outcome.node));
                setFailed(null);
              } else {
                setFailed({ type: componentType, code: outcome.errorCode });
              }
            });
          });
        },
        (error) => {
          if (isCurrent) {
            setFailed({ type: componentType, code: error.code });
          }
        },
      );
    }, HOVER_INTENT_MS);

    return () => {
      isCurrent = false;
      clearTimeout(timeout);
      setFailed((previous) => (previous?.type === componentType ? null : previous));
    };
  }, [componentType, needsFetch, websiteId, pageId, catalog, messages]);

  if (componentType === null) {
    return IDLE;
  }
  if (cachedNode !== undefined) {
    return { node: cachedNode, isLoading: false, errorCode: null };
  }
  if (failed?.type === componentType) {
    return { node: null, isLoading: false, errorCode: failed.code };
  }
  return LOADING;
}
