import express, { type Express } from 'express';
import { env } from './config/env.ts';
import healthRoutes from './routes/healthRoutes.ts';
import dashboardRoutes from './routes/dashboardRoutes.ts';
import billRoutes from './routes/billRoutes.ts';
import khathaRoutes from './routes/khathaRoutes.ts';
import reportRoutes from './routes/reportRoutes.ts';
import { errorHandler } from './middleware/errorHandler.ts';

function getAllowedOrigins(): Set<string> {
  const allowed = new Set<string>();
  const add = (value: string) => {
    const trimmed = value.trim().replace(/\/+$/, '');
    if (trimmed) allowed.add(trimmed);
  };

  if (env.appUrl) add(env.appUrl);
  if (process.env.ALLOWED_ORIGINS) {
    process.env.ALLOWED_ORIGINS.split(',').forEach(add);
  }
  return allowed;
}

export function createApiApp(): Express {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  const allowedOrigins = getAllowedOrigins();

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

    const origin = req.headers.origin;
    if (origin && allowedOrigins.has(origin.replace(/\/+$/, ''))) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Accept');
      if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
      }
    }

    next();
  });

  app.use(express.json({ limit: '100kb' }));

  // Mount all API routes (shared between standalone server.ts and Vercel serverless function)
  app.use('/api/health', healthRoutes);
  app.use('/api/dashboard', dashboardRoutes);
  app.use('/api/bills', billRoutes);
  app.use('/api/khatha', khathaRoutes);
  app.use('/api/reports', reportRoutes);

  // Unknown API route handler
  app.use('/api', (_req, res) => {
    res.status(404).json({ code: 'NOT_FOUND', message: 'API endpoint not found.' });
  });

  app.use(errorHandler);

  return app;
}
