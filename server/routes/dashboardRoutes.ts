import { Router } from 'express';
import { getDashboard } from '../controllers/dashboardController.ts';
import { requireDatabase } from '../middleware/requireDatabase.ts';

const router = Router();

router.use(requireDatabase);
router.get('/', getDashboard);

export default router;
