import { Router } from 'express';
import { z } from 'zod';
import { notFound } from '../http/errors.js';
import { linksFor, requestUrl } from '../http/links.js';
import { buildPage, parsePaging } from '../http/paging.js';
import { nconstSchema, parse } from '../http/validation.js';
import {
  toNameDetail,
  toNameSummary,
  toTitleSummary,
  toWord,
} from '../mappers/representations.js';
import type { Deps } from './deps.js';

const orderSchema = z.enum(['frequency', 'popularity']).default('frequency');

/** /api/names: people (read-only). */
export function namesRouter({ names }: Deps): Router {
  const router = Router();

  async function requirePerson(raw: unknown): Promise<string> {
    const nconst = parse(nconstSchema, raw, 'name id');
    if (!(await names.exists(nconst))) throw notFound('Person');
    return nconst;
  }

  router.get('/:nconst', async (req, res) => {
    const nconst = parse(nconstSchema, req.params.nconst, 'name id');
    const row = await names.get(nconst);
    if (!row) throw notFound('Person');
    res.json(toNameDetail(row, linksFor(req)));
  });

  router.get('/:nconst/titles', async (req, res) => {
    const nconst = await requirePerson(req.params.nconst);
    const paging = parsePaging(req.query);
    const links = linksFor(req);
    const { rows, total } = await names.titles(nconst, paging);
    const items = rows.map((r) => ({ ...toTitleSummary(r, links), roles: r.roles }));
    res.json(buildPage(items, total, paging, requestUrl(req)));
  });

  router.get('/:nconst/coplayers', async (req, res) => {
    const nconst = await requirePerson(req.params.nconst);
    const order = parse(orderSchema, req.query.order, 'order');
    const paging = parsePaging(req.query);
    const links = linksFor(req);
    const { rows, total } = await names.coplayers(nconst, order, paging);
    const items = rows.map((r) => ({ ...toNameSummary(r, links), frequency: r.frequency }));
    res.json(buildPage(items, total, paging, requestUrl(req)));
  });

  router.get('/:nconst/words', async (req, res) => {
    const nconst = await requirePerson(req.params.nconst);
    const paging = parsePaging(req.query);
    const { rows, total } = await names.words(nconst, paging);
    res.json(buildPage(rows.map(toWord), total, paging, requestUrl(req)));
  });

  return router;
}
