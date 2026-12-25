import { describe, expect, it } from 'vitest';

import {
  WEBSITE_LIMITS,
  createWebsiteDraft,
  isEmptyChanges,
  isValidSlug,
  onlyRealChanges,
  parseWebsiteChanges,
} from '@modules/website/domain/models/website';
import { TEMPLATE_KEYS } from '@modules/website/domain/models/website-template';

const stored = { name: 'Musterstadt', description: 'Old text' };

const DRAFT = {
  name: ' Musterstadt ',
  slug: ' musterstadt ',
  description: '  ',
  templateKey: TEMPLATE_KEYS[0],
};
const invalidFields = (changes: Partial<Record<keyof typeof DRAFT, string>>) => {
  const result = createWebsiteDraft({ ...DRAFT, ...changes });
  return result.isErr() ? Object.keys(result.error.fieldErrors) : [];
};

describe('createWebsiteDraft', () => {
  it('trims what was typed and stores an empty description as none', () => {
    expect(createWebsiteDraft(DRAFT)._unsafeUnwrap()).toEqual({
      name: 'Musterstadt',
      slug: 'musterstadt',
      description: null,
      templateKey: TEMPLATE_KEYS[0],
    });
  });

  it('reports every invalid field at once', () => {
    expect(
      invalidFields({
        name: 'x',
        slug: 'Not A Slug',
        description: 'x'.repeat(WEBSITE_LIMITS.descriptionMax + 1),
        templateKey: 'constructor',
      }).sort(),
    ).toEqual(['description', 'name', 'slug', 'templateKey']);
    expect(invalidFields({ name: 'x'.repeat(WEBSITE_LIMITS.nameMax + 1) })).toEqual(['name']);
  });
});

describe('isValidSlug', () => {
  it.each(['a', 'bad-homburg', '2030-plan'])('accepts %s', (slug) => {
    expect(isValidSlug(slug)).toBe(true);
  });

  it.each(['', '-a', 'a-', 'a--b', 'Ä', 'a/b', 'x'.repeat(WEBSITE_LIMITS.slugMax + 1)])(
    'refuses "%s"',
    (slug) => {
      expect(isValidSlug(slug)).toBe(false);
    },
  );
});

describe('parseWebsiteChanges', () => {
  it('checks only the fields that were sent', () => {
    expect(parseWebsiteChanges({})._unsafeUnwrap()).toEqual({});
    expect(parseWebsiteChanges({ description: ' ' })._unsafeUnwrap()).toEqual({
      description: null,
    });
    expect(parseWebsiteChanges({ name: ' New name ' })._unsafeUnwrap()).toEqual({
      name: 'New name',
    });
    expect(parseWebsiteChanges({ name: '' }).isErr()).toBe(true);
  });
});

describe('onlyRealChanges', () => {
  it('keeps only the fields that differ from the stored website', () => {
    expect(onlyRealChanges({ name: 'Musterstadt', description: 'New text' }, stored)).toEqual({
      description: 'New text',
    });
  });

  it('treats clearing the description as a change', () => {
    expect(onlyRealChanges({ name: 'Musterstadt', description: null }, stored)).toEqual({
      description: null,
    });
  });

  it('leaves nothing to save when the form sends what is stored', () => {
    expect(isEmptyChanges(onlyRealChanges({ ...stored }, stored))).toBe(true);
  });
});
