import { act, render, renderHook, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it, vi } from 'vitest';

import { getComponentDefinition } from '@modules/component-platform/application/contracts/component-platform-constraints';
import { ContactCard } from '@modules/component-platform/presentation/components/civic/contact-card/contact-card';
import { EventsGrid } from '@modules/component-platform/presentation/components/civic/events-grid/events-grid';
import { NewsGrid } from '@modules/component-platform/presentation/components/civic/news-grid/news-grid';
import { ServiceGrid } from '@modules/component-platform/presentation/components/civic/service-grid/service-grid';
import { WasteCalendar } from '@modules/component-platform/presentation/components/civic/waste-calendar/waste-calendar';
import { CallToAction } from '@modules/component-platform/presentation/components/content/call-to-action';
import { heroImageSource } from '@modules/component-platform/presentation/components/content/hero';
import { RichText } from '@modules/component-platform/presentation/components/content/rich-text';
import type { LoadContent } from '@modules/component-platform/presentation/components/page-renderer/load-content';
import { MetricComparisonChart } from '@modules/component-platform/presentation/components/smartcity/comparison-chart/metric-comparison-chart';
import { MetricGaugeChartClient } from '@modules/component-platform/presentation/components/smartcity/gauge-chart/metric-gauge-chart.client';
import { pickGoal } from '@modules/component-platform/presentation/components/smartcity/gauge-chart/pick-goal';
import { useServiceFinder } from '@modules/component-platform/presentation/hooks/use-service-finder';

import { createAppFormatters } from '@i18n';

import { ok } from '@lib/result';

import { resolveServerComponents } from '../../../support/server-components';

vi.mock('@i18n/server', () => ({
  getTranslations: () =>
    Promise.resolve((key: string, values?: { title?: string }) =>
      values?.title === undefined ? key : `${key}:${values.title}`,
    ),
  getAppFormatters: () => Promise.resolve(createAppFormatters('en', 'UTC')),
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

describe('NewsGrid', () => {
  it('falls back to content when excerpt contains only blank HTML markup', async () => {
    const tree = await NewsGrid({
      props: getComponentDefinition('newsGrid').parseProps({ heading: 'News' }),
      context: PUBLISHED,
      loadContent: sourceOf([
        {
          id: 'n1',
          title: 'Budget approved',
          publishedAt: '2030-06-10T00:00:00.000Z',
          excerpt: '<p>   </p>',
          content: '<p>Council approved the annual budget.</p>',
        },
      ]),
    });
    render(await resolveServerComponents(tree));

    expect(screen.getByText('Council approved the annual budget.')).toBeVisible();
  });
});

describe('WasteCalendar', () => {
  it('groups timed collections on the same calendar day into the lead day', async () => {
    const tree = await WasteCalendar({
      props: getComponentDefinition('wasteCalendar').parseProps({ heading: 'Waste' }),
      context: PUBLISHED,
      loadContent: sourceOf([
        { id: '1', date: '2030-06-10T06:00:00.000Z', wasteType: 'restmuell', district: 'Nord' },
        { id: '2', date: '2030-06-10T08:30:00.000Z', wasteType: 'biomuell', district: 'Nord' },
        { id: '3', date: '2030-06-12T06:00:00.000Z', wasteType: 'papier', district: 'Süd' },
      ]),
    });
    render(await resolveServerComponents(tree));

    const lists = screen.getAllByRole('list');
    expect(lists).toHaveLength(2);
    expect(within(lists[0]!).getAllByRole('listitem')).toHaveLength(2);
    expect(within(lists[1]!).getAllByRole('listitem')).toHaveLength(1);
  });
});

describe('Hero and RichText', () => {
  it('does not fall back to an undeclared external imageUrl when an uploaded image cannot be resolved', () => {
    const props = getComponentDefinition('hero').parseProps({
      image: '3f2b8c1e-5d4a-4f6b-9a7c-0e1d2c3b4a59',
      imageUrl: 'https://external.example/banner.jpg',
    });
    expect(heroImageSource(props, PUBLISHED, () => null)).toBeNull();
  });

  it('returns null from RichText when both heading and body are blank', () => {
    const emptyProps = getComponentDefinition('richText').parseProps({ body: '   ' });
    expect(RichText({ props: emptyProps })).toBeNull();
  });
});

describe('ContactCard', () => {
  it('omits tel links when the phone number has no dialable digits', async () => {
    const tree = await ContactCard({
      props: getComponentDefinition('contactCard').parseProps({}),
      context: PUBLISHED,
      loadContent: sourceOf([
        { id: 'c1', name: 'Office A', phone: '+49 (931) 37-0' },
        { id: 'c2', name: 'Office B', phone: '---' },
      ]),
    });
    render(await resolveServerComponents(tree));

    const links = screen.getAllByRole('link');
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveAttribute('href', 'tel:+49931370');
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

describe('MetricComparisonChart and MetricGaugeChart', () => {
  it('separates goals with incompatible units into distinct figures', async () => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
    const tree = await MetricComparisonChart({
      props: getComponentDefinition('metricComparisonChart').parseProps({ heading: 'Goals' }),
      context: PUBLISHED,
      loadContent: sourceOf([
        { id: 'g1', label: 'Solar', value: 40, target: 100, unit: '%' },
        { id: 'g2', label: 'Bike lanes', value: 120, target: 200, unit: 'km' },
      ]),
    });
    render(
      <NextIntlClientProvider locale="en" messages={{}} timeZone="UTC">
        {await resolveServerComponents(tree)}
      </NextIntlClientProvider>,
    );
    expect(screen.getAllByRole('img')).toHaveLength(2);
    expect(screen.getByRole('heading', { level: 3, name: 'Goals (%)' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'Goals (km)' })).toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  it('rejects non-positive goal targets in pickGoal', () => {
    expect(pickGoal([{ id: 'g1', label: 'Zero', value: 10, target: 0 }], undefined)).toBeNull();
    expect(pickGoal([{ id: 'g2', label: 'Neg', value: 10, target: -5 }], undefined)).toBeNull();
    expect(pickGoal([{ id: 'g3', label: 'Ok', value: 10, target: 20 }], undefined)?.id).toBe('g3');
  });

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
