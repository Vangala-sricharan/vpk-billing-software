import type { Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import { BillModel } from '../models/Bill.ts';
import { DailySequenceModel } from '../models/DailySequence.ts';
import { KhathaEntryModel } from '../models/KhathaEntry.ts';
import {
  compareBusinessDates,
  formatBusinessDateDisplay,
  getTodayBusinessDate,
  isValidBusinessDate,
} from '../utils/date.ts';
import { serializeBill } from '../utils/serializers.ts';
import { escapeRegex, validateBillInput, type ValidatedBillPayload } from '../utils/validation.ts';
import { isTransactionUnsupportedError } from '../config/database.ts';
import { HttpError } from '../middleware/errorHandler.ts';

function isDuplicateKeyError(err: unknown): boolean {
  return Boolean(err && typeof err === 'object' && 'code' in err && (err as { code?: number }).code === 11000);
}

async function createBillRecordsWithTransaction(
  payload: ValidatedBillPayload,
  businessDate: string
) {
  const session = await mongoose.startSession();
  try {
    let createdBillId: mongoose.Types.ObjectId | null = null;
    await session.withTransaction(async () => {
      const sequence = await DailySequenceModel.findOneAndUpdate(
        { businessDate },
        { $inc: { lastBillNumber: 1 } },
        { new: true, upsert: true, setDefaultsOnInsert: true, session }
      );

      const [bill] = await BillModel.create(
        [
          {
            billNumber: sequence.lastBillNumber,
            businessDate,
            totalAmount: payload.totalAmount,
            itemCount: payload.itemCount,
            payments: payload.payments,
            khathaCustomerName: payload.khathaCustomerName,
            khathaCustomerKey: payload.khathaCustomerKey,
            notes: payload.notes,
            ...(payload.clientRequestId ? { clientRequestId: payload.clientRequestId } : {}),
          },
        ],
        { session }
      );

      createdBillId = bill._id;

      if (payload.payments.khatha.enabled && payload.payments.khatha.amount > 0) {
        await KhathaEntryModel.create(
          [
            {
              billId: bill._id,
              billNumber: bill.billNumber,
              businessDate,
              customerName: payload.khathaCustomerName,
              customerKey: payload.khathaCustomerKey,
              amount: payload.payments.khatha.amount,
              billTotalAmount: payload.totalAmount,
            },
          ],
          { session }
        );
      }
    });

    if (!createdBillId) {
      throw new HttpError(500, 'BILL_CREATE_FAILED', 'Unable to save bill.');
    }

    return await BillModel.findById(createdBillId).lean();
  } finally {
    await session.endSession();
  }
}

async function createBillRecordsStandalone(
  payload: ValidatedBillPayload,
  businessDate: string
) {
  const sequence = await DailySequenceModel.findOneAndUpdate(
    { businessDate },
    { $inc: { lastBillNumber: 1 } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );

  const bill = await BillModel.create({
    billNumber: sequence.lastBillNumber,
    businessDate,
    totalAmount: payload.totalAmount,
    itemCount: payload.itemCount,
    payments: payload.payments,
    khathaCustomerName: payload.khathaCustomerName,
    khathaCustomerKey: payload.khathaCustomerKey,
    notes: payload.notes,
    ...(payload.clientRequestId ? { clientRequestId: payload.clientRequestId } : {}),
  });

  if (payload.payments.khatha.enabled && payload.payments.khatha.amount > 0) {
    await KhathaEntryModel.create({
      billId: bill._id,
      billNumber: bill.billNumber,
      businessDate,
      customerName: payload.khathaCustomerName,
      customerKey: payload.khathaCustomerKey,
      amount: payload.payments.khatha.amount,
      billTotalAmount: payload.totalAmount,
    });
  }

  return await BillModel.findById(bill._id).lean();
}

export async function getNextBillNumber(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const todayDate = getTodayBusinessDate();
    const rawDate = req.query.date;
    const targetDate = rawDate === undefined || rawDate === '' ? todayDate : rawDate;

    if (!isValidBusinessDate(targetDate)) {
      res.status(400).json({ code: 'INVALID_DATE', message: 'Provide a valid date in YYYY-MM-DD format.' });
      return;
    }

    if (targetDate !== todayDate) {
      res.json({
        todayDate,
        businessDate: targetDate,
        canCreate: false,
        nextBillNumber: null,
      });
      return;
    }

    const seq = await DailySequenceModel.findOne({ businessDate: todayDate }).select('lastBillNumber').lean();
    res.json({
      todayDate,
      businessDate: todayDate,
      canCreate: true,
      nextBillNumber: (seq?.lastBillNumber || 0) + 1,
    });
  } catch (err) {
    next(err);
  }
}

export async function listBillsByDate(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const todayDate = getTodayBusinessDate();
    const rawDate = req.query.date;
    const selectedDate = rawDate === undefined || rawDate === '' ? todayDate : rawDate;

    if (!isValidBusinessDate(selectedDate)) {
      res.status(400).json({ code: 'INVALID_DATE', message: 'Provide a valid date in YYYY-MM-DD format.' });
      return;
    }

    const filter: Record<string, unknown> = { businessDate: selectedDate };

    const paymentFilter = typeof req.query.payment === 'string' ? req.query.payment.toLowerCase() : 'all';
    if (paymentFilter === 'cash') {
      filter['payments.cash.enabled'] = true;
    } else if (paymentFilter === 'upi') {
      filter['payments.upi.enabled'] = true;
    } else if (paymentFilter === 'khatha') {
      filter['payments.khatha.enabled'] = true;
    }

    const rawSearch = typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 80) : '';
    if (rawSearch) {
      const numericSearch = Number(rawSearch.replace(/^#/, ''));
      const escaped = escapeRegex(rawSearch);
      const orConditions: Record<string, unknown>[] = [
        { khathaCustomerName: { $regex: escaped, $options: 'i' } },
        { notes: { $regex: escaped, $options: 'i' } },
      ];
      if (Number.isInteger(numericSearch) && numericSearch > 0) {
        orConditions.push({ billNumber: numericSearch });
      }
      filter.$or = orConditions;
    }

    const [bills, sequenceDoc] = await Promise.all([
      BillModel.find(filter).sort({ billNumber: -1 }).lean(),
      selectedDate === todayDate
        ? DailySequenceModel.findOne({ businessDate: selectedDate }).select('lastBillNumber').lean()
        : Promise.resolve(null),
    ]);

    const cmp = compareBusinessDates(selectedDate, todayDate);

    res.json({
      todayDate,
      selectedDate,
      displayDate: formatBusinessDateDisplay(selectedDate),
      isToday: cmp === 0,
      isPast: cmp < 0,
      isFuture: cmp > 0,
      canCreateBill: cmp === 0,
      nextBillNumber: cmp === 0 ? (sequenceDoc?.lastBillNumber || 0) + 1 : null,
      bills: bills.map((bill) => serializeBill(bill, todayDate)),
    });
  } catch (err) {
    next(err);
  }
}

export async function getBillById(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = req.params.id;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      res.status(400).json({ code: 'INVALID_ID', message: 'Invalid bill identifier.' });
      return;
    }

    const bill = await BillModel.findById(id).lean();
    if (!bill) {
      res.status(404).json({ code: 'NOT_FOUND', message: 'Bill not found.' });
      return;
    }

    const todayDate = getTodayBusinessDate();
    res.json({
      bill: serializeBill(bill, todayDate),
      todayDate,
    });
  } catch (err) {
    next(err);
  }
}

