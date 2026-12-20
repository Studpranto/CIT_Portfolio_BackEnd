import type { Queryable } from '../db/database.js';
import { splitTotal, type Paging } from '../http/paging.js';
import type { NameRow, TitleRow } from '../mappers/representations.js';
import { TITLE_COLUMNS } from './titleRepository.js';

type Total = { total_count: number };
export type KeywordMode = 'exact' | 'best' | 'weighted';

export interface StructuredQuery {
  title?: string | undefined;
  plot?: string | undefined;
  character?: string | undefined;
  name?: string | undefined;
}

/**
 * Every search calls the database function, which also writes the search history.
 * `userId` is null for anonymous searches (nothing is recorded).
 * WITH ORDINALITY keeps the order the function produced.
 */
export function createSearchRepository(db: Queryable) {
  async function titleSearch<Extra extends object = object>(
    call: string,
    extraColumns: string,
    params: unknown[],
    paging: Paging,
  ) {
    const n = params.length;
    const { rows } = await db.query<TitleRow & Extra & Total>(
      `SELECT ${TITLE_COLUMNS}${extraColumns}, count(*) OVER ()::int AS total_count
       FROM ${call} JOIN title t ON t.tconst = f.tconst
       ORDER BY f.pos LIMIT $${n + 1} OFFSET $${n + 2}`,
      [...params, paging.limit, paging.offset],
    );
    return splitTotal(rows);
  }

  return {
    /** 1-D.2 */
    titles(userId: number | null, q: string, paging: Paging) {
      return titleSearch(
        'string_search($1::int, $2) WITH ORDINALITY AS f(tconst, primary_title, pos)',
        '',
        [userId, q],
        paging,
      );
    },

    /** 1-D.4 */
    structured(userId: number | null, q: StructuredQuery, paging: Paging) {
      return titleSearch(
        `structured_string_search($1::int, $2, $3, $4, $5)
           WITH ORDINALITY AS f(tconst, primary_title, pos)`,
        '',
        [userId, q.title ?? null, q.plot ?? null, q.character ?? null, q.name ?? null],
        paging,
      );
    },

    /** 1-D.11, 1-D.12, 1-D.14 */
    keywords(userId: number | null, words: string[], mode: KeywordMode, paging: Paging) {
      switch (mode) {
        case 'exact':
          return titleSearch(
            'exact_match_query($1::int, VARIADIC $2::text[]) WITH ORDINALITY AS f(tconst, primary_title, pos)',
            '',
            [userId, words],
            paging,
          );
        case 'best':
          return titleSearch<{ rank: number }>(
            'best_match_query($1::int, VARIADIC $2::text[]) WITH ORDINALITY AS f(tconst, primary_title, rank, pos)',
            ', f.rank',
            [userId, words],
            paging,
          );
        case 'weighted':
          return titleSearch<{ score: number }>(
            'weighted_query($1::int, VARIADIC $2::text[]) WITH ORDINALITY AS f(tconst, primary_title, score, pos)',
            ', f.score',
            [userId, words],
            paging,
          );
      }
    },

    /** 1-D.5 */
    async names(userId: number | null, q: string, paging: Paging) {
      const { rows } = await db.query<NameRow & Total>(
        `SELECT n.nconst, n.primary_name, n.birth_year, n.death_year, n.name_rating,
           count(*) OVER ()::int AS total_count
         FROM find_names($1::int, $2) WITH ORDINALITY AS f(nconst, primary_name, name_rating, pos)
         JOIN person n ON n.nconst = f.nconst
         ORDER BY f.pos LIMIT $3 OFFSET $4`,
        [userId, q, paging.limit, paging.offset],
      );
      return splitTotal(rows);
    },

    /** 1-D.5: people who played a character whose name contains q. */
    async namesByCharacter(userId: number | null, q: string, paging: Paging) {
      const { rows } = await db.query<NameRow & Total>(
        `SELECT n.nconst, n.primary_name, n.birth_year, n.death_year, n.name_rating,
           count(*) OVER ()::int AS total_count
         FROM find_names_by_character($1::int, $2) WITH ORDINALITY AS f(nconst, primary_name, name_rating, pos)
         JOIN person n ON n.nconst = f.nconst
         ORDER BY f.pos LIMIT $3 OFFSET $4`,
        [userId, q, paging.limit, paging.offset],
      );
      return splitTotal(rows);
    },

    /** 1-D.13 */
    async words(userId: number | null, words: string[], paging: Paging) {
      const { rows } = await db.query<{ word: string; frequency: number } & Total>(
        `SELECT f.word, f.frequency, count(*) OVER ()::int AS total_count
         FROM word_to_words_query($1::int, VARIADIC $2::text[]) WITH ORDINALITY AS f(word, frequency, pos)
         ORDER BY f.pos LIMIT $3 OFFSET $4`,
        [userId, words, paging.limit, paging.offset],
      );
      return splitTotal(rows);
    },
  };
}

export type SearchRepository = ReturnType<typeof createSearchRepository>;
