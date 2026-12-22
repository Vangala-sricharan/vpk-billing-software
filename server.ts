import path from 'node:path';
import fs from 'node:fs';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { env } from './server/config/env.ts';
import { connectToDatabase } from './server/config/database.ts';
import healthRoutes from './server/routes/healthRoutes.ts';
import dashboardRoutes from './server/routes/dashboardRoutes.ts';
import billRoutes from './server/routes/billRoutes.ts';
import khathaRoutes from './server/routes/khathaRoutes.ts';
import reportRoutes from './server/routes/reportRoutes.ts';
import { errorHandler } from './server/middleware/errorHandler.ts';

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use(express.json({ limit: '100kb' }));

  // Mount API routes directly (no authentication middleware)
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

  // Attempt MongoDB Atlas connection on startup (does not crash server if unavailable)
  const dbStatus = await connectToDatabase();
  if (dbStatus.connected) {
    console.log(`[VPK Billing] Connected to MongoDB database "${dbStatus.dbName}".`);
  } else {
    console.warn(`[VPK Billing] MongoDB not connected: ${dbStatus.error || 'Unknown reason'}`);
  }

  if (!env.isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    const indexHtmlPath = path.join(distDir, 'index.html');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      if (fs.existsSync(indexHtmlPath)) {
        res.sendFile(indexHtmlPath);
      } else {
        res.status(503).send('Application build not found. Run npm run build first.');
      }
    });
  }

  app.listen(env.port, '0.0.0.0', () => {
    console.log(`[VPK Billing] Server listening on http://localhost:${env.port}`);
  });
}

startServer().catch((err) => {
  console.error('[VPK Billing] Fatal startup error:', err instanceof Error ? err.message : err);
  process.exit(1);
});
