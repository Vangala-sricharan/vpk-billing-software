import { useCallback, useEffect, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import {
  Download,
  Calendar,
  ChevronLeft,
  ChevronRight,
  BarChart3,
  AlertCircle,
  RefreshCw,
  ReceiptText,
} from 'lucide-react';
import { DateSelector } from '../components/DateSelector';
import { KpiStrip } from '../components/KpiStrip';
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

type ReportTab = 'daily' | 'monthly';

const EMPTY_SUMMARY = {
  totalSales: 0,
  cashCollection: 0,
  upiCollection: 0,
  khathaCollection: 0,
  totalBills: 0,
  totalItems: 0,
};

function shiftMonth(monthStr: string, delta: number): string {
  const [y, m] = monthStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
}

function formatMonthLong(monthStr: string): string {
  const [y, m] = monthStr.split('-').map(Number);
  if (!y || !m) return monthStr;
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    month: 'long',
    year: 'numeric',
  }).format(new Date(Date.UTC(y, m - 1, 15, 12, 0, 0)));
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
  const totalForShare = dailySummary.totalSales > 0 ? dailySummary.totalSales : 0;
  const unspecifiedAmount = Math.max(
    0,
    Number(
      (
        dailySummary.totalSales -
        dailySummary.cashCollection -
        dailySummary.upiCollection -
        dailySummary.khathaCollection
      ).toFixed(2)
    )
  );
  const cashPct = totalForShare > 0 ? Math.round((dailySummary.cashCollection / totalForShare) * 100) : 0;
  const upiPct = totalForShare > 0 ? Math.round((dailySummary.upiCollection / totalForShare) * 100) : 0;
  const khathaPct = totalForShare > 0 ? Math.round((dailySummary.khathaCollection / totalForShare) * 100) : 0;
  const unspecifiedPct =
    totalForShare > 0 && unspecifiedAmount > 0
      ? Math.max(0, 100 - cashPct - upiPct - khathaPct)
      : 0;

  return (
    <div className="space-y-6">
      {/* Header & Export Action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#17251C]">
            Reports
          </h1>
          <p className="text-sm text-[#647067] mt-0.5">
            Daily and monthly sales breakdowns with printable PDF exports.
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
        aria-label="Report period"
        className="inline-flex items-center gap-1 p-1 rounded-xl border border-[#E5EDE7] bg-[#FFFFFF]"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'daily'}
          onClick={() => setTab('daily')}
          className={`min-h-[40px] px-5 py-2 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
            tab === 'daily'
              ? 'bg-[#166534] text-[#FFFFFF]'
              : 'text-[#647067] hover:text-[#17251C] hover:bg-[#F6FAF7]'
          }`}
        >
          Daily Report
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'monthly'}
          onClick={() => setTab('monthly')}
          className={`min-h-[40px] px-5 py-2 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
            tab === 'monthly'
              ? 'bg-[#166534] text-[#FFFFFF]'
              : 'text-[#647067] hover:text-[#17251C] hover:bg-[#F6FAF7]'
          }`}
        >
          Monthly Report
        </button>
      </div>

      {tab === 'daily' ? (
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

          <KpiStrip summary={dailySummary} loading={dailyLoading && !dailyReport} />

          {/* Daily Payment Breakdown Bar */}
          {dailySummary.totalSales > 0 && (
            <section className="rounded-2xl border border-[#E5EDE7] bg-[#FFFFFF] p-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
                <h2 className="text-base font-bold text-[#17251C]">Daily sales breakdown</h2>
                <span className="text-xs text-[#647067] font-mono tabular-nums">
                  Avg bill: {formatINR(dailyReport?.summary.averageBillValue || 0)}
                </span>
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
                {unspecifiedPct > 0 && (
                  <div
                    style={{ width: `${unspecifiedPct}%` }}
                    className="h-full bg-[#CBD5CE] transition-all"
                    title={`Unspecified ${unspecifiedPct}%`}
                  />
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-4 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#647067]">Cash ({cashPct}%)</span>
                  <span className="font-mono font-semibold tabular-nums text-[#17251C]">
                    {formatINRExact(dailySummary.cashCollection)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#647067]">UPI ({upiPct}%)</span>
                  <span className="font-mono font-semibold tabular-nums text-[#17251C]">
                    {formatINRExact(dailySummary.upiCollection)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#647067]">Khatha ({khathaPct}%)</span>
                  <span className="font-mono font-semibold tabular-nums text-[#17251C]">
                    {formatINRExact(dailySummary.khathaCollection)}
                  </span>
                </div>
                {unspecifiedAmount > 0 && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#647067]">Unspecified ({unspecifiedPct}%)</span>
                    <span className="font-mono font-semibold tabular-nums text-[#17251C]">
                      {formatINRExact(unspecifiedAmount)}
                    </span>
                  </div>
                )}
              </div>
            </section>
          )}

          {/* Full Daily Bills Table */}
          <section className="rounded-2xl border border-[#E5EDE7] bg-[#FFFFFF] overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E5EDE7] flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[#17251C]">All bills for selected date</h2>
                <p className="text-xs text-[#647067] mt-0.5 font-mono tabular-nums">
                  {dailyReport ? `${dailyReport.bills.length} ${dailyReport.bills.length === 1 ? 'bill' : 'bills'}` : 'Loading...'}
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
                          ? 'Unspecified'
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
                        <th className="py-3 px-3 text-right">Khatha</th>
                        <th className="py-3 px-3">Customer</th>
                        <th className="py-3 pl-3 pr-5 text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F0F5F1]">
                      {dailyReport.bills.map((bill) => (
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
                            {bill.payments.cash.enabled && bill.payments.cash.amount > 0
                              ? formatINR(bill.payments.cash.amount)
                              : '—'}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-[#17251C]">
                            {bill.payments.upi.enabled && bill.payments.upi.amount > 0
                              ? formatINR(bill.payments.upi.amount)
                              : '—'}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-[#17251C]">
                            {bill.payments.khatha.enabled && bill.payments.khatha.amount > 0
                              ? formatINR(bill.payments.khatha.amount)
                              : '—'}
                          </td>
                          <td className="py-3 px-3 text-[#17251C]">
                            {bill.khathaCustomerName || <span className="text-[#94A39B]">—</span>}
                          </td>
                          <td className="py-3 pl-3 pr-5 text-right font-mono font-bold tabular-nums text-[#166534]">
                            {formatINR(bill.totalAmount)}
                          </td>
                        </tr>
                      ))}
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
      ) : (
        <div className="space-y-6">
          {/* Month & Year Picker */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg sm:text-xl font-bold tracking-tight text-[#17251C]">
                {formatMonthLong(reportMonth)}
              </h2>
              <p className="text-xs sm:text-sm text-[#647067] mt-0.5">
                {monthlyReport
                  ? `${monthlyReport.summary.activeDays} active billing ${
                      monthlyReport.summary.activeDays === 1 ? 'day' : 'days'
                    } · Avg/day ${formatINR(monthlyReport.summary.averageDailySales)}`
                  : 'Select a month and year to inspect sales totals.'}
              </p>
            </div>

            <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
              <div className="inline-flex items-center rounded-xl border border-[#E5EDE7] bg-[#FFFFFF] overflow-hidden">
                <button
                  type="button"
                  onClick={() => setReportMonth(shiftMonth(reportMonth, -1))}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center text-[#647067] hover:text-[#17251C] hover:bg-[#F6FAF7] transition-colors border-r border-[#E5EDE7]"
                  aria-label="Previous month"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <label className="relative flex items-center min-h-[44px] px-3 cursor-pointer hover:bg-[#F6FAF7] transition-colors">
                  <Calendar className="w-4 h-4 text-[#166534] mr-2 shrink-0" />
                  <input
                    type="month"
                    value={reportMonth}
                    onChange={(e) => {
                      if (e.target.value) setReportMonth(e.target.value);
                    }}
                    aria-label="Select month and year"
                    className="bg-transparent text-sm font-medium text-[#17251C] font-mono tabular-nums focus:outline-none cursor-pointer"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => setReportMonth(shiftMonth(reportMonth, 1))}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center text-[#647067] hover:text-[#17251C] hover:bg-[#F6FAF7] transition-colors border-l border-[#E5EDE7]"
                  aria-label="Next month"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              {reportMonth !== currentMonth && (
                <button
                  type="button"
                  onClick={() => setReportMonth(currentMonth)}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-[#E5EDE7] bg-[#FFFFFF] text-sm font-medium text-[#166534] hover:bg-[#F0FDF4] transition-colors whitespace-nowrap"
                >
                  This Month
                </button>
              )}
            </div>
          </div>

          {dbConnected && monthlyError && (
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
          )}

          <KpiStrip
            summary={monthlyReport?.summary || EMPTY_SUMMARY}
            loading={monthlyLoading && !monthlyReport}
          />

          {/* Readable Sales Bar Chart */}
          {monthlyReport && monthlyReport.dailyBreakdown.length > 0 && (
            <section className="rounded-2xl border border-[#E5EDE7] bg-[#FFFFFF] p-5">
              <div className="flex items-baseline justify-between gap-2 mb-4">
                <h2 className="text-base font-bold text-[#17251C]">Daily sales trend</h2>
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
                      dataKey="shortLabel"
                      tick={{ fill: '#647067', fontSize: 11 }}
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
                      formatter={(value) => [formatINR(Number(value) || 0), 'Total Sales']}
                      labelFormatter={(label) => String(label)}
                    />
                    <Bar dataKey="totalSales" fill="#166534" radius={[6, 6, 0, 0]} maxBarSize={38} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          )}

          {/* Monthly Daily Breakdown Table */}
          <section className="rounded-2xl border border-[#E5EDE7] bg-[#FFFFFF] overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E5EDE7]">
              <h2 className="text-base font-bold text-[#17251C]">Daily breakdown</h2>
              <p className="text-xs text-[#647067] mt-0.5">
                Tap any date row to open that day’s full bill report.
              </p>
            </div>

            {monthlyLoading && !monthlyReport ? (
              <div className="p-5 space-y-3">
                {[1, 2, 3].map((n) => (
                  <div key={n} className="h-11 rounded-lg bg-[#F0F5F1] animate-pulse" />
                ))}
              </div>
            ) : !monthlyReport || monthlyReport.dailyBreakdown.length === 0 ? (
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
                      className="w-full px-4 py-3.5 text-left hover:bg-[#F6FAF7] transition-colors"
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-semibold text-sm text-[#17251C]">
                          {day.displayDate}
                        </span>
                        <span className="font-mono font-bold tabular-nums text-sm text-[#166534]">
                          {formatINR(day.totalSales)}
                        </span>
                      </div>
                      <p className="text-xs text-[#647067] font-mono tabular-nums mt-1">
                        {day.totalBills} {day.totalBills === 1 ? 'bill' : 'bills'} · Cash{' '}
                        {formatINR(day.cashCollection)} · UPI {formatINR(day.upiCollection)} · Khatha{' '}
                        {formatINR(day.khathaCollection)}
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
                        <th className="py-3 px-3 text-right">Bills</th>
                        <th className="py-3 px-3 text-right">Cash</th>
                        <th className="py-3 px-3 text-right">UPI</th>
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
                          className="hover:bg-[#F6FAF7] cursor-pointer transition-colors"
                        >
                          <td className="py-3.5 pl-5 pr-3 font-medium text-[#17251C]">
                            {day.displayDate}
                          </td>
                          <td className="py-3.5 px-3 text-right font-mono tabular-nums text-[#17251C]">
                            {day.totalBills}
                          </td>
                          <td className="py-3.5 px-3 text-right font-mono tabular-nums text-[#17251C]">
                            {formatINR(day.cashCollection)}
                          </td>
                          <td className="py-3.5 px-3 text-right font-mono tabular-nums text-[#17251C]">
                            {formatINR(day.upiCollection)}
                          </td>
                          <td className="py-3.5 px-3 text-right font-mono tabular-nums text-[#17251C]">
                            {formatINR(day.khathaCollection)}
                          </td>
                          <td className="py-3.5 pl-3 pr-5 text-right font-mono font-bold tabular-nums text-[#166534]">
                            {formatINR(day.totalSales)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="border-t border-[#E5EDE7] bg-[#F0FDF4] text-sm font-bold text-[#166534]">
                        <td className="py-3.5 pl-5 pr-3">Monthly Totals</td>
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
    </div>
  );
}