export async function createBill(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const todayDate = getTodayBusinessDate();
    const rawBody = req.body as Record<string, unknown> | undefined;

    // Enforce server-side restriction: bills can ONLY be created for today's Asia/Kolkata date.
    if (rawBody && typeof rawBody.businessDate === 'string' && rawBody.businessDate.trim() !== '') {
      const requestedDate = rawBody.businessDate.trim();
      if (!isValidBusinessDate(requestedDate) || requestedDate !== todayDate) {
        const cmp = isValidBusinessDate(requestedDate) ? compareBusinessDates(requestedDate, todayDate) : -1;
        res.status(403).json({
          code: 'DATE_RESTRICTED',
          message:
            cmp > 0
              ? 'Bills cannot be created for future dates.'
              : 'Bills cannot be added to previous dates. Switch to today to create a new bill.',
        });
        return;
      }
    }

    const validation = validateBillInput(rawBody);
    if (!validation.ok || !validation.value) {
      res.status(400).json({
        code: 'VALIDATION_ERROR',
        message: Object.values(validation.errors)[0] || 'Please check the bill details and try again.',
        errors: validation.errors,
      });
      return;
    }

    const payload = validation.value;

    // Idempotency guard to prevent duplicate submissions from double taps / slow mobile connections
    if (payload.clientRequestId) {
      const existing = await BillModel.findOne({ clientRequestId: payload.clientRequestId }).lean();
      if (existing) {
        const seq = await DailySequenceModel.findOne({ businessDate: todayDate }).select('lastBillNumber').lean();
        res.status(200).json({
          bill: serializeBill(existing, todayDate),
          nextBillNumber: (seq?.lastBillNumber || existing.billNumber) + 1,
          duplicatePrevented: true,
        });
        return;
      }
    }

    let createdBill = null;
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        createdBill = await createBillRecordsWithTransaction(payload, todayDate);
        break;
      } catch (err) {
        if (isTransactionUnsupportedError(err)) {
          createdBill = await createBillRecordsStandalone(payload, todayDate);
          break;
        }
        if (isDuplicateKeyError(err) && payload.clientRequestId) {
          const existing = await BillModel.findOne({ clientRequestId: payload.clientRequestId }).lean();
          if (existing) {
            const seq = await DailySequenceModel.findOne({ businessDate: todayDate }).select('lastBillNumber').lean();
            res.status(200).json({
              bill: serializeBill(existing, todayDate),
              nextBillNumber: (seq?.lastBillNumber || existing.billNumber) + 1,
              duplicatePrevented: true,
            });
            return;
          }
        }
        if (isDuplicateKeyError(err) && attempt < 3) {
          continue;
        }
        throw err;
      }
    }

    if (!createdBill) {
      throw new HttpError(500, 'BILL_CREATE_FAILED', 'Unable to create bill. Please try again.');
    }

    const seq = await DailySequenceModel.findOne({ businessDate: todayDate }).select('lastBillNumber').lean();

    res.status(201).json({
      bill: serializeBill(createdBill, todayDate),
      nextBillNumber: (seq?.lastBillNumber || createdBill.billNumber) + 1,
    });
  } catch (err) {
    next(err);
  }
}

