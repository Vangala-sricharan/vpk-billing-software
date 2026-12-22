import type { Request, Response } from 'express';
import { createApiApp } from './app.ts';
import { connectToDatabase } from './config/database.ts';

const app = createApiApp();

function restoreOriginalApiPath(req: Request): void {
  const rawUrl = req.url || '/';
  const parsed = new URL(rawUrl, 'http://localhost');
  const rewrittenPath = parsed.searchParams.get('__vpk_path');

  if (rewrittenPath !== null) {
    parsed.searchParams.delete('__vpk_path');
    const cleanSegments = rewrittenPath
      .replace(/^\/+/, '')
      .split('/')
      .filter((segment) => segment.length > 0)
      .map((segment) => encodeURIComponent(segment));
    const qs = parsed.searchParams.toString();
    req.url = cleanSegments.length > 0
      ? `/api/${cleanSegments.join('/')}${qs ? `?${qs}` : ''}`
      : `/api${qs ? `?${qs}` : ''}`;
    return;
  }

  // Fallback if Vercel strips the path without passing __vpk_path
  if (parsed.pathname === '/api/index') {
    const matched = req.headers['x-matched-path'];
    if (typeof matched === 'string' && matched.startsWith('/api/') && matched !== '/api/index') {
      const qs = parsed.searchParams.toString();
      req.url = `${matched}${qs ? `?${qs}` : ''}`;
    } else {
      const qs = parsed.searchParams.toString();
      req.url = `/api${qs ? `?${qs}` : ''}`;
    }
  }
}

export default async function handler(req: Request, res: Response): Promise<void> {
  restoreOriginalApiPath(req);

  // Connect lazily on cold starts; subsequent warm invocations reuse the cached Mongoose pool.
  await connectToDatabase();

  await new Promise<void>((resolve, reject) => {
    const done = () => resolve();
    res.once('finish', done);
    res.once('close', done);
    try {
      app(req, res);
      if (res.writableEnded || res.destroyed) {
        done();
      }
    } catch (err) {
      res.removeListener('finish', done);
      res.removeListener('close', done);
      reject(err);
    }
  });
}
