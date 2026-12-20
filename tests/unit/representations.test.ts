import { describe, expect, it } from 'vitest';
import { createLinks } from '../../src/http/links.js';
import {
  toBookmark,
  toNumber,
  toTitleDetail,
  toTitleSummary,
} from '../../src/mappers/representations.js';

const links = createLinks('http://api.test/api');

describe('toNumber', () => {
  it('turns numeric strings from PostgreSQL into rounded numbers and keeps null', () => {
    expect(toNumber('8.7000013', 1)).toBe(8.7);
    expect(toNumber('8.62')).toBe(8.62);
    expect(toNumber(null)).toBeNull();
    expect(toNumber(undefined)).toBeNull();
  });
});

describe('title representations', () => {
  const row = {
    tconst: 'tt0109830',
    primary_title: 'Forrest Gump',
    title_type: 'movie',
    start_year: 1994,
    end_year: null,
    runtime_minutes: 142,
    average_rating: '8.800000',
    num_votes: 2300000,
    poster: null,
  };

  it('identifies the title by URI and uses camelCase fields', () => {
    expect(toTitleSummary(row, links)).toEqual({
      url: 'http://api.test/api/titles/tt0109830',
      tconst: 'tt0109830',
      title: 'Forrest Gump',
      type: 'movie',
      startYear: 1994,
      endYear: null,
      runtimeMinutes: 142,
      averageRating: 8.8,
      numVotes: 2300000,
      poster: null,
    });
  });

  it('includes myRating only for logged-in callers', () => {
    const detail = {
      ...row,
      original_title: 'Forrest Gump',
      is_adult: false,
      plot: null,
      genres: ['Drama'],
      my_rating: null,
    };
    expect(toTitleDetail(detail, links, false)).not.toHaveProperty('myRating');
    expect(toTitleDetail(detail, links, true)).toHaveProperty('myRating', null);
    expect(toTitleDetail(detail, links, true).links.cast).toBe(
      'http://api.test/api/titles/tt0109830/cast',
    );
  });
});

describe('toBookmark', () => {
  it('points a person bookmark to the person resource', () => {
    const b = toBookmark(
      {
        bookmark_id: 4,
        tconst: null,
        nconst: 'nm0000158',
        label: 'Tom Hanks',
        note: null,
        created_at: new Date('2026-12-17T10:00:00Z'),
      },
      links,
    );
    expect(b).toMatchObject({
      url: 'http://api.test/api/users/me/bookmarks/4',
      type: 'name',
      targetId: 'nm0000158',
      target: 'http://api.test/api/names/nm0000158',
      createdAt: '2026-12-17T10:00:00.000Z',
    });
  });
});
