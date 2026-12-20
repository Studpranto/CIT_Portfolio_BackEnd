import type { AuthUser } from '../services/authService.js';

declare global {
  namespace Express {
    interface Request {
      /** Set by the authenticate middleware when a valid token is sent. */
      user?: AuthUser;
    }
  }
}

export {};
