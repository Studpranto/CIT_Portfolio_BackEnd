import type { RequestHandler } from 'express';
import { forbidden, unauthorized } from '../http/errors.js';
import { idSchema, param, parse } from '../http/validation.js';
import type { AuthService } from '../services/authService.js';

/**
 * Authentication: reads "Authorization: Bearer <token>" and sets req.user.
 * No header means an anonymous request; a bad or expired token is rejected with 401.
 */
export function authenticate(auth: AuthService): RequestHandler {
  return (req, _res, next) => {
    const header = req.get('authorization');
    if (!header) return next();
    const match = /^Bearer\s+(\S+)$/i.exec(header);
    if (!match) return next(unauthorized('The Authorization header must be "Bearer <token>"'));
    const user = auth.verifyToken(match[1]!);
    if (!user) return next(unauthorized('The access token is invalid or has expired'));
    req.user = user;
    next();
  };
}

/** Authorization: the route needs a logged-in user. */
export const requireAuth: RequestHandler = (req, _res, next) =>
  req.user ? next() : next(unauthorized());

/**
 * Authorization for /users/:userId/...: the caller may only reach their own data.
 * "me" stands for the caller; a numeric id must be the caller's own id.
 */
export const requireSelf: RequestHandler = (req, _res, next) => {
  if (!req.user) return next(unauthorized());
  const raw = param(req.params, 'userId');
  if (raw === 'me') return next();
  const id = parse(idSchema, raw, 'userId');
  return id === req.user.id ? next() : next(forbidden());
};
