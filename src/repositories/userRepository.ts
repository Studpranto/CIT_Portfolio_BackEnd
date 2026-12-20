import { PgCode, pgErrorCode, type Queryable } from '../db/database.js';
import { conflict } from '../http/errors.js';
import type { UserRow } from '../mappers/representations.js';

const USER_COLUMNS = 'user_id, username, email, created_at';
const TAKEN = 'The username or email is already in use';

export function createUserRepository(db: Queryable) {
  return {
    async create(username: string, email: string, passwordHash: string): Promise<UserRow> {
      try {
        const { rows } = await db.query<{ id: number }>('SELECT create_user($1, $2, $3) AS id', [
          username,
          email,
          passwordHash,
        ]);
        const created = await this.findById(rows[0]!.id);
        return created!;
      } catch (err) {
        if (pgErrorCode(err) === PgCode.uniqueViolation) throw conflict(TAKEN);
        throw err;
      }
    },

    async findById(userId: number): Promise<UserRow | null> {
      const { rows } = await db.query<UserRow>(
        `SELECT ${USER_COLUMNS} FROM app_user WHERE user_id = $1`,
        [userId],
      );
      return rows[0] ?? null;
    },

    async findByUsername(username: string): Promise<(UserRow & { password_hash: string }) | null> {
      const { rows } = await db.query<UserRow & { password_hash: string }>(
        `SELECT ${USER_COLUMNS}, password_hash FROM app_user WHERE username = $1`,
        [username],
      );
      return rows[0] ?? null;
    },

    async update(userId: number, email: string | null, passwordHash: string | null): Promise<boolean> {
      try {
        const { rows } = await db.query<{ ok: boolean }>('SELECT update_user($1, $2, $3) AS ok', [
          userId,
          email,
          passwordHash,
        ]);
        return rows[0]!.ok;
      } catch (err) {
        if (pgErrorCode(err) === PgCode.uniqueViolation) throw conflict(TAKEN);
        throw err;
      }
    },

    async remove(userId: number): Promise<boolean> {
      const { rowCount } = await db.query('DELETE FROM app_user WHERE user_id = $1', [userId]);
      return rowCount === 1;
    },
  };
}

export type UserRepository = ReturnType<typeof createUserRepository>;
