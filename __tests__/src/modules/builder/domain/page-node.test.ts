import { describe, expect, it } from 'vitest';

import { createBuilderErrorBag } from '@modules/builder/domain/errors/builder-errors';
import { PAGE_TREE_LIMITS, parseNodeForest } from '@modules/builder/domain/models/page-node';

const node = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  type: 'richText',
  props: {},
  ...extra,
});

function parse(raw: unknown) {
  const bag = createBuilderErrorBag();
  const nodes = parseNodeForest(raw, 'children', bag);
  return { nodes, errors: bag.hasErrors ? bag.toError().fieldErrors : {} };
}

const codeAt = (raw: unknown, path: string) => parse(raw).errors[path]?.[0];

describe('parseNodeForest', () => {
  it('reads a tree and gives every leaf an empty list of children', () => {
    expect(parse([node('a', { children: [node('b')] })])).toEqual({
      nodes: [{ ...node('a'), children: [{ ...node('b'), children: [] }] }],
      errors: {},
    });
  });

  it('reports every invalid field of every node in one pass', () => {
    const { nodes, errors } = parse([
      node('a', { type: '<script>' }),
      node('', { props: 'text', children: [node('c', { type: 'x'.repeat(65) })] }),
      'text',
      node('a'),
    ]);

    expect(nodes).toEqual([]);
    expect(Object.keys(errors).sort()).toEqual([
      'children.0.type',
      'children.1.children.0.type',
      'children.1.id',
      'children.1.props',
      'children.2',
      'children.3.id',
    ]);
  });

  it('refuses children that are no list', () => {
    expect(codeAt({}, 'children')).toBeDefined();
    expect(codeAt([node('a', { children: 'b' })], 'children.0.children')).toBeDefined();
  });

  it('refuses a tree that is nested too deeply', () => {
    let deepest: Record<string, unknown> = node('leaf');
    for (let level = 0; level < PAGE_TREE_LIMITS.maxDepth; level += 1) {
      deepest = node(`level-${level}`, { children: [deepest] });
    }

    expect(Object.keys(parse([deepest]).errors)).toHaveLength(1);
  });

  it('reports too many nodes, and too much content, once', () => {
    const many = Array.from({ length: PAGE_TREE_LIMITS.maxNodes + 5 }, (_, i) => node(`n${i}`));
    const half = 'x'.repeat(PAGE_TREE_LIMITS.maxContentLength / 2);
    const large = ['a', 'b', 'c', 'd'].map((id) => node(id, { props: { text: half } }));

    expect(Object.keys(parse(many).errors)).toEqual([`children.${PAGE_TREE_LIMITS.maxNodes}`]);
    expect(Object.keys(parse(large).errors)).toHaveLength(1);
  });
});
