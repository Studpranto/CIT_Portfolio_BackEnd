import { z } from 'zod';
import { badRequest } from './errors.js';

/** Parses `value` with `schema`; a failure becomes a 400 response naming the input. */
export function parse<S extends z.ZodTypeAny>(schema: S, value: unknown, name: string): z.infer<S> {
  const result = schema.safeParse(value);
  if (!result.success) {
    const details = result.error.issues
      .map((i) => (i.path.length ? `${i.path.join('.')}: ${i.message}` : i.message))
      .join('; ');
    throw badRequest(`Invalid ${name}: ${details}`);
  }
  return result.data;
}

export const tconstSchema = z
  .string()
  .regex(/^tt\d{7,10}$/, 'must be an IMDB title id such as tt0109830');
export const nconstSchema = z
  .string()
  .regex(/^nm\d{7,10}$/, 'must be an IMDB name id such as nm0000158');
export const idSchema = z.coerce.number().int().positive().max(2_147_483_647);

/** A free-text search parameter. */
export const searchText = z.string().trim().min(1, 'must not be empty').max(200);
export const optionalSearchText = z.string().trim().max(200).optional();

/** Splits a keyword query such as "bruce wayne" or "bruce,wayne" into words. */
export function keywords(q: unknown): string[] {
  const text = parse(searchText, q, 'query parameter q');
  const words = text.toLowerCase().split(/[\s,]+/).filter(Boolean);
  if (words.length > 10) throw badRequest('Invalid query parameter q: at most 10 keywords');
  return words;
}

/** Path parameters as plain strings (nested routers lose Express' typed params). */
export function param(params: unknown, name: string): string | undefined {
  return (params as Record<string, string | undefined>)[name];
}
