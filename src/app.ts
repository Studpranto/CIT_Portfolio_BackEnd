import cors from 'cors';
import express, { Router } from 'express';
import type pg from 'pg';
import { linksFor } from './http/links.js';
import { authenticate } from './middleware/auth.js';
import { errorHandler, notFoundHandler } from './middleware/errors.js';
import { createNameRepository } from './repositories/nameRepository.js';
import { createSearchRepository } from './repositories/searchRepository.js';
import { createTitleRepository } from './repositories/titleRepository.js';
import {
  createBookmarkRepository,
  createHistoryRepository,
  createRatingRepository,
} from './repositories/userDataRepository.js';
import type { Deps } from './routes/deps.js';
import { namesRouter } from './routes/names.js';
import { searchRouter } from './routes/search.js';
import { titlesRouter } from './routes/titles.js';
import { authRouter, usersRouter } from './routes/users.js';
import type { AuthService } from './services/authService.js';
import { createUserService } from './services/userService.js';

export interface AppOptions {
  pool: pg.Pool;
  auth: AuthService;
  corsOrigins: string[];
  logError?: (err: unknown) => void;
}

/**
 * Composition root: builds every component from the pool and wires them together.
 * Tests call this with their own pool, without starting a server.
 */
export function createApp({ pool, auth, corsOrigins, logError }: AppOptions): express.Express {
  const deps: Deps = {
    pool,
    auth,
    users: createUserService(pool, auth),
    titles: createTitleRepository(pool),
    names: createNameRepository(pool),
    search: createSearchRepository(pool),
    bookmarks: createBookmarkRepository(pool),
    ratings: createRatingRepository(pool),
    history: createHistoryRepository(pool),
  };

  const app = express();
  app.disable('x-powered-by');

  // Middleware order: CORS (also answers preflight requests) -> JSON body -> who is calling
  // -> routes (which validate input and check permissions) -> 404 -> central error handler.
  app.use(
    cors({
      origin: corsOrigins,
      methods: ['GET', 'POST', 'PUT', 'DELETE'],
      allowedHeaders: ['Content-Type', 'Authorization'],
      exposedHeaders: ['Location'],
      maxAge: 600,
    }),
  );
  app.use(express.json({ limit: '10kb' }));
  app.use(authenticate(auth));

  const api = Router();
  api.get('/', (req, res) => {
    const links = linksFor(req);
    res.json({
      titles: links.titles,
      search: {
        titles: `${links.search}/titles?q={text}`,
        structured: `${links.search}/titles/structured?title=&plot=&character=&name=`,
        names: `${links.search}/names?q={text}`,
        namesByCharacter: `${links.search}/names/by-character?q={text}`,
        keywords: `${links.search}/keywords?q={words}&mode=exact|best|weighted`,
        words: `${links.search}/words?q={words}`,
      },
      register: links.users,
      login: links.login,
      me: links.me,
    });
  });
  api.use('/auth', authRouter(deps));
  api.use('/users', usersRouter(deps));
  api.use('/titles', titlesRouter(deps));
  api.use('/names', namesRouter(deps));
  api.use('/search', searchRouter(deps));
  app.use('/api', api);

  app.use(notFoundHandler);
  app.use(errorHandler(logError));
  return app;
}
