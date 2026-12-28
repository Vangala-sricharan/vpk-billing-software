import type { Request, Response, NextFunction } from 'express';
import { BillModel } from '../models/Bill.ts';
import { KhathaEntryModel } from '../models/KhathaEntry.ts';
import { env } from '../config/env.ts';
import {
  formatBusinessDateDisplay,
  formatShortDayDisplay,
  formatTimeIST,
  getHotSellingTimeSlotIndex,
  getMonthRange,
  getTodayBusinessDate,
  getWeekdayInfo,
  getWeekRangeForDate,
  HOT_SELLING_TIME_SLOTS,
  isValidBusinessDate,
  isValidMonthString,
  shiftBusinessDate,
  shiftMonthString,
  WEEKDAYS_MONDAY_FIRST,
} from '../utils/date.ts';
import { serializeBill, type BillDTO } from '../utils/serializers.ts';
import { escapeRegex, fromPaise } from '../utils/validation.ts';
import {
  generateDailyReportPdf,
  generateKhathaReportPdf,
  generateMonthlyReportPdf,
  generateWeeklyComparisonPdf,
} from '../utils/pdfGenerator.ts';
import { resolveKhathaPeriod, type KhathaPeriodInfo } from './khathaController.ts';

export interface TimeSlotStat {
  index: number;
  label: string;
  shortLabel: string;
  startHour: number;
  endHour: number;
  totalSales: number;
  billCount: number;
  sharePercent: number;
  isPeak: boolean;
}

export interface HotSellingTimeInsight {
  slotIndex: number;
  label: string;
  totalSales: number;
  billCount: number;
}

export interface DailyReportData {
  date: string;
  displayDate: string;
  timeZone: string;
  generatedAt: string;
  generatedLabel: string;
  summary: {
    totalSales: number;
    cashCollection: number;
    upiCollection: number;
    khathaCollection: number;
    unspecifiedCollection: number;
    totalBills: number;
    totalItems: number;
    averageBillValue: number;
  };
  bills: BillDTO[];
  timeSlots: TimeSlotStat[];
  hotSellingTime: HotSellingTimeInsight | null;
}

export interface MonthlyDailyBreakdownRow {
  businessDate: string;
  dayNumber: number;
  displayDate: string;
  shortLabel: string;
  weekdayName: string;
  weekdayShort: string;
  totalSales: number;
  cashCollection: number;
  upiCollection: number;
  khathaCollection: number;
  unspecifiedCollection: number;
  totalBills: number;
  totalItems: number;
  isHighestDate: boolean;
  isFutureDate: boolean;
}

export interface WeekdayPerformanceRow {
  weekdayIndex: number;
  weekdayName: string;
  weekdayShort: string;
  totalSales: number;
  totalBills: number;
  occurrenceCount: number;
  isTopWeekday: boolean;
}

export interface HotSellingDateInsight {
  businessDate: string;
  displayDate: string;
  weekdayName: string;
  totalSales: number;
  totalBills: number;
}

export interface HotSellingWeekdayInsight {
  weekdayName: string;
  totalSales: number;
  totalBills: number;
  occurrenceCount: number;
}

export interface MonthlyComparison {
  previousMonth: string;
  previousDisplayMonth: string;
  previousTotalSales: number;
  previousTotalBills: number;
  salesDelta: number;
  salesDeltaPercent: number | null;
  billsDelta: number;
}

export interface MonthlyReportData {
  month: string;
  year: number;
  monthNumber: number;
  displayMonth: string;
  timeZone: string;
  startDate: string;
  endDate: string;
  effectiveEndDate: string;
  daysInMonth: number;
  isCurrentMonth: boolean;
  isFutureMonth: boolean;
  isHistoricalMonth: boolean;
  generatedAt: string;
  generatedLabel: string;
  summary: {
    totalSales: number;
    cashCollection: number;
    upiCollection: number;
    khathaCollection: number;
    unspecifiedCollection: number;
    totalBills: number;
    totalItems: number;
    activeDays: number;
    elapsedDays: number;
    averageDailySales: number;
  };
  hotSellingDate: HotSellingDateInsight | null;
  hotSellingWeekday: HotSellingWeekdayInsight | null;
  weekdayBreakdown: WeekdayPerformanceRow[];
  comparison: MonthlyComparison;
  dailyBreakdown: MonthlyDailyBreakdownRow[];
}

