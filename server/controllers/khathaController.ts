import type { Request, Response, NextFunction } from 'express';
import { KhathaEntryModel } from '../models/KhathaEntry.ts';
import {
  formatBusinessDateDisplay,
  formatShortDayDisplay,
  formatTimeIST,
  getMonthRange,
  getTodayBusinessDate,
  getWeekRangeForDate,
  isValidBusinessDate,
  isValidMonthString,
  shiftBusinessDate,
} from '../utils/date.ts';
import { escapeRegex, fromPaise, normalizeCustomerKey } from '../utils/validation.ts';

export type KhathaPeriodMode = 'daily' | 'weekly' | 'monthly' | 'all';

export interface KhathaPeriodInfo {
  mode: KhathaPeriodMode;
  date: string;
  month: string;
  startDate: string | null;
  endDate: string | null;
  effectiveEndDate: string | null;
  endExclusive: string | null;
  daysInMonth: number | null;
  isCurrentPeriod: boolean;
  isFuturePeriod: boolean;
  label: string;
  displayRange: string;
}

function formatRangeLabel(startDate: string, endDate: string): string {
  const startYear = startDate.slice(0, 4);
  const endYear = endDate.slice(0, 4);
  if (startDate === endDate) {
    return formatBusinessDateDisplay(startDate);
  }
  if (startYear === endYear) {
    return `${formatShortDayDisplay(startDate)} – ${formatShortDayDisplay(endDate)} ${endYear}`;
  }
  return `${formatShortDayDisplay(startDate)} ${startYear} – ${formatShortDayDisplay(endDate)} ${endYear}`;
}

export function resolveKhathaPeriod(
  query: Record<string, unknown>,
  todayDate: string = getTodayBusinessDate()
): { ok: true; value: KhathaPeriodInfo } | { ok: false; code: string; message: string } {
  const rawMode = typeof query.mode === 'string' ? query.mode.trim().toLowerCase() : '';
  const hasDateParam = typeof query.date === 'string' && query.date.trim() !== '';
  const hasMonthParam = typeof query.month === 'string' && query.month.trim() !== '';
  const currentMonth = todayDate.slice(0, 7);

  if (!rawMode && !hasDateParam && !hasMonthParam) {
    return {
      ok: true,
      value: {
        mode: 'all',
        date: todayDate,
        month: currentMonth,
        startDate: null,
        endDate: null,
        effectiveEndDate: null,
        endExclusive: null,
        daysInMonth: null,
        isCurrentPeriod: false,
        isFuturePeriod: false,
        label: 'All Time',
        displayRange: 'All recorded dates',
      },
    };
  }

  const mode = (rawMode || (hasMonthParam ? 'monthly' : 'daily')) as KhathaPeriodMode;
  if (mode !== 'daily' && mode !== 'weekly' && mode !== 'monthly') {
    return {
      ok: false,
      code: 'INVALID_MODE',
      message: 'Filter mode must be daily, weekly, or monthly.',
    };
  }

  if (mode === 'daily') {
    const targetDate = hasDateParam ? (query.date as string).trim() : todayDate;
    if (!isValidBusinessDate(targetDate)) {
      return {
        ok: false,
        code: 'INVALID_DATE',
        message: 'Provide a valid date in YYYY-MM-DD format.',
      };
    }

    return {
      ok: true,
      value: {
        mode: 'daily',
        date: targetDate,
        month: targetDate.slice(0, 7),
        startDate: targetDate,
        endDate: targetDate,
        effectiveEndDate: targetDate,
        endExclusive: shiftBusinessDate(targetDate, 1),
        daysInMonth: null,
        isCurrentPeriod: targetDate === todayDate,
        isFuturePeriod: targetDate > todayDate,
        label: 'Daily',
        displayRange: formatBusinessDateDisplay(targetDate),
      },
    };
  }

  if (mode === 'weekly') {
    const targetDate = hasDateParam ? (query.date as string).trim() : todayDate;
    if (!isValidBusinessDate(targetDate)) {
      return {
        ok: false,
        code: 'INVALID_DATE',
        message: 'Provide a valid date in YYYY-MM-DD format.',
      };
    }

    const week = getWeekRangeForDate(targetDate);
    const todayWeek = getWeekRangeForDate(todayDate);
    const isCurrentPeriod = week.weekStart === todayWeek.weekStart;
    const isFuturePeriod = week.weekStart > todayWeek.weekStart;

    return {
      ok: true,
      value: {
        mode: 'weekly',
        date: week.weekStart,
        month: week.weekStart.slice(0, 7),
        startDate: week.weekStart,
        endDate: week.weekEnd,
        effectiveEndDate: isFuturePeriod ? null : week.weekEnd,
        endExclusive: isFuturePeriod ? week.weekStart : shiftBusinessDate(week.weekEnd, 1),
        daysInMonth: null,
        isCurrentPeriod,
        isFuturePeriod,
        label: 'Weekly',
        displayRange: formatRangeLabel(week.weekStart, week.weekEnd),
      },
    };
  }

  // monthly mode
  const targetMonth = hasMonthParam ? (query.month as string).trim() : currentMonth;
  if (!isValidMonthString(targetMonth)) {
    return {
      ok: false,
      code: 'INVALID_MONTH',
      message: 'Provide a valid month in YYYY-MM format.',
    };
  }

  const monthRange = getMonthRange(targetMonth);
  const isCurrentPeriod = targetMonth === currentMonth;
  const isFuturePeriod = targetMonth > currentMonth;
  const effectiveEndDate = isFuturePeriod
    ? null
    : isCurrentPeriod
      ? todayDate
      : monthRange.endDate;
  const endExclusive = isFuturePeriod
    ? monthRange.startDate
    : isCurrentPeriod
      ? shiftBusinessDate(todayDate, 1)
      : monthRange.nextMonthStartDate;

  return {
    ok: true,
    value: {
      mode: 'monthly',
      date: todayDate,
      month: targetMonth,
      startDate: monthRange.startDate,
      endDate: monthRange.endDate,
      effectiveEndDate,
      endExclusive,
      daysInMonth: monthRange.daysInMonth,
      isCurrentPeriod,
      isFuturePeriod,
      label: 'Monthly',
      displayRange: isCurrentPeriod && effectiveEndDate
        ? `${formatRangeLabel(monthRange.startDate, effectiveEndDate)} (through today)`
        : formatRangeLabel(monthRange.startDate, monthRange.endDate),
    },
  };
}

