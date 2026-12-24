import { useCallback, useEffect, useState } from 'react';
import {
  BarChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import {
  Download,
  BarChart3,
  AlertCircle,
  RefreshCw,
  ReceiptText,
  Clock,
  TrendingUp,
  TrendingDown,
  CalendarDays,
  Award,
} from 'lucide-react';
import { DateSelector } from '../components/DateSelector';
import { MonthYearSelector } from '../components/MonthYearSelector';
import { WeeklyComparisonCard } from '../components/WeeklyComparisonCard';
import { EmptyState } from '../components/EmptyState';
import { api } from '../services/api';
import type {
  BillRecord,
  DailyReportResponse,
  MonthlyReportResponse,
  ToastMessage,
} from '../types/billing';
import { formatINR, formatINRExact } from '../utils/format';

interface ReportsPageProps {
  todayDate: string;
  dbConnected: boolean;
  refreshKey: number;
  onViewBill: (bill: BillRecord) => void;
  onNotify: (type: ToastMessage['type'], message: string) => void;
}

type ReportTab = 'daily' | 'monthly' | 'analytics';

const EMPTY_SUMMARY = {
  totalSales: 0,
  cashCollection: 0,
  upiCollection: 0,
  khathaCollection: 0,
  unspecifiedCollection: 0,
  totalBills: 0,
  totalItems: 0,
};

function formatMonthLong(monthStr: string): string {
  const [y, m] = monthStr.split('-').map(Number);
  if (!y || !m) return monthStr;
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    month: 'long',
    year: 'numeric',
  }).format(new Date(Date.UTC(y, m - 1, 15, 12, 0, 0)));
}

function formatShortPeriodDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(Date.UTC(y, m - 1, d, 12, 0, 0)));
}

interface SummaryGridProps {
  summary: {
    totalSales: number;
    cashCollection: number;
    upiCollection: number;
    khathaCollection: number;
    unspecifiedCollection: number;
    totalBills: number;
    totalItems: number;
  };
  loading: boolean;
  periodHint: string;
}

function ReportSummaryGrid({ summary, loading, periodHint }: SummaryGridProps) {
  const cards = [
    {
      label: 'Total sales',
      value: formatINR(summary.totalSales),
      detail: `${summary.totalBills} ${summary.totalBills === 1 ? 'bill' : 'bills'} recorded`,
      primary: true,
    },
    {
      label: 'Cash collection',
      value: formatINR(summary.cashCollection),
      detail: 'Direct cash payments',
    },
    {
      label: 'UPI collection',
      value: formatINR(summary.upiCollection),
      detail: 'Digital UPI payments',
    },
    {
      label: 'Unspecified',
      value: formatINR(summary.unspecifiedCollection),
      detail: 'Quick-entry / not recorded',
    },
    {
      label: 'Khatha collection',
      value: formatINR(summary.khathaCollection),
      detail: 'Customer credit recorded',
    },
    {
      label: 'Total bills',
      value: String(summary.totalBills),
      detail: periodHint,
    },
    {
      label: 'Total items',
      value: String(summary.totalItems),
      detail: 'Items sold in period',
    },
  ];

  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
      {cards.map((card) => (
        <div
          key={card.label}
          className={`rounded-2xl border p-4 sm:p-5 ${
            card.primary
              ? 'bg-[#166534] border-[#166534] text-[#FFFFFF] col-span-2 md:col-span-2'
              : 'bg-[#FFFFFF] border-[#E5EDE7] text-[#17251C]'
          }`}
        >
          <p
            className={`text-xs sm:text-sm font-medium ${
              card.primary ? 'text-[#DCFCE7]' : 'text-[#647067]'
            }`}
          >
            {card.label}
          </p>
          {loading ? (
            <div
              className={`h-8 w-28 rounded-md mt-2 animate-pulse ${
                card.primary ? 'bg-[#14532D]' : 'bg-[#EEF3EF]'
              }`}
            />
          ) : (
            <p
              className={`text-2xl sm:text-[26px] font-bold tracking-tight font-mono tabular-nums mt-1.5 leading-none ${
                card.primary ? 'text-[#FFFFFF]' : 'text-[#17251C]'
              }`}
            >
              {card.value}
            </p>
          )}
          <p
            className={`text-xs mt-2 ${
              card.primary ? 'text-[#BBF7D0]' : 'text-[#647067]'
            }`}
          >
            {card.detail}
          </p>
        </div>
      ))}
    </div>
  );
}

interface PaymentDistributionProps {
  title: string;
  rightMeta?: string;
  totalSales: number;
  cash: number;
  upi: number;
  khatha: number;
  unspecified: number;
}

