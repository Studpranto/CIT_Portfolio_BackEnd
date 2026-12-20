import { Router } from 'express';
import { z } from 'zod';
import { notFound } from '../http/errors.js';
import { linksFor, requestUrl } from '../http/links.js';
import { buildPage, parsePaging } from '../http/paging.js';
import { idSchema, nconstSchema, param, parse, tconstSchema } from '../http/validation.js';
import { toBookmark, toRating, toSearchEntry, toUser } from '../mappers/representations.js';
import { requireAuth, requireSelf } from '../middleware/auth.js';
import type { Deps } from './deps.js';

const username = z.string().trim().regex(/^[A-Za-z0-9_.-]{3,50}$/, '3–50 letters, digits, _ . -');
const email = z.string().trim().toLowerCase().email().max(254);
const password = z.string().min(8, 'at least 8 characters').max(72, 'at most 72 characters');
const note = z.string().trim().max(2000).nullable().optional();

const registerBody = z.object({ username, email, password }).strict();
const updateBody = z
  .object({ email: email.optional(), password: password.optional() })
  .strict()
  .refine((b) => b.email !== undefined || b.password !== undefined, 'give email and/or password');
const loginBody = z.object({ username: z.string().min(1), password: z.string().min(1) }).strict();
const bookmarkType = z.enum(['title', 'name']);
const addBookmarkBody = z.object({ type: bookmarkType, id: z.string(), note }).strict();
const noteBody = z.object({ note }).strict();

/** POST /api/auth/login */
export function authRouter({ users, auth }: Deps): Router {
  const router = Router();
  router.post('/login', async (req, res) => {
    const body = parse(loginBody, req.body, 'request body');
    const { token, user } = await users.login(body.username, body.password);
    res.json({
      token,
      tokenType: 'Bearer',
      expiresIn: auth.expiresIn,
      user: toUser(user, linksFor(req)),
    });
  });
  return router;
}

/** /api/users: registration, and everything that belongs to one user. */
export function usersRouter({ users, bookmarks, ratings, history }: Deps): Router {
  const router = Router();

  router.post('/', async (req, res) => {
    const body = parse(registerBody, req.body, 'request body');
    const user = await users.register(body);
    const links = linksFor(req);
    res.status(201).location(links.me).json(toUser(user, links));
  });

  // Everything below needs a token, and the caller may only reach their own data.
  const self = Router({ mergeParams: true });
  router.use('/:userId', requireAuth, requireSelf, self);
  const uid = (req: { user?: { id: number } }) => req.user!.id;

  self.get('/', async (req, res) => {
    res.json(toUser(await users.get(uid(req)), linksFor(req)));
  });

  self.put('/', async (req, res) => {
    const body = parse(updateBody, req.body, 'request body');
    res.json(toUser(await users.update(uid(req), body), linksFor(req)));
  });

  self.delete('/', async (req, res) => {
    await users.remove(uid(req));
    res.status(204).end();
  });

  // Bookmarks of titles and people.
  self.get('/bookmarks', async (req, res) => {
    const type = req.query.type === undefined ? null : parse(bookmarkType, req.query.type, 'type');
    const paging = parsePaging(req.query);
    const links = linksFor(req);
    const { rows, total } = await bookmarks.list(uid(req), type, paging);
    res.json(buildPage(rows.map((r) => toBookmark(r, links)), total, paging, requestUrl(req)));
  });

  self.post('/bookmarks', async (req, res) => {
    const body = parse(addBookmarkBody, req.body, 'request body');
    const targetId = parse(body.type === 'title' ? tconstSchema : nconstSchema, body.id, 'id');
    const id = await bookmarks.add(uid(req), body.type, targetId, body.note || null);
    const links = linksFor(req);
    const row = await bookmarks.get(uid(req), id);
    res.status(201).location(links.bookmark(id)).json(toBookmark(row!, links));
  });

  const bookmarkId = (raw: unknown) => parse(idSchema, raw, 'bookmark id');

  self.get('/bookmarks/:bookmarkId', async (req, res) => {
    const row = await bookmarks.get(uid(req), bookmarkId(param(req.params, 'bookmarkId')));
    if (!row) throw notFound('Bookmark');
    res.json(toBookmark(row, linksFor(req)));
  });

  self.put('/bookmarks/:bookmarkId', async (req, res) => {
    const id = bookmarkId(param(req.params, 'bookmarkId'));
    const body = parse(noteBody, req.body, 'request body');
    if (!(await bookmarks.updateNote(uid(req), id, body.note || null))) throw notFound('Bookmark');
    res.json(toBookmark((await bookmarks.get(uid(req), id))!, linksFor(req)));
  });

  self.delete('/bookmarks/:bookmarkId', async (req, res) => {
    const id = bookmarkId(param(req.params, 'bookmarkId'));
    if (!(await bookmarks.remove(uid(req), id))) throw notFound('Bookmark');
    res.status(204).end();
  });

  // Rating history (ratings are created and changed through /titles/:tconst/rating).
  self.get('/ratings', async (req, res) => {
    const paging = parsePaging(req.query);
    const links = linksFor(req);
    const { rows, total } = await ratings.list(uid(req), paging);
    res.json(buildPage(rows.map((r) => toRating(r, links)), total, paging, requestUrl(req)));
  });

  // Search history.
  self.get('/history', async (req, res) => {
    const paging = parsePaging(req.query);
    const links = linksFor(req);
    const { rows, total } = await history.list(uid(req), paging);
    res.json(buildPage(rows.map((r) => toSearchEntry(r, links)), total, paging, requestUrl(req)));
  });

  self.delete('/history', async (req, res) => {
    await history.clear(uid(req));
    res.status(204).end();
  });

  self.delete('/history/:searchId', async (req, res) => {
    const id = parse(idSchema, param(req.params, 'searchId'), 'search id');
    if (!(await history.remove(uid(req), id))) throw notFound('Search history entry');
    res.status(204).end();
  });

  return router;
}
