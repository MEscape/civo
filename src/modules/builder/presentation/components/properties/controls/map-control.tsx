import { MapPicker } from '@modules/map/client';

import { storedText } from '../../../properties/stored-values';
import { useBuilderSelector } from '../../../state/builder-hooks';
import { selectWebsiteId } from '../../../state/builder-selectors';

import type { ControlProps } from './control-props';

export function MapControl({ id, value, onChange, onCommit }: ControlProps) {
  const websiteId = useBuilderSelector(selectWebsiteId);
  return (
    <MapPicker
      id={id}
      websiteId={websiteId}
      value={storedText(value) ?? undefined}
      onChange={onChange}
      onCommit={onCommit}
    />
  );
}