export async function updateBill(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = req.params.id;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      res.status(400).json({ code: 'INVALID_ID', message: 'Invalid bill identifier.' });
      return;
    }

    const existing = await BillModel.findById(id).lean();
    if (!existing) {
      res.status(404).json({ code: 'NOT_FOUND', message: 'Bill not found.' });
      return;
    }

    const todayDate = getTodayBusinessDate();
    if (existing.businessDate !== todayDate) {
      res.status(403).json({
        code: 'READ_ONLY_BILL',
        message: 'Previous date bills are read-only and cannot be edited.',
      });
      return;
    }

    const validation = validateBillInput(req.body);
    if (!validation.ok || !validation.value) {
      res.status(400).json({
        code: 'VALIDATION_ERROR',
        message: Object.values(validation.errors)[0] || 'Please check the bill details and try again.',
        errors: validation.errors,
      });
      return;
    }

    const payload = validation.value;

    const applyUpdate = async (session?: mongoose.ClientSession) => {
      const updated = await BillModel.findOneAndUpdate(
        { _id: existing._id, businessDate: todayDate },
        {
          $set: {
            totalAmount: payload.totalAmount,
            itemCount: payload.itemCount,
            payments: payload.payments,
            khathaCustomerName: payload.khathaCustomerName,
            khathaCustomerKey: payload.khathaCustomerKey,
            notes: payload.notes,
          },
        },
        { new: true, ...(session ? { session } : {}) }
      ).lean();

      if (!updated) {
        throw new HttpError(403, 'READ_ONLY_BILL', 'Only today’s bills can be edited.');
      }

      if (payload.payments.khatha.enabled && payload.payments.khatha.amount > 0) {
        await KhathaEntryModel.findOneAndUpdate(
          { billId: updated._id },
          {
            $set: {
              billNumber: updated.billNumber,
              businessDate: updated.businessDate,
              customerName: payload.khathaCustomerName,
              customerKey: payload.khathaCustomerKey,
              amount: payload.payments.khatha.amount,
              billTotalAmount: payload.totalAmount,
            },
          },
          { upsert: true, new: true, setDefaultsOnInsert: true, ...(session ? { session } : {}) }
        );
      } else {
        // Remove Khatha credit ledger entry when Khatha is removed from today's bill during edit.
        // The financial Bill record itself is never deleted.
        await KhathaEntryModel.deleteOne({ billId: updated._id }, session ? { session } : undefined);
      }

      return updated;
    };

    let updatedBill = null;
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        updatedBill = await applyUpdate(session);
      });
    } catch (err) {
      if (isTransactionUnsupportedError(err)) {
        updatedBill = await applyUpdate();
      } else {
        throw err;
      }
    } finally {
      await session.endSession();
    }

    if (!updatedBill) {
      throw new HttpError(500, 'BILL_UPDATE_FAILED', 'Unable to update bill.');
    }

    res.json({
      bill: serializeBill(updatedBill, todayDate),
    });
  } catch (err) {
    next(err);
  }
}

