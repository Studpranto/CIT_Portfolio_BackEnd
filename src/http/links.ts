import type { Request } from 'express';

/** Builds the URIs that identify every resource (requirement 2-A.2). */
export function createLinks(apiBase: string) {
  const e = encodeURIComponent;
  const me = `${apiBase}/users/me`;
  return {
    root: apiBase,
    titles: `${apiBase}/titles`,
    title: (tconst: string) => `${apiBase}/titles/${e(tconst)}`,
    titleCast: (tconst: string) => `${apiBase}/titles/${e(tconst)}/cast`,
    titlePopularActors: (tconst: string) => `${apiBase}/titles/${e(tconst)}/popular-actors`,
    titleSimilar: (tconst: string) => `${apiBase}/titles/${e(tconst)}/similar`,
    titleRating: (tconst: string) => `${apiBase}/titles/${e(tconst)}/rating`,
    name: (nconst: string) => `${apiBase}/names/${e(nconst)}`,
    nameTitles: (nconst: string) => `${apiBase}/names/${e(nconst)}/titles`,
    nameCoplayers: (nconst: string) => `${apiBase}/names/${e(nconst)}/coplayers`,
    nameWords: (nconst: string) => `${apiBase}/names/${e(nconst)}/words`,
    search: `${apiBase}/search`,
    login: `${apiBase}/auth/login`,
    users: `${apiBase}/users`,
    me,
    bookmarks: `${me}/bookmarks`,
    bookmark: (id: number) => `${me}/bookmarks/${id}`,
    ratings: `${me}/ratings`,
    history: `${me}/history`,
    historyEntry: (id: number) => `${me}/history/${id}`,
  };
}

export type Links = ReturnType<typeof createLinks>;

export function requestUrl(req: Request): URL {
  return new URL(req.originalUrl, `${req.protocol}://${req.get('host')}`);
}

export function linksFor(req: Request): Links {
  return createLinks(`${req.protocol}://${req.get('host')}/api`);
}
