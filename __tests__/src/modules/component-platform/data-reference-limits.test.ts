import { describe, expect, it } from 'vitest';

import { getComponentDefinition } from '@modules/component-platform/application/contracts/component-platform-constraints';
import { smartCityBreakdownEntryContent } from '@modules/component-platform/domain/content/smartcity/smart-city-breakdown-entry.content';
import { smartCityObservationContent } from '@modules/component-platform/domain/content/smartcity/smart-city-observation.content';
import { readTrendWindowSchema } from '@modules/component-platform/presentation/schemas/read-trend-window-schema';

const LONG_CATEGORY = 'c'.repeat(200);
const LONG_SERIES = 's'.repeat(300);

describe('props and requests that name a value of a record', () => {
  it('accept every category and group the contracts accept', () => {
    const entry = smartCityBreakdownEntryContent.parse({
      id: 'e',
      label: 'Part',
      value: 1,
      group: LONG_CATEGORY,
    });
    expect(entry.isOk()).toBe(true);

    const props = { category: LONG_CATEGORY, district: LONG_CATEGORY, group: LONG_CATEGORY };
    expect(getComponentDefinition('eventsGrid').parseProps(props).category).toBe(LONG_CATEGORY);
    expect(getComponentDefinition('wasteCalendar').parseProps(props).district).toBe(LONG_CATEGORY);
    expect(getComponentDefinition('metricDonut').parseProps(props).group).toBe(LONG_CATEGORY);
  });

  it('let a visitor move the chart of a series with the longest name', () => {
    const observation = smartCityObservationContent.parse({
      id: 'o',
      series: LONG_SERIES,
      observedAt: '2030-06-01T00:00:00.000Z',
      value: 1,
    });
    expect(observation.isOk()).toBe(true);
    expect(
      getComponentDefinition('metricTrendChart').parseProps({ series: LONG_SERIES }).series,
    ).toBe(LONG_SERIES);

    const request = {
      websiteId: '3b0f6f2e-8a51-4c9d-9e27-5d1a7c4b2f80',
      datasetId: 'dataset',
      series: LONG_SERIES,
      limit: 10,
      offset: 0,
    };
    expect(readTrendWindowSchema.safeParse(request).success).toBe(true);
    expect(readTrendWindowSchema.safeParse({ ...request, websiteId: 'city' }).success).toBe(false);
  });
});
