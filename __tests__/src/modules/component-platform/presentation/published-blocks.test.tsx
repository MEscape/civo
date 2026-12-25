import { act, render, renderHook, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it, vi } from 'vitest';

import { getComponentDefinition } from '@modules/component-platform/application/contracts/component-platform-constraints';
import { EventsGrid } from '@modules/component-platform/presentation/components/civic/events-grid/events-grid';
import { ServiceGrid } from '@modules/component-platform/presentation/components/civic/service-grid/service-grid';
import { CallToAction } from '@modules/component-platform/presentation/components/content/call-to-action';
import type { LoadContent } from '@modules/component-platform/presentation/components/page-renderer/load-content';
import { MetricGaugeChartClient } from '@modules/component-platform/presentation/components/smartcity/gauge-chart/metric-gauge-chart.client';
import { useServiceFinder } from '@modules/component-platform/presentation/hooks/use-service-finder';

import { ok } from '@lib/result';

import { resolveServerComponents } from '../../../support/server-components';

vi.mock('@i18n/server', () => ({
  getTranslations: () => Promise.resolve((key: string) => key),
  getAppFormatters: () => Promise.resolve({ date: (value: string) => value.slice(0, 10) }),
}));

const PUBLISHED = { websiteId: 'city', mode: 'published' } as const;

function sourceOf(items: readonly unknown[], isTruncated = false): LoadContent {
  return () =>
    Promise.resolve(
      ok({
        items,
        origin: { kind: 'live', sources: [], rejected: 0 } as const,
        isTruncated,
        maxWindowRecords: null,
      }) as never,
    );
}

describe('EventsGrid', () => {
  it('shows a time only for events whose source gives one', async () => {
    const tree = await EventsGrid({
      props: getComponentDefinition('eventsGrid').parseProps({}),
      context: PUBLISHED,
      loadContent: sourceOf([
        { id: 'day', title: 'Fair', startDate: '2030-06-10T00:00:00.000Z' },
        { id: 'timed', title: 'Concert', startDate: '2030-06-10T17:00:00.000Z' },
      ]),
    });
    render(await resolveServerComponents(tree));

    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getAllByText('eventsGrid.time')).toHaveLength(1);
  });
});

describe('CallToAction', () => {
  const show = async (mode: 'published' | 'draft', props: Record<string, unknown>) => {
    const tree = await CallToAction({
      props: getComponentDefinition('callToAction').parseProps(props),
      context: { websiteId: 'city', mode },
    });
    render(await resolveServerComponents(tree));
  };

  it('publishes no button that leads nowhere', async () => {
    await show('published', { heading: 'Visit us' });

    expect(screen.getByRole('heading', { name: 'Visit us' })).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('shows the button on the canvas before it has a target', async () => {
    await show('draft', {});

    expect(screen.getByRole('link')).toBeInTheDocument();
  });
});

describe('a block without a Limit', () => {
  const show = async (isTruncated: boolean) => {
    const tree = await ServiceGrid({
      props: getComponentDefinition('serviceGrid').parseProps({}),
      context: PUBLISHED,
      loadContent: sourceOf([{ id: 's', title: 'Passport', href: '/passport' }], isTruncated),
    });
    render(await resolveServerComponents(tree));
  };

  it('says when it cannot show everything', async () => {
    await show(true);
    expect(screen.getByRole('status')).toHaveTextContent('states.truncated');
  });

  it('says nothing when it does', async () => {
    await show(false);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});

describe('MetricGaugeChartClient', () => {
  it('names the real percentage of a goal that was exceeded', () => {
    render(
      <NextIntlClientProvider locale="en" messages={{}} timeZone="UTC">
        <MetricGaugeChartClient percent={130} caption="of target" />
      </NextIntlClientProvider>,
    );
    expect(screen.getByText('130%')).toBeInTheDocument();
  });
});

describe('useServiceFinder', () => {
  const services = [
    { id: '1', title: 'Passport', href: '/a', category: 'Citizens', keywords: ['travel'] },
    { id: '2', title: 'Building permit', href: '/b', category: 'Building' },
  ];
  const found = (initialCategory: string | undefined) =>
    renderHook(() => useServiceFinder({ services, initialCategory })).result;

  it('starts in the chosen category, or shows all when no service has it', () => {
    expect(found('Building').current.filtered.map(({ service }) => service.id)).toEqual(['2']);
    expect(found('Gone').current.filtered).toHaveLength(2);
    expect(found(undefined).current.category).toBeNull();
  });

  it('finds a service by title or keyword, whatever the case', () => {
    const result = found(undefined);
    act(() => {
      result.current.setQuery('  TRAVEL ');
    });
    expect(result.current.filtered.map(({ service }) => service.id)).toEqual(['1']);
  });
});
