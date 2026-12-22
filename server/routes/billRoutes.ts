import { Router } from 'express';
import {
  createBill,
  deleteBill,
  getBillById,
  getNextBillNumber,
  listBillsByDate,
  updateBill,
} from '../controllers/billController.ts';
import { requireDatabase } from '../middleware/requireDatabase.ts';

const router = Router();

router.use(requireDatabase);
router.get('/', listBillsByDate);
router.get('/next-number', getNextBillNumber);
router.get('/:id', getBillById);
router.post('/', createBill);
router.put('/:id', updateBill);
router.delete('/:id', deleteBill);

export default router;
