import { z } from 'zod';
import { parse } from './validation.js';

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;

export interface Paging {
  page: number;
  pageSize: number;
  limit: number;
  offset: number;
}

export interface Page<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  self: string;
  first: string;
  prev: string | null;
  next: string | null;
}

const positiveInt = z.coerce.number().int().min(1);

/**
 * Reads ?page and ?pageSize (`limit` is accepted as an alias). A missing size, or one above
 * MAX_PAGE_SIZE, becomes DEFAULT_PAGE_SIZE; malformed values are rejected with 400.
 */
export function parsePaging(query: Record<string, unknown>): Paging {
  const page = query.page === undefined ? 1 : parse(positiveInt, query.page, 'page');
  const rawSize = query.pageSize ?? query.limit;
  let pageSize = DEFAULT_PAGE_SIZE;
  if (rawSize !== undefined) {
    const requested = parse(positiveInt, rawSize, 'pageSize');
    pageSize = requested > MAX_PAGE_SIZE ? DEFAULT_PAGE_SIZE : requested;
  }
  return { page, pageSize, limit: pageSize, offset: (page - 1) * pageSize };
}

/** Wraps one page of items with its totals and links to the neighbouring pages. */
export function buildPage<T>(items: T[], total: number, paging: Paging, requestUrl: URL): Page<T> {
  const totalPages = Math.max(1, Math.ceil(total / paging.pageSize));
  const at = (page: number): string => {
    const url = new URL(requestUrl);
    url.searchParams.delete('limit');
    url.searchParams.set('page', String(page));
    url.searchParams.set('pageSize', String(paging.pageSize));
    return url.toString();
  };
  return {
    items,
    page: paging.page,
    pageSize: paging.pageSize,
    total,
    totalPages,
    self: at(paging.page),
    first: at(1),
    prev: paging.page > 1 ? at(Math.min(paging.page - 1, totalPages)) : null,
    next: paging.page < totalPages ? at(paging.page + 1) : null,
  };
}

/** Separates the `total_count` window column that paged queries add to every row. */
export function splitTotal<T extends { total_count: number | string }>(
  rows: T[],
): { rows: Omit<T, 'total_count'>[]; total: number } {
  return {
    rows: rows.map(({ total_count: _total, ...rest }) => rest),
    total: Number(rows[0]?.total_count ?? 0),
  };
}
