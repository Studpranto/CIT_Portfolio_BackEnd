/** An error that maps directly to an HTTP response with the uniform error body. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export const badRequest = (message: string) => new ApiError(400, 'validation_error', message);
export const unauthorized = (message = 'You must be logged in') =>
  new ApiError(401, 'unauthorized', message);
export const forbidden = (message = 'You can only access your own data') =>
  new ApiError(403, 'forbidden', message);
export const notFound = (what: string) => new ApiError(404, 'not_found', `${what} was not found`);
export const conflict = (message: string) => new ApiError(409, 'conflict', message);

export interface ErrorBody {
  error: { status: number; code: string; message: string };
}

export const errorBody = (status: number, code: string, message: string): ErrorBody => ({
  error: { status, code, message },
});
