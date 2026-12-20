import type pg from 'pg';
import { withTransaction } from '../db/database.js';
import { ApiError, notFound } from '../http/errors.js';
import type { UserRow } from '../mappers/representations.js';
import { createRatingRepository } from '../repositories/userDataRepository.js';
import { createUserRepository } from '../repositories/userRepository.js';
import type { AuthService } from './authService.js';

/** Account logic that spans hashing, tokens and more than one table. */
export function createUserService(pool: pg.Pool, auth: AuthService) {
  const users = createUserRepository(pool);

  return {
    async register(input: { username: string; email: string; password: string }): Promise<UserRow> {
      const hash = await auth.hashPassword(input.password);
      return users.create(input.username, input.email, hash);
    },

    async login(username: string, password: string) {
      const user = await users.findByUsername(username);
      const ok = await auth.verifyPassword(password, user?.password_hash ?? null);
      if (!user || !ok) throw new ApiError(401, 'invalid_credentials', 'Wrong username or password');
      const { password_hash: _hash, ...row } = user;
      return { token: auth.issueToken({ id: row.user_id, username: row.username }), user: row };
    },

    async get(userId: number): Promise<UserRow> {
      const user = await users.findById(userId);
      if (!user) throw notFound('User');
      return user;
    },

    async update(userId: number, changes: { email?: string; password?: string }): Promise<UserRow> {
      const hash = changes.password ? await auth.hashPassword(changes.password) : null;
      if (!(await users.update(userId, changes.email ?? null, hash))) throw notFound('User');
      return this.get(userId);
    },

    /**
     * Deleting an account must also withdraw the user's votes from the title averages.
     * Both steps run in one transaction, so the averages never count a deleted user's vote.
     */
    async remove(userId: number): Promise<void> {
      await withTransaction(pool, async (client) => {
        const ratings = createRatingRepository(client);
        for (const tconst of await ratings.ratedTitles(userId)) {
          await ratings.unrate(userId, tconst);
        }
        if (!(await createUserRepository(client).remove(userId))) throw notFound('User');
      });
    },
  };
}

export type UserService = ReturnType<typeof createUserService>;
