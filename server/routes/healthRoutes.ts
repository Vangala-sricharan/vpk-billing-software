import { Router } from 'express';
import { connectToDatabase, getDatabaseStatus } from '../config/database.ts';
import { env } from '../config/env.ts';
import { formatBusinessDateDisplay, getTodayBusinessDate } from '../utils/date.ts';

const router = Router();

router.get('/', (_req, res) => {
  const todayDate = getTodayBusinessDate();
  const db = getDatabaseStatus();

  res.json({
    ok: true,
    service: 'VPK Billing Software API',
    timeZone: env.timeZone,
    todayDate,
    displayDate: formatBusinessDateDisplay(todayDate),
    database: db,
  });
});

router.post('/reconnect', async (_req, res) => {
  const db = await connectToDatabase();
  const todayDate = getTodayBusinessDate();

  res.status(db.connected ? 200 : 503).json({
    ok: db.connected,
    todayDate,
    displayDate: formatBusinessDateDisplay(todayDate),
    database: db,
  });
});

export default router;
