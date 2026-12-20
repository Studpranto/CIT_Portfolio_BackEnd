import { PgCode, pgErrorCode, type Queryable } from '../db/database.js';
import { conflict, notFound } from '../http/errors.js';
import { splitTotal, type Paging } from '../http/paging.js';
import type { BookmarkRow, RatingRow, SearchRow } from '../mappers/representations.js';

type Total = { total_count: number };
export type BookmarkType = 'title' | 'name';

const BOOKMARK_SELECT = `SELECT b.bookmark_id, b.tconst, b.nconst, b.note, b.created_at,
    coalesce(t.primary_title, n.primary_name) AS label
  FROM bookmark b
  LEFT JOIN title t ON t.tconst = b.tconst
  LEFT JOIN person n ON n.nconst = b.nconst`;

/** Bookmarks of one user. Every query is restricted to that user's rows. */
export function createBookmarkRepository(db: Queryable) {
  return {
    async list(userId: number, type: BookmarkType | null, paging: Paging) {
      const { rows } = await db.query<BookmarkRow & Total>(
        `SELECT x.*, count(*) OVER ()::int AS total_count FROM (${BOOKMARK_SELECT}
           WHERE b.user_id = $1
             AND ($2::text IS NULL OR ($2 = 'title') = (b.tconst IS NOT NULL))) x
         ORDER BY x.created_at DESC, x.bookmark_id DESC LIMIT $3 OFFSET $4`,
        [userId, type, paging.limit, paging.offset],
      );
      return splitTotal(rows);
    },

    async get(userId: number, bookmarkId: number): Promise<BookmarkRow | null> {
      const { rows } = await db.query<BookmarkRow>(
        `${BOOKMARK_SELECT} WHERE b.user_id = $1 AND b.bookmark_id = $2`,
        [userId, bookmarkId],
      );
      return rows[0] ?? null;
    },

    /** Returns the new id. 409 if already bookmarked, 404 if the title/person does not exist. */
    async add(userId: number, type: BookmarkType, targetId: string, note: string | null) {
      const fn = type === 'title' ? 'bookmark_title' : 'bookmark_name';
      try {
        const { rows } = await db.query<{ id: number }>(`SELECT ${fn}($1, $2, $3) AS id`, [
          userId,
          targetId,
          note,
        ]);
        return rows[0]!.id;
      } catch (err) {
        const code = pgErrorCode(err);
        if (code === PgCode.uniqueViolation) throw conflict(`This ${type} is already bookmarked`);
        if (code === PgCode.foreignKeyViolation) throw notFound(type === 'title' ? 'Title' : 'Person');
        throw err;
      }
    },

    async updateNote(userId: number, bookmarkId: number, note: string | null): Promise<boolean> {
      const { rows } = await db.query<{ ok: boolean }>(
        'SELECT update_bookmark_note($1, $2, $3) AS ok',
        [userId, bookmarkId, note],
      );
      return rows[0]!.ok;
    },

    async remove(userId: number, bookmarkId: number): Promise<boolean> {
      const { rows } = await db.query<{ ok: boolean }>('SELECT delete_bookmark($1, $2) AS ok', [
        userId,
        bookmarkId,
      ]);
      return rows[0]!.ok;
    },
  };
}

export function createRatingRepository(db: Queryable) {
  return {
    async list(userId: number, paging: Paging) {
      const { rows } = await db.query<RatingRow & Total>(
        `SELECT r.tconst, t.primary_title, r.rating, r.rated_at, count(*) OVER ()::int AS total_count
         FROM rating_history r JOIN title t ON t.tconst = r.tconst
         WHERE r.user_id = $1
         ORDER BY r.rated_at DESC, r.tconst LIMIT $2 OFFSET $3`,
        [userId, paging.limit, paging.offset],
      );
      return splitTotal(rows);
    },

    /** The user's rating of a title together with the title's current average. */
    async get(userId: number, tconst: string): Promise<RatingRow | null> {
      const { rows } = await db.query<RatingRow>(
        `SELECT r.tconst, t.primary_title, r.rating, r.rated_at, t.average_rating, t.num_votes
         FROM rating_history r JOIN title t ON t.tconst = r.tconst
         WHERE r.user_id = $1 AND r.tconst = $2`,
        [userId, tconst],
      );
      return rows[0] ?? null;
    },

    /** 1-D.3. The database keeps the average consistent and rejects values outside 1..10. */
    async rate(userId: number, tconst: string, rating: number): Promise<void> {
      try {
        await db.query('SELECT rate($1, $2, $3)', [userId, tconst, rating]);
      } catch (err) {
        if (pgErrorCode(err) === PgCode.noDataFound) throw notFound('Title');
        throw err;
      }
    },

    async unrate(userId: number, tconst: string): Promise<boolean> {
      const { rows } = await db.query<{ ok: boolean }>('SELECT unrate($1, $2) AS ok', [
        userId,
        tconst,
      ]);
      return rows[0]!.ok;
    },

    async ratedTitles(userId: number): Promise<string[]> {
      const { rows } = await db.query<{ tconst: string }>(
        'SELECT tconst FROM rating_history WHERE user_id = $1',
        [userId],
      );
      return rows.map((r) => r.tconst);
    },
  };
}

export function createHistoryRepository(db: Queryable) {
  return {
    async list(userId: number, paging: Paging) {
      const { rows } = await db.query<SearchRow & Total>(
        `SELECT search_id, search_type, query, searched_at, count(*) OVER ()::int AS total_count
         FROM search_history WHERE user_id = $1
         ORDER BY searched_at DESC, search_id DESC LIMIT $2 OFFSET $3`,
        [userId, paging.limit, paging.offset],
      );
      return splitTotal(rows);
    },

    async remove(userId: number, searchId: number): Promise<boolean> {
      const { rowCount } = await db.query(
        'DELETE FROM search_history WHERE user_id = $1 AND search_id = $2',
        [userId, searchId],
      );
      return rowCount === 1;
    },

    async clear(userId: number): Promise<void> {
      await db.query('DELETE FROM search_history WHERE user_id = $1', [userId]);
    },
  };
}

export type BookmarkRepository = ReturnType<typeof createBookmarkRepository>;
export type RatingRepository = ReturnType<typeof createRatingRepository>;
export type HistoryRepository = ReturnType<typeof createHistoryRepository>;
