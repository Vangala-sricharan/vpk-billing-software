import { useEffect, useState } from 'react';
import {
  Search,
  BookOpen,
  ArrowLeft,
  AlertCircle,
  RefreshCw,
  Download,
  Calendar,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { EmptyState } from '../components/EmptyState';
import { MonthYearSelector } from '../components/MonthYearSelector';
import { api } from '../services/api';
import type {
  KhathaCustomerHistoryResponse,
  KhathaFilterState,
  KhathaListResponse,
  KhathaPeriodMode,
  ToastMessage,
} from '../types/billing';
import { formatDateLong, formatINR, shiftBusinessDate } from '../utils/format';

interface KhathaPageProps {
  todayDate: string;
  filter: KhathaFilterState;
  search: string;
  data: KhathaListResponse | null;
  loading: boolean;
  error: string | null;
  dbConnected: boolean;
  onFilterChange: (next: KhathaFilterState) => void;
  onSearchChange: (val: string) => void;
  onRefresh: () => void;
  onOpenBillById: (billId: string) => void;
  onNotify: (type: ToastMessage['type'], message: string) => void;
}

const MODE_TABS: { id: KhathaPeriodMode; label: string }[] = [
  { id: 'daily', label: 'Daily' },
  { id: 'weekly', label: 'Weekly' },
  { id: 'monthly', label: 'Monthly' },
];

const SHORT_DATE_FMT = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  day: '2-digit',
  month: 'short',
});

function getMondayOfWeek(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const utcDay = new Date(Date.UTC(y, m - 1, d, 12, 0, 0)).getUTCDay();
  const mondayOffset = (utcDay + 6) % 7;
  return shiftBusinessDate(dateStr, -mondayOffset);
}

function formatWeekRangeLabel(weekStart: string): string {
  const weekEnd = shiftBusinessDate(weekStart, 6);
  const startYear = weekStart.slice(0, 4);
  const endYear = weekEnd.slice(0, 4);
  const s = SHORT_DATE_FMT.format(
    new Date(
      Date.UTC(
        Number(weekStart.slice(0, 4)),
        Number(weekStart.slice(5, 7)) - 1,
        Number(weekStart.slice(8, 10)),
        12,
        0,
        0
      )
    )
  );
  const e = SHORT_DATE_FMT.format(
    new Date(
      Date.UTC(
        Number(weekEnd.slice(0, 4)),
        Number(weekEnd.slice(5, 7)) - 1,
        Number(weekEnd.slice(8, 10)),
        12,
        0,
        0
      )
    )
  );
  if (startYear === endYear) {
    return `${s} – ${e} ${endYear}`;
  }
  return `${s} ${startYear} – ${e} ${endYear}`;
}

function getDaysInMonthLocal(monthStr: string): number {
  const [y, m] = monthStr.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

function formatMonthLongLocal(monthStr: string): string {
  const [y, m] = monthStr.split('-').map(Number);
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    month: 'long',
    year: 'numeric',
  }).format(new Date(Date.UTC(y, m - 1, 15, 12, 0, 0)));
}

