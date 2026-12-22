import { Router } from 'express';
import {
  getDailyReport,
  getDailyReportPdf,
  getKhathaReportPdf,
  getMonthlyReport,
  getMonthlyReportPdf,
} from '../controllers/reportController.ts';
import { requireDatabase } from '../middleware/requireDatabase.ts';

const router = Router();

router.use(requireDatabase);
router.get('/daily', getDailyReport);
router.get('/daily/pdf', getDailyReportPdf);
router.get('/monthly', getMonthlyReport);
router.get('/monthly/pdf', getMonthlyReportPdf);
router.get('/khatha/pdf', getKhathaReportPdf);

export default router;
