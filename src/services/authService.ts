import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';

export interface AuthUser {
  id: number;
  username: string;
}

export interface AuthOptions {
  jwtSecret: string;
  jwtExpiresIn: string;
  bcryptRounds?: number;
}

/**
 * Passwords are stored as salted bcrypt hashes. Identity travels with every request as a
 * signed JWT (stateless: the server keeps no session).
 */
export function createAuthService(options: AuthOptions) {
  const rounds = options.bcryptRounds ?? 12;
  // Compared against when a username does not exist, so both cases take the same time.
  const dummyHash = bcrypt.hashSync('not-a-real-password', rounds);

  return {
    hashPassword: (password: string) => bcrypt.hash(password, rounds),

    verifyPassword: (password: string, hash: string | null) =>
      bcrypt.compare(password, hash ?? dummyHash),

    issueToken(user: AuthUser): string {
      return jwt.sign({ username: user.username }, options.jwtSecret, {
        subject: String(user.id),
        expiresIn: options.jwtExpiresIn as jwt.SignOptions['expiresIn'],
        algorithm: 'HS256',
      });
    },

    /** Returns the user in a valid, unexpired token, otherwise null. */
    verifyToken(token: string): AuthUser | null {
      try {
        const payload = jwt.verify(token, options.jwtSecret, { algorithms: ['HS256'] });
        if (typeof payload === 'string' || !payload.sub) return null;
        const id = Number(payload.sub);
        if (!Number.isInteger(id) || id <= 0) return null;
        return { id, username: String(payload.username ?? '') };
      } catch {
        return null;
      }
    },

    expiresIn: options.jwtExpiresIn,
  };
}

export type AuthService = ReturnType<typeof createAuthService>;