export function KhathaPage({
  todayDate,
  filter,
  search,
  data,
  loading,
  error,
  dbConnected,
  onFilterChange,
  onSearchChange,
  onRefresh,
  onOpenBillById,
  onNotify,
}: KhathaPageProps) {
  const [selectedCustomerKey, setSelectedCustomerKey] = useState<string | null>(null);
  const [customerHistory, setCustomerHistory] = useState<KhathaCustomerHistoryResponse | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [exportingPdf, setExportingPdf] = useState(false);

  const currentMonth = todayDate.slice(0, 7);
  const currentWeekStart = getMondayOfWeek(todayDate);
  const selectedWeekStart = getMondayOfWeek(filter.date);

  const handleModeChange = (mode: KhathaPeriodMode) => {
    if (mode === filter.mode) return;
    if (mode === 'daily') {
      onFilterChange({ ...filter, mode: 'daily', date: todayDate });
    } else if (mode === 'weekly') {
      onFilterChange({ ...filter, mode: 'weekly', date: currentWeekStart });
    } else {
      onFilterChange({ ...filter, mode: 'monthly', month: currentMonth });
    }
  };

  const handleExportPdf = async () => {
    if (exportingPdf || !dbConnected) return;
    setExportingPdf(true);
    try {
      await api.downloadKhathaReportPdf(search, filter);
      const periodText = data?.period?.displayRange || filter.mode;
      onNotify(
        'success',
        search.trim()
          ? `Khatha PDF exported (${periodText}) for "${search.trim()}".`
          : `Khatha PDF exported (${periodText}).`
      );
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to export Khatha PDF.');
    } finally {
      setExportingPdf(false);
    }
  };

  useEffect(() => {
    if (!selectedCustomerKey) {
      setCustomerHistory(null);
      setHistoryError(null);
      return;
    }

    let cancelled = false;
    setHistoryLoading(true);
    setHistoryError(null);

    api
      .getCustomerKhathaHistory(selectedCustomerKey)
      .then((res) => {
        if (!cancelled) {
          setCustomerHistory(res);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setHistoryError(err instanceof Error ? err.message : 'Unable to load customer history.');
        }
      })
      .finally(() => {
        if (!cancelled) {
          setHistoryLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [selectedCustomerKey, data]);

  const customers = data?.customers || [];
  const entries = data?.entries || [];

  const activePeriodLabel =
    data?.period?.displayRange ||
    (filter.mode === 'daily'
      ? formatDateLong(filter.date)
      : filter.mode === 'weekly'
        ? formatWeekRangeLabel(selectedWeekStart)
        : formatMonthLongLocal(filter.month));

  const monthDaysCount = getDaysInMonthLocal(filter.month);
  const monthSubtitle =
    filter.month === currentMonth
      ? `1 – ${Number(todayDate.slice(8, 10))} ${formatMonthLongLocal(filter.month)} (through today)`
      : filter.month > currentMonth
        ? `1 – ${monthDaysCount} ${formatMonthLongLocal(filter.month)} · Future month`
        : `1 – ${monthDaysCount} ${formatMonthLongLocal(filter.month)} · ${monthDaysCount} calendar days`;

  return (
    <div className="space-y-6">
      {/* Header & Export */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#17251C]">
            Khatha
          </h1>
          <p className="text-sm text-[#647067] mt-0.5">
            Recorded customer credit bills and customer-wise Khatha history.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportPdf}
          disabled={exportingPdf || !dbConnected}
          className="min-h-[46px] px-5 py-2.5 rounded-xl bg-[#166534] text-[#FFFFFF] text-sm font-semibold hover:bg-[#14532D] active:scale-[0.99] disabled:bg-[#D1DBD4] disabled:text-[#647067] transition-all inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
        >
          <Download className={`w-4 h-4 ${exportingPdf ? 'animate-bounce' : ''}`} />
          {exportingPdf ? 'Generating PDF...' : 'Export Khatha PDF'}
        </button>
      </div>

      {/* Period Filter Tabs & Controls */}
      <div className="space-y-4">
        <div
          role="tablist"
          aria-label="Khatha date filter"
          className="inline-flex rounded-xl border border-[#E5EDE7] bg-[#FFFFFF] p-1 gap-1 w-full sm:w-auto"
        >
          {MODE_TABS.map((item) => {
            const active = filter.mode === item.id;
            return (
              <button
                key={item.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => handleModeChange(item.id)}
                className={`flex-1 sm:flex-none min-h-[40px] px-4 py-2 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#166534] text-[#FFFFFF]'
                    : 'text-[#647067] hover:text-[#17251C] hover:bg-[#F6FAF7]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Daily Selector */}
        {filter.mode === 'daily' && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg sm:text-xl font-bold tracking-tight text-[#17251C]">
                {formatDateLong(filter.date)}
              </h2>
              <p className="text-xs sm:text-sm text-[#647067] mt-0.5">
                {filter.date === todayDate
                  ? 'Showing Khatha transactions recorded today'
                  : filter.date > todayDate
                    ? 'Future date · No transactions recorded yet'
                    : 'Showing Khatha transactions for selected date'}
              </p>
            </div>

            <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
              <div className="inline-flex items-center rounded-xl border border-[#E5EDE7] bg-[#FFFFFF] overflow-hidden">
                <button
                  type="button"
                  onClick={() =>
                    onFilterChange({ ...filter, date: shiftBusinessDate(filter.date, -1) })
                  }
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center text-[#647067] hover:text-[#17251C] hover:bg-[#F6FAF7] transition-colors border-r border-[#E5EDE7]"
                  aria-label="Previous day"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>

                <label className="relative flex items-center min-h-[44px] px-3 cursor-pointer hover:bg-[#F6FAF7] transition-colors">
                  <Calendar className="w-4 h-4 text-[#166534] mr-2 shrink-0" />
                  <input
                    type="date"
                    value={filter.date}
                    onChange={(e) => {
                      if (e.target.value) {
                        onFilterChange({ ...filter, date: e.target.value });
                      }
                    }}
                    aria-label="Select Khatha date"
                    className="bg-transparent text-sm font-medium text-[#17251C] font-mono tabular-nums focus:outline-none cursor-pointer"
                  />
                </label>

                <button
                  type="button"
                  onClick={() =>
                    onFilterChange({ ...filter, date: shiftBusinessDate(filter.date, 1) })
                  }
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center text-[#647067] hover:text-[#17251C] hover:bg-[#F6FAF7] transition-colors border-l border-[#E5EDE7]"
                  aria-label="Next day"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              {filter.date !== todayDate && (
                <button
                  type="button"
                  onClick={() => onFilterChange({ ...filter, date: todayDate })}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-[#E5EDE7] bg-[#FFFFFF] text-sm font-medium text-[#166534] hover:bg-[#F0FDF4] transition-colors whitespace-nowrap shrink-0"
                >
                  Today
                </button>
              )}
            </div>
          </div>
        )}

        {/* Weekly Selector (Monday to Sunday) */}
        {filter.mode === 'weekly' && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg sm:text-xl font-bold tracking-tight text-[#17251C]">
                {formatWeekRangeLabel(selectedWeekStart)}
              </h2>
              <p className="text-xs sm:text-sm text-[#647067] mt-0.5">
                {selectedWeekStart === currentWeekStart
                  ? 'Current week · Monday to Sunday (IST)'
                  : selectedWeekStart > currentWeekStart
                    ? 'Future week · Monday to Sunday (IST)'
                    : 'Monday to Sunday (IST)'}
              </p>
            </div>

            <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
              <div className="inline-flex items-center rounded-xl border border-[#E5EDE7] bg-[#FFFFFF] overflow-hidden">
                <button
                  type="button"
                  onClick={() =>
                    onFilterChange({
                      ...filter,
                      date: shiftBusinessDate(selectedWeekStart, -7),
                    })
                  }
                  className="min-h-[44px] px-3 flex items-center gap-1 text-sm font-medium text-[#647067] hover:text-[#17251C] hover:bg-[#F6FAF7] transition-colors border-r border-[#E5EDE7] whitespace-nowrap"
                  aria-label="Previous week"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Prev Week</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onFilterChange({
                      ...filter,
                      date: shiftBusinessDate(selectedWeekStart, 7),
                    })
                  }
                  className="min-h-[44px] px-3 flex items-center gap-1 text-sm font-medium text-[#647067] hover:text-[#17251C] hover:bg-[#F6FAF7] transition-colors whitespace-nowrap"
                  aria-label="Next week"
                >
                  <span>Next Week</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              {selectedWeekStart !== currentWeekStart && (
                <button
                  type="button"
                  onClick={() => onFilterChange({ ...filter, date: currentWeekStart })}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-[#E5EDE7] bg-[#FFFFFF] text-sm font-medium text-[#166534] hover:bg-[#F0FDF4] transition-colors whitespace-nowrap shrink-0"
                >
                  This Week
                </button>
              )}
            </div>
          </div>
        )}

        {/* Monthly Selector */}
        {filter.mode === 'monthly' && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg sm:text-xl font-bold tracking-tight text-[#17251C]">
                {formatMonthLongLocal(filter.month)}
              </h2>
              <p className="text-xs sm:text-sm text-[#647067] mt-0.5">{monthSubtitle}</p>
            </div>

            <MonthYearSelector
              selectedMonth={filter.month}
              currentMonth={currentMonth}
              onChangeMonth={(month) => onFilterChange({ ...filter, month })}
            />
          </div>
        )}
      </div>

      {/* Period Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        <div className="rounded-2xl border border-[#166534] bg-[#166534] text-[#FFFFFF] p-4 sm:p-5">
          <p className="text-xs sm:text-sm font-medium text-[#DCFCE7]">
            Total Khatha ({filter.mode === 'daily' ? 'day' : filter.mode === 'weekly' ? 'week' : 'month'})
          </p>
          <p className="text-2xl sm:text-[26px] font-bold font-mono tabular-nums mt-1.5 leading-none">
            {formatINR(data?.summary.totalRecorded || 0)}
          </p>
          <p className="text-xs text-[#BBF7D0] mt-2 truncate">
            {search.trim() ? `${activePeriodLabel} · Filtered` : activePeriodLabel}
          </p>
        </div>

        <div className="rounded-2xl border border-[#E5EDE7] bg-[#FFFFFF] p-4 sm:p-5">
          <p className="text-xs sm:text-sm font-medium text-[#647067]">Customers in period</p>
          <p className="text-2xl sm:text-[26px] font-bold font-mono tabular-nums text-[#17251C] mt-1.5 leading-none">
            {data?.summary.totalCustomers || 0}
          </p>
          <p className="text-xs text-[#647067] mt-2">Unique named customers</p>
        </div>

        <div className="rounded-2xl border border-[#E5EDE7] bg-[#FFFFFF] p-4 sm:p-5">
          <p className="text-xs sm:text-sm font-medium text-[#647067]">Khatha entries</p>
          <p className="text-2xl sm:text-[26px] font-bold font-mono tabular-nums text-[#17251C] mt-1.5 leading-none">
            {data?.summary.totalEntries || 0}
          </p>
          <p className="text-xs text-[#647067] mt-2">Recorded in selected period</p>
        </div>
      </div>

      {/* Customer Search (combines with date filter) */}
      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-[#647067] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="search"
          value={search}
          onChange={(e) => {
            onSearchChange(e.target.value);
            if (selectedCustomerKey) setSelectedCustomerKey(null);
          }}
          placeholder="Search customer name"
          aria-label="Search Khatha customers"
          className="w-full min-h-[46px] pl-10 pr-4 py-2 rounded-xl border border-[#E5EDE7] bg-[#FFFFFF] text-sm text-[#17251C] focus:outline-none focus:border-[#166534] focus:ring-2 focus:ring-[#22C55E]/20"
        />
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm text-[#991B1B]"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#991B1B] underline self-start sm:self-center whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Retry
          </button>
        </div>
      )}

      {loading && !data ? (
        <div className="rounded-2xl border border-[#E5EDE7] bg-[#FFFFFF] p-6 space-y-4">
          {[1, 2, 3].map((row) => (
            <div key={row} className="h-12 rounded-lg bg-[#F0F5F1] animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Overall Customer Directory — Lifetime outstanding balances (unaffected by date filter) */}
          {customers.length > 0 && (
            <section className="lg:col-span-5 rounded-2xl border border-[#E5EDE7] bg-[#FFFFFF] overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#E5EDE7]">
                <h2 className="text-base font-bold text-[#17251C]">Customers</h2>
                <p className="text-xs text-[#647067] mt-0.5">
                  Lifetime balance across full history · Select to inspect
                </p>
              </div>
              <div className="divide-y divide-[#F0F5F1]">
                {customers.map((customer) => {
                  const isSelected = selectedCustomerKey === customer.customerKey;
                  return (
                    <button
                      key={customer.customerKey}
                      type="button"
                      onClick={() =>
                        setSelectedCustomerKey(isSelected ? null : customer.customerKey)
                      }
                      className={`w-full px-5 py-4 text-left flex items-center justify-between gap-3 transition-colors ${
                        isSelected ? 'bg-[#F0FDF4]' : 'hover:bg-[#F6FAF7]'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#17251C] truncate">
                          {customer.customerName}
                        </p>
                        <p className="text-xs text-[#647067] mt-0.5">
                          {customer.entryCount} {customer.entryCount === 1 ? 'bill' : 'bills'} · Last{' '}
                          {customer.lastDisplayDate}
                        </p>
                      </div>
                      <span className="font-mono font-bold tabular-nums text-sm text-[#166534] shrink-0">
                        {formatINR(customer.totalAmount)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Right Panel: Selected Customer Lifetime History OR Filtered Recorded Khatha Entries */}
          <section
            className={`${
              customers.length > 0 ? 'lg:col-span-7' : 'lg:col-span-12'
            } rounded-2xl border border-[#E5EDE7] bg-[#FFFFFF] overflow-hidden`}
          >
            {selectedCustomerKey ? (
              <>
                <div className="px-5 py-3.5 border-b border-[#E5EDE7] flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <button
                      type="button"
                      onClick={() => setSelectedCustomerKey(null)}
                      className="min-h-[36px] min-w-[36px] -ml-1.5 rounded-lg flex items-center justify-center text-[#647067] hover:text-[#17251C] hover:bg-[#F6FAF7]"
                      aria-label="Back to period entries"
                    >
                      <ArrowLeft className="w-4 h-4" />
                    </button>
                    <div className="min-w-0">
                      <h2 className="text-base font-bold text-[#17251C] truncate">
                        {customerHistory?.customerName || 'Customer history'}
                      </h2>
                      {customerHistory && (
                        <p className="text-xs text-[#647067] font-mono tabular-nums">
                          Lifetime: {customerHistory.entryCount}{' '}
                          {customerHistory.entryCount === 1 ? 'entry' : 'entries'} · Total{' '}
                          {formatINR(customerHistory.totalAmount)}
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                {historyLoading ? (
                  <div className="p-5 space-y-3">
                    {[1, 2, 3].map((row) => (
                      <div key={row} className="h-11 rounded-lg bg-[#F0F5F1] animate-pulse" />
                    ))}
                  </div>
                ) : historyError ? (
                  <div className="p-5 text-sm text-[#991B1B]">{historyError}</div>
                ) : (
                  <div className="divide-y divide-[#F0F5F1]">
                    {(customerHistory?.entries || []).map((entry) => (
                      <button
                        key={entry.id}
                        type="button"
                        onClick={() => onOpenBillById(entry.billId)}
                        className="w-full px-5 py-4 flex items-center justify-between gap-3 hover:bg-[#F6FAF7] transition-colors text-left"
                      >
                        <div>
                          <p className="text-sm font-semibold font-mono tabular-nums text-[#17251C]">
                            Bill #{entry.billNumber}
                          </p>
                          <p className="text-xs text-[#647067] mt-0.5">
                            {entry.displayDate}
                            {entry.displayTime ? ` · ${entry.displayTime}` : ''} · Khatha
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-sm font-bold font-mono tabular-nums text-[#166534]">
                            {formatINR(entry.amount)}
                          </p>
                          <p className="text-xs text-[#647067] font-mono tabular-nums mt-0.5">
                            Bill total {formatINR(entry.billTotalAmount)}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <>
                <div className="px-5 py-3.5 border-b border-[#E5EDE7] flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-[#17251C]">Recorded Khatha entries</h2>
                    <p className="text-xs text-[#647067] mt-0.5">
                      {activePeriodLabel} · Click any row to inspect the linked bill
                    </p>
                  </div>
                  {entries.length > 0 && (
                    <span className="text-xs font-mono font-semibold text-[#166534] tabular-nums">
                      {formatINR(data?.summary.totalRecorded || 0)}
                    </span>
                  )}
                </div>

                {entries.length === 0 ? (
                  <EmptyState
                    icon={<BookOpen className="w-6 h-6" />}
                    title={
                      search.trim()
                        ? 'No matching Khatha entries in this period'
                        : 'No Khatha entries in this period'
                    }
                    description={
                      search.trim()
                        ? 'Try a different customer name, clear your search, or choose another date range.'
                        : 'Select another day, week, or month above, or record a new bill with Khatha payment.'
                    }
                    action={
                      search.trim() ? (
                        <button
                          type="button"
                          onClick={() => onSearchChange('')}
                          className="min-h-[44px] px-5 py-2.5 rounded-xl border border-[#E5EDE7] text-sm font-semibold text-[#17251C] hover:bg-[#F6FAF7] transition-colors"
                        >
                          Clear Search
                        </button>
                      ) : undefined
                    }
                  />
                ) : (
                  <>
                    {/* Mobile stacked cards */}
                    <div className="sm:hidden divide-y divide-[#F0F5F1]">
                      {entries.map((entry) => (
                        <button
                          key={entry.id}
                          type="button"
                          onClick={() => onOpenBillById(entry.billId)}
                          className="w-full px-4 py-3.5 text-left hover:bg-[#F6FAF7] transition-colors"
                        >
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="text-sm font-semibold text-[#17251C] font-mono tabular-nums truncate">
                              Bill #{entry.billNumber}
                              {entry.customerName ? ` · ${entry.customerName}` : ''}
                            </span>
                            <span className="font-mono font-bold tabular-nums text-sm text-[#166534] shrink-0">
                              {formatINR(entry.amount)}
                            </span>
                          </div>
                          <p className="text-xs text-[#647067] font-mono tabular-nums mt-1">
                            {entry.displayDate}
                            {entry.displayTime ? ` · ${entry.displayTime}` : ''} · Payment: Khatha
                          </p>
                        </button>
                      ))}
                    </div>

                    {/* Desktop table */}
                    <div className="hidden sm:block overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b border-[#E5EDE7] text-left text-xs font-semibold text-[#647067]">
                            <th className="py-3 pl-5 pr-3">Bill</th>
                            <th className="py-3 px-3">Date</th>
                            <th className="py-3 px-3">Time</th>
                            <th className="py-3 px-3">Payment</th>
                            <th className="py-3 px-3">Customer</th>
                            <th className="py-3 pl-3 pr-5 text-right">Amount</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#F0F5F1]">
                          {entries.map((entry) => (
                            <tr
                              key={entry.id}
                              onClick={() => onOpenBillById(entry.billId)}
                              className="hover:bg-[#F6FAF7] cursor-pointer transition-colors"
                            >
                              <td className="py-3.5 pl-5 pr-3 font-mono font-semibold tabular-nums text-[#17251C]">
                                #{entry.billNumber}
                              </td>
                              <td className="py-3.5 px-3 text-[#647067] whitespace-nowrap">
                                {entry.displayDate}
                              </td>
                              <td className="py-3.5 px-3 font-mono tabular-nums text-[#647067] whitespace-nowrap">
                                {entry.displayTime || '—'}
                              </td>
                              <td className="py-3.5 px-3 text-[#17251C] font-medium whitespace-nowrap">
                                Khatha
                              </td>
                              <td className="py-3.5 px-3 text-[#17251C]">
                                {entry.customerName || <span className="text-[#94A39B]">—</span>}
                              </td>
                              <td className="py-3.5 pl-3 pr-5 text-right font-mono font-bold tabular-nums text-[#166534]">
                                {formatINR(entry.amount)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
