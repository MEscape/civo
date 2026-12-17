/**
 * String and plain-text helpers. Zero dependencies.
 *
 * Locale-sensitive display formatting lives in `number.ts` and `date.ts` (i18n.md). The HTML
 * helpers work on text that comes from outside (external data sources): `escapeHtml` makes text
 * safe to put INTO markup, `stripHtml` takes text OUT of markup for previews. Neither is a
 * sanitizer for markup that will be rendered as HTML.
 */

import { invariant } from './assert';

const TRANSLITERATIONS: Readonly<Record<string, string>> = {
  ä: 'ae',
  ö: 'oe',
  ü: 'ue',
  ß: 'ss',
  æ: 'ae',
  œ: 'oe',
  ø: 'o',
  å: 'a',
  ł: 'l',
  đ: 'd',
};

/**
 * Builds a URL-safe slug: lowercase `a-z`, digits and single hyphens. German umlauts and `ß` are
 * transliterated (`Bürgerbüro` becomes `buergerbuero`, including NFD-decomposed input), other
 * accents are stripped, and anything else becomes a hyphen. Returns an empty string when nothing
 * usable remains, so a caller must handle that.
 *
 * @example slugify('Bürgerbüro & Co.') // 'buergerbuero-co'
 */
export function slugify(text: string): string {
  return text
    .normalize('NFC')
    .toLowerCase()
    .replace(/[äöüßæœøåłđ]/g, (char) => {
      const replacement = TRANSLITERATIONS[char];
      invariant(replacement !== undefined, 'Every letter the pattern matches has a replacement.');
      return replacement;
    })
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Truncates display text to `maxLength` graphemes, preserving combining marks and compound emoji,
 * appending an ellipsis only when truncation actually happened. The ellipsis counts toward
 * `maxLength`, and trailing whitespace before it is dropped. `maxLength` must be a safe integer;
 * with 1 the result is the ellipsis alone, with 0 or less it is empty. Never use this to shorten
 * canonical data, identifiers or tokens. Non-integer or non-finite limits throw an invariant error.
 *
 * @example truncate('Hello world', 8) // 'Hello w…'
 */
export function truncate(text: string, maxLength: number): string {
  invariant(Number.isSafeInteger(maxLength), 'The display text limit must be a safe integer.');
  if (maxLength <= 0) {
    return '';
  }
  const characters: string[] = [];
  for (const { segment } of new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(
    text,
  )) {
    if (characters.length === maxLength) {
      return `${characters.slice(0, -1).join('').trimEnd()}…`;
    }
    characters.push(segment);
  }
  return text;
}

/**
 * Collapses runs of whitespace (including newlines and non-breaking spaces) into single spaces and
 * trims the ends.
 *
 * @example normalizeWhitespace('  a \n b  ') // 'a b'
 */
export function normalizeWhitespace(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

const HTML_ENTITIES: Readonly<Record<string, string>> = {
  quot: '"',
  amp: '&',
  apos: "'",
  lt: '<',
  gt: '>',
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  hellip: '…',
  bull: '•',
  copy: '©',
  reg: '®',
  trade: '™',
  euro: '€',
  pound: '£',
  yen: '¥',
  sect: '§',
  deg: '°',
  plusmn: '±',
  auml: 'ä',
  Auml: 'Ä',
  ouml: 'ö',
  Ouml: 'Ö',
  uuml: 'ü',
  Uuml: 'Ü',
  szlig: 'ß',
  eacute: 'é',
  Eacute: 'É',
  egrave: 'è',
  Egrave: 'È',
  ecirc: 'ê',
  Ecirc: 'Ê',
  agrave: 'à',
  Agrave: 'À',
  acirc: 'â',
  Acirc: 'Â',
  ccedil: 'ç',
  Ccedil: 'Ç',
};

const HEX_RADIX = 16;
const DECIMAL_RADIX = 10;
const MAX_UNICODE_CODE_POINT = 0x10ffff;

/** The character for `digits` in `radix`, or `null` beyond Unicode; the caller's pattern guarantees digits only. */
function parseCodePoint(digits: string, radix: number): string | null {
  const code = Number.parseInt(digits, radix);
  return code <= MAX_UNICODE_CODE_POINT ? String.fromCodePoint(code) : null;
}

/**
 * Decodes named, decimal and hexadecimal HTML entities into their plain characters. Only the
 * entities listed in this file are known by name; an unknown name or a code point beyond U+10FFFF
 * stays as written.
 *
 * @example decodeHtmlEntities('W&uuml;rzburg &#x26; &amp;') // 'Würzburg & &'
 */
export function decodeHtmlEntities(text: string): string {
  return text.replace(
    /&(?:#x([0-9a-fA-F]+)|#([0-9]+)|([a-zA-Z0-9]+));/g,
    // Exactly one of the three groups matched.
    (
      match: string,
      hex: string | undefined,
      dec: string | undefined,
      named: string | undefined,
    ) => {
      if (hex !== undefined) {
        return parseCodePoint(hex, HEX_RADIX) ?? match;
      }
      if (dec !== undefined) {
        return parseCodePoint(dec, DECIMAL_RADIX) ?? match;
      }
      invariant(named !== undefined, 'One of the three groups matched.');
      // Own entries only: `&constructor;` must not find `Object.prototype.constructor`.
      return (Object.hasOwn(HTML_ENTITIES, named) ? HTML_ENTITIES[named] : undefined) ?? match;
    },
  );
}

type RawTextTag = 'script' | 'style';
const RAW_TEXT_TAGS: readonly RawTextTag[] = ['script', 'style'];
const TAG_BOUNDARY_PATTERN = /[\t\n\f\r /]/;

/** Returns the raw-text tag name when `<open...close>` opens a non-self-closing `script` or `style` element. */
function matchedRawTextTag(html: string, open: number, close: number): RawTextTag | null {
  const tagBody = html.slice(open + 1, close);
  if (tagBody.trimEnd().endsWith('/')) {
    return null;
  }
  const lower = tagBody.toLowerCase();
  for (const name of RAW_TEXT_TAGS) {
    if (lower.startsWith(name)) {
      const boundary = lower[name.length];
      if (boundary === undefined || TAG_BOUNDARY_PATTERN.test(boundary)) {
        return name;
      }
    }
  }
  return null;
}

/**
 * Removes HTML tags and decodes entities for plain-text previews. This is NOT a sanitizer:
 * never use its output to make untrusted markup safe to render as HTML
 * (security.md: "never render untrusted content as raw HTML; sanitize it
 * first if unavoidable" — this function is a preview helper, not that
 * sanitizer).
 *
 * A tag runs from `<` to the next `>`; a `<` with no `>` after it is text. One pass, linear in the
 * input: the text comes from external data sources, and a pattern that rescans to the end for every
 * `<` (`<[^>]*>`) takes seconds on a 100 KB string of them. Once a closing tag is missing, none
 * follows, so its search is not repeated.
 */
export function stripHtml(html: string): string {
  const closingPatterns: Record<RawTextTag, RegExp> = {
    script: /<\/script[\t\n\f\r ]*>/gi,
    style: /<\/style[\t\n\f\r ]*>/gi,
  };
  const unclosed = new Set<RawTextTag>();
  let text = '';
  let position = 0;

  for (;;) {
    const open = html.indexOf('<', position);
    const close = open === -1 ? -1 : html.indexOf('>', open + 1);
    if (close === -1) {
      text += html.slice(position);
      break;
    }
    text += `${html.slice(position, open)} `;
    position = close + 1;

    const tag = matchedRawTextTag(html, open, close);
    if (tag !== null && !unclosed.has(tag)) {
      const pattern = closingPatterns[tag];
      pattern.lastIndex = position;
      const end = pattern.exec(html);
      if (end === null) {
        unclosed.add(tag);
      } else {
        position = end.index + end[0].length;
      }
    }
  }

  return normalizeWhitespace(decodeHtmlEntities(text));
}

/**
 * Escapes the characters that are significant in HTML text and in quoted attribute values
 * (`& < > " '`). For text going into markup you build yourself (e-mail); in React, text is escaped
 * for you.
 *
 * @example escapeHtml('<a href="x">') // '&lt;a href=&quot;x&quot;&gt;'
 */
export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** True for canonical 36-character hexadecimal UUID strings (any version, case-insensitive). */
export function isUuid(text: string): boolean {
  return UUID_PATTERN.test(text);
}

/**
 * Returns the canonical lowercase UUID when `text` is a valid UUID, otherwise `null`.
 * Prevents case mismatches against case-sensitive PostgreSQL `text` ID columns.
 */
export function normalizeUuid(text: string): string | null {
  return UUID_PATTERN.test(text) ? text.toLowerCase() : null;
}

const ASCII_SPACE_CODE = 0x20;
const ASCII_DEL_CODE = 0x7f;

/**
 * True for a non-empty opaque identifier up to `maxLength` characters with no ASCII
 * whitespace or control characters (e.g. Better Auth user IDs).
 */
export function isOpaqueId(text: string, maxLength: number): boolean {
  if (text.length === 0 || text.length > maxLength) {
    return false;
  }
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    if (code <= ASCII_SPACE_CODE || code === ASCII_DEL_CODE) {
      return false;
    }
  }
  return true;
}

/** True for `null`, `undefined`, the empty string and a string of whitespace only. */
export function isBlank(text: string | null | undefined): boolean {
  return text === null || text === undefined || text.trim().length === 0;
}

/**
 * Trims the text; returns `null` when nothing is left (or the input is absent). For optional text
 * stored as NULL.
 *
 * @example trimToNull('  ') // null
 */
export function trimToNull(text: string | null | undefined): string | null {
  const trimmed = text?.trim();
  return trimmed === undefined || trimmed === '' ? null : trimmed;
}