export async function deleteBill(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = req.params.id;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      res.status(400).json({ code: 'INVALID_ID', message: 'Invalid bill identifier.' });
      return;
    }

    const existing = await BillModel.findById(id).select('_id billNumber businessDate').lean();
    if (!existing) {
      res.status(404).json({ code: 'NOT_FOUND', message: 'Bill not found.' });
      return;
    }

    const performDelete = async (session?: mongoose.ClientSession) => {
      const deletedBill = await BillModel.findByIdAndDelete(
        existing._id,
        session ? { session } : undefined
      ).lean();

      if (!deletedBill) {
        throw new HttpError(404, 'NOT_FOUND', 'Bill not found.');
      }

      // Remove only the linked Khatha entry for this exact bill so no orphaned record remains.
      // DailySequenceModel is intentionally untouched so daily bill numbering never resets.
      const khathaResult = await KhathaEntryModel.deleteOne(
        { billId: deletedBill._id },
        session ? { session } : undefined
      );

      return {
        deletedBill,
        khathaRemoved: (khathaResult.deletedCount || 0) > 0,
      };
    };

    let result: { deletedBill: { _id: mongoose.Types.ObjectId; billNumber: number; businessDate: string }; khathaRemoved: boolean } | null = null;
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        result = await performDelete(session);
      });
    } catch (err) {
      if (isTransactionUnsupportedError(err)) {
        result = await performDelete();
      } else {
        throw err;
      }
    } finally {
      await session.endSession();
    }

    if (!result) {
      throw new HttpError(500, 'BILL_DELETE_FAILED', 'Unable to delete bill.');
    }

    res.json({
      ok: true,
      deletedId: result.deletedBill._id.toString(),
      billNumber: result.deletedBill.billNumber,
      businessDate: result.deletedBill.businessDate,
      khathaRemoved: result.khathaRemoved,
    });
  } catch (err) {
    next(err);
  }
}
