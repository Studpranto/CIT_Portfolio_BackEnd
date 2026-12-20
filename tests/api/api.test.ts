import type pg from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp, FORREST_GUMP, THE_MATRIX, TOM_HANKS, uniqueName } from '../helpers.js';

// HTTP tests through supertest: the app is created in memory, no server is started by hand.
let app: ReturnType<typeof createTestApp>['app'];
let pool: pg.Pool;
const users: { token: string }[] = [];

async function registerAndLogin() {
  const username = uniqueName('api');
  const password = 'password123';
  await request(app)
    .post('/api/users')
    .send({ username, email: `${username}@example.com`, password })
    .expect(201);
  const login = await request(app).post('/api/auth/login').send({ username, password }).expect(200);
  const user = { token: login.body.token as string };
  users.push(user);
  return user;
}

beforeAll(() => {
  ({ app, pool } = createTestApp());
});

afterAll(async () => {
  // Deleting the test users also withdraws their votes (see userService.remove).
  for (const u of users) {
    await request(app).delete('/api/users/me').set('Authorization', `Bearer ${u.token}`);
  }
  await pool.end();
});

describe('reading IMDB data', () => {
  it('GET /api/titles/:tconst returns the title identified by its URI', async () => {
    const res = await request(app).get(`/api/titles/${FORREST_GUMP}`).expect(200);
    expect(res.body.url).toMatch(new RegExp(`/api/titles/${FORREST_GUMP}$`));
    expect(res.body).toMatchObject({ title: 'Forrest Gump', genres: ['Drama', 'Romance'] });
    expect(res.body).not.toHaveProperty('myRating');
  });

  it('rejects a malformed id with 400 and an unknown id with 404', async () => {
    const bad = await request(app).get('/api/titles/abc').expect(400);
    expect(bad.body.error).toMatchObject({ status: 400, code: 'validation_error' });
    await request(app).get('/api/titles/tt9999999').expect(404);
  });

  it('does not offer changes to IMDB data', async () => {
    await request(app).delete(`/api/titles/${FORREST_GUMP}`).expect(404);
    await request(app).post('/api/titles').send({}).expect(404);
  });
});

describe('paged listings', () => {
  it('returns one page with links to the neighbouring pages', async () => {
    const res = await request(app).get('/api/titles?pageSize=5').expect(200);
    expect(res.body.items).toHaveLength(5);
    expect(res.body).toMatchObject({ page: 1, pageSize: 5, total: 12, totalPages: 3, prev: null });
    expect(res.body.items.every((t: { url: string }) => t.url.includes('/api/titles/'))).toBe(true);

    const next = await request(app).get(new URL(res.body.next).pathname + new URL(res.body.next).search);
    expect(next.body.page).toBe(2);
    expect(next.body.prev).toContain('page=1');
  });

  it('applies the default page size when the requested size is too large', async () => {
    const res = await request(app).get('/api/titles?pageSize=1000').expect(200);
    expect(res.body.pageSize).toBe(20);
  });
});

describe('authentication and authorisation', () => {
  it('rejects a request for user data without a token (401)', async () => {
    const res = await request(app).get('/api/users/me/bookmarks').expect(401);
    expect(res.body).toEqual({
      error: { status: 401, code: 'unauthorized', message: 'You must be logged in' },
    });
  });

  it("rejects access to another user's data (403)", async () => {
    const { token } = await registerAndLogin();
    await request(app).get('/api/users/1/bookmarks').set('Authorization', `Bearer ${token}`).expect(403);
  });

  it('rejects an invalid token (401) and a wrong password (401)', async () => {
    await request(app).get('/api/titles').set('Authorization', 'Bearer nonsense').expect(401);
    await request(app).post('/api/auth/login').send({ username: 'nobody', password: 'x' }).expect(401);
  });
});

describe('writing framework data', () => {
  it('creates, lists, updates and deletes a bookmark', async () => {
    const { token } = await registerAndLogin();
    const auth = { Authorization: `Bearer ${token}` };

    const created = await request(app)
      .post('/api/users/me/bookmarks')
      .set(auth)
      .send({ type: 'name', id: TOM_HANKS, note: 'favourite' })
      .expect(201);
    expect(created.headers.location).toBe(created.body.url);
    expect(created.body).toMatchObject({ type: 'name', targetId: TOM_HANKS, label: 'Tom Hanks' });

    await request(app)
      .post('/api/users/me/bookmarks')
      .set(auth)
      .send({ type: 'name', id: TOM_HANKS })
      .expect(409);

    const list = await request(app).get('/api/users/me/bookmarks').set(auth).expect(200);
    expect(list.body.items).toHaveLength(1);

    const path = new URL(created.body.url).pathname;
    const updated = await request(app).put(path).set(auth).send({ note: 'changed' }).expect(200);
    expect(updated.body.note).toBe('changed');
    await request(app).delete(path).set(auth).expect(204);
    await request(app).get(path).set(auth).expect(404);
  });

  it('rates a title, shows it as myRating and in the rating history', async () => {
    const { token } = await registerAndLogin();
    const auth = { Authorization: `Bearer ${token}` };
    const before = (await request(app).get(`/api/titles/${THE_MATRIX}`)).body.numVotes;

    await request(app).put(`/api/titles/${THE_MATRIX}/rating`).set(auth).send({ rating: 9 }).expect(201);
    await request(app).put(`/api/titles/${THE_MATRIX}/rating`).set(auth).send({ rating: 11 }).expect(400);

    const title = await request(app).get(`/api/titles/${THE_MATRIX}`).set(auth).expect(200);
    expect(title.body).toMatchObject({ myRating: 9, numVotes: before + 1 });

    const history = await request(app).get('/api/users/me/ratings').set(auth).expect(200);
    expect(history.body.items[0]).toMatchObject({ tconst: THE_MATRIX, rating: 9 });

    await request(app).delete(`/api/titles/${THE_MATRIX}/rating`).set(auth).expect(204);
    expect((await request(app).get(`/api/titles/${THE_MATRIX}`)).body.numVotes).toBe(before);
  });

  it('finds people by the name of a character they played', async () => {
    const res = await request(app).get('/api/search/names/by-character?q=bruce').expect(200);
    expect(res.body.items).toEqual([expect.objectContaining({ name: 'Christian Bale' })]);
    await request(app).get('/api/search/names/by-character').expect(400);
  });

  it('records searches of a logged-in user', async () => {
    const { token } = await registerAndLogin();
    const auth = { Authorization: `Bearer ${token}` };
    await request(app).get('/api/search/titles?q=batman').set(auth).expect(200);
    const history = await request(app).get('/api/users/me/history').set(auth).expect(200);
    expect(history.body.items).toEqual([expect.objectContaining({ type: 'string', query: 'batman' })]);
  });
});

describe('error responses', () => {
  it('never contain stack traces or SQL', async () => {
    const res = await request(app).post('/api/users').set('Content-Type', 'application/json').send('{bad');
    expect(res.status).toBe(400);
    expect(Object.keys(res.body.error).sort()).toEqual(['code', 'message', 'status']);
  });
});
