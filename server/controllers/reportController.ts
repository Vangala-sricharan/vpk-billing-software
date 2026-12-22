import type { Request, Response, NextFunction } from 'express';
import { BillModel } from '../models/Bill.ts';
import { KhathaEntryModel } from '../models/KhathaEntry.ts';
import { env } from '../config/env.ts';
import {
  formatBusinessDateDisplay,
  formatTimeIST,
  getTodayBusinessDate,
  isValidBusinessDate,
} from '../utils/date.ts';
import { serializeBill } from '../utils/serializers.ts';
import { escapeRegex, fromPaise } from '../utils/validation.ts';
import {
  generateDailyReportPdf,
  generateKhathaReportPdf,
  generateMonthlyReportPdf,
  type DailyReportData,
  type KhathaReportCustomer,
  type KhathaReportData,
  type MonthlyReportData,
} from '../utils/pdfGenerator.ts';

const MONTH_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;

const monthDisplayFormatter = new Intl.DateTimeFormat('en-IN', {
  timeZone: env.timeZone,
  month: 'long',
  year: 'numeric',
});

const shortDayFormatter = new Intl.DateTimeFormat('en-IN', {
  timeZone: env.timeZone,
  day: '2-digit',
  month: 'short',
});

function formatGeneratedTimestamp(now: Date = new Date()): string {
  const dateStr = getTodayBusinessDate(now);
  return `${formatBusinessDateDisplay(dateStr)}, ${formatTimeIST(now)} IST`;
}

function getCurrentMonthIST(): string {
  return getTodayBusinessDate().slice(0, 7);
}

function getMonthBounds(monthStr: string): {
  year: number;
  monthNumber: number;
  startDate: string;
  endDate: string;
  displayMonth: string;
} {
  const [yearStr, monthPart] = monthStr.split('-');
  const year = Number(yearStr);
  const monthNumber = Number(monthPart);
  const lastDay = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  const startDate = `${yearStr}-${monthPart}-01`;
  const endDate = `${yearStr}-${monthPart}-${String(lastDay).padStart(2, '0')}`;
  const displayMonth = monthDisplayFormatter.format(new Date(Date.UTC(year, monthNumber - 1, 15, 12, 0, 0)));

  return { year, monthNumber, startDate, endDate, displayMonth };
}

function formatShortDay(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  return shortDayFormatter.format(new Date(Date.UTC(y, m - 1, d, 12, 0, 0)));
}

function sanitizeFilenamePart(value: string): string {
  return value.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 50) || 'report';
}

function sendPdf(res: Response, buffer: Buffer, filename: string): void {
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.setHeader('Content-Length', String(buffer.length));
  res.setHeader('Cache-Control', 'no-store');
  res.end(buffer);
}

