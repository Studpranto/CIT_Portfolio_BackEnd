import { Router, type Request } from 'express';
import { z } from 'zod';
import { badRequest } from '../http/errors.js';
import { linksFor, requestUrl } from '../http/links.js';
import { buildPage, parsePaging, type Paging } from '../http/paging.js';
import { keywords, optionalSearchText, parse, searchText } from '../http/validation.js';
import { toNameSummary, toTitleSummary, toWord } from '../mappers/representations.js';
import type { Deps } from './deps.js';

const modeSchema = z.enum(['exact', 'best', 'weighted']).default('best');

/**
 * The searcher whose history is updated. Only the first page is recorded, so paging
 * through results does not add the same search again.
 */
const historyUser = (req: Request, paging: Paging) =>
  paging.page === 1 ? (req.user?.id ?? null) : null;

/** /api/search: the search functions of the database. */
export function searchRouter({ search }: Deps): Router {
  const router = Router();

  router.get('/titles', async (req, res) => {
    const q = parse(searchText, req.query.q, 'query parameter q');
    const paging = parsePaging(req.query);
    const links = linksFor(req);
    const { rows, total } = await search.titles(historyUser(req, paging), q, paging);
    res.json(buildPage(rows.map((r) => toTitleSummary(r, links)), total, paging, requestUrl(req)));
  });

  router.get('/titles/structured', async (req, res) => {
    const field = (name: string) => parse(optionalSearchText, req.query[name], name) || undefined;
    const query = {
      title: field('title'),
      plot: field('plot'),
      character: field('character'),
      name: field('name') ?? field('person'),
    };
    if (!Object.values(query).some(Boolean)) {
      throw badRequest('Give at least one of title, plot, character, name');
    }
    const paging = parsePaging(req.query);
    const links = linksFor(req);
    const { rows, total } = await search.structured(historyUser(req, paging), query, paging);
    res.json(buildPage(rows.map((r) => toTitleSummary(r, links)), total, paging, requestUrl(req)));
  });

  router.get('/keywords', async (req, res) => {
    const words = keywords(req.query.q);
    const mode = parse(modeSchema, req.query.mode, 'mode');
    const paging = parsePaging(req.query);
    const links = linksFor(req);
    const { rows, total } = await search.keywords(historyUser(req, paging), words, mode, paging);
    const items = rows.map((r) => {
      const extra = r as { rank?: number; score?: number };
      return {
        ...toTitleSummary(r, links),
        ...(extra.rank !== undefined ? { rank: extra.rank } : {}),
        ...(extra.score !== undefined ? { score: Math.round(extra.score * 10000) / 10000 } : {}),
      };
    });
    res.json(buildPage(items, total, paging, requestUrl(req)));
  });

  router.get('/names', async (req, res) => {
    const q = parse(searchText, req.query.q, 'query parameter q');
    const paging = parsePaging(req.query);
    const links = linksFor(req);
    const { rows, total } = await search.names(historyUser(req, paging), q, paging);
    res.json(buildPage(rows.map((r) => toNameSummary(r, links)), total, paging, requestUrl(req)));
  });

  router.get('/names/by-character', async (req, res) => {
    const q = parse(searchText, req.query.q, 'query parameter q');
    const paging = parsePaging(req.query);
    const links = linksFor(req);
    const { rows, total } = await search.namesByCharacter(historyUser(req, paging), q, paging);
    res.json(buildPage(rows.map((r) => toNameSummary(r, links)), total, paging, requestUrl(req)));
  });

  router.get('/words', async (req, res) => {
    const words = keywords(req.query.q);
    const paging = parsePaging(req.query);
    const { rows, total } = await search.words(historyUser(req, paging), words, paging);
    res.json(buildPage(rows.map(toWord), total, paging, requestUrl(req)));
  });

  return router;
}
