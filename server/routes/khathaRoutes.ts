import { Router } from 'express';
import { getCustomerKhathaHistory, listKhathaEntries } from '../controllers/khathaController.ts';
import { requireDatabase } from '../middleware/requireDatabase.ts';

const router = Router();

router.use(requireDatabase);
router.get('/', listKhathaEntries);
router.get('/customers/:customerKey', getCustomerKhathaHistory);

export default router;
