import { describe, expect, it } from 'vitest';

import {
  countNodesByStatus,
  isUpToDate,
  planMigration,
  summarizeComponentUpdates,
} from '@modules/release/domain/migration/migration-plan';
import type {
  MigrationPlan,
  NodeMigrationPlan,
} from '@modules/release/domain/migration/migration-plan';

const node = (
  nodeId: string,
  type: string,
  status: NodeMigrationPlan['status'],
  fromVersion = 1,
  toVersion = 2,
): NodeMigrationPlan =>
  ({
    nodeId,
    type,
    status,
    fromVersion,
    toVersion,
    addedFields: ['newSetting'],
    conflicts: [{ kind: 'removed_upstream', key: 'title', local: 'x' }],
    ...(status === 'unresolvable' ? { reason: 'type_unregistered' } : {}),
  }) as NodeMigrationPlan;

const plan = (pages: Record<string, NodeMigrationPlan[]>): MigrationPlan => ({
  pages: Object.entries(pages).map(([path, nodes]) => ({ path, nodes })),
});

describe('the component updates of a plan', () => {
  it('say nothing of components that are current', () => {
    expect(summarizeComponentUpdates(plan({ '': [node('a', 'hero', 'unchanged')] }))).toEqual([]);
  });

  it('count each component once, with its uses and the pages it is on', () => {
    const summary = summarizeComponentUpdates(
      plan({
        '': [node('a', 'hero', 'upgradable'), node('b', 'hero', 'upgradable')],
        news: [node('c', 'hero', 'upgradable'), node('d', 'newsGrid', 'unchanged')],
      }),
    );

    expect(summary).toEqual([
      {
        type: 'hero',
        fromVersion: 1,
        toVersion: 2,
        usageCount: 3,
        pageCount: 2,
        pagePaths: ['', 'news'],
        status: 'upgradable',
        addedFields: ['newSetting'],
        conflictFields: [],
      },
    ]);
  });

  it('report the hardest status of a component whose uses differ, and list those first', () => {
    const summary = summarizeComponentUpdates(
      plan({
        '': [
          node('a', 'alpha', 'upgradable'),
          node('b', 'beta', 'upgradable'),
          node('c', 'beta', 'needs_review'),
          node('d', 'gamma', 'unresolvable'),
        ],
      }),
    );

    expect(summary.map(({ type, status }) => [type, status])).toEqual([
      ['gamma', 'unresolvable'],
      ['beta', 'needs_review'],
      ['alpha', 'upgradable'],
    ]);
  });
});

describe('planning a migration', () => {
  /** Defaults of each registered version, by component type. */
  const VERSIONS: Record<string, Record<number, Record<string, unknown>>> = {
    current: { 1: {} },
    grown: { 1: { limit: 3 }, 2: { limit: 3, tone: 'light' } },
    changed: { 1: { limit: 3 }, 2: { limit: 6 } },
    pruned: { 2: {} },
  };
  const catalog = {
    resolve: (type: string) => {
      const versions = VERSIONS[type];
      return versions === undefined
        ? null
        : { version: Math.max(...Object.keys(versions).map(Number)) };
    },
    defaultProps: (type: string, version: number) => VERSIONS[type]?.[version] ?? null,
  } as unknown as Parameters<typeof planMigration>[1];
  const planOf = (nodes: ReadonlyArray<{ type: string; props?: Record<string, never> | object }>) =>
    planMigration(
      {
        pins: ['current', 'grown', 'changed', 'pruned', 'gone'].map((type) => ({
          type,
          version: 1,
        })),
        pages: [
          {
            path: '',
            children: nodes.map(({ type, props = {} }) => ({
              id: type,
              type,
              props,
              children: [],
            })),
          },
        ],
      } as unknown as Parameters<typeof planMigration>[0],
      catalog,
    );

  it('decides for every component what a person has to do', () => {
    const planned = planOf([
      { type: 'current' },
      { type: 'grown', props: { limit: 9 } },
      { type: 'changed', props: { limit: 9 } },
      { type: 'pruned' },
      { type: 'gone' },
      { type: 'neverPinned' },
    ]);

    expect(planned.pages[0]?.nodes).toMatchObject([
      { type: 'current', status: 'unchanged' },
      {
        type: 'grown',
        status: 'upgradable',
        mergedProps: { limit: 9, tone: 'light' },
        addedFields: ['tone'],
      },
      { type: 'changed', status: 'needs_review', conflicts: [{ key: 'limit', local: 9 }] },
      { type: 'pruned', status: 'unresolvable', reason: 'version_unregistered' },
      { type: 'gone', status: 'unresolvable', reason: 'type_unregistered' },
    ]);
    expect(countNodesByStatus(planned)).toEqual({
      unchanged: 1,
      upgradable: 1,
      needs_review: 1,
      unresolvable: 2,
    });
    expect(isUpToDate(planned)).toBe(false);
  });

  it('is up to date when nothing changed', () => {
    expect(isUpToDate(planOf([{ type: 'current' }]))).toBe(true);
  });
});
