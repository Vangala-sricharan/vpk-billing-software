import type { Request, Response, NextFunction } from 'express';
import { BillModel } from '../models/Bill.ts';
import { DailySequenceModel } from '../models/DailySequence.ts';
import {
  compareBusinessDates,
  formatBusinessDateDisplay,
  getTodayBusinessDate,
  isValidBusinessDate,
} from '../utils/date.ts';
import { serializeBill } from '../utils/serializers.ts';
import { fromPaise } from '../utils/validation.ts';

export async function getDashboard(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const todayDate = getTodayBusinessDate();
    const rawDate = req.query.date;
    const selectedDate = rawDate === undefined || rawDate === '' ? todayDate : rawDate;

    if (!isValidBusinessDate(selectedDate)) {
      res.status(400).json({
        code: 'INVALID_DATE',
        message: 'Provide a valid date in YYYY-MM-DD format.',
      });
      return;
    }

    const [totalsAgg, recentBills, sequenceDoc] = await Promise.all([
      BillModel.aggregate<{
        totalSales: number;
        cashCollection: number;
        upiCollection: number;
        khathaCollection: number;
        totalBills: number;
        totalItems: number;
      }>([
        { $match: { businessDate: selectedDate } },
        {
          $group: {
            _id: null,
            totalSales: { $sum: { $round: [{ $multiply: ['$totalAmount', 100] }, 0] } },
            cashCollection: {
              $sum: {
                $cond: [
                  '$payments.cash.enabled',
                  { $round: [{ $multiply: ['$payments.cash.amount', 100] }, 0] },
                  0,
                ],
              },
            },
            upiCollection: {
              $sum: {
                $cond: [
                  '$payments.upi.enabled',
                  { $round: [{ $multiply: ['$payments.upi.amount', 100] }, 0] },
                  0,
                ],
              },
            },
            khathaCollection: {
              $sum: {
                $cond: [
                  '$payments.khatha.enabled',
                  { $round: [{ $multiply: ['$payments.khatha.amount', 100] }, 0] },
                  0,
                ],
              },
            },
            totalBills: { $sum: 1 },
            totalItems: { $sum: '$itemCount' },
          },
        },
      ]),
      BillModel.find({ businessDate: selectedDate })
        .sort({ billNumber: -1 })
        .limit(8)
        .lean(),
      selectedDate === todayDate
        ? DailySequenceModel.findOne({ businessDate: selectedDate }).select('lastBillNumber').lean()
        : Promise.resolve(null),
    ]);

    const agg = totalsAgg[0];
    const dateComparison = compareBusinessDates(selectedDate, todayDate);

    res.json({
      todayDate,
      selectedDate,
      displayDate: formatBusinessDateDisplay(selectedDate),
      isToday: dateComparison === 0,
      isPast: dateComparison < 0,
      isFuture: dateComparison > 0,
      canCreateBill: dateComparison === 0,
      nextBillNumber: dateComparison === 0 ? (sequenceDoc?.lastBillNumber || 0) + 1 : null,
      summary: {
        totalSales: agg ? fromPaise(agg.totalSales) : 0,
        cashCollection: agg ? fromPaise(agg.cashCollection) : 0,
        upiCollection: agg ? fromPaise(agg.upiCollection) : 0,
        khathaCollection: agg ? fromPaise(agg.khathaCollection) : 0,
        totalBills: agg?.totalBills || 0,
        totalItems: agg?.totalItems || 0,
      },
      recentBills: recentBills.map((bill) => serializeBill(bill, todayDate)),
    });
  } catch (err) {
    next(err);
  }
}