function PaymentDistributionCard({
  title,
  rightMeta,
  totalSales,
  cash,
  upi,
  khatha,
  unspecified,
}: PaymentDistributionProps) {
  const denom = totalSales > 0 ? totalSales : 0;
  const cashPct = denom > 0 ? Math.round((cash / denom) * 100) : 0;
  const upiPct = denom > 0 ? Math.round((upi / denom) * 100) : 0;
  const khathaPct = denom > 0 ? Math.round((khatha / denom) * 100) : 0;
  const unspecPct =
    denom > 0 && unspecified > 0 ? Math.max(0, 100 - cashPct - upiPct - khathaPct) : 0;

  return (
    <section className="rounded-2xl border border-[#E5EDE7] bg-[#FFFFFF] p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
        <h2 className="text-base font-bold text-[#17251C]">{title}</h2>
        {rightMeta && (
          <span className="text-xs text-[#647067] font-mono tabular-nums">{rightMeta}</span>
        )}
      </div>

      <div className="h-3 rounded-full bg-[#EEF3EF] overflow-hidden flex">
        {cashPct > 0 && (
          <div
            style={{ width: `${cashPct}%` }}
            className="h-full bg-[#166534] transition-all"
            title={`Cash ${cashPct}%`}
          />
        )}
        {upiPct > 0 && (
          <div
            style={{ width: `${upiPct}%` }}
            className="h-full bg-[#22C55E] transition-all"
            title={`UPI ${upiPct}%`}
          />
        )}
        {khathaPct > 0 && (
          <div
            style={{ width: `${khathaPct}%` }}
            className="h-full bg-[#86EFAC] transition-all"
            title={`Khatha ${khathaPct}%`}
          />
        )}
        {unspecPct > 0 && (
          <div
            style={{ width: `${unspecPct}%` }}
            className="h-full bg-[#CBD5CE] transition-all"
            title={`Unspecified ${unspecPct}%`}
          />
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-4 text-sm">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[#647067] inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#166534] shrink-0" />
            Cash ({cashPct}%)
          </span>
          <span className="font-mono font-semibold tabular-nums text-[#17251C]">
            {formatINRExact(cash)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[#647067] inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#22C55E] shrink-0" />
            UPI ({upiPct}%)
          </span>
          <span className="font-mono font-semibold tabular-nums text-[#17251C]">
            {formatINRExact(upi)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[#647067] inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#CBD5CE] shrink-0" />
            Unspecified ({unspecPct}%)
          </span>
          <span className="font-mono font-semibold tabular-nums text-[#17251C]">
            {formatINRExact(unspecified)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[#647067] inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#86EFAC] shrink-0" />
            Khatha ({khathaPct}%)
          </span>
          <span className="font-mono font-semibold tabular-nums text-[#17251C]">
            {formatINRExact(khatha)}
          </span>
        </div>
      </div>
    </section>
  );
}

export function ReportsPage({
  todayDate,
  dbConnected,
  refreshKey,
  onViewBill,
  onNotify,
}: ReportsPageProps) {
  const currentMonth = todayDate.slice(0, 7);

  const [tab, setTab] = useState<ReportTab>('daily');
  const [reportDate, setReportDate] = useState(todayDate);
  const [reportMonth, setReportMonth] = useState(currentMonth);

  const [dailyReport, setDailyReport] = useState<DailyReportResponse | null>(null);
  const [dailyLoading, setDailyLoading] = useState(false);
  const [dailyError, setDailyError] = useState<string | null>(null);

  const [monthlyReport, setMonthlyReport] = useState<MonthlyReportResponse | null>(null);
  const [monthlyLoading, setMonthlyLoading] = useState(false);
  const [monthlyError, setMonthlyError] = useState<string | null>(null);

  const [exporting, setExporting] = useState(false);

  const fetchDaily = useCallback(async (date: string) => {
    if (!date) return;
    setDailyLoading(true);
    setDailyError(null);
    try {
      const res = await api.getDailyReport(date);
      setDailyReport(res);
    } catch (err) {
      setDailyError(err instanceof Error ? err.message : 'Unable to load daily report.');
    } finally {
      setDailyLoading(false);
    }
  }, []);

  const fetchMonthly = useCallback(async (month: string) => {
    if (!month) return;
    setMonthlyLoading(true);
    setMonthlyError(null);
    try {
      const res = await api.getMonthlyReport(month);
      setMonthlyReport(res);
    } catch (err) {
      setMonthlyError(err instanceof Error ? err.message : 'Unable to load monthly report.');
    } finally {
      setMonthlyLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!dbConnected) return;
    if (tab === 'daily') {
      fetchDaily(reportDate);
    } else {
      fetchMonthly(reportMonth);
    }
  }, [dbConnected, tab, reportDate, reportMonth, refreshKey, fetchDaily, fetchMonthly]);

  const handleExportPdf = async () => {
    if (exporting || !dbConnected) return;
    setExporting(true);
    try {
      if (tab === 'daily') {
        await api.downloadDailyReportPdf(reportDate);
        onNotify('success', `Daily PDF report downloaded (${reportDate}).`);
      } else {
        await api.downloadMonthlyReportPdf(reportMonth);
        onNotify('success', `Monthly PDF report downloaded (${reportMonth}).`);
      }
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to export PDF.');
    } finally {
      setExporting(false);
    }
  };

  const dailySummary = dailyReport?.summary || EMPTY_SUMMARY;
  const monthlySummary = monthlyReport?.summary || EMPTY_SUMMARY;

  const reportingPeriodLabel = monthlyReport
    ? monthlyReport.isCurrentMonth
      ? `${formatShortPeriodDate(monthlyReport.startDate)} – ${formatShortPeriodDate(monthlyReport.effectiveEndDate)} (through today · ${monthlyReport.daysInMonth} days in month)`
      : `${formatShortPeriodDate(monthlyReport.startDate)} – ${formatShortPeriodDate(monthlyReport.endDate)} (${monthlyReport.daysInMonth} calendar days)`
    : formatMonthLong(reportMonth);

  const monthErrorBanner = dbConnected && monthlyError && (
    <div
      role="alert"
      className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm text-[#991B1B]"
    >
      <div className="flex items-start gap-2.5">
        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
        <span>{monthlyError}</span>
      </div>
      <button
        type="button"
        onClick={() => fetchMonthly(reportMonth)}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#991B1B] underline self-start sm:self-center whitespace-nowrap"
      >
        <RefreshCw className="w-3.5 h-3.5" />
        Retry
      </button>
    </div>
  );

  const monthHeaderControl = (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div>
        <h2 className="text-lg sm:text-xl font-bold tracking-tight text-[#17251C]">
          {formatMonthLong(reportMonth)}
        </h2>
        <p className="text-xs sm:text-sm text-[#647067] mt-0.5">
          {reportingPeriodLabel}
          {monthlyReport ? ` · ${monthlyReport.timeZone}` : ''}
        </p>
      </div>

      <MonthYearSelector
        selectedMonth={reportMonth}
        currentMonth={currentMonth}
        onChangeMonth={setReportMonth}
      />
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Header & Export Action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#17251C]">
            Reports & Analytics
          </h1>
          <p className="text-sm text-[#647067] mt-0.5">
            Daily hot-selling hours, monthly insights, comparisons, and PDF exports.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportPdf}
          disabled={exporting || !dbConnected}
          className="min-h-[46px] px-5 py-2.5 rounded-xl bg-[#166534] text-[#FFFFFF] text-sm font-semibold hover:bg-[#14532D] active:scale-[0.99] disabled:bg-[#D1DBD4] disabled:text-[#647067] transition-all inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
        >
          <Download className={`w-4 h-4 ${exporting ? 'animate-bounce' : ''}`} />
          {exporting
            ? 'Generating PDF...'
            : tab === 'daily'
              ? 'Export Daily PDF'
              : 'Export Monthly PDF'}
        </button>
      </div>

      {/* Report Mode Segmented Tabs */}
      <div
        role="tablist"
        aria-label="Report view"
        className="inline-flex items-center gap-1 p-1 rounded-xl border border-[#E5EDE7] bg-[#FFFFFF] overflow-x-auto max-w-full"
      >
        {(
          [
            { id: 'daily', label: 'Daily Report' },
            { id: 'monthly', label: 'Monthly Report' },
            { id: 'analytics', label: 'Analytics' },
          ] as { id: ReportTab; label: string }[]
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => setTab(item.id)}
            className={`min-h-[40px] px-4 sm:px-5 py-2 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
              tab === item.id
                ? 'bg-[#166534] text-[#FFFFFF]'
                : 'text-[#647067] hover:text-[#17251C] hover:bg-[#F6FAF7]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* ===================== DAILY REPORT ===================== */}
      {tab === 'daily' && (
        <div className="space-y-6">
          <DateSelector
            selectedDate={reportDate}
            todayDate={todayDate}
            onChangeDate={setReportDate}
          />

          {dbConnected && dailyError && (
            <div
              role="alert"
              className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm text-[#991B1B]"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{dailyError}</span>
              </div>
              <button
                type="button"
                onClick={() => fetchDaily(reportDate)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#991B1B] underline self-start sm:self-center whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Retry
              </button>
            </div>
          )}

          <ReportSummaryGrid
            summary={dailySummary}
            loading={dailyLoading && !dailyReport}
            periodHint={reportDate}
          />

          {dailySummary.totalSales > 0 && (
            <PaymentDistributionCard
              title="Daily payment breakdown"
              rightMeta={`Avg bill: ${formatINR(dailyReport?.summary.averageBillValue || 0)}`}
              totalSales={dailySummary.totalSales}
              cash={dailySummary.cashCollection}
              upi={dailySummary.upiCollection}
              khatha={dailySummary.khathaCollection}
              unspecified={dailySummary.unspecifiedCollection}
            />
          )}

          {/* Hot-Selling Time Section (All 12 Fixed IST Slots) */}
          <section className="rounded-2xl border border-[#E5EDE7] bg-[#FFFFFF] p-5 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[#17251C] inline-flex items-center gap-2">
                  <Clock className="w-4 h-4 text-[#166534]" />
                  Hot-Selling Time
                </h2>
                <p className="text-xs text-[#647067] mt-0.5">
                  All 12 two-hour slots grouped by server bill timestamps ({dailyReport?.timeZone || 'Asia/Kolkata'}).
                </p>
              </div>

              {dailyReport?.hotSellingTime ? (
                <div className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] px-4 py-2.5 text-left sm:text-right">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#166534]">
                    Highest-selling slot
                  </p>
                  <p className="text-sm font-bold text-[#17251C] mt-0.5">
                    {dailyReport.hotSellingTime.label}
                  </p>
                  <p className="text-xs font-mono tabular-nums text-[#166534] mt-0.5">
                    {formatINR(dailyReport.hotSellingTime.totalSales)} ·{' '}
                    {dailyReport.hotSellingTime.billCount}{' '}
                    {dailyReport.hotSellingTime.billCount === 1 ? 'bill' : 'bills'}
                  </p>
                </div>
              ) : (
                <div className="rounded-xl border border-[#E5EDE7] bg-[#F6FAF7] px-4 py-2.5 text-xs text-[#647067]">
                  No sales recorded for this date
                </div>
              )}
            </div>

            {dailyReport && (
              <>
                <div className="w-full h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={dailyReport.timeSlots}
                      margin={{ top: 8, right: 8, left: 0, bottom: 8 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5EDE7" vertical={false} />
                      <XAxis
                        dataKey="shortLabel"
                        tick={{ fill: '#647067', fontSize: 10.5 }}
                        axisLine={{ stroke: '#E5EDE7' }}
                        tickLine={false}
                        interval={0}
                      />
                      <YAxis
                        tick={{ fill: '#647067', fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                        width={54}
                        tickFormatter={(val: number) =>
                          val >= 1000 ? `₹${(val / 1000).toFixed(val >= 10000 ? 0 : 1)}k` : `₹${val}`
                        }
                      />
                      <Tooltip
                        cursor={{ fill: '#F0FDF4' }}
                        contentStyle={{
                          borderRadius: '10px',
                          border: '1px solid #E5EDE7',
                          backgroundColor: '#FFFFFF',
                          fontSize: '12px',
                        }}
                        formatter={(value, _name, item) => {
                          const bills = (item?.payload as { billCount?: number } | undefined)?.billCount ?? 0;
                          return [
                            `${formatINRExact(Number(value) || 0)} (${bills} ${bills === 1 ? 'bill' : 'bills'})`,
                            'Sales',
                          ];
                        }}
                        labelFormatter={(_label, payload) => {
                          const first = payload?.[0]?.payload as { label?: string } | undefined;
                          return first?.label || '';
                        }}
                      />
                      <Bar dataKey="totalSales" radius={[6, 6, 0, 0]} maxBarSize={40}>
                        {dailyReport.timeSlots.map((slot) => (
                          <Cell
                            key={slot.index}
                            fill={
                              slot.isPeak
                                ? '#166534'
                                : slot.totalSales > 0
                                  ? '#22C55E'
                                  : '#E5EDE7'
                            }
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                {/* All 12 slots breakdown grid */}
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
                  {dailyReport.timeSlots.map((slot) => (
                    <div
                      key={slot.index}
                      className={`rounded-xl border px-3 py-2.5 ${
                        slot.isPeak
                          ? 'border-[#86EFAC] bg-[#F0FDF4]'
                          : 'border-[#E5EDE7] bg-[#FFFFFF]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span
                          className={`text-xs font-semibold truncate ${
                            slot.isPeak ? 'text-[#166534]' : 'text-[#17251C]'
                          }`}
                        >
                          {slot.label}
                        </span>
                        {slot.isPeak && (
                          <span className="text-[10px] font-bold text-[#166534] uppercase shrink-0">
                            Peak
                          </span>
                        )}
                      </div>
                      <p className="text-sm font-mono font-bold tabular-nums text-[#17251C] mt-1">
                        {formatINR(slot.totalSales)}
                      </p>
                      <p className="text-[11px] font-mono tabular-nums text-[#647067]">
                        {slot.billCount} {slot.billCount === 1 ? 'bill' : 'bills'} · {slot.sharePercent}%
                      </p>
                    </div>
                  ))}
                </div>
              </>
            )}
          </section>

          {/* Full Daily Bills Table */}
          <section className="rounded-2xl border border-[#E5EDE7] bg-[#FFFFFF] overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E5EDE7] flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[#17251C]">All bills for selected date</h2>
                <p className="text-xs text-[#647067] mt-0.5 font-mono tabular-nums">
                  {dailyReport
                    ? `${dailyReport.bills.length} ${dailyReport.bills.length === 1 ? 'bill' : 'bills'}`
                    : 'Loading...'}
                </p>
              </div>
            </div>

            {dailyLoading && !dailyReport ? (
              <div className="p-5 space-y-3">
                {[1, 2, 3].map((n) => (
                  <div key={n} className="h-11 rounded-lg bg-[#F0F5F1] animate-pulse" />
                ))}
              </div>
            ) : !dailyReport || dailyReport.bills.length === 0 ? (
              <EmptyState
                icon={<ReceiptText className="w-6 h-6" />}
                title="No bills recorded for this date"
                description="Choose another date from the selector above to inspect historical sales reports."
              />
            ) : (
              <>
                {/* Mobile stacked cards */}
                <div className="md:hidden divide-y divide-[#F0F5F1]">
                  {dailyReport.bills.map((bill) => (
                    <button
                      key={bill.id}
                      type="button"
                      onClick={() => onViewBill(bill)}
                      className="w-full px-4 py-3.5 text-left hover:bg-[#F6FAF7] transition-colors"
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-mono font-bold tabular-nums text-sm text-[#17251C]">
                          Bill #{bill.billNumber}
                        </span>
                        <span className="font-mono font-bold tabular-nums text-sm text-[#166534]">
                          {formatINR(bill.totalAmount)}
                        </span>
                      </div>
                      <p className="text-xs text-[#647067] font-mono tabular-nums mt-1">
                        {bill.displayTime} · {bill.itemCount} {bill.itemCount === 1 ? 'item' : 'items'}
                        {bill.khathaCustomerName ? ` · ${bill.khathaCustomerName}` : ''}
                      </p>
                      <p className="text-xs text-[#647067] font-mono tabular-nums mt-1">
                        {!bill.payments.cash.enabled &&
                        !bill.payments.upi.enabled &&
                        !bill.payments.khatha.enabled
                          ? 'Unspecified / Not Recorded'
                          : `Cash ${formatINR(bill.payments.cash.enabled ? bill.payments.cash.amount : 0)} · UPI ${formatINR(bill.payments.upi.enabled ? bill.payments.upi.amount : 0)} · Khatha ${formatINR(bill.payments.khatha.enabled ? bill.payments.khatha.amount : 0)}`}
                      </p>
                    </button>
                  ))}
                </div>

                {/* Desktop table */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-[#E5EDE7] text-left text-xs font-semibold text-[#647067]">
                        <th className="py-3 pl-5 pr-3">Bill #</th>
                        <th className="py-3 px-3">Time</th>
                        <th className="py-3 px-3 text-right">Items</th>
                        <th className="py-3 px-3 text-right">Cash</th>
                        <th className="py-3 px-3 text-right">UPI</th>
                        <th className="py-3 px-3 text-right">Unspecified</th>
                        <th className="py-3 px-3 text-right">Khatha</th>
                        <th className="py-3 px-3">Customer</th>
                        <th className="py-3 pl-3 pr-5 text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F0F5F1]">
                      {dailyReport.bills.map((bill) => {
                        const cashAmt = bill.payments.cash.enabled ? bill.payments.cash.amount : 0;
                        const upiAmt = bill.payments.upi.enabled ? bill.payments.upi.amount : 0;
                        const khathaAmt = bill.payments.khatha.enabled ? bill.payments.khatha.amount : 0;
                        const isUnspecified = cashAmt <= 0 && upiAmt <= 0 && khathaAmt <= 0;
                        return (
                          <tr
                            key={bill.id}
                            onClick={() => onViewBill(bill)}
                            className="hover:bg-[#F6FAF7] cursor-pointer transition-colors"
                          >
                            <td className="py-3 pl-5 pr-3 font-mono font-semibold tabular-nums text-[#17251C]">
                              #{bill.billNumber}
                            </td>
                            <td className="py-3 px-3 font-mono tabular-nums text-[#647067]">
                              {bill.displayTime}
                            </td>
                            <td className="py-3 px-3 text-right font-mono tabular-nums text-[#17251C]">
                              {bill.itemCount}
                            </td>
                            <td className="py-3 px-3 text-right font-mono tabular-nums text-[#17251C]">
                              {cashAmt > 0 ? formatINR(cashAmt) : '—'}
                            </td>
                            <td className="py-3 px-3 text-right font-mono tabular-nums text-[#17251C]">
                              {upiAmt > 0 ? formatINR(upiAmt) : '—'}
                            </td>
                            <td className="py-3 px-3 text-right font-mono tabular-nums text-[#17251C]">
                              {isUnspecified ? formatINR(bill.totalAmount) : '—'}
                            </td>
                            <td className="py-3 px-3 text-right font-mono tabular-nums text-[#17251C]">
                              {khathaAmt > 0 ? formatINR(khathaAmt) : '—'}
                            </td>
                            <td className="py-3 px-3 text-[#17251C]">
                              {bill.khathaCustomerName || <span className="text-[#94A39B]">—</span>}
                            </td>
                            <td className="py-3 pl-3 pr-5 text-right font-mono font-bold tabular-nums text-[#166534]">
                              {formatINR(bill.totalAmount)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr className="border-t border-[#E5EDE7] bg-[#F0FDF4] text-sm font-bold text-[#166534]">
                        <td className="py-3.5 pl-5 pr-3" colSpan={2}>
                          Daily Totals ({dailySummary.totalBills} bills)
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono tabular-nums">
                          {dailySummary.totalItems}
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono tabular-nums">
                          {formatINR(dailySummary.cashCollection)}
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono tabular-nums">
                          {formatINR(dailySummary.upiCollection)}
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono tabular-nums">
                          {formatINR(dailySummary.unspecifiedCollection)}
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono tabular-nums">
                          {formatINR(dailySummary.khathaCollection)}
                        </td>
                        <td className="py-3.5 px-3" />
                        <td className="py-3.5 pl-3 pr-5 text-right font-mono tabular-nums">
                          {formatINR(dailySummary.totalSales)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </>
            )}
          </section>
        </div>
      )}

      {/* ===================== MONTHLY REPORT ===================== */}
      {tab === 'monthly' && (
        <div className="space-y-6">
          {monthHeaderControl}
          {monthErrorBanner}

          <ReportSummaryGrid
            summary={monthlySummary}
            loading={monthlyLoading && !monthlyReport}
            periodHint={
              monthlyReport
                ? `${monthlyReport.summary.activeDays} active ${monthlyReport.summary.activeDays === 1 ? 'day' : 'days'}`
                : 'Selected month'
            }
          />

          {/* Hot-Selling Days Highlight Cards */}
          {monthlyReport && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-4">
              <div className="rounded-2xl border border-[#BBF7D0] bg-[#F0FDF4] p-4 sm:p-5">
                <p className="text-xs font-semibold uppercase tracking-wide text-[#166534] inline-flex items-center gap-1.5">
                  <Award className="w-3.5 h-3.5" />
                  Highest-selling date
                </p>
                {monthlyReport.hotSellingDate ? (
                  <>
                    <p className="text-lg font-bold text-[#17251C] mt-1.5">
                      {monthlyReport.hotSellingDate.displayDate}
                    </p>
                    <p className="text-xs text-[#647067] mt-0.5">
                      {monthlyReport.hotSellingDate.weekdayName}
                    </p>
                    <p className="text-sm font-mono font-bold tabular-nums text-[#166534] mt-2">
                      {formatINR(monthlyReport.hotSellingDate.totalSales)} ·{' '}
                      {monthlyReport.hotSellingDate.totalBills}{' '}
                      {monthlyReport.hotSellingDate.totalBills === 1 ? 'bill' : 'bills'}
                    </p>
                  </>
                ) : (
                  <p className="text-sm text-[#647067] mt-2">No sales in this month</p>
                )}
              </div>

              <div className="rounded-2xl border border-[#BBF7D0] bg-[#F0FDF4] p-4 sm:p-5">
                <p className="text-xs font-semibold uppercase tracking-wide text-[#166534] inline-flex items-center gap-1.5">
                  <CalendarDays className="w-3.5 h-3.5" />
                  Highest-performing weekday
                </p>
                {monthlyReport.hotSellingWeekday ? (
                  <>
                    <p className="text-lg font-bold text-[#17251C] mt-1.5">
                      {monthlyReport.hotSellingWeekday.weekdayName}
                    </p>
                    <p className="text-xs text-[#647067] mt-0.5">
                      Combined across {monthlyReport.hotSellingWeekday.occurrenceCount}{' '}
                      {monthlyReport.hotSellingWeekday.occurrenceCount === 1
                        ? 'occurrence'
                        : 'occurrences'}
                    </p>
                    <p className="text-sm font-mono font-bold tabular-nums text-[#166534] mt-2">
                      {formatINR(monthlyReport.hotSellingWeekday.totalSales)} ·{' '}
                      {monthlyReport.hotSellingWeekday.totalBills}{' '}
                      {monthlyReport.hotSellingWeekday.totalBills === 1 ? 'bill' : 'bills'}
                    </p>
                  </>
                ) : (
                  <p className="text-sm text-[#647067] mt-2">No sales in this month</p>
                )}
              </div>

              <div className="rounded-2xl border border-[#E5EDE7] bg-[#FFFFFF] p-4 sm:p-5">
                <p className="text-xs font-semibold uppercase tracking-wide text-[#647067]">
                  Average daily sales
                </p>
                <p className="text-2xl font-bold font-mono tabular-nums text-[#17251C] mt-1.5">
                  {formatINR(monthlyReport.summary.averageDailySales)}
                </p>
                <p className="text-xs text-[#647067] mt-2">
                  {monthlyReport.isFutureMonth
                    ? 'Upcoming month — no elapsed days yet'
                    : `Based on ${monthlyReport.summary.elapsedDays} elapsed ${
                        monthlyReport.summary.elapsedDays === 1 ? 'day' : 'days'
                      } · ${monthlyReport.summary.activeDays} active`}
                </p>
              </div>
            </div>
          )}

          {/* Hot-Selling Days: All Calendar Dates Bar Chart */}
          {monthlyReport && (
            <section className="rounded-2xl border border-[#E5EDE7] bg-[#FFFFFF] p-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
                <h2 className="text-base font-bold text-[#17251C]">
                  Hot-Selling Days — All {monthlyReport.daysInMonth} Calendar Dates
                </h2>
                <span className="text-xs text-[#647067]">{monthlyReport.displayMonth}</span>
              </div>

              <div className="w-full h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={monthlyReport.dailyBreakdown}
                    margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5EDE7" vertical={false} />
                    <XAxis
                      dataKey="dayNumber"
                      tick={{ fill: '#647067', fontSize: 10 }}
                      axisLine={{ stroke: '#E5EDE7' }}
                      tickLine={false}
                      interval={0}
                    />
                    <YAxis
                      tick={{ fill: '#647067', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      width={56}
                      tickFormatter={(val: number) =>
                        val >= 1000 ? `₹${(val / 1000).toFixed(val >= 10000 ? 0 : 1)}k` : `₹${val}`
                      }
                    />
                    <Tooltip
                      cursor={{ fill: '#F0FDF4' }}
                      contentStyle={{
                        borderRadius: '10px',
                        border: '1px solid #E5EDE7',
                        backgroundColor: '#FFFFFF',
                        fontSize: '12px',
                      }}
                      formatter={(value, _name, item) => {
                        const bills =
                          (item?.payload as { totalBills?: number } | undefined)?.totalBills ?? 0;
                        return [
                          `${formatINRExact(Number(value) || 0)} (${bills} ${bills === 1 ? 'bill' : 'bills'})`,
                          'Total Sales',
                        ];
                      }}
                      labelFormatter={(_label, payload) => {
                        const row = payload?.[0]?.payload as
                          | { displayDate?: string; weekdayName?: string }
                          | undefined;
                        return row ? `${row.displayDate} (${row.weekdayName})` : '';
                      }}
                    />
                    <Bar dataKey="totalSales" radius={[4, 4, 0, 0]} maxBarSize={26}>
                      {monthlyReport.dailyBreakdown.map((day) => (
                        <Cell
                          key={day.businessDate}
                          fill={
                            day.isHighestDate
                              ? '#166534'
                              : day.totalSales > 0
                                ? '#22C55E'
                                : day.isFutureDate
                                  ? '#F0F5F1'
                                  : '#DCE5DF'
                          }
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          )}

          {/* Complete Calendar Date Breakdown Table */}
          <section className="rounded-2xl border border-[#E5EDE7] bg-[#FFFFFF] overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E5EDE7] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-[#17251C]">
                  Complete calendar breakdown
                </h2>
                <p className="text-xs text-[#647067] mt-0.5">
                  Every date from {monthlyReport?.startDate || '1st'} to{' '}
                  {monthlyReport?.endDate || 'month end'} (tap any date to open Daily Report).
                </p>
              </div>
              {monthlyReport && monthlyReport.summary.totalBills === 0 && (
                <span className="text-xs font-medium text-[#647067] bg-[#F6FAF7] border border-[#E5EDE7] rounded-lg px-2.5 py-1 self-start sm:self-center">
                  No transactions in this month
                </span>
              )}
            </div>

            {monthlyLoading && !monthlyReport ? (
              <div className="p-5 space-y-3">
                {[1, 2, 3].map((n) => (
                  <div key={n} className="h-11 rounded-lg bg-[#F0F5F1] animate-pulse" />
                ))}
              </div>
            ) : !monthlyReport ? (
              <EmptyState
                icon={<BarChart3 className="w-6 h-6" />}
                title="No sales recorded for this month"
                description="Choose another month and year to review saved monthly reports."
              />
            ) : (
              <>
                {/* Mobile stacked rows */}
                <div className="md:hidden divide-y divide-[#F0F5F1]">
                  {monthlyReport.dailyBreakdown.map((day) => (
                    <button
                      key={day.businessDate}
                      type="button"
                      onClick={() => {
                        setReportDate(day.businessDate);
                        setTab('daily');
                      }}
                      className={`w-full px-4 py-3 text-left transition-colors ${
                        day.isHighestDate
                          ? 'bg-[#F0FDF4]'
                          : day.isFutureDate
                            ? 'bg-[#FAFBF9]'
                            : 'hover:bg-[#F6FAF7]'
                      }`}
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <span
                          className={`font-semibold text-sm ${
                            day.isHighestDate
                              ? 'text-[#166534]'
                              : day.isFutureDate
                                ? 'text-[#94A39B]'
                                : 'text-[#17251C]'
                          }`}
                        >
                          {day.shortLabel} · {day.weekdayShort}
                          {day.isHighestDate ? ' (Highest)' : ''}
                          {day.isFutureDate ? ' (Upcoming)' : ''}
                        </span>
                        <span
                          className={`font-mono font-bold tabular-nums text-sm ${
                            day.totalSales > 0 ? 'text-[#166534]' : 'text-[#94A39B]'
                          }`}
                        >
                          {formatINR(day.totalSales)}
                        </span>
                      </div>
                      <p className="text-xs text-[#647067] font-mono tabular-nums mt-0.5">
                        {day.totalBills} {day.totalBills === 1 ? 'bill' : 'bills'} · Cash{' '}
                        {formatINR(day.cashCollection)} · UPI {formatINR(day.upiCollection)} · Unspec.{' '}
                        {formatINR(day.unspecifiedCollection)}
                      </p>
                    </button>
                  ))}
                </div>

                {/* Desktop table */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-[#E5EDE7] text-left text-xs font-semibold text-[#647067]">
                        <th className="py-3 pl-5 pr-3">Date</th>
                        <th className="py-3 px-3">Weekday</th>
                        <th className="py-3 px-3 text-right">Bills</th>
                        <th className="py-3 px-3 text-right">Cash</th>
                        <th className="py-3 px-3 text-right">UPI</th>
                        <th className="py-3 px-3 text-right">Unspecified</th>
                        <th className="py-3 px-3 text-right">Khatha</th>
                        <th className="py-3 pl-3 pr-5 text-right">Total sales</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F0F5F1]">
                      {monthlyReport.dailyBreakdown.map((day) => (
                        <tr
                          key={day.businessDate}
                          onClick={() => {
                            setReportDate(day.businessDate);
                            setTab('daily');
                          }}
                          className={`cursor-pointer transition-colors ${
                            day.isHighestDate
                              ? 'bg-[#F0FDF4] hover:bg-[#E4F8EB]'
                              : day.isFutureDate
                                ? 'text-[#94A39B] hover:bg-[#F6FAF7]'
                                : 'hover:bg-[#F6FAF7]'
                          }`}
                        >
                          <td
                            className={`py-2.5 pl-5 pr-3 font-medium ${
                              day.isHighestDate ? 'text-[#166534] font-bold' : ''
                            }`}
                          >
                            {day.displayDate}
                            {day.isHighestDate && (
                              <span className="ml-2 text-[11px] font-bold uppercase text-[#166534]">
                                Highest
                              </span>
                            )}
                            {day.isFutureDate && (
                              <span className="ml-2 text-[11px] text-[#94A39B]">Upcoming</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-[#647067]">{day.weekdayName}</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            {day.totalBills}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            {formatINR(day.cashCollection)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            {formatINR(day.upiCollection)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            {formatINR(day.unspecifiedCollection)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            {formatINR(day.khathaCollection)}
                          </td>
                          <td
                            className={`py-2.5 pl-3 pr-5 text-right font-mono font-bold tabular-nums ${
                              day.totalSales > 0 ? 'text-[#166534]' : 'text-[#94A39B]'
                            }`}
                          >
                            {formatINR(day.totalSales)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="border-t border-[#E5EDE7] bg-[#F0FDF4] text-sm font-bold text-[#166534]">
                        <td className="py-3.5 pl-5 pr-3" colSpan={2}>
                          Monthly Totals ({monthlyReport.daysInMonth} dates)
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono tabular-nums">
                          {monthlyReport.summary.totalBills}
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono tabular-nums">
                          {formatINR(monthlyReport.summary.cashCollection)}
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono tabular-nums">
                          {formatINR(monthlyReport.summary.upiCollection)}
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono tabular-nums">
                          {formatINR(monthlyReport.summary.unspecifiedCollection)}
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono tabular-nums">
                          {formatINR(monthlyReport.summary.khathaCollection)}
                        </td>
                        <td className="py-3.5 pl-3 pr-5 text-right font-mono tabular-nums">
                          {formatINR(monthlyReport.summary.totalSales)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </>
            )}
          </section>
        </div>
      )}

      {/* ===================== ANALYTICS TAB ===================== */}
      {tab === 'analytics' && (
        <div className="space-y-6">
          <WeeklyComparisonCard
            todayDate={todayDate}
            dbConnected={dbConnected}
            refreshKey={refreshKey}
            onNotify={onNotify}
          />

          {monthHeaderControl}
          {monthErrorBanner}

          <ReportSummaryGrid
            summary={monthlySummary}
            loading={monthlyLoading && !monthlyReport}
            periodHint={
              monthlyReport
                ? `${monthlyReport.daysInMonth} calendar days`
                : 'Selected month'
            }
          />

          {monthlyLoading && !monthlyReport ? (
            <div className="rounded-2xl border border-[#E5EDE7] bg-[#FFFFFF] p-8 space-y-3">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-12 rounded-lg bg-[#F0F5F1] animate-pulse" />
              ))}
            </div>
          ) : !monthlyReport || monthlyReport.summary.totalBills === 0 ? (
            <>
              {monthlyReport && (
                <section className="rounded-2xl border border-[#E5EDE7] bg-[#FFFFFF] p-5">
                  <h2 className="text-base font-bold text-[#17251C]">
                    Comparison vs {monthlyReport.comparison.previousDisplayMonth}
                  </h2>
                  <p className="text-sm text-[#647067] mt-1">
                    {monthlyReport.comparison.previousTotalBills > 0
                      ? `${monthlyReport.comparison.previousDisplayMonth} had ${formatINR(
                          monthlyReport.comparison.previousTotalSales
                        )} across ${monthlyReport.comparison.previousTotalBills} bills.`
                      : `No transactions recorded in ${monthlyReport.comparison.previousDisplayMonth} either.`}
                  </p>
                </section>
              )}
              <EmptyState
                icon={<BarChart3 className="w-6 h-6" />}
                title={`No transactions in ${formatMonthLong(reportMonth)}`}
                description="Select a different month or year above to inspect real sales totals, payment breakdowns, and weekday trends."
              />
            </>
          ) : (
            <>
              <PaymentDistributionCard
                title={`Payment breakdown — ${monthlyReport.displayMonth}`}
                rightMeta={`Avg daily sales: ${formatINR(monthlyReport.summary.averageDailySales)}`}
                totalSales={monthlySummary.totalSales}
                cash={monthlySummary.cashCollection}
                upi={monthlySummary.upiCollection}
                khatha={monthlySummary.khathaCollection}
                unspecified={monthlySummary.unspecifiedCollection}
              />

              {/* Month-over-Month Comparison Card */}
              <section className="rounded-2xl border border-[#E5EDE7] bg-[#FFFFFF] p-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-[#647067]">
                      Monthly comparison
                    </p>
                    <h2 className="text-base font-bold text-[#17251C] mt-0.5">
                      {monthlyReport.displayMonth} vs {monthlyReport.comparison.previousDisplayMonth}
                    </h2>
                    <p className="text-xs text-[#647067] mt-1">
                      Previous month actuals:{' '}
                      <span className="font-mono tabular-nums font-medium text-[#17251C]">
                        {formatINR(monthlyReport.comparison.previousTotalSales)}
                      </span>{' '}
                      across{' '}
                      <span className="font-mono tabular-nums font-medium text-[#17251C]">
                        {monthlyReport.comparison.previousTotalBills}
                      </span>{' '}
                      bills
                    </p>
                  </div>

                  {monthlyReport.comparison.previousTotalSales > 0 ? (
                    <div
                      className={`rounded-xl border px-4 py-3 flex items-center gap-3 self-start sm:self-center ${
                        monthlyReport.comparison.salesDelta >= 0
                          ? 'border-[#BBF7D0] bg-[#F0FDF4] text-[#166534]'
                          : 'border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]'
                      }`}
                    >
                      {monthlyReport.comparison.salesDelta >= 0 ? (
                        <TrendingUp className="w-5 h-5 shrink-0" />
                      ) : (
                        <TrendingDown className="w-5 h-5 shrink-0" />
                      )}
                      <div>
                        <p className="text-base font-bold font-mono tabular-nums leading-tight">
                          {monthlyReport.comparison.salesDelta >= 0 ? '+' : ''}
                          {formatINR(monthlyReport.comparison.salesDelta)}
                          {monthlyReport.comparison.salesDeltaPercent !== null
                            ? ` (${monthlyReport.comparison.salesDeltaPercent >= 0 ? '+' : ''}${
                                monthlyReport.comparison.salesDeltaPercent
                              }%)`
                            : ''}
                        </p>
                        <p className="text-xs opacity-85 font-mono tabular-nums">
                          {monthlyReport.comparison.billsDelta >= 0 ? '+' : ''}
                          {monthlyReport.comparison.billsDelta} bills vs previous month
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-[#E5EDE7] bg-[#F6FAF7] px-4 py-2.5 text-xs text-[#647067] self-start sm:self-center">
                      No previous-month sales to calculate % change
                    </div>
                  )}
                </div>
              </section>

              {/* Weekday Performance Chart (Monday–Sunday) */}
              <section className="rounded-2xl border border-[#E5EDE7] bg-[#FFFFFF] p-5 space-y-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-[#17251C]">
                      Weekday performance (Monday – Sunday)
                    </h2>
                    <p className="text-xs text-[#647067] mt-0.5">
                      Combined sales for each weekday across all occurrences in{' '}
                      {monthlyReport.displayMonth}.
                    </p>
                  </div>
                  {monthlyReport.hotSellingWeekday && (
                    <span className="text-xs font-semibold text-[#166534] bg-[#F0FDF4] border border-[#BBF7D0] rounded-lg px-2.5 py-1">
                      Top weekday: {monthlyReport.hotSellingWeekday.weekdayName} (
                      {formatINR(monthlyReport.hotSellingWeekday.totalSales)})
                    </span>
                  )}
                </div>

                <div className="w-full h-60">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={monthlyReport.weekdayBreakdown}
                      margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5EDE7" vertical={false} />
                      <XAxis
                        dataKey="weekdayShort"
                        tick={{ fill: '#647067', fontSize: 11.5 }}
                        axisLine={{ stroke: '#E5EDE7' }}
                        tickLine={false}
                      />
                      <YAxis
                        tick={{ fill: '#647067', fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                        width={56}
                        tickFormatter={(val: number) =>
                          val >= 1000 ? `₹${(val / 1000).toFixed(val >= 10000 ? 0 : 1)}k` : `₹${val}`
                        }
                      />
                      <Tooltip
                        cursor={{ fill: '#F0FDF4' }}
                        contentStyle={{
                          borderRadius: '10px',
                          border: '1px solid #E5EDE7',
                          backgroundColor: '#FFFFFF',
                          fontSize: '12px',
                        }}
                        formatter={(value, _name, item) => {
                          const bills =
                            (item?.payload as { totalBills?: number } | undefined)?.totalBills ?? 0;
                          return [
                            `${formatINRExact(Number(value) || 0)} (${bills} ${bills === 1 ? 'bill' : 'bills'})`,
                            'Combined Sales',
                          ];
                        }}
                        labelFormatter={(_label, payload) => {
                          const row = payload?.[0]?.payload as { weekdayName?: string } | undefined;
                          return row?.weekdayName || '';
                        }}
                      />
                      <Bar dataKey="totalSales" radius={[6, 6, 0, 0]} maxBarSize={48}>
                        {monthlyReport.weekdayBreakdown.map((w) => (
                          <Cell
                            key={w.weekdayIndex}
                            fill={
                              w.isTopWeekday
                                ? '#166534'
                                : w.totalSales > 0
                                  ? '#22C55E'
                                  : '#E5EDE7'
                            }
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                {/* Compact weekday summary grid */}
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
                  {monthlyReport.weekdayBreakdown.map((w) => (
                    <div
                      key={w.weekdayIndex}
                      className={`rounded-xl border px-3 py-2.5 ${
                        w.isTopWeekday
                          ? 'border-[#86EFAC] bg-[#F0FDF4]'
                          : 'border-[#E5EDE7] bg-[#FFFFFF]'
                      }`}
                    >
                      <p
                        className={`text-xs font-semibold ${
                          w.isTopWeekday ? 'text-[#166534]' : 'text-[#17251C]'
                        }`}
                      >
                        {w.weekdayShort}
                        {w.isTopWeekday ? ' · Top' : ''}
                      </p>
                      <p className="text-sm font-mono font-bold tabular-nums text-[#17251C] mt-1">
                        {formatINR(w.totalSales)}
                      </p>
                      <p className="text-[11px] font-mono tabular-nums text-[#647067]">
                        {w.totalBills} {w.totalBills === 1 ? 'bill' : 'bills'}
                      </p>
                    </div>
                  ))}
                </div>
              </section>

              {/* Daily Trend inside Analytics (stays synced with selected month) */}
              <section className="rounded-2xl border border-[#E5EDE7] bg-[#FFFFFF] p-5">
                <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
                  <h2 className="text-base font-bold text-[#17251C]">
                    Daily sales trend ({monthlyReport.displayMonth})
                  </h2>
                  {monthlyReport.hotSellingDate && (
                    <span className="text-xs text-[#166534] font-medium">
                      Peak date: {monthlyReport.hotSellingDate.displayDate} (
                      {formatINR(monthlyReport.hotSellingDate.totalSales)})
                    </span>
                  )}
                </div>

                <div className="w-full h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={monthlyReport.dailyBreakdown}
                      margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5EDE7" vertical={false} />
                      <XAxis
                        dataKey="dayNumber"
                        tick={{ fill: '#647067', fontSize: 10 }}
                        axisLine={{ stroke: '#E5EDE7' }}
                        tickLine={false}
                        interval={0}
                      />
                      <YAxis
                        tick={{ fill: '#647067', fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                        width={56}
                        tickFormatter={(val: number) =>
                          val >= 1000 ? `₹${(val / 1000).toFixed(val >= 10000 ? 0 : 1)}k` : `₹${val}`
                        }
                      />
                      <Tooltip
                        cursor={{ fill: '#F0FDF4' }}
                        contentStyle={{
                          borderRadius: '10px',
                          border: '1px solid #E5EDE7',
                          backgroundColor: '#FFFFFF',
                          fontSize: '12px',
                        }}
                        formatter={(value, _name, item) => {
                          const bills =
                            (item?.payload as { totalBills?: number } | undefined)?.totalBills ?? 0;
                          return [
                            `${formatINRExact(Number(value) || 0)} (${bills} ${bills === 1 ? 'bill' : 'bills'})`,
                            'Total Sales',
                          ];
                        }}
                        labelFormatter={(_label, payload) => {
                          const row = payload?.[0]?.payload as
                            | { displayDate?: string; weekdayName?: string }
                            | undefined;
                          return row ? `${row.displayDate} (${row.weekdayName})` : '';
                        }}
                      />
                      <Bar dataKey="totalSales" radius={[4, 4, 0, 0]} maxBarSize={24}>
                        {monthlyReport.dailyBreakdown.map((day) => (
                          <Cell
                            key={day.businessDate}
                            fill={
                              day.isHighestDate
                                ? '#166534'
                                : day.totalSales > 0
                                  ? '#22C55E'
                                  : '#E5EDE7'
                            }
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </section>
            </>
          )}
        </div>
      )}
    </div>
  );
}
