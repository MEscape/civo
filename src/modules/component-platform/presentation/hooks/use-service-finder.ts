'use client';

import { useState } from 'react';

import { isDefined, unique } from '@lib/utils';

import { plainTextOf } from '../components/shared/plain-text';

import type { ContentOf } from '../../application/contracts/component-platform-constraints';

export type ServiceDetail = ContentOf<'ServiceDetail'>;

interface IndexedService {
  readonly service: ServiceDetail;
  /** The description as plain text. */
  readonly description: string | undefined;
  /** Everything a query can match, lower-cased. */
  readonly haystack: string;
}

function indexServices(services: readonly ServiceDetail[]): readonly IndexedService[] {
  return services.map((service) => {
    const description = plainTextOf(service.description);
    const haystack = [service.title, description, ...(service.keywords ?? [])]
      .filter(isDefined)
      .join('\n')
      .toLowerCase();
    return { service, description, haystack };
  });
}

interface ServiceFinderInput {
  readonly services: readonly ServiceDetail[];
  /** The category an editor preselected; ignored when no service has it (any more). */
  readonly initialCategory: string | undefined;
}

export function useServiceFinder({ services, initialCategory }: ServiceFinderInput) {
  const categories = unique(services.map((service) => service.category).filter(isDefined));
  const [query, setQuery] = useState('');
  /** `null` shows every category. */
  const [category, setCategory] = useState<string | null>(
    categories.find((value) => value === initialCategory) ?? null,
  );

  const wanted = query.trim().toLowerCase();
  const filtered = indexServices(services).filter(
    ({ service, haystack }) =>
      (category === null || service.category === category) && haystack.includes(wanted),
  );
  return { query, setQuery, category, setCategory, categories, filtered };
}
