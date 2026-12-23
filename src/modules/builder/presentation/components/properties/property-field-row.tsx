import { useId } from 'react';

import type { PropControl } from '@modules/component-platform/client';

import { Label } from '@components/ui/input';

import type { JsonValue } from '@lib/utils';

import { useComponentText } from '../../hooks/use-component-text';
import { propsEditFinished } from '../../state/builder-actions';
import { useBuilderDispatch } from '../../state/builder-hooks';
import { editNodeProps } from '../../state/props-thunks';

import { PropertyControl } from './property-control';

import type { PropFieldDescriptor } from '../../../application/contracts/builder-constraints';
import type { PageNodeId, PageNodeProps } from '../../../application/contracts/editor-model';

interface PropertyFieldRowProps {
  readonly nodeId: PageNodeId;
  readonly field: PropFieldDescriptor;
  readonly nodeProps: PageNodeProps;
}

/**
 * Group and composite controls carry `role="group" aria-labelledby={labelId}`
 * instead of a single labelable form element, so they use a `<span>` heading
 * rather than a `<label htmlFor>` that would dangle.
 */
const GROUP_CONTROLS: ReadonlySet<PropControl> = new Set(['columns', 'datasets', 'items', 'media']);

/** The stored value, or the default the page renders while nothing is stored. */
function effectiveValue(field: PropFieldDescriptor, stored: JsonValue | undefined) {
  return stored === undefined ? (field.defaultValue ?? undefined) : stored;
}

/**
 * One labelled control. Edits dispatch on every change (fast local state);
 * `onCommit` ends the undo step on blur or after a discrete choice, so a
 * typing burst is a single undo.
 */
export function PropertyFieldRow({ nodeId, field, nodeProps }: PropertyFieldRowProps) {
  const dispatch = useBuilderDispatch();
  const text = useComponentText();
  const id = useId();
  const labelId = `${id}-label`;
  const isGroup = GROUP_CONTROLS.has(field.control);

  return (
    <div
      className={
        field.control === 'switch'
          ? 'flex items-center justify-between gap-4 rounded-token border border-border bg-canvas p-3'
          : 'space-y-1.5'
      }
    >
      {isGroup ? (
        <span id={labelId} className="block text-sm font-medium text-copy">
          {text.fieldLabel(field)}
        </span>
      ) : (
        <Label
          id={labelId}
          htmlFor={id}
          className={
            field.control === 'switch' ? 'min-w-0 flex-1 cursor-pointer leading-normal' : undefined
          }
        >
          {text.fieldLabel(field)}
        </Label>
      )}
      <PropertyControl
        id={id}
        labelId={labelId}
        field={field}
        value={effectiveValue(field, nodeProps[field.key])}
        nodeProps={nodeProps}
        onChange={(next) => {
          dispatch(editNodeProps(nodeId, { [field.key]: next }));
        }}
        onCommit={() => dispatch(propsEditFinished())}
      />
    </div>
  );
}