export async function listKhathaEntries(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const todayDate = getTodayBusinessDate();
    const resolved = resolveKhathaPeriod(req.query as Record<string, unknown>, todayDate);
    if (!resolved.ok) {
      res.status(400).json({ code: resolved.code, message: resolved.message });
      return;
    }

    const period = resolved.value;
    const rawSearch = typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 100) : '';

    const searchFilter: Record<string, unknown> = {};
    if (rawSearch) {
      const escaped = escapeRegex(rawSearch);
      searchFilter.$or = [
        { customerName: { $regex: escaped, $options: 'i' } },
        { customerKey: { $regex: escaped, $options: 'i' } },
      ];
    }

    // Period filter uses inclusive startDate and exclusive endExclusive on Asia/Kolkata businessDate
    const entryFilter: Record<string, unknown> = { ...searchFilter };
    if (period.startDate && period.endExclusive) {
      entryFilter.businessDate = {
        $gte: period.startDate,
        $lt: period.endExclusive,
      };
    }

    const [entries, totalsAgg, periodCustomersAgg, lifetimeCustomersAgg] = await Promise.all([
      KhathaEntryModel.find(entryFilter)
        .sort({ businessDate: -1, createdAt: -1, billNumber: -1 })
        .limit(500)
        .lean(),
      KhathaEntryModel.aggregate<{ totalPaise: number; totalEntries: number }>([
        ...(Object.keys(entryFilter).length > 0 ? [{ $match: entryFilter }] : []),
        {
          $group: {
            _id: null,
            totalPaise: { $sum: { $round: [{ $multiply: ['$amount', 100] }, 0] } },
            totalEntries: { $sum: 1 },
          },
        },
      ]),
      KhathaEntryModel.aggregate<{ totalCustomers: number }>([
        {
          $match: {
            ...entryFilter,
            customerKey: { $nin: ['', null] },
          },
        },
        { $group: { _id: '$customerKey' } },
        { $count: 'totalCustomers' },
      ]),
      // Overall customer directory & lifetime balances are intentionally NOT constrained by date filter
      KhathaEntryModel.aggregate<{
        _id: string;
        customerName: string;
        totalPaise: number;
        entryCount: number;
        lastDate: string;
      }>([
        {
          $match: {
            ...searchFilter,
            customerKey: { $nin: ['', null] },
          },
        },
        { $sort: { businessDate: -1, createdAt: -1, billNumber: -1 } },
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
    ]);

    const totals = totalsAgg[0];
    const periodCustomerCount = periodCustomersAgg[0]?.totalCustomers || 0;

    res.json({
      todayDate,
      period: {
        mode: period.mode,
        date: period.date,
        month: period.month,
        startDate: period.startDate,
        endDate: period.endDate,
        effectiveEndDate: period.effectiveEndDate,
        daysInMonth: period.daysInMonth,
        isCurrentPeriod: period.isCurrentPeriod,
        isFuturePeriod: period.isFuturePeriod,
        label: period.label,
        displayRange: period.displayRange,
      },
      summary: {
        totalRecorded: totals ? fromPaise(totals.totalPaise) : 0,
        totalEntries: totals?.totalEntries || 0,
        totalCustomers: periodCustomerCount,
      },
      customers: lifetimeCustomersAgg.map((item) => ({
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
