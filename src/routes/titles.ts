import { Router } from 'express';
import { z } from 'zod';
import { notFound } from '../http/errors.js';
import { linksFor, requestUrl } from '../http/links.js';
import { buildPage, parsePaging } from '../http/paging.js';
import { parse, tconstSchema } from '../http/validation.js';
import {
  toCastMember,
  toRating,
  toTitleDetail,
  toTitleSummary,
} from '../mappers/representations.js';
import { requireAuth } from '../middleware/auth.js';
import { TITLE_SORTS } from '../repositories/titleRepository.js';
import type { Deps } from './deps.js';

const sortSchema = z.enum(TITLE_SORTS).default('popular');
const ratingBody = z.object({ rating: z.number().int().min(1).max(10) }).strict();

/** /api/titles: IMDB titles are read-only, apart from the caller's own rating. */
export function titlesRouter({ titles, ratings }: Deps): Router {
  const router = Router();

  async function requireTitle(raw: unknown): Promise<string> {
    const tconst = parse(tconstSchema, raw, 'title id');
    if (!(await titles.exists(tconst))) throw notFound('Title');
    return tconst;
  }

  router.get('/', async (req, res) => {
    const sort = parse(sortSchema, req.query.sort, 'sort');
    const paging = parsePaging(req.query);
    const links = linksFor(req);
    const { rows, total } = await titles.list(sort, paging);
    res.json(buildPage(rows.map((r) => toTitleSummary(r, links)), total, paging, requestUrl(req)));
  });

  router.get('/:tconst', async (req, res) => {
    const tconst = parse(tconstSchema, req.params.tconst, 'title id');
    const row = await titles.get(tconst, req.user?.id ?? null);
    if (!row) throw notFound('Title');
    res.json(toTitleDetail(row, linksFor(req), req.user !== undefined));
  });

  router.get('/:tconst/cast', async (req, res) => {
    const tconst = await requireTitle(req.params.tconst);
    const paging = parsePaging(req.query);
    const links = linksFor(req);
    const { rows, total } = await titles.cast(tconst, paging);
    res.json(buildPage(rows.map((r) => toCastMember(r, links)), total, paging, requestUrl(req)));
  });

  router.get('/:tconst/popular-actors', async (req, res) => {
    const tconst = await requireTitle(req.params.tconst);
    const paging = parsePaging(req.query);
    const links = linksFor(req);
    const { rows, total } = await titles.popularActors(tconst, paging);
    res.json(buildPage(rows.map((r) => toCastMember(r, links)), total, paging, requestUrl(req)));
  });

  router.get('/:tconst/similar', async (req, res) => {
    const tconst = await requireTitle(req.params.tconst);
    const paging = parsePaging(req.query);
    const links = linksFor(req);
    const { rows, total } = await titles.similar(tconst, paging);
    const items = rows.map((r) => ({ ...toTitleSummary(r, links), score: r.score }));
    res.json(buildPage(items, total, paging, requestUrl(req)));
  });

  // The caller's rating of this title (1-D.3).
  router.get('/:tconst/rating', requireAuth, async (req, res) => {
    const tconst = parse(tconstSchema, req.params.tconst, 'title id');
    const row = await ratings.get(req.user!.id, tconst);
    if (!row) throw notFound('Rating');
    res.json(toRating(row, linksFor(req)));
  });

  router.put('/:tconst/rating', requireAuth, async (req, res) => {
    const tconst = parse(tconstSchema, req.params.tconst, 'title id');
    const { rating } = parse(ratingBody, req.body, 'request body');
    const existed = (await ratings.get(req.user!.id, tconst)) !== null;
    await ratings.rate(req.user!.id, tconst, rating);
    const row = await ratings.get(req.user!.id, tconst);
    res.status(existed ? 200 : 201).json(toRating(row!, linksFor(req)));
  });

  router.delete('/:tconst/rating', requireAuth, async (req, res) => {
    const tconst = parse(tconstSchema, req.params.tconst, 'title id');
    if (!(await ratings.unrate(req.user!.id, tconst))) throw notFound('Rating');
    res.status(204).end();
  });

  return router;
}
