import { prop } from '../../models/prop-field';
import { defineComponent } from '../define-component';
import { PROP_LIMITS } from '../prop-limits';

const EVENTS_GRID_LIMITS = { min: 1, max: 24, initial: 6 } as const;
const INITIAL_COLUMNS = 3;

export const eventsGridDefinition = defineComponent({
  type: 'eventsGrid',
  version: 2,
  category: 'civic',
  municipallyEditable: true,
  dataBinding: { kind: 'Event' },
  props: {
    datasetId: prop.dataset(),
    heading: prop.text(PROP_LIMITS.heading, {
      group: 'content',
      municipal: true,
    }),
    limit: prop.number(EVENTS_GRID_LIMITS, {
      group: 'content',
      municipal: true,
    }),
    category: prop.category(PROP_LIMITS.category, { group: 'content', municipal: true }),
    columns: prop.columns(INITIAL_COLUMNS, { group: 'appearance' }),
  },
});
