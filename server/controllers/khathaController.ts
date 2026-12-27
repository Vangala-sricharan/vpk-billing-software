import type { Request, Response, NextFunction } from 'express';
import { KhathaEntryModel } from '../models/KhathaEntry.ts';
import { formatBusinessDateDisplay, formatTimeIST } from '../utils/date.ts';
import { escapeRegex, fromPaise, normalizeCustomerKey } from '../utils/validation.ts';

export async function listKhathaEntries(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const rawSearch = typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 100) : '';
    const matchFilter: Record<string, unknown> = {};

    if (rawSearch) {
      const escaped = escapeRegex(rawSearch);
      matchFilter.$or = [
        { customerName: { $regex: escaped, $options: 'i' } },
        { customerKey: { $regex: escaped, $options: 'i' } },
      ];
    }

    const [entries, customerSummaryAgg, totalsAgg] = await Promise.all([
      KhathaEntryModel.find(matchFilter)
        .sort({ businessDate: -1, billNumber: -1 })
        .limit(200)
        .lean(),
      KhathaEntryModel.aggregate<{
        _id: string;
        customerName: string;
        totalPaise: number;
        entryCount: number;
        lastDate: string;
      }>([
        {
          $match: {
            ...matchFilter,
            customerKey: { $nin: ['', null] },
          },
        },
        { $sort: { businessDate: -1, billNumber: -1 } },
        {
          $group: {
            _id: '$customerKey',
            customerName: { $first: '$customerName' },
            totalPaise: { $sum: { $round: [{ $multiply: ['$amount', 100] }, 0] } },
            entryCount: { $sum: 1 },
            lastDate: { $max: '$businessDate' },
          },
        },
        { $sort: { totalPaise: -1, customerName: 1 } },
      ]),
      KhathaEntryModel.aggregate<{ totalPaise: number; totalEntries: number }>([
        ...(Object.keys(matchFilter).length > 0 ? [{ $match: matchFilter }] : []),
        {
          $group: {
            _id: null,
            totalPaise: { $sum: { $round: [{ $multiply: ['$amount', 100] }, 0] } },
            totalEntries: { $sum: 1 },
          },
        },
      ]),
    ]);

    const totals = totalsAgg[0];

    res.json({
      summary: {
        totalRecorded: totals ? fromPaise(totals.totalPaise) : 0,
        totalEntries: totals?.totalEntries || 0,
        totalCustomers: customerSummaryAgg.length,
      },
      customers: customerSummaryAgg.map((item) => ({
        customerKey: item._id,
        customerName: item.customerName,
        totalAmount: fromPaise(item.totalPaise),
        entryCount: item.entryCount,
        lastDate: item.lastDate,
        lastDisplayDate: formatBusinessDateDisplay(item.lastDate),
      })),
      entries: entries.map((entry) => {
        const created = entry.createdAt instanceof Date ? entry.createdAt : new Date(entry.createdAt);
        return {
          id: entry._id.toString(),
          billId: entry.billId.toString(),
          billNumber: entry.billNumber,
          businessDate: entry.businessDate,
          displayDate: formatBusinessDateDisplay(entry.businessDate),
          displayTime: formatTimeIST(created),
          customerName: entry.customerName || '',
          customerKey: entry.customerKey || '',
          amount: Number(entry.amount.toFixed(2)),
          billTotalAmount: Number(entry.billTotalAmount.toFixed(2)),
          createdAt: created.toISOString(),
        };
      }),
    });
  } catch (err) {
    next(err);
  }
}

export async function getCustomerKhathaHistory(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const rawKey = req.params.customerKey;
    const customerKey = normalizeCustomerKey(decodeURIComponent(rawKey || ''));

    if (!customerKey || customerKey.length > 120) {
      res.status(400).json({ code: 'INVALID_CUSTOMER', message: 'Provide a valid customer name.' });
      return;
    }

    const entries = await KhathaEntryModel.find({ customerKey })
      .sort({ businessDate: -1, billNumber: -1 })
      .lean();

    if (entries.length === 0) {
      res.status(404).json({ code: 'NOT_FOUND', message: 'No Khatha entries found for this customer.' });
      return;
    }

    const totalPaise = entries.reduce((sum, entry) => sum + Math.round(entry.amount * 100), 0);

    res.json({
      customerKey,
      customerName: entries[0].customerName,
      totalAmount: fromPaise(totalPaise),
      entryCount: entries.length,
      entries: entries.map((entry) => {
        const created = entry.createdAt instanceof Date ? entry.createdAt : new Date(entry.createdAt);
        return {
          id: entry._id.toString(),
          billId: entry.billId.toString(),
          billNumber: entry.billNumber,
          businessDate: entry.businessDate,
          displayDate: formatBusinessDateDisplay(entry.businessDate),
          displayTime: formatTimeIST(created),
          customerName: entry.customerName || '',
          customerKey: entry.customerKey || '',
          amount: Number(entry.amount.toFixed(2)),
          billTotalAmount: Number(entry.billTotalAmount.toFixed(2)),
          createdAt: created.toISOString(),
        };
      }),
    });
  } catch (err) {
    next(err);
  }
}
