import path from 'node:path';
import fs from 'node:fs';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { env } from './server/config/env.ts';
import { connectToDatabase } from './server/config/database.ts';
import { createApiApp } from './server/app.ts';

async function startServer(): Promise<void> {
  const app = createApiApp();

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
