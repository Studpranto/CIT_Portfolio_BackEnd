# Backend – REST API

TypeScript on Node.js, Express 5, node-postgres. Base URL: `http://localhost:3000/api`.

```bash
cp .env.example .env   # DATABASE_URL, TEST_DATABASE_URL, JWT_SECRET, CORS_ORIGINS
npm install
npm run dev            # watch mode
npm test               # unit, database and HTTP tests
npm run typecheck
```

## Structure

| Folder | Responsibility | May use |
|---|---|---|
| `src/routes/` | One router per resource: validate input, call a repository or service, map rows | http, mappers, repositories, services |
| `src/services/` | Logic beyond one query: password hashing, tokens, account deletion in a transaction | repositories, db |
| `src/repositories/` | All SQL. Parameterised queries and calls to the database functions | db |
| `src/mappers/` | Pure functions: database row → JSON representation | http/links |
| `src/middleware/` | Authentication, authorisation, 404 and the central error handler | http, services |
| `src/http/` | Paging, URI building, validation, error types | – |
| `src/db/` | Connection pool, `Queryable` interface, transactions | – |
| `src/app.ts` | Composition root: creates every component and the middleware chain | everything |

## Endpoints

All lists are paged: `?page=1&pageSize=20` (maximum 100; larger values fall back to 20).
A page is `{ items, page, pageSize, total, totalPages, self, first, prev, next }`.
Every resource carries its URI in `url`. Errors are `{ "error": { status, code, message } }`.

| Method and path | Auth | Purpose |
|---|---|---|
| `POST /auth/login` | – | `{username, password}` → `{token, tokenType, expiresIn, user}` |
| `POST /users` | – | Register `{username, email, password}` → 201 |
| `GET` / `PUT` / `DELETE /users/me` | token | Own account; `PUT {email?, password?}` |
| `GET /titles?sort=popular\|rating\|year` | – | Titles |
| `GET /titles/:tconst` | optional | Title details; `myRating` when logged in |
| `GET /titles/:tconst/cast` | – | Cast and crew in billing order |
| `GET /titles/:tconst/popular-actors` | – | Actors by name rating (1-D.8) |
| `GET /titles/:tconst/similar` | – | Similar titles with `score` (1-D.9) |
| `GET` / `PUT` / `DELETE /titles/:tconst/rating` | token | Own rating, `PUT {rating: 1–10}` (1-D.3) |
| `GET /names/:nconst` | – | Person |
| `GET /names/:nconst/titles` | – | Titles of a person, with `roles` |
| `GET /names/:nconst/coplayers?order=frequency\|popularity` | – | Co-players (1-D.6, 1-D.8) |
| `GET /names/:nconst/words` | – | Characteristic words (1-D.10) |
| `GET /search/titles?q=` | optional | Substring search in title and plot (1-D.2) |
| `GET /search/titles/structured?title=&plot=&character=&name=` | optional | 1-D.4 |
| `GET /search/names?q=` | optional | People by name (1-D.5) |
| `GET /search/names/by-character?q=` | optional | People by character played (1-D.5) |
| `GET /search/keywords?q=&mode=exact\|best\|weighted` | optional | 1-D.11, 1-D.12, 1-D.14 |
| `GET /search/words?q=` | optional | Word-to-words (1-D.13) |
| `GET` / `POST /users/me/bookmarks` | token | `?type=title\|name`; `POST {type, id, note?}` → 201, 409 if it exists |
| `GET` / `PUT` / `DELETE /users/me/bookmarks/:id` | token | `PUT {note}` |
| `GET /users/me/ratings` | token | Rating history |
| `GET` / `DELETE /users/me/history`, `DELETE /users/me/history/:id` | token | Search history |

`/users/:userId/...` also works with the caller's own numeric id; another id gives 403.
With a token, searches are saved in the search history (first page only).

## Tests

| File | Kind | Database |
|---|---|---|
| `tests/unit/*.test.ts` | Paging, links and row-to-JSON mapping | none |
| `tests/db/repositories.test.ts` | Repositories | each test in a rolled-back transaction |
| `tests/api/api.test.ts` | HTTP through supertest (no server started) | test users are deleted afterwards |
