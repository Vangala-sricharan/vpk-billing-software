import { useEffect, useState } from 'react';
import { Search, BookOpen, ArrowLeft, AlertCircle, RefreshCw, Download } from 'lucide-react';
import { EmptyState } from '../components/EmptyState';
import { api } from '../services/api';
import type { KhathaCustomerHistoryResponse, KhathaListResponse, ToastMessage } from '../types/billing';
import { formatINR } from '../utils/format';

interface KhathaPageProps {
  search: string;
  data: KhathaListResponse | null;
  loading: boolean;
  error: string | null;
  dbConnected: boolean;
  onSearchChange: (val: string) => void;
  onRefresh: () => void;
  onOpenBillById: (billId: string) => void;
  onNotify: (type: ToastMessage['type'], message: string) => void;
}

export function KhathaPage({
  search,
  data,
  loading,
  error,
  dbConnected,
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

  const handleExportPdf = async () => {
    if (exportingPdf || !dbConnected) return;
    setExportingPdf(true);
    try {
      await api.downloadKhathaReportPdf(search);
      onNotify(
        'success',
        search.trim()
          ? `Khatha PDF exported for "${search.trim()}".`
          : 'Khatha PDF report downloaded.'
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

  return (
    <div className="space-y-6">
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

      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        <div className="rounded-2xl border border-[#166534] bg-[#166534] text-[#FFFFFF] p-4 sm:p-5">
          <p className="text-xs sm:text-sm font-medium text-[#DCFCE7]">Total Khatha recorded</p>
          <p className="text-2xl sm:text-[26px] font-bold font-mono tabular-nums mt-1.5 leading-none">
            {formatINR(data?.summary.totalRecorded || 0)}
          </p>
          <p className="text-xs text-[#BBF7D0] mt-2">
            {search ? 'Matching search filter' : 'All recorded credit entries'}
          </p>
        </div>

        <div className="rounded-2xl border border-[#E5EDE7] bg-[#FFFFFF] p-4 sm:p-5">
          <p className="text-xs sm:text-sm font-medium text-[#647067]">Customers</p>
          <p className="text-2xl sm:text-[26px] font-bold font-mono tabular-nums text-[#17251C] mt-1.5 leading-none">
            {data?.summary.totalCustomers || 0}
          </p>
          <p className="text-xs text-[#647067] mt-2">Unique customer names</p>
        </div>

        <div className="rounded-2xl border border-[#E5EDE7] bg-[#FFFFFF] p-4 sm:p-5">
          <p className="text-xs sm:text-sm font-medium text-[#647067]">Khatha entries</p>
          <p className="text-2xl sm:text-[26px] font-bold font-mono tabular-nums text-[#17251C] mt-1.5 leading-none">
            {data?.summary.totalEntries || 0}
          </p>
          <p className="text-xs text-[#647067] mt-2">Linked to saved bills</p>
        </div>
      </div>

      {/* Customer Search */}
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
      ) : entries.length === 0 ? (
        <div className="rounded-2xl border border-[#E5EDE7] bg-[#FFFFFF]">
          <EmptyState
            icon={<BookOpen className="w-6 h-6" />}
            title={search ? 'No matching customers found' : 'No Khatha entries recorded yet'}
            description={
              search
                ? 'Try a different customer name or clear your search.'
                : 'When a bill includes a Khatha payment, it will appear here automatically.'
            }
            action={
              search ? (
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
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Customer-wise Summary List (shown when named customers exist) */}
          {customers.length > 0 && (
            <section className="lg:col-span-5 rounded-2xl border border-[#E5EDE7] bg-[#FFFFFF] overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#E5EDE7]">
                <h2 className="text-base font-bold text-[#17251C]">Customers</h2>
                <p className="text-xs text-[#647067] mt-0.5">Select a customer to view credit history</p>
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

          {/* Right Panel: Selected Customer History OR All Recorded Khatha Entries */}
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
                      aria-label="Back to all entries"
                    >
                      <ArrowLeft className="w-4 h-4" />
                    </button>
                    <div className="min-w-0">
                      <h2 className="text-base font-bold text-[#17251C] truncate">
                        {customerHistory?.customerName || 'Customer history'}
                      </h2>
                      {customerHistory && (
                        <p className="text-xs text-[#647067] font-mono tabular-nums">
                          {customerHistory.entryCount} {customerHistory.entryCount === 1 ? 'entry' : 'entries'} · Total{' '}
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
                <div className="px-5 py-3.5 border-b border-[#E5EDE7]">
                  <h2 className="text-base font-bold text-[#17251C]">Recorded Khatha entries</h2>
                  <p className="text-xs text-[#647067] mt-0.5">
                    Click any row to inspect the linked bill
                  </p>
                </div>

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
          </section>
        </div>
      )}
    </div>
  );
}
