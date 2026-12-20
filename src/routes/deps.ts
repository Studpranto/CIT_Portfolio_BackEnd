import type pg from 'pg';
import type { NameRepository } from '../repositories/nameRepository.js';
import type { SearchRepository } from '../repositories/searchRepository.js';
import type { TitleRepository } from '../repositories/titleRepository.js';
import type {
  BookmarkRepository,
  HistoryRepository,
  RatingRepository,
} from '../repositories/userDataRepository.js';
import type { AuthService } from '../services/authService.js';
import type { UserService } from '../services/userService.js';

/** Everything the routers need, created once in app.ts and passed in (no global state). */
export interface Deps {
  pool: pg.Pool;
  auth: AuthService;
  users: UserService;
  titles: TitleRepository;
  names: NameRepository;
  search: SearchRepository;
  bookmarks: BookmarkRepository;
  ratings: RatingRepository;
  history: HistoryRepository;
}
