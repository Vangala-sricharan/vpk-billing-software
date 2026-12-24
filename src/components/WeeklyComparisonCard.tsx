import { useCallback, useEffect, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Legend,
} from 'recharts';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  TrendingUp,
  TrendingDown,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import { api } from '../services/api';
import type {
  ToastMessage,
  WeeklyComparisonResponse,
  WeeklyPaymentMetricComparison,
} from '../types/billing';
import { formatINR, formatINRExact } from '../utils/format';

interface WeeklyComparisonCardProps {
  todayDate: string;
  dbConnected: boolean;
  refreshKey: number;
  onNotify: (type: ToastMessage['type'], message: string) => void;
}

function formatSignedINR(amount: number): string {
  if (amount === 0) return formatINR(0);
  return `${amount > 0 ? '+' : '-'}${formatINR(Math.abs(amount))}`;
}

function formatPct(pct: number | null): string {
  if (pct === null) return '—';
  return `${pct > 0 ? '+' : ''}${pct}%`;
}

export function WeeklyComparisonCard({
  todayDate,
  dbConnected,
  refreshKey,
  onNotify,
}: WeeklyComparisonCardProps) {
  const [anchorDate, setAnchorDate] = useState(todayDate);
  const [data, setData] = useState<WeeklyComparisonResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const loadWeekly = useCallback(async (date: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getWeeklyComparison(date);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load weekly comparison.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!dbConnected) return;
    loadWeekly(anchorDate);
  }, [dbConnected, anchorDate, refreshKey, loadWeekly]);

  const handleExportPdf = async () => {
    if (exporting || !dbConnected || !data) return;
    setExporting(true);
    try {
      await api.downloadWeeklyComparisonPdf(data.currentWeek.weekStart);
      onNotify('success', `Weekly comparison PDF downloaded (${data.currentWeek.weekStart}).`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to export weekly PDF.');
    } finally {
      setExporting(false);
    }
  };

  const paymentRows: { label: string; metric: WeeklyPaymentMetricComparison }[] = data
    ? [
        { label: 'Cash', metric: data.paymentComparison.cash },
        { label: 'UPI', metric: data.paymentComparison.upi },
        { label: 'Unspecified', metric: data.paymentComparison.unspecified },
        ...(data.paymentComparison.khatha.current > 0 || data.paymentComparison.khatha.previous > 0
          ? [{ label: 'Khatha', metric: data.paymentComparison.khatha }]
          : []),
      ]
    : [];

  const isPositive = (data?.salesDelta ?? 0) >= 0;

  return (
    <section className="rounded-2xl border border-[#E5EDE7] bg-[#FFFFFF] p-5 space-y-5">
      {/* Header & Week Navigator */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-[#166534]">
            Week-on-Week Comparison
          </p>
          <h2 className="text-lg font-bold text-[#17251C] mt-0.5">
            {data ? data.currentWeek.displayRange : 'Current Week'}
          </h2>
          <p className="text-xs text-[#647067] mt-0.5">
            {data
              ? `vs ${data.previousWeek.displayRange}${
                  data.isIncompleteWeek
                    ? ` · Same elapsed weekdays (${data.elapsedDays} days: Mon–${
                        data.dailyComparison[data.elapsedDays - 1]?.weekdayShort || ''
                      })`
                    : ' · Full week (Monday – Sunday)'
                } · ${data.timeZone}`
              : 'Monday to Sunday comparison in Asia/Kolkata.'}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="inline-flex items-center rounded-xl border border-[#E5EDE7] bg-[#FFFFFF] overflow-hidden">
            <button
              type="button"
              onClick={() => data && setAnchorDate(data.previousWeekStart)}
              disabled={!data || loading}
              className="min-h-[40px] px-3 flex items-center gap-1 text-xs font-semibold text-[#17251C] hover:bg-[#F6FAF7] disabled:text-[#94A39B] transition-colors border-r border-[#E5EDE7]"
              aria-label="Previous week"
            >
              <ChevronLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Prev Week</span>
            </button>
            <button
              type="button"
              onClick={() => data?.nextWeekStart && setAnchorDate(data.nextWeekStart)}
              disabled={!data?.nextWeekStart || loading}
              className="min-h-[40px] px-3 flex items-center gap-1 text-xs font-semibold text-[#17251C] hover:bg-[#F6FAF7] disabled:text-[#94A39B] disabled:cursor-not-allowed transition-colors"
              aria-label="Next week"
            >
              <span className="hidden sm:inline">Next Week</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {data && !data.isCurrentWeek && (
            <button
              type="button"
              onClick={() => setAnchorDate(todayDate)}
              className="min-h-[40px] px-3.5 rounded-xl border border-[#E5EDE7] text-xs font-semibold text-[#166534] hover:bg-[#F0FDF4] transition-colors whitespace-nowrap"
            >
              This Week
            </button>
          )}

          <button
            type="button"
            onClick={handleExportPdf}
            disabled={exporting || !dbConnected || !data}
            className="min-h-[40px] px-3.5 rounded-xl border border-[#166534] bg-[#FFFFFF] text-xs font-semibold text-[#166534] hover:bg-[#F0FDF4] disabled:border-[#D1DBD4] disabled:text-[#94A39B] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download className={`w-3.5 h-3.5 ${exporting ? 'animate-bounce' : ''}`} />
            {exporting ? 'Exporting...' : 'Weekly PDF'}
          </button>
        </div>
      </div>

      {dbConnected && error && (
        <div
          role="alert"
          className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 flex items-center justify-between gap-3 text-sm text-[#991B1B]"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => loadWeekly(anchorDate)}
            className="inline-flex items-center gap-1 text-xs font-semibold underline shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Retry
          </button>
        </div>
      )}

      {loading && !data ? (
        <div className="space-y-3">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-20 rounded-xl bg-[#F0F5F1] animate-pulse" />
            ))}
          </div>
          <div className="h-56 rounded-xl bg-[#F0F5F1] animate-pulse" />
        </div>
      ) : data ? (
        <>
          {/* Summary Comparison Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-xl border border-[#166534] bg-[#166534] text-[#FFFFFF] p-4">
              <p className="text-xs font-medium text-[#DCFCE7]">
                {data.isCurrentWeek ? 'Current week sales' : 'Selected week sales'}
              </p>
              <p className="text-xl sm:text-2xl font-bold font-mono tabular-nums mt-1">
                {formatINR(data.currentWeek.totalSales)}
              </p>
              <p className="text-[11px] text-[#BBF7D0] mt-1">
                {data.currentWeek.displayRange}
              </p>
            </div>

            <div className="rounded-xl border border-[#E5EDE7] bg-[#FFFFFF] p-4">
              <p className="text-xs font-medium text-[#647067]">Previous week sales</p>
              <p className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-[#17251C] mt-1">
                {formatINR(data.previousWeek.totalSales)}
              </p>
              <p className="text-[11px] text-[#647067] mt-1">
                {data.previousWeek.displayRange}
              </p>
            </div>

            <div
              className={`rounded-xl border p-4 ${
                data.previousWeek.totalSales === 0 && data.currentWeek.totalSales === 0
                  ? 'border-[#E5EDE7] bg-[#F6FAF7] text-[#17251C]'
                  : isPositive
                    ? 'border-[#BBF7D0] bg-[#F0FDF4] text-[#166534]'
                    : 'border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]'
              }`}
            >
              <p className="text-xs font-medium opacity-85 inline-flex items-center gap-1">
                {data.salesDelta >= 0 ? (
                  <TrendingUp className="w-3.5 h-3.5" />
                ) : (
                  <TrendingDown className="w-3.5 h-3.5" />
                )}
                Sales difference
              </p>
              <p className="text-xl sm:text-2xl font-bold font-mono tabular-nums mt-1">
                {formatSignedINR(data.salesDelta)}
              </p>
              <p className="text-[11px] font-medium mt-1">
                {data.salesDeltaPercent !== null
                  ? `${formatPct(data.salesDeltaPercent)} vs previous week`
                  : data.currentWeek.totalSales > 0
                    ? 'No prior week sales for %'
                    : 'Zero sales in both weeks'}
              </p>
            </div>

            <div className="rounded-xl border border-[#E5EDE7] bg-[#FFFFFF] p-4">
              <p className="text-xs font-medium text-[#647067]">Bill count</p>
              <p className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-[#17251C] mt-1">
                {data.currentWeek.totalBills}{' '}
                <span className="text-sm font-medium text-[#647067]">
                  vs {data.previousWeek.totalBills}
                </span>
              </p>
              <p
                className={`text-[11px] font-mono tabular-nums mt-1 ${
                  data.billsDelta >= 0 ? 'text-[#166534]' : 'text-[#991B1B]'
                }`}
              >
                {data.billsDelta >= 0 ? '+' : ''}
                {data.billsDelta} {Math.abs(data.billsDelta) === 1 ? 'bill' : 'bills'} vs prev week
              </p>
            </div>
          </div>

          {/* Comparison Bar Chart */}
          <div className="w-full h-64 pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data.dailyComparison}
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
                  formatter={(value, name, item) => {
                    const row = item?.payload as
                      | {
                          currentBills?: number;
                          previousBills?: number;
                          includedInComparison?: boolean;
                        }
                      | undefined;
                    const isCur = name === 'Current Week';
                    const bills = isCur ? row?.currentBills ?? 0 : row?.previousBills ?? 0;
                    const suffix =
                      row && !row.includedInComparison
                        ? ' (not elapsed yet)'
                        : ` (${bills} ${bills === 1 ? 'bill' : 'bills'})`;
                    return [`${formatINRExact(Number(value) || 0)}${suffix}`, String(name)];
                  }}
                  labelFormatter={(_label, payload) => {
                    const row = payload?.[0]?.payload as
                      | {
                          weekdayName?: string;
                          currentShortDate?: string;
                          previousShortDate?: string;
                        }
                      | undefined;
                    return row
                      ? `${row.weekdayName}: ${row.currentShortDate} vs ${row.previousShortDate}`
                      : '';
                  }}
                />
                <Legend
                  wrapperStyle={{ fontSize: '12px', paddingTop: '6px' }}
                />
                <Bar
                  dataKey="previousSales"
                  name="Previous Week"
                  fill="#CBD5CE"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={24}
                />
                <Bar
                  dataKey="currentSales"
                  name="Current Week"
                  fill="#166534"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={24}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Payment Breakdown Comparison Table */}
          <div>
            <h3 className="text-sm font-bold text-[#17251C] mb-2.5">
              Weekly payment breakdown comparison
            </h3>
            <div className="rounded-xl border border-[#E5EDE7] overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-[#E5EDE7] bg-[#F6FAF7] text-left text-xs font-semibold text-[#647067]">
                      <th className="py-2.5 pl-4 pr-3">Payment</th>
                      <th className="py-2.5 px-3 text-right">Selected</th>
                      <th className="py-2.5 px-3 text-right">Previous</th>
                      <th className="py-2.5 px-3 text-right">Diff (₹)</th>
                      <th className="py-2.5 pl-3 pr-4 text-right">Change</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0F5F1]">
                    {paymentRows.map(({ label, metric }) => (
                      <tr key={label}>
                        <td className="py-2.5 pl-4 pr-3 font-medium text-[#17251C]">
                          {label}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#17251C]">
                          {formatINR(metric.current)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#647067]">
                          {formatINR(metric.previous)}
                        </td>
                        <td
                          className={`py-2.5 px-3 text-right font-mono font-semibold tabular-nums ${
                            metric.delta > 0
                              ? 'text-[#166534]'
                              : metric.delta < 0
                                ? 'text-[#991B1B]'
                                : 'text-[#647067]'
                          }`}
                        >
                          {formatSignedINR(metric.delta)}
                        </td>
                        <td className="py-2.5 pl-3 pr-4 text-right font-mono tabular-nums text-[#647067]">
                          {formatPct(metric.deltaPercent)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-[#E5EDE7] bg-[#F0FDF4] font-bold text-[#166534]">
                      <td className="py-2.5 pl-4 pr-3">Total Sales</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {formatINR(data.currentWeek.totalSales)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {formatINR(data.previousWeek.totalSales)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {formatSignedINR(data.salesDelta)}
                      </td>
                      <td className="py-2.5 pl-3 pr-4 text-right font-mono tabular-nums">
                        {formatPct(data.salesDeltaPercent)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          </div>
        </>
      ) : null}
    </section>
  );
}