export interface KhathaReportEntry {
  id: string;
  billNumber: number;
  businessDate: string;
  displayDate: string;
  displayTime: string;
  customerName: string;
  amount: number;
  billTotalAmount: number;
}

export interface KhathaReportCustomer {
  customerKey: string;
  customerName: string;
  totalAmount: number;
  entryCount: number;
  lastDisplayDate: string;
  entries: KhathaReportEntry[];
}

export interface KhathaReportData {
  search: string;
  period: Pick<KhathaPeriodInfo, 'mode' | 'label' | 'displayRange' | 'startDate' | 'endDate' | 'effectiveEndDate'>;
  generatedAt: string;
  generatedLabel: string;
  summary: {
    totalRecorded: number;
    totalCustomers: number;
    totalEntries: number;
  };
  customers: KhathaReportCustomer[];
}

interface AggregatedTotalsPaise {
  totalSales: number;
  cashCollection: number;
  upiCollection: number;
  khathaCollection: number;
  totalBills: number;
  totalItems: number;
}

function formatGeneratedTimestamp(now: Date = new Date()): string {
  const dateStr = getTodayBusinessDate(now);
  return `${formatBusinessDateDisplay(dateStr)}, ${formatTimeIST(now)} IST`;
}

function getCurrentMonthIST(): string {
  return getTodayBusinessDate().slice(0, 7);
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

function computeUnspecifiedPaise(agg: {
  totalSales: number;
  cashCollection: number;
  upiCollection: number;
  khathaCollection: number;
}): number {
  return Math.max(
    0,
    agg.totalSales - agg.cashCollection - agg.upiCollection - agg.khathaCollection
  );
}

async function aggregateTotalsForRange(
  startDate: string,
  endExclusive: string
): Promise<AggregatedTotalsPaise> {
  const rows = await BillModel.aggregate<AggregatedTotalsPaise>([
    { $match: { businessDate: { $gte: startDate, $lt: endExclusive } } },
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
  ]);

  return (
    rows[0] || {
      totalSales: 0,
      cashCollection: 0,
      upiCollection: 0,
      khathaCollection: 0,
      totalBills: 0,
      totalItems: 0,
    }
  );
}

export async function buildDailyReport(date: string): Promise<DailyReportData> {
  const todayDate = getTodayBusinessDate();
  const now = new Date();
  const endExclusive = shiftBusinessDate(date, 1);

  const [agg, bills] = await Promise.all([
    aggregateTotalsForRange(date, endExclusive),
    BillModel.find({ businessDate: { $gte: date, $lt: endExclusive } })
      .sort({ billNumber: 1 })
      .lean(),
  ]);

  const totalSalesPaise = agg.totalSales;
  const cashPaise = agg.cashCollection;
  const upiPaise = agg.upiCollection;
  const khathaPaise = agg.khathaCollection;
  const unspecifiedPaise = computeUnspecifiedPaise({
    totalSales: totalSalesPaise,
    cashCollection: cashPaise,
    upiCollection: upiPaise,
    khathaCollection: khathaPaise,
  });

  // Group real bills into all 12 fixed 2-hour Asia/Kolkata slots using server-generated createdAt
  const slotTotals = HOT_SELLING_TIME_SLOTS.map(() => ({ salesPaise: 0, billCount: 0 }));

  for (const bill of bills) {
    const timestamp = bill.createdAt instanceof Date ? bill.createdAt : new Date(bill.createdAt);
    if (Number.isNaN(timestamp.getTime())) continue;
    const slotIdx = getHotSellingTimeSlotIndex(timestamp);
    slotTotals[slotIdx].salesPaise += Math.round(bill.totalAmount * 100);
    slotTotals[slotIdx].billCount += 1;
  }

  let peakSlotIdx = -1;
  let peakSalesPaise = 0;
  let peakBillCount = 0;

  for (let i = 0; i < slotTotals.length; i++) {
    const s = slotTotals[i];
    if (
      s.salesPaise > peakSalesPaise ||
      (s.salesPaise > 0 && s.salesPaise === peakSalesPaise && s.billCount > peakBillCount)
    ) {
      peakSalesPaise = s.salesPaise;
      peakBillCount = s.billCount;
      peakSlotIdx = i;
    }
  }

  const timeSlots: TimeSlotStat[] = HOT_SELLING_TIME_SLOTS.map((slot, idx) => {
    const totals = slotTotals[idx];
    return {
      index: slot.index,
      label: slot.label,
      shortLabel: slot.shortLabel,
      startHour: slot.startHour,
      endHour: slot.endHour,
      totalSales: fromPaise(totals.salesPaise),
      billCount: totals.billCount,
      sharePercent:
        totalSalesPaise > 0 && totals.salesPaise > 0
          ? Number(((totals.salesPaise / totalSalesPaise) * 100).toFixed(1))
          : 0,
      isPeak: idx === peakSlotIdx && peakSalesPaise > 0,
    };
  });

  const hotSellingTime: HotSellingTimeInsight | null =
    peakSlotIdx >= 0 && peakSalesPaise > 0
      ? {
          slotIndex: peakSlotIdx,
          label: HOT_SELLING_TIME_SLOTS[peakSlotIdx].label,
          totalSales: fromPaise(peakSalesPaise),
          billCount: peakBillCount,
        }
      : null;

  return {
    date,
    displayDate: formatBusinessDateDisplay(date),
    timeZone: env.timeZone,
    generatedAt: now.toISOString(),
    generatedLabel: formatGeneratedTimestamp(now),
    summary: {
      totalSales: fromPaise(totalSalesPaise),
      cashCollection: fromPaise(cashPaise),
      upiCollection: fromPaise(upiPaise),
      khathaCollection: fromPaise(khathaPaise),
      unspecifiedCollection: fromPaise(unspecifiedPaise),
      totalBills: agg.totalBills,
      totalItems: agg.totalItems,
      averageBillValue:
        agg.totalBills > 0 ? fromPaise(Math.round(totalSalesPaise / agg.totalBills)) : 0,
    },
    bills: bills.map((bill) => serializeBill(bill, todayDate)),
    timeSlots,
    hotSellingTime,
  };
}

export async function buildMonthlyReport(monthStr: string): Promise<MonthlyReportData> {
  const now = new Date();
  const todayDate = getTodayBusinessDate(now);
  const currentMonth = todayDate.slice(0, 7);

  const range = getMonthRange(monthStr);
  const isCurrentMonth = monthStr === currentMonth;
  const isFutureMonth = monthStr > currentMonth;
  const isHistoricalMonth = monthStr < currentMonth;

  // Start-inclusive, end-exclusive filtering using Asia/Kolkata businessDate
  const effectiveEndDate = isCurrentMonth ? todayDate : range.endDate;
  const filterEndExclusive = isCurrentMonth
    ? shiftBusinessDate(todayDate, 1)
    : range.nextMonthStartDate;

  const prevRange = getMonthRange(shiftMonthString(monthStr, -1));

  const [dailyAgg, prevTotals] = await Promise.all([
    isFutureMonth
      ? Promise.resolve<Array<{ _id: string } & AggregatedTotalsPaise>>([])
      : BillModel.aggregate<{ _id: string } & AggregatedTotalsPaise>([
          {
            $match: {
              businessDate: { $gte: range.startDate, $lt: filterEndExclusive },
            },
          },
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
        ]),
    aggregateTotalsForRange(prevRange.startDate, prevRange.nextMonthStartDate),
  ]);

  const byDate = new Map<string, AggregatedTotalsPaise>();
  for (const row of dailyAgg) {
    byDate.set(row._id, {
      totalSales: row.totalSales,
      cashCollection: row.cashCollection,
      upiCollection: row.upiCollection,
      khathaCollection: row.khathaCollection,
      totalBills: row.totalBills,
      totalItems: row.totalItems,
    });
  }

  let totalSalesPaise = 0;
  let cashPaise = 0;
  let upiPaise = 0;
  let khathaPaise = 0;
  let totalBills = 0;
  let totalItems = 0;
  let activeDays = 0;

  let highestDateKey = '';
  let highestDateSalesPaise = 0;
  let highestDateBills = 0;

  const weekdayTotals = WEEKDAYS_MONDAY_FIRST.map(() => ({
    salesPaise: 0,
    billCount: 0,
    occurrenceCount: 0,
  }));

  const monthPart = String(range.monthNumber).padStart(2, '0');
  const rawDailyRows: MonthlyDailyBreakdownRow[] = [];

  for (let dayNum = 1; dayNum <= range.daysInMonth; dayNum++) {
    const dayStr = String(dayNum).padStart(2, '0');
    const businessDate = `${range.year}-${monthPart}-${dayStr}`;
    const weekday = getWeekdayInfo(businessDate);
    const isFutureDate = businessDate > todayDate;

    // Count weekday occurrence across the calendar month (or up to today if current month)
    if (!isFutureDate || isFutureMonth) {
      weekdayTotals[weekday.weekdayIndex].occurrenceCount += 1;
    }

    const found = !isFutureDate && !isFutureMonth ? byDate.get(businessDate) : undefined;
    const daySalesPaise = found?.totalSales || 0;
    const dayCashPaise = found?.cashCollection || 0;
    const dayUpiPaise = found?.upiCollection || 0;
    const dayKhathaPaise = found?.khathaCollection || 0;
    const dayUnspecifiedPaise = computeUnspecifiedPaise({
      totalSales: daySalesPaise,
      cashCollection: dayCashPaise,
      upiCollection: dayUpiPaise,
      khathaCollection: dayKhathaPaise,
    });
    const dayBills = found?.totalBills || 0;
    const dayItems = found?.totalItems || 0;

    if (dayBills > 0) {
      activeDays += 1;
    }

    totalSalesPaise += daySalesPaise;
    cashPaise += dayCashPaise;
    upiPaise += dayUpiPaise;
    khathaPaise += dayKhathaPaise;
    totalBills += dayBills;
    totalItems += dayItems;

    if (!isFutureDate && !isFutureMonth) {
      weekdayTotals[weekday.weekdayIndex].salesPaise += daySalesPaise;
      weekdayTotals[weekday.weekdayIndex].billCount += dayBills;
    }

    if (
      daySalesPaise > highestDateSalesPaise ||
      (daySalesPaise > 0 && daySalesPaise === highestDateSalesPaise && dayBills > highestDateBills)
    ) {
      highestDateSalesPaise = daySalesPaise;
      highestDateBills = dayBills;
      highestDateKey = businessDate;
    }

    rawDailyRows.push({
      businessDate,
      dayNumber: dayNum,
      displayDate: formatBusinessDateDisplay(businessDate),
      shortLabel: formatShortDayDisplay(businessDate),
      weekdayName: weekday.weekdayName,
      weekdayShort: weekday.weekdayShort,
      totalSales: fromPaise(daySalesPaise),
      cashCollection: fromPaise(dayCashPaise),
      upiCollection: fromPaise(dayUpiPaise),
      khathaCollection: fromPaise(dayKhathaPaise),
      unspecifiedCollection: fromPaise(dayUnspecifiedPaise),
      totalBills: dayBills,
      totalItems: dayItems,
      isHighestDate: false,
      isFutureDate,
    });
  }

  const dailyBreakdown = rawDailyRows.map((row) => ({
    ...row,
    isHighestDate: Boolean(highestDateKey) && row.businessDate === highestDateKey,
  }));

  const hotSellingDate: HotSellingDateInsight | null =
    highestDateKey && highestDateSalesPaise > 0
      ? {
          businessDate: highestDateKey,
          displayDate: formatBusinessDateDisplay(highestDateKey),
          weekdayName: getWeekdayInfo(highestDateKey).weekdayName,
          totalSales: fromPaise(highestDateSalesPaise),
          totalBills: highestDateBills,
        }
      : null;

  let topWeekdayIdx = -1;
  let topWeekdaySalesPaise = 0;
  let topWeekdayBills = 0;

  for (let i = 0; i < weekdayTotals.length; i++) {
    const wt = weekdayTotals[i];
    if (
      wt.salesPaise > topWeekdaySalesPaise ||
      (wt.salesPaise > 0 && wt.salesPaise === topWeekdaySalesPaise && wt.billCount > topWeekdayBills)
    ) {
      topWeekdaySalesPaise = wt.salesPaise;
      topWeekdayBills = wt.billCount;
      topWeekdayIdx = i;
    }
  }

  const weekdayBreakdown: WeekdayPerformanceRow[] = WEEKDAYS_MONDAY_FIRST.map((w, idx) => ({
    weekdayIndex: w.index,
    weekdayName: w.name,
    weekdayShort: w.short,
    totalSales: fromPaise(weekdayTotals[idx].salesPaise),
    totalBills: weekdayTotals[idx].billCount,
    occurrenceCount: weekdayTotals[idx].occurrenceCount,
    isTopWeekday: idx === topWeekdayIdx && topWeekdaySalesPaise > 0,
  }));

  const hotSellingWeekday: HotSellingWeekdayInsight | null =
    topWeekdayIdx >= 0 && topWeekdaySalesPaise > 0
      ? {
          weekdayName: WEEKDAYS_MONDAY_FIRST[topWeekdayIdx].name,
          totalSales: fromPaise(topWeekdaySalesPaise),
          totalBills: topWeekdayBills,
          occurrenceCount: weekdayTotals[topWeekdayIdx].occurrenceCount,
        }
      : null;

  const unspecifiedPaise = computeUnspecifiedPaise({
    totalSales: totalSalesPaise,
    cashCollection: cashPaise,
    upiCollection: upiPaise,
    khathaCollection: khathaPaise,
  });

  const elapsedDays = isFutureMonth
    ? 0
    : isCurrentMonth
      ? Number(todayDate.slice(8, 10))
      : range.daysInMonth;

  const averageDailySales =
    elapsedDays > 0 ? fromPaise(Math.round(totalSalesPaise / elapsedDays)) : 0;

  const salesDeltaPaise = totalSalesPaise - prevTotals.totalSales;
  const comparison: MonthlyComparison = {
    previousMonth: prevRange.month,
    previousDisplayMonth: prevRange.displayMonth,
    previousTotalSales: fromPaise(prevTotals.totalSales),
    previousTotalBills: prevTotals.totalBills,
    salesDelta: fromPaise(salesDeltaPaise),
    salesDeltaPercent:
      prevTotals.totalSales > 0
        ? Number(((salesDeltaPaise / prevTotals.totalSales) * 100).toFixed(1))
        : null,
    billsDelta: totalBills - prevTotals.totalBills,
  };

  return {
    month: monthStr,
    year: range.year,
    monthNumber: range.monthNumber,
    displayMonth: range.displayMonth,
    timeZone: env.timeZone,
    startDate: range.startDate,
    endDate: range.endDate,
    effectiveEndDate,
    daysInMonth: range.daysInMonth,
    isCurrentMonth,
    isFutureMonth,
    isHistoricalMonth,
    generatedAt: now.toISOString(),
    generatedLabel: formatGeneratedTimestamp(now),
    summary: {
      totalSales: fromPaise(totalSalesPaise),
      cashCollection: fromPaise(cashPaise),
      upiCollection: fromPaise(upiPaise),
      khathaCollection: fromPaise(khathaPaise),
      unspecifiedCollection: fromPaise(unspecifiedPaise),
      totalBills,
      totalItems,
      activeDays,
      elapsedDays,
      averageDailySales,
    },
    hotSellingDate,
    hotSellingWeekday,
    weekdayBreakdown,
    comparison,
    dailyBreakdown,
  };
}

export async function buildKhathaReport(
  rawSearch: string,
  period?: KhathaPeriodInfo
): Promise<KhathaReportData> {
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

  if (period?.startDate && period.endExclusive) {
    filter.businessDate = {
      $gte: period.startDate,
      $lt: period.endExclusive,
    };
  }

  const entries = await KhathaEntryModel.find(filter)
    .sort({ businessDate: -1, createdAt: -1, billNumber: -1 })
    .lean();

  const grouped = new Map<string, KhathaReportCustomer & { totalPaise: number }>();
  let grandTotalPaise = 0;

  for (const entry of entries) {
    const amountPaise = Math.round(entry.amount * 100);
    grandTotalPaise += amountPaise;

    const safeKey = entry.customerKey || '';
    const safeName = entry.customerName || '';
    const created = entry.createdAt instanceof Date ? entry.createdAt : new Date(entry.createdAt);

    let customer = grouped.get(safeKey);
    if (!customer) {
      customer = {
        customerKey: safeKey,
        customerName: safeName,
        totalAmount: 0,
        totalPaise: 0,
        entryCount: 0,
        lastDisplayDate: formatBusinessDateDisplay(entry.businessDate),
        entries: [],
      };
      grouped.set(safeKey, customer);
    }

    customer.totalPaise += amountPaise;
    customer.entryCount += 1;
    customer.entries.push({
      id: entry._id.toString(),
      billNumber: entry.billNumber,
      businessDate: entry.businessDate,
      displayDate: formatBusinessDateDisplay(entry.businessDate),
      displayTime: formatTimeIST(created),
      customerName: safeName,
      amount: fromPaise(amountPaise),
      billTotalAmount: Number(entry.billTotalAmount.toFixed(2)),
    });
  }

  const customers: KhathaReportCustomer[] = Array.from(grouped.values())
    .sort((a, b) => {
      if (a.customerKey === '' && b.customerKey !== '') return 1;
      if (a.customerKey !== '' && b.customerKey === '') return -1;
      return b.totalPaise - a.totalPaise || a.customerName.localeCompare(b.customerName);
    })
    .map(({ totalPaise, ...rest }) => ({
      ...rest,
      totalAmount: fromPaise(totalPaise),
    }));

  const namedCustomerCount = customers.filter((c) => c.customerKey !== '').length;

  return {
    search,
    period: period
      ? {
          mode: period.mode,
          label: period.label,
          displayRange: period.displayRange,
          startDate: period.startDate,
          endDate: period.endDate,
          effectiveEndDate: period.effectiveEndDate,
        }
      : {
          mode: 'all',
          label: 'All Time',
          displayRange: 'All recorded dates',
          startDate: null,
          endDate: null,
          effectiveEndDate: null,
        },
    generatedAt: now.toISOString(),
    generatedLabel: formatGeneratedTimestamp(now),
    summary: {
      totalRecorded: fromPaise(grandTotalPaise),
      totalCustomers: namedCustomerCount,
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

    if (!isValidMonthString(month)) {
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

    if (!isValidMonthString(month)) {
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
    const todayDate = getTodayBusinessDate();
    const resolved = resolveKhathaPeriod(req.query as Record<string, unknown>, todayDate);
    if (!resolved.ok) {
      res.status(400).json({ code: resolved.code, message: resolved.message });
      return;
    }
    const period = resolved.value;
    const search = typeof req.query.search === 'string' ? req.query.search : '';
    const report = await buildKhathaReport(search, period);
    const pdfBuffer = await generateKhathaReportPdf(report);

    const periodSlug =
      period.mode === 'daily'
        ? `-daily-${sanitizeFilenamePart(period.date)}`
        : period.mode === 'weekly'
          ? `-weekly-${sanitizeFilenamePart(period.date)}`
          : period.mode === 'monthly'
            ? `-monthly-${sanitizeFilenamePart(period.month)}`
            : '';
    const suffix = report.search ? `-${sanitizeFilenamePart(report.search.toLowerCase())}` : '';
    sendPdf(res, pdfBuffer, `VPK-Khatha-Report${periodSlug}${suffix}.pdf`);
  } catch (err) {
    next(err);
  }
}

export interface WeeklyPaymentMetricComparison {
  current: number;
  previous: number;
  delta: number;
  deltaPercent: number | null;
}

export interface WeeklyDayComparisonRow {
  weekdayIndex: number;
  weekdayName: string;
  weekdayShort: string;
  currentDate: string;
  previousDate: string;
  currentShortDate: string;
  previousShortDate: string;
  currentSales: number;
  previousSales: number;
  currentBills: number;
  previousBills: number;
  includedInComparison: boolean;
}

export interface WeeklyPeriodSummary {
  weekStart: string;
  weekEnd: string;
  effectiveEndDate: string;
  displayRange: string;
  totalSales: number;
  cashCollection: number;
  upiCollection: number;
  khathaCollection: number;
  unspecifiedCollection: number;
  totalBills: number;
}

export interface WeeklyComparisonData {
  todayDate: string;
  anchorDate: string;
  timeZone: string;
  isCurrentWeek: boolean;
  isFutureWeek: boolean;
  isIncompleteWeek: boolean;
  elapsedDays: number;
  previousWeekStart: string;
  nextWeekStart: string | null;
  generatedAt: string;
  generatedLabel: string;
  currentWeek: WeeklyPeriodSummary;
  previousWeek: WeeklyPeriodSummary;
  salesDelta: number;
  salesDeltaPercent: number | null;
  billsDelta: number;
  paymentComparison: {
    cash: WeeklyPaymentMetricComparison;
    upi: WeeklyPaymentMetricComparison;
    unspecified: WeeklyPaymentMetricComparison;
    khatha: WeeklyPaymentMetricComparison;
  };
  dailyComparison: WeeklyDayComparisonRow[];
}

function calcDeltaPercent(currentPaise: number, previousPaise: number): number | null {
  if (previousPaise <= 0) return null;
  return Number((((currentPaise - previousPaise) / previousPaise) * 100).toFixed(1));
}

function formatWeekRangeLabel(startDate: string, endDate: string): string {
  const startLabel = formatShortDayDisplay(startDate);
  const endLabel = formatShortDayDisplay(endDate);
  const startYear = startDate.slice(0, 4);
  const endYear = endDate.slice(0, 4);
  if (startDate === endDate) {
    return `${startLabel} ${startYear}`;
  }
  if (startYear === endYear) {
    return `${startLabel} – ${endLabel} ${endYear}`;
  }
  return `${startLabel} ${startYear} – ${endLabel} ${endYear}`;
}

async function aggregateDailyRange(
  startDate: string,
  endInclusive: string
): Promise<Map<string, AggregatedTotalsPaise>> {
  const endExclusive = shiftBusinessDate(endInclusive, 1);
  const rows = await BillModel.aggregate<{ _id: string } & AggregatedTotalsPaise>([
    { $match: { businessDate: { $gte: startDate, $lt: endExclusive } } },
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
  ]);

  const map = new Map<string, AggregatedTotalsPaise>();
  for (const row of rows) {
    map.set(row._id, {
      totalSales: row.totalSales,
      cashCollection: row.cashCollection,
      upiCollection: row.upiCollection,
      khathaCollection: row.khathaCollection,
      totalBills: row.totalBills,
      totalItems: row.totalItems,
    });
  }
  return map;
}

export async function buildWeeklyComparison(anchorDate: string): Promise<WeeklyComparisonData> {
  const now = new Date();
  const todayDate = getTodayBusinessDate(now);
  const currentRange = getWeekRangeForDate(todayDate);
  const selectedRange = getWeekRangeForDate(anchorDate);

  const isCurrentWeek = selectedRange.weekStart === currentRange.weekStart;
  const isFutureWeek = selectedRange.weekStart > currentRange.weekStart;
  const elapsedDays = isFutureWeek
    ? 0
    : isCurrentWeek
      ? currentRange.dayIndex + 1
      : 7;
  const isIncompleteWeek = isCurrentWeek && elapsedDays < 7;

  const prevWeekStart = shiftBusinessDate(selectedRange.weekStart, -7);
  const prevWeekEnd = shiftBusinessDate(prevWeekStart, 6);

  const currentEffectiveEnd = isFutureWeek
    ? selectedRange.weekStart
    : shiftBusinessDate(selectedRange.weekStart, elapsedDays - 1);
  const prevEffectiveEnd = isFutureWeek
    ? prevWeekEnd
    : shiftBusinessDate(prevWeekStart, elapsedDays - 1);

  const [currentMap, prevMap] = await Promise.all([
    isFutureWeek
      ? Promise.resolve(new Map<string, AggregatedTotalsPaise>())
      : aggregateDailyRange(selectedRange.weekStart, currentEffectiveEnd),
    aggregateDailyRange(prevWeekStart, prevEffectiveEnd),
  ]);

  const curTotals = {
    salesPaise: 0,
    cashPaise: 0,
    upiPaise: 0,
    khathaPaise: 0,
    unspecifiedPaise: 0,
    bills: 0,
  };
  const prvTotals = {
    salesPaise: 0,
    cashPaise: 0,
    upiPaise: 0,
    khathaPaise: 0,
    unspecifiedPaise: 0,
    bills: 0,
  };

  const dailyComparison: WeeklyDayComparisonRow[] = WEEKDAYS_MONDAY_FIRST.map((w, idx) => {
    const currentDate = shiftBusinessDate(selectedRange.weekStart, idx);
    const previousDate = shiftBusinessDate(prevWeekStart, idx);
    const includedInComparison = isFutureWeek ? false : idx < elapsedDays;

    const cRow = includedInComparison ? currentMap.get(currentDate) : undefined;
    const pRow = includedInComparison ? prevMap.get(previousDate) : undefined;

    if (cRow) {
      curTotals.salesPaise += cRow.totalSales;
      curTotals.cashPaise += cRow.cashCollection;
      curTotals.upiPaise += cRow.upiCollection;
      curTotals.khathaPaise += cRow.khathaCollection;
      curTotals.unspecifiedPaise += computeUnspecifiedPaise(cRow);
      curTotals.bills += cRow.totalBills;
    }

    if (pRow) {
      prvTotals.salesPaise += pRow.totalSales;
      prvTotals.cashPaise += pRow.cashCollection;
      prvTotals.upiPaise += pRow.upiCollection;
      prvTotals.khathaPaise += pRow.khathaCollection;
      prvTotals.unspecifiedPaise += computeUnspecifiedPaise(pRow);
      prvTotals.bills += pRow.totalBills;
    }

    return {
      weekdayIndex: w.index,
      weekdayName: w.name,
      weekdayShort: w.short,
      currentDate,
      previousDate,
      currentShortDate: formatShortDayDisplay(currentDate),
      previousShortDate: formatShortDayDisplay(previousDate),
      currentSales: fromPaise(cRow?.totalSales || 0),
      previousSales: fromPaise(pRow?.totalSales || 0),
      currentBills: cRow?.totalBills || 0,
      previousBills: pRow?.totalBills || 0,
      includedInComparison,
    };
  });

  const makeMetric = (cPaise: number, pPaise: number): WeeklyPaymentMetricComparison => ({
    current: fromPaise(cPaise),
    previous: fromPaise(pPaise),
    delta: fromPaise(cPaise - pPaise),
    deltaPercent: calcDeltaPercent(cPaise, pPaise),
  });

  const nextCandidate = shiftBusinessDate(selectedRange.weekStart, 7);

  return {
    todayDate,
    anchorDate: selectedRange.weekStart,
    timeZone: env.timeZone,
    isCurrentWeek,
    isFutureWeek,
    isIncompleteWeek,
    elapsedDays,
    previousWeekStart: prevWeekStart,
    nextWeekStart: nextCandidate <= currentRange.weekStart ? nextCandidate : null,
    generatedAt: now.toISOString(),
    generatedLabel: formatGeneratedTimestamp(now),
    currentWeek: {
      weekStart: selectedRange.weekStart,
      weekEnd: selectedRange.weekEnd,
      effectiveEndDate: currentEffectiveEnd,
      displayRange: isFutureWeek
        ? formatWeekRangeLabel(selectedRange.weekStart, selectedRange.weekEnd)
        : formatWeekRangeLabel(selectedRange.weekStart, currentEffectiveEnd),
      totalSales: fromPaise(curTotals.salesPaise),
      cashCollection: fromPaise(curTotals.cashPaise),
      upiCollection: fromPaise(curTotals.upiPaise),
      khathaCollection: fromPaise(curTotals.khathaPaise),
      unspecifiedCollection: fromPaise(curTotals.unspecifiedPaise),
      totalBills: curTotals.bills,
    },
    previousWeek: {
      weekStart: prevWeekStart,
      weekEnd: prevWeekEnd,
      effectiveEndDate: prevEffectiveEnd,
      displayRange: formatWeekRangeLabel(prevWeekStart, prevEffectiveEnd),
      totalSales: fromPaise(prvTotals.salesPaise),
      cashCollection: fromPaise(prvTotals.cashPaise),
      upiCollection: fromPaise(prvTotals.upiPaise),
      khathaCollection: fromPaise(prvTotals.khathaPaise),
      unspecifiedCollection: fromPaise(prvTotals.unspecifiedPaise),
      totalBills: prvTotals.bills,
    },
    salesDelta: fromPaise(curTotals.salesPaise - prvTotals.salesPaise),
    salesDeltaPercent: calcDeltaPercent(curTotals.salesPaise, prvTotals.salesPaise),
    billsDelta: curTotals.bills - prvTotals.bills,
    paymentComparison: {
      cash: makeMetric(curTotals.cashPaise, prvTotals.cashPaise),
      upi: makeMetric(curTotals.upiPaise, prvTotals.upiPaise),
      unspecified: makeMetric(curTotals.unspecifiedPaise, prvTotals.unspecifiedPaise),
      khatha: makeMetric(curTotals.khathaPaise, prvTotals.khathaPaise),
    },
    dailyComparison,
  };
}

export async function getWeeklyComparison(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const rawDate = req.query.date ?? req.query.weekStart;
    const date = rawDate === undefined || rawDate === '' ? getTodayBusinessDate() : rawDate;

    if (!isValidBusinessDate(date)) {
      res.status(400).json({ code: 'INVALID_DATE', message: 'Provide a valid date in YYYY-MM-DD format.' });
      return;
    }

    const report = await buildWeeklyComparison(date);
    res.json(report);
  } catch (err) {
    next(err);
  }
}

export async function getWeeklyComparisonPdf(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const rawDate = req.query.date ?? req.query.weekStart;
    const date = rawDate === undefined || rawDate === '' ? getTodayBusinessDate() : rawDate;

    if (!isValidBusinessDate(date)) {
      res.status(400).json({ code: 'INVALID_DATE', message: 'Provide a valid date in YYYY-MM-DD format.' });
      return;
    }

    const report = await buildWeeklyComparison(date);
    const pdfBuffer = await generateWeeklyComparisonPdf(report);
    sendPdf(res, pdfBuffer, `VPK-Weekly-Comparison-${sanitizeFilenamePart(report.currentWeek.weekStart)}.pdf`);
  } catch (err) {
    next(err);
  }
}