export async function buildDailyReport(date: string): Promise<DailyReportData> {
  const todayDate = getTodayBusinessDate();
  const now = new Date();

  const [totalsAgg, bills] = await Promise.all([
    BillModel.aggregate<{
      totalSales: number;
      cashCollection: number;
      upiCollection: number;
      khathaCollection: number;
      totalBills: number;
      totalItems: number;
    }>([
      { $match: { businessDate: date } },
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
    BillModel.find({ businessDate: date }).sort({ billNumber: 1 }).lean(),
  ]);

  const agg = totalsAgg[0];
  const totalSalesPaise = agg?.totalSales || 0;
  const totalBills = agg?.totalBills || 0;

  return {
    date,
    displayDate: formatBusinessDateDisplay(date),
    generatedAt: now.toISOString(),
    generatedLabel: formatGeneratedTimestamp(now),
    summary: {
      totalSales: fromPaise(totalSalesPaise),
      cashCollection: fromPaise(agg?.cashCollection || 0),
      upiCollection: fromPaise(agg?.upiCollection || 0),
      khathaCollection: fromPaise(agg?.khathaCollection || 0),
      totalBills,
      totalItems: agg?.totalItems || 0,
      averageBillValue: totalBills > 0 ? fromPaise(Math.round(totalSalesPaise / totalBills)) : 0,
    },
    bills: bills.map((bill) => serializeBill(bill, todayDate)),
  };
}

export async function buildMonthlyReport(monthStr: string): Promise<MonthlyReportData> {
  const now = new Date();
  const { year, monthNumber, startDate, endDate, displayMonth } = getMonthBounds(monthStr);

  const dailyAgg = await BillModel.aggregate<{
    _id: string;
    totalSales: number;
    cashCollection: number;
    upiCollection: number;
    khathaCollection: number;
    totalBills: number;
    totalItems: number;
  }>([
    { $match: { businessDate: { $gte: startDate, $lte: endDate } } },
    {
      $group: {
        _id: '$businessDate',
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
    { $sort: { _id: 1 } },
  ]);

  let totalSalesPaise = 0;
  let cashPaise = 0;
  let upiPaise = 0;
  let khathaPaise = 0;
  let totalBills = 0;
  let totalItems = 0;

  const dailyBreakdown = dailyAgg.map((row) => {
    totalSalesPaise += row.totalSales;
    cashPaise += row.cashCollection;
    upiPaise += row.upiCollection;
    khathaPaise += row.khathaCollection;
    totalBills += row.totalBills;
    totalItems += row.totalItems;

    return {
      businessDate: row._id,
      displayDate: formatBusinessDateDisplay(row._id),
      shortLabel: formatShortDay(row._id),
      totalSales: fromPaise(row.totalSales),
      cashCollection: fromPaise(row.cashCollection),
      upiCollection: fromPaise(row.upiCollection),
      khathaCollection: fromPaise(row.khathaCollection),
      totalBills: row.totalBills,
      totalItems: row.totalItems,
    };
  });

  const activeDays = dailyBreakdown.length;

  return {
    month: monthStr,
    year,
    monthNumber,
    displayMonth,
    startDate,
    endDate,
    generatedAt: now.toISOString(),
    generatedLabel: formatGeneratedTimestamp(now),
    summary: {
      totalSales: fromPaise(totalSalesPaise),
      cashCollection: fromPaise(cashPaise),
      upiCollection: fromPaise(upiPaise),
      khathaCollection: fromPaise(khathaPaise),
      totalBills,
      totalItems,
      activeDays,
      averageDailySales: activeDays > 0 ? fromPaise(Math.round(totalSalesPaise / activeDays)) : 0,
    },
    dailyBreakdown,
  };
}

export async function buildKhathaReport(rawSearch: string): Promise<KhathaReportData> {
  const now = new Date();
  const search = rawSearch.trim().slice(0, 100);
  const filter: Record<string, unknown> = {};

  if (search) {
    const escaped = escapeRegex(search);
    filter.$or = [
      { customerName: { $regex: escaped, $options: 'i' } },
      { customerKey: { $regex: escaped, $options: 'i' } },
    ];
  }

  const entries = await KhathaEntryModel.find(filter)
    .sort({ businessDate: -1, billNumber: -1 })
    .lean();

  const grouped = new Map<string, KhathaReportCustomer & { totalPaise: number }>();
  let grandTotalPaise = 0;

  for (const entry of entries) {
    const amountPaise = Math.round(entry.amount * 100);
    grandTotalPaise += amountPaise;

    let customer = grouped.get(entry.customerKey);
    if (!customer) {
      customer = {
        customerKey: entry.customerKey,
        customerName: entry.customerName,
        totalAmount: 0,
        totalPaise: 0,
        entryCount: 0,
        lastDisplayDate: formatBusinessDateDisplay(entry.businessDate),
        entries: [],
      };
      grouped.set(entry.customerKey, customer);
    }

    customer.totalPaise += amountPaise;
    customer.entryCount += 1;
    customer.entries.push({
      id: entry._id.toString(),
      billNumber: entry.billNumber,
      businessDate: entry.businessDate,
      displayDate: formatBusinessDateDisplay(entry.businessDate),
      customerName: entry.customerName,
      amount: fromPaise(amountPaise),
      billTotalAmount: Number(entry.billTotalAmount.toFixed(2)),
    });
  }

  const customers: KhathaReportCustomer[] = Array.from(grouped.values())
    .sort((a, b) => b.totalPaise - a.totalPaise || a.customerName.localeCompare(b.customerName))
    .map(({ totalPaise, ...rest }) => ({
      ...rest,
      totalAmount: fromPaise(totalPaise),
    }));

  return {
    search,
    generatedAt: now.toISOString(),
    generatedLabel: formatGeneratedTimestamp(now),
    summary: {
      totalRecorded: fromPaise(grandTotalPaise),
      totalCustomers: customers.length,
      totalEntries: entries.length,
    },
    customers,
  };
}

export async function getDailyReport(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const rawDate = req.query.date;
    const date = rawDate === undefined || rawDate === '' ? getTodayBusinessDate() : rawDate;

    if (!isValidBusinessDate(date)) {
      res.status(400).json({ code: 'INVALID_DATE', message: 'Provide a valid date in YYYY-MM-DD format.' });
      return;
    }

    const report = await buildDailyReport(date);
    res.json(report);
  } catch (err) {
    next(err);
  }
}

export async function getDailyReportPdf(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const rawDate = req.query.date;
    const date = rawDate === undefined || rawDate === '' ? getTodayBusinessDate() : rawDate;

    if (!isValidBusinessDate(date)) {
      res.status(400).json({ code: 'INVALID_DATE', message: 'Provide a valid date in YYYY-MM-DD format.' });
      return;
    }

    const report = await buildDailyReport(date);
    const pdfBuffer = await generateDailyReportPdf(report);
    sendPdf(res, pdfBuffer, `VPK-Daily-Report-${sanitizeFilenamePart(date)}.pdf`);
  } catch (err) {
    next(err);
  }
}

export async function getMonthlyReport(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const rawMonth = req.query.month;
    const month = rawMonth === undefined || rawMonth === '' ? getCurrentMonthIST() : rawMonth;

    if (typeof month !== 'string' || !MONTH_REGEX.test(month)) {
      res.status(400).json({ code: 'INVALID_MONTH', message: 'Provide a valid month in YYYY-MM format.' });
      return;
    }

    const report = await buildMonthlyReport(month);
    res.json(report);
  } catch (err) {
    next(err);
  }
}

export async function getMonthlyReportPdf(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const rawMonth = req.query.month;
    const month = rawMonth === undefined || rawMonth === '' ? getCurrentMonthIST() : rawMonth;

    if (typeof month !== 'string' || !MONTH_REGEX.test(month)) {
      res.status(400).json({ code: 'INVALID_MONTH', message: 'Provide a valid month in YYYY-MM format.' });
      return;
    }

    const report = await buildMonthlyReport(month);
    const pdfBuffer = await generateMonthlyReportPdf(report);
    sendPdf(res, pdfBuffer, `VPK-Monthly-Report-${sanitizeFilenamePart(month)}.pdf`);
  } catch (err) {
    next(err);
  }
}

export async function getKhathaReportPdf(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search : '';
    const report = await buildKhathaReport(search);
    const pdfBuffer = await generateKhathaReportPdf(report);
    const suffix = report.search ? `-${sanitizeFilenamePart(report.search.toLowerCase())}` : '';
    sendPdf(res, pdfBuffer, `VPK-Khatha-Report${suffix}.pdf`);
  } catch (err) {
    next(err);
  }
}
