import type { Queryable } from '../db/database.js';
import { splitTotal, type Paging } from '../http/paging.js';
import type { NameRow, TitleRow } from '../mappers/representations.js';
import { TITLE_COLUMNS } from './titleRepository.js';

type Total = { total_count: number };
export type CoplayerOrder = 'frequency' | 'popularity';

export function createNameRepository(db: Queryable) {
  return {
    async get(nconst: string): Promise<(NameRow & { professions: string[] }) | null> {
      const { rows } = await db.query<NameRow & { professions: string[] }>(
        `SELECT n.nconst, n.primary_name, n.birth_year, n.death_year, n.name_rating,
           coalesce((SELECT array_agg(pp.profession ORDER BY pp.profession)
                     FROM person_profession pp WHERE pp.nconst = n.nconst), '{}') AS professions
         FROM person n WHERE n.nconst = $1`,
        [nconst],
      );
      return rows[0] ?? null;
    },

    async exists(nconst: string): Promise<boolean> {
      const { rowCount } = await db.query('SELECT 1 FROM person WHERE nconst = $1', [nconst]);
      return rowCount === 1;
    },

    /** Titles the person took part in (cast or crew), newest first. */
    async titles(nconst: string, paging: Paging) {
      const { rows } = await db.query<TitleRow & { roles: string[] } & Total>(
        `SELECT ${TITLE_COLUMNS}, array_agg(DISTINCT r.role ORDER BY r.role) AS roles,
           count(*) OVER ()::int AS total_count
         FROM (SELECT tconst, category AS role FROM principal WHERE nconst = $1
               UNION SELECT tconst, role FROM crew WHERE nconst = $1) r
         JOIN title t ON t.tconst = r.tconst
         GROUP BY t.tconst
         ORDER BY t.start_year DESC NULLS LAST, t.tconst
         LIMIT $2 OFFSET $3`,
        [nconst, paging.limit, paging.offset],
      );
      return splitTotal(rows);
    },

    /** 1-D.6 (by frequency) or 1-D.8 (by popularity). */
    async coplayers(nconst: string, order: CoplayerOrder, paging: Paging) {
      const sql =
        order === 'popularity'
          ? `SELECT c.nconst, c.primary_name, n.birth_year, n.death_year, c.name_rating, c.frequency,
               count(*) OVER ()::int AS total_count
             FROM popular_coplayers($1) WITH ORDINALITY AS c(nconst, primary_name, name_rating, frequency, pos)
             JOIN person n ON n.nconst = c.nconst
             ORDER BY c.pos LIMIT $2 OFFSET $3`
          : `SELECT c.nconst, c.primary_name, n.birth_year, n.death_year, n.name_rating, c.frequency,
               count(*) OVER ()::int AS total_count
             FROM coplayers_by_nconst($1) WITH ORDINALITY AS c(nconst, primary_name, frequency, pos)
             JOIN person n ON n.nconst = c.nconst
             ORDER BY c.pos LIMIT $2 OFFSET $3`;
      const { rows } = await db.query<NameRow & { frequency: number } & Total>(sql, [
        nconst,
        paging.limit,
        paging.offset,
      ]);
      return splitTotal(rows);
    },

    /** 1-D.10 */
    async words(nconst: string, paging: Paging) {
      const { rows } = await db.query<{ word: string; frequency: number } & Total>(
        `SELECT f.word, f.frequency, count(*) OVER ()::int AS total_count
         FROM person_words_by_nconst($1, NULL) WITH ORDINALITY AS f(word, frequency, pos)
         ORDER BY f.pos LIMIT $2 OFFSET $3`,
        [nconst, paging.limit, paging.offset],
      );
      return splitTotal(rows);
    },
  };
}

export type NameRepository = ReturnType<typeof createNameRepository>;
