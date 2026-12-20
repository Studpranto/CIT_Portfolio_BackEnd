import type { Links } from '../http/links.js';

// Rows as node-postgres returns them: snake_case, numeric columns as strings, NULL as null.
// Representations: camelCase, numbers as numbers, missing values as null (never omitted),
// and every resource identified by its URI (`url`).

type Numeric = string | number | null | undefined;

export function toNumber(value: Numeric, decimals?: number): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  if (decimals === undefined) return n;
  const factor = 10 ** decimals;
  return Math.round(n * factor) / factor;
}

const iso = (d: Date | string | null | undefined): string | null =>
  d === null || d === undefined ? null : new Date(d).toISOString();

export interface TitleRow {
  tconst: string;
  primary_title: string;
  title_type?: string | null;
  start_year?: number | null;
  end_year?: number | null;
  runtime_minutes?: number | null;
  average_rating?: Numeric;
  num_votes?: number | null;
  poster?: string | null;
}

export interface TitleDetailRow extends TitleRow {
  original_title: string | null;
  is_adult: boolean;
  plot: string | null;
  genres: string[];
  my_rating?: number | null;
}

export function toTitleRef(row: { tconst: string; primary_title: string }, links: Links) {
  return { url: links.title(row.tconst), tconst: row.tconst, title: row.primary_title };
}

export function toTitleSummary(row: TitleRow, links: Links) {
  return {
    ...toTitleRef(row, links),
    type: row.title_type ?? null,
    startYear: row.start_year ?? null,
    endYear: row.end_year ?? null,
    runtimeMinutes: row.runtime_minutes ?? null,
    averageRating: toNumber(row.average_rating, 1),
    numVotes: row.num_votes ?? 0,
    poster: row.poster ?? null,
  };
}

export function toTitleDetail(row: TitleDetailRow, links: Links, loggedIn: boolean) {
  return {
    ...toTitleSummary(row, links),
    originalTitle: row.original_title,
    isAdult: row.is_adult,
    plot: row.plot,
    genres: row.genres,
    ...(loggedIn ? { myRating: row.my_rating ?? null } : {}),
    links: {
      cast: links.titleCast(row.tconst),
      popularActors: links.titlePopularActors(row.tconst),
      similar: links.titleSimilar(row.tconst),
      rating: links.titleRating(row.tconst),
    },
  };
}

export interface NameRow {
  nconst: string;
  primary_name: string;
  birth_year?: number | null;
  death_year?: number | null;
  name_rating?: Numeric;
}

export function toNameRef(row: { nconst: string; primary_name: string }, links: Links) {
  return { url: links.name(row.nconst), nconst: row.nconst, name: row.primary_name };
}

export function toNameSummary(row: NameRow, links: Links) {
  return {
    ...toNameRef(row, links),
    birthYear: row.birth_year ?? null,
    deathYear: row.death_year ?? null,
    nameRating: toNumber(row.name_rating, 2),
  };
}

export function toNameDetail(row: NameRow & { professions: string[] }, links: Links) {
  return {
    ...toNameSummary(row, links),
    professions: row.professions,
    links: {
      titles: links.nameTitles(row.nconst),
      coplayers: links.nameCoplayers(row.nconst),
      words: links.nameWords(row.nconst),
    },
  };
}

export interface CastRow extends NameRow {
  category: string;
  job: string | null;
  characters: string[];
}

export function toCastMember(row: CastRow, links: Links) {
  return {
    ...toNameRef(row, links),
    category: row.category,
    job: row.job,
    characters: row.characters,
    nameRating: toNumber(row.name_rating, 2),
  };
}

export function toWord(row: { word: string; frequency: number }) {
  return { word: row.word, frequency: row.frequency };
}

export interface BookmarkRow {
  bookmark_id: number;
  tconst: string | null;
  nconst: string | null;
  label: string;
  note: string | null;
  created_at: Date;
}

export function toBookmark(row: BookmarkRow, links: Links) {
  const isTitle = row.tconst !== null;
  const targetId = (isTitle ? row.tconst : row.nconst) as string;
  return {
    url: links.bookmark(row.bookmark_id),
    id: row.bookmark_id,
    type: isTitle ? 'title' : 'name',
    targetId,
    target: isTitle ? links.title(targetId) : links.name(targetId),
    label: row.label,
    note: row.note,
    createdAt: iso(row.created_at),
  };
}

export interface RatingRow {
  tconst: string;
  primary_title: string;
  rating: number;
  rated_at: Date;
  average_rating?: Numeric;
  num_votes?: number;
}

export function toRating(row: RatingRow, links: Links) {
  return {
    url: links.titleRating(row.tconst),
    tconst: row.tconst,
    title: row.primary_title,
    titleUrl: links.title(row.tconst),
    rating: row.rating,
    ratedAt: iso(row.rated_at),
    ...(row.num_votes !== undefined
      ? { averageRating: toNumber(row.average_rating, 2), numVotes: row.num_votes }
      : {}),
  };
}

export interface SearchRow {
  search_id: number;
  search_type: string;
  query: string;
  searched_at: Date;
}

export function toSearchEntry(row: SearchRow, links: Links) {
  return {
    url: links.historyEntry(row.search_id),
    id: row.search_id,
    type: row.search_type,
    query: row.query,
    searchedAt: iso(row.searched_at),
  };
}

export interface UserRow {
  user_id: number;
  username: string;
  email: string;
  created_at: Date;
}

export function toUser(row: UserRow, links: Links) {
  return {
    url: links.me,
    username: row.username,
    email: row.email,
    createdAt: iso(row.created_at),
    links: { bookmarks: links.bookmarks, ratings: links.ratings, history: links.history },
  };
}
