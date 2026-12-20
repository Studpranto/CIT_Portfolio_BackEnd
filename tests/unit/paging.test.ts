import { describe, expect, it } from 'vitest';
import { ApiError } from '../../src/http/errors.js';
import {
  buildPage,
  DEFAULT_PAGE_SIZE,
  MAX_PAGE_SIZE,
  parsePaging,
  splitTotal,
} from '../../src/http/paging.js';

describe('parsePaging', () => {
  it('uses page 1 and the default size when nothing is given', () => {
    expect(parsePaging({})).toEqual({ page: 1, pageSize: DEFAULT_PAGE_SIZE, limit: 20, offset: 0 });
  });

  it('computes the offset from page and pageSize', () => {
    expect(parsePaging({ page: '3', pageSize: '10' })).toMatchObject({ limit: 10, offset: 20 });
  });

  it('falls back to the default when the requested size exceeds the maximum', () => {
    expect(parsePaging({ pageSize: String(MAX_PAGE_SIZE + 1) }).pageSize).toBe(DEFAULT_PAGE_SIZE);
  });

  it('accepts limit as an alias for pageSize', () => {
    expect(parsePaging({ limit: '5' }).pageSize).toBe(5);
  });

  it.each(['0', '-1', 'abc', '1.5'])('rejects page=%s with a 400 error', (page) => {
    expect(() => parsePaging({ page })).toThrow(ApiError);
    try {
      parsePaging({ page });
    } catch (err) {
      expect((err as ApiError).status).toBe(400);
    }
  });
});

describe('buildPage', () => {
  const url = new URL('http://api.test/api/titles?sort=popular&page=2&pageSize=5');

  it('links to the previous and next page, keeping other query parameters', () => {
    const page = buildPage(['a'], 12, { page: 2, pageSize: 5, limit: 5, offset: 5 }, url);
    expect(page.totalPages).toBe(3);
    expect(page.prev).toBe('http://api.test/api/titles?sort=popular&page=1&pageSize=5');
    expect(page.next).toBe('http://api.test/api/titles?sort=popular&page=3&pageSize=5');
  });

  it('has no previous link on the first page and no next link on the last', () => {
    const first = buildPage([], 3, { page: 1, pageSize: 5, limit: 5, offset: 0 }, url);
    expect(first.prev).toBeNull();
    expect(first.next).toBeNull();
  });
});

describe('splitTotal', () => {
  it('removes the window column and reads the total from it', () => {
    expect(splitTotal([{ a: 1, total_count: '7' }])).toEqual({ rows: [{ a: 1 }], total: 7 });
    expect(splitTotal([])).toEqual({ rows: [], total: 0 });
  });
});
