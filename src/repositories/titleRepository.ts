import type { Queryable } from '../db/database.js';
import { splitTotal, type Paging } from '../http/paging.js';
import type { CastRow, NameRow, TitleDetailRow, TitleRow } from '../mappers/representations.js';

export const TITLE_COLUMNS = `t.tconst, t.primary_title, t.title_type, t.start_year, t.end_year,
  t.runtime_minutes, t.average_rating, t.num_votes, t.poster`;

/** Fixed ORDER BY clauses; the client chooses a key, never SQL text. */
const SORTS = {
  popular: 't.num_votes DESC, t.tconst',
  rating: 't.average_rating DESC NULLS LAST, t.num_votes DESC, t.tconst',
  year: 't.start_year DESC NULLS LAST, t.num_votes DESC, t.tconst',
} as const;
export type TitleSort = keyof typeof SORTS;
export const TITLE_SORTS = Object.keys(SORTS) as [TitleSort, ...TitleSort[]];

type Total = { total_count: number };

export function createTitleRepository(db: Queryable) {
  return {
    async list(sort: TitleSort, paging: Paging) {
      const { rows } = await db.query<TitleRow & Total>(
        `SELECT ${TITLE_COLUMNS}, count(*) OVER ()::int AS total_count
         FROM title t ORDER BY ${SORTS[sort]} LIMIT $1 OFFSET $2`,
        [paging.limit, paging.offset],
      );
      return splitTotal(rows);
    },

    /** One title with its genres; `my_rating` is the given user's rating, if any. */
    async get(tconst: string, userId: number | null): Promise<TitleDetailRow | null> {
      const { rows } = await db.query<TitleDetailRow>(
        `SELECT ${TITLE_COLUMNS}, t.original_title, t.is_adult, t.plot,
           coalesce((SELECT array_agg(g.name ORDER BY g.name)
                     FROM title_genre tg JOIN genre g ON g.genre_id = tg.genre_id
                     WHERE tg.tconst = t.tconst), '{}') AS genres,
           (SELECT r.rating FROM rating_history r
            WHERE r.user_id = $2 AND r.tconst = t.tconst) AS my_rating
         FROM title t WHERE t.tconst = $1`,
        [tconst, userId],
      );
      return rows[0] ?? null;
    },

    async exists(tconst: string): Promise<boolean> {
      const { rowCount } = await db.query('SELECT 1 FROM title WHERE tconst = $1', [tconst]);
      return rowCount === 1;
    },

    /** Cast and crew in billing order. */
    async cast(tconst: string, paging: Paging) {
      const { rows } = await db.query<CastRow & Total>(
        `SELECT p.nconst, n.primary_name, n.birth_year, n.death_year, n.name_rating,
           p.category, p.job,
           coalesce((SELECT array_agg(c.character_name ORDER BY c.character_name)
                     FROM title_character c
                     WHERE c.tconst = p.tconst AND c.ordering = p.ordering), '{}') AS characters,
           count(*) OVER ()::int AS total_count
         FROM principal p JOIN person n ON n.nconst = p.nconst
         WHERE p.tconst = $1
         ORDER BY p.ordering LIMIT $2 OFFSET $3`,
        [tconst, paging.limit, paging.offset],
      );
      return splitTotal(rows);
    },

    /** 1-D.8: the actors of a title, most popular (highest name rating) first. */
    async popularActors(tconst: string, paging: Paging) {
      const { rows } = await db.query<CastRow & Total>(
        `SELECT f.nconst, f.primary_name, f.name_rating, p.category, p.job,
           coalesce((SELECT array_agg(c.character_name ORDER BY c.character_name)
                     FROM title_character c
                     WHERE c.tconst = p.tconst AND c.ordering = p.ordering), '{}') AS characters,
           count(*) OVER ()::int AS total_count
         FROM popular_actors($1) WITH ORDINALITY AS f(nconst, primary_name, name_rating, pos)
         JOIN LATERAL (SELECT * FROM principal pr
                       WHERE pr.tconst = $1 AND pr.nconst = f.nconst
                       ORDER BY pr.ordering LIMIT 1) p ON true
         ORDER BY f.pos LIMIT $2 OFFSET $3`,
        [tconst, paging.limit, paging.offset],
      );
      return splitTotal(rows);
    },

    /** 1-D.9 */
    async similar(tconst: string, paging: Paging) {
      const { rows } = await db.query<TitleRow & { score: number } & Total>(
        `SELECT ${TITLE_COLUMNS}, f.score, count(*) OVER ()::int AS total_count
         FROM similar_movies($1) WITH ORDINALITY AS f(tconst, primary_title, score, pos)
         JOIN title t ON t.tconst = f.tconst
         ORDER BY f.pos LIMIT $2 OFFSET $3`,
        [tconst, paging.limit, paging.offset],
      );
      return splitTotal(rows);
    },
  };
}

export type TitleRepository = ReturnType<typeof createTitleRepository>;
export type { NameRow };
