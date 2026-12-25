import { describe, expect, it } from 'vitest';

import {
  componentDescriptionKey,
  componentLabelKey,
  fieldLabelKey,
  fieldOptionKey,
  fieldPlaceholderKey,
  itemFieldLabelKey,
  toCatalogEntry,
} from '@modules/component-platform/application/component-platform-view-mappers';
import { bookingDefinition } from '@modules/component-platform/domain/components/civic/booking.component';
import { COMPONENT_DEFINITIONS } from '@modules/component-platform/domain/components/component-definitions';
import deComponentPlatform from '@modules/component-platform/presentation/i18n/de.json';
import enComponentPlatform from '@modules/component-platform/presentation/i18n/en.json';

import { getPath, isPlainObject } from '@lib/utils';

const CATALOGS = { en: enComponentPlatform, de: deComponentPlatform } as const;

/** Every text key one registered component needs: its names, its fields, their options and placeholders. */
function keysOf(definition: (typeof COMPONENT_DEFINITIONS)[number]): string[] {
  const { type } = definition;
  return [
    componentLabelKey(type),
    componentDescriptionKey(type),
    ...definition.fields.flatMap((field) => [
      fieldLabelKey(type, field.key),
      ...(field.hasPlaceholder ? [fieldPlaceholderKey(type, field.key)] : []),
      ...(field.control === 'select'
        ? field.options.map((value) => fieldOptionKey(type, field.key, value))
        : []),
      ...field.itemFields.map((item) => itemFieldLabelKey(type, field.key, item.key)),
    ]),
  ];
}

/** The path of every text below `value`. */
function textPaths(value: unknown, path: string): string[] {
  return isPlainObject(value)
    ? Object.entries(value).flatMap(([key, child]) => textPaths(child, `${path}.${key}`))
    : [path];
}

describe('the texts of the registered components', () => {
  for (const [locale, catalog] of Object.entries(CATALOGS)) {
    it(`exist in the ${locale} catalog for every component, field, option and placeholder`, () => {
      const missing = COMPONENT_DEFINITIONS.flatMap(keysOf).filter(
        (key) => typeof getPath({ componentPlatform: catalog.componentPlatform }, key) !== 'string',
      );
      expect(missing).toEqual([]);
    });

    it(`hold no field text in the ${locale} catalog that no component asks for`, () => {
      const wanted = new Set(COMPONENT_DEFINITIONS.flatMap(keysOf));
      const unused = Object.entries(catalog.componentPlatform.components).flatMap(([type, texts]) =>
        textPaths(texts.fields, `componentPlatform.components.${type}.fields`).filter(
          (path) => !wanted.has(path),
        ),
      );
      expect(unused.join('\n')).toBe('');
    });
  }
});

describe('the placeholder of a heading', () => {
  it('is the heading the component shows while none is stored', () => {
    const heading = toCatalogEntry(bookingDefinition).fields.find(
      (field) => field.key === 'heading',
    );
    expect(heading?.placeholderKey).toBe('componentPlatform.booking.defaultHeading');
    expect(getPath(deComponentPlatform, heading?.placeholderKey ?? '')).toBe('Termin buchen');
  });
});
