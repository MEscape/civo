import { z } from 'zod';

/** The query of an address as a page receives it: nothing in it is trusted. */
export type RawParams = Readonly<Record<string, string | string[] | undefined>>;

/** What a select of a filter strip submits for "any": a Radix select has no empty option. */
export const ANY_FILTER = '*';

/** A repeated parameter (`?q=a&q=b`) is its first value. */
export function firstOf<T>(value: T | readonly T[]): T | undefined;
export function firstOf(value: unknown): unknown;
export function firstOf(value: unknown): unknown {
  return Array.isArray(value) ? value[0] : value;
}

/** A parameter that does not fit `schema` is absent: an address can never cause an error page. */
export const param = <T extends z.ZodType>(schema: T) =>
  z.preprocess(firstOf, schema.optional().catch(undefined));

/** A text of a filter; blank text and "any" are no filter. */
export const textParam = (max: number) =>
  param(z.string().trim().max(max)).transform((value) =>
    value === '' || value === ANY_FILTER ? undefined : value,
  );

/** A day that is on the calendar, `YYYY-MM-DD`. */
export const dayParam = param(z.iso.date());

/** The page and its size as the address carries them: the use case resolves and clamps them. */
export const pageParams = {
  page: z.preprocess(firstOf, z.unknown()),
  pageSize: z.preprocess(firstOf, z.unknown()),
};
