import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ApiError, errorBody } from '../http/errors.js';

export const notFoundHandler: RequestHandler = (req, res) => {
  res.status(404).json(errorBody(404, 'not_found', `No resource at ${req.method} ${req.path}`));
};

/**
 * The single place that turns errors into responses. Expected errors (ApiError, bad JSON)
 * keep their message; anything else is logged on the server and the client only sees a
 * generic 500, never a stack trace, SQL text or database names.
 */
export function errorHandler(log: (err: unknown) => void = console.error): ErrorRequestHandler {
  return (err, _req, res, _next) => {
    if (err instanceof ApiError) {
      res.status(err.status).json(errorBody(err.status, err.code, err.message));
      return;
    }
    const type = (err as { type?: string })?.type;
    if (type === 'entity.parse.failed') {
      res.status(400).json(errorBody(400, 'invalid_json', 'The request body is not valid JSON'));
      return;
    }
    if (type === 'entity.too.large') {
      res.status(413).json(errorBody(413, 'payload_too_large', 'The request body is too large'));
      return;
    }
    log(err);
    res.status(500).json(errorBody(500, 'internal_error', 'An unexpected error occurred'));
  };
}
