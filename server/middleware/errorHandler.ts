import type { Request, Response, NextFunction } from 'express';

export class HttpError extends Error {
  status: number;
  code: string;
  errors?: Record<string, string>;

  constructor(status: number, code: string, message: string, errors?: Record<string, string>) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.code = code;
    this.errors = errors;
  }
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof HttpError) {
    res.status(err.status).json({
      code: err.code,
      message: err.message,
      ...(err.errors ? { errors: err.errors } : {}),
    });
    return;
  }

  // Handle invalid JSON body syntax errors from express.json()
  if (err instanceof SyntaxError && 'status' in err && (err as { status?: number }).status === 400) {
    res.status(400).json({
      code: 'INVALID_JSON',
      message: 'Malformed JSON request body.',
    });
    return;
  }

  // Handle MongoDB duplicate key errors cleanly
  if (err && typeof err === 'object' && 'code' in err && (err as { code?: number }).code === 11000) {
    res.status(409).json({
      code: 'DUPLICATE_RECORD',
      message: 'A conflicting record already exists. Please refresh and try again.',
    });
    return;
  }

  console.error('[VPK API Error]', err instanceof Error ? err.message : 'Unknown error');
  res.status(500).json({
    code: 'INTERNAL_ERROR',
    message: 'An unexpected server error occurred. Please try again.',
  });
}
