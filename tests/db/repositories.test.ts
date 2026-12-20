import pg from 'pg';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ApiError } from '../../src/http/errors.js';
import { createSearchRepository } from '../../src/repositories/searchRepository.js';
import { createTitleRepository } from '../../src/repositories/titleRepository.js';
import {
  createBookmarkRepository,
  createHistoryRepository,
  createRatingRepository,
} from '../../src/repositories/userDataRepository.js';
import { createUserRepository } from '../../src/repositories/userRepository.js';
import { FORREST_GUMP, THE_MATRIX, testDatabaseUrl, uniqueName } from '../helpers.js';

// Each test runs inside a transaction that is rolled back, so the database is unchanged
// afterwards and repeated runs give the same result.
const paging = { page: 1, pageSize: 20, limit: 20, offset: 0 };
let pool: pg.Pool;
let client: pg.PoolClient;

beforeAll(() => {
  pool = new pg.Pool({ connectionString: testDatabaseUrl(), max: 1 });
});
afterAll(() => pool.end());
beforeEach(async () => {
  client = await pool.connect();
  await client.query('BEGIN');
});
afterEach(async () => {
  await client.query('ROLLBACK');
  client.release();
});

const newUser = async () =>
  (await createUserRepository(client).create(uniqueName('repo'), `${uniqueName('r')}@example.com`, 'x'))
    .user_id;

describe('titleRepository', () => {
  it('returns a title with its genres', async () => {
    const title = await createTitleRepository(client).get(FORREST_GUMP, null);
    expect(title).toMatchObject({ primary_title: 'Forrest Gump', genres: ['Drama', 'Romance'] });
  });

  it('returns null for an unknown title', async () => {
    expect(await createTitleRepository(client).get('tt9999999', null)).toBeNull();
  });
});

describe('ratingRepository', () => {
  it('updates the average on a vote and restores it when the vote is withdrawn', async () => {
    const titles = createTitleRepository(client);
    const ratings = createRatingRepository(client);
    const userId = await newUser();
    const before = await titles.get(THE_MATRIX, userId);

    await ratings.rate(userId, THE_MATRIX, 10);
    const after = await titles.get(THE_MATRIX, userId);
    expect(after!.num_votes).toBe(before!.num_votes! + 1);
    expect(Number(after!.average_rating)).toBeGreaterThan(Number(before!.average_rating));
    expect(after!.my_rating).toBe(10);

    await ratings.rate(userId, THE_MATRIX, 2); // a second vote replaces the first
    expect((await titles.get(THE_MATRIX, userId))!.num_votes).toBe(before!.num_votes! + 1);

    expect(await ratings.unrate(userId, THE_MATRIX)).toBe(true);
    const restored = await titles.get(THE_MATRIX, userId);
    expect(restored!.num_votes).toBe(before!.num_votes);
    expect(Number(restored!.average_rating)).toBeCloseTo(Number(before!.average_rating), 10);
  });

  it('maps an unknown title to a 404 error', async () => {
    const userId = await newUser();
    await expect(createRatingRepository(client).rate(userId, 'tt9999999', 5)).rejects.toMatchObject({
      status: 404,
    });
  });
});

describe('bookmarkRepository', () => {
  it('adds a bookmark once and rejects a duplicate with 409', async () => {
    const bookmarks = createBookmarkRepository(client);
    const userId = await newUser();
    const id = await bookmarks.add(userId, 'title', FORREST_GUMP, 'note');
    expect(await bookmarks.get(userId, id)).toMatchObject({ label: 'Forrest Gump', note: 'note' });

    const duplicate = bookmarks.add(userId, 'title', FORREST_GUMP, null);
    await expect(duplicate).rejects.toBeInstanceOf(ApiError);
    await expect(duplicate).rejects.toMatchObject({ status: 409 });
  });
});

describe('searchRepository', () => {
  it('finds titles and records the search for the user', async () => {
    const userId = await newUser();
    const { rows, total } = await createSearchRepository(client).titles(userId, 'batman', paging);
    expect(total).toBe(3);
    expect(rows.map((r) => r.tconst)).toContain('tt0372784');

    const history = await createHistoryRepository(client).list(userId, paging);
    expect(history.rows).toEqual([expect.objectContaining({ search_type: 'string', query: 'batman' })]);
  });

  it('does not record anonymous searches', async () => {
    const before = await client.query('SELECT count(*)::int AS n FROM search_history');
    await createSearchRepository(client).keywords(null, ['gotham'], 'weighted', paging);
    const after = await client.query('SELECT count(*)::int AS n FROM search_history');
    expect(after.rows[0].n).toBe(before.rows[0].n);
  });
});
