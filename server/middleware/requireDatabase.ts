import type { Request, Response, NextFunction } from 'express';
import { isDatabaseConnected } from '../config/database.ts';

export function requireDatabase(_req: Request, res: Response, next: NextFunction): void {
  if (!isDatabaseConnected()) {
    res.status(503).json({
      code: 'DB_UNAVAILABLE',
      message: 'MongoDB Atlas is not connected yet. Check MONGODB_URI and retry connection.',
    });
    return;
  }
  next();
}
