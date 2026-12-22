import { Plus, Search, ReceiptText, Lock, AlertCircle, RefreshCw, Trash2 } from 'lucide-react';
import { DateSelector } from '../components/DateSelector';
import { BillCard } from '../components/BillCard';
import { EmptyState } from '../components/EmptyState';
import type { BillRecord, BillsListResponse } from '../types/billing';
import { formatINR, getPaymentSummaryText } from '../utils/format';

interface BillsPageProps {
  selectedDate: string;
  todayDate: string;
  search: string;
  paymentFilter: 'all' | 'cash' | 'upi' | 'khatha';
  billsData: BillsListResponse | null;
  loading: boolean;
  error: string | null;
  onChangeDate: (date: string) => void;
  onSearchChange: (val: string) => void;
  onPaymentFilterChange: (val: 'all' | 'cash' | 'upi' | 'khatha') => void;
  onOpenNewBill: () => void;
  onViewBill: (bill: BillRecord) => void;
  onEditBill: (bill: BillRecord) => void;
  onDeleteBill: (bill: BillRecord) => void;
  onRefresh: () => void;
}

const FILTER_OPTIONS: { id: 'all' | 'cash' | 'upi' | 'khatha'; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'cash', label: 'Cash' },
  { id: 'upi', label: 'UPI' },
  { id: 'khatha', label: 'Khatha' },
];

export function BillsPage({
  selectedDate,
  todayDate,
  search,
  paymentFilter,
  billsData,
  loading,
  error,
  onChangeDate,
  onSearchChange,
  onPaymentFilterChange,
  onOpenNewBill,
  onViewBill,
  onEditBill,
  onDeleteBill,
  onRefresh,
}: BillsPageProps) {
  const canCreate = selectedDate === todayDate;
  const bills = billsData?.bills || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#17251C]">
              Bills
            </h1>
            <p className="text-sm text-[#647067] mt-0.5">
              Date-wise bill history with automatic daily sequence numbering.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenNewBill}
            disabled={!canCreate}
            className="hidden sm:inline-flex min-h-[46px] px-5 py-2.5 rounded-xl bg-[#166534] text-[#FFFFFF] text-sm font-semibold hover:bg-[#14532D] active:scale-[0.99] disabled:bg-[#D1DBD4] disabled:text-[#647067] transition-all items-center gap-2 whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            Add New Bill
          </button>
        </div>

        <DateSelector
          selectedDate={selectedDate}
          todayDate={todayDate}
          onChangeDate={onChangeDate}
        />

        {canCreate ? (
          <button
            type="button"
            onClick={onOpenNewBill}
            className="sm:hidden w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#166534] text-[#FFFFFF] text-sm font-semibold hover:bg-[#14532D] transition-colors flex items-center justify-center gap-2"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            Add New Bill
            {billsData?.nextBillNumber ? ` (#${billsData.nextBillNumber})` : ''}
          </button>
        ) : (
          <div className="rounded-xl border border-[#E5EDE7] bg-[#FFFFFF] px-4 py-3 flex items-center gap-2.5 text-xs sm:text-sm text-[#647067]">
            <Lock className="w-4 h-4 shrink-0 text-[#647067]" />
            <span>
              {selectedDate > todayDate
                ? 'Future dates cannot have bills created yet.'
                : 'Historical bills are read-only and cannot be created or edited.'}
            </span>
          </div>
        )}
      </div>

      {/* Search & Payment Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#647067] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search bill number or Khatha customer"
            aria-label="Search bills"
            className="w-full min-h-[44px] pl-10 pr-4 py-2 rounded-xl border border-[#E5EDE7] bg-[#FFFFFF] text-sm text-[#17251C] focus:outline-none focus:border-[#166534] focus:ring-2 focus:ring-[#22C55E]/20"
          />
        </div>

        <div
          role="tablist"
          aria-label="Filter bills by payment method"
          className="inline-flex items-center gap-1 p-1 rounded-xl border border-[#E5EDE7] bg-[#FFFFFF] self-start sm:self-auto"
        >
          {FILTER_OPTIONS.map((option) => {
            const active = paymentFilter === option.id;
            return (
              <button
                key={option.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onPaymentFilterChange(option.id)}
                className={`min-h-[36px] px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#166534] text-[#FFFFFF]'
                    : 'text-[#647067] hover:text-[#17251C] hover:bg-[#F6FAF7]'
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>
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

      {/* Results */}
      <div className="rounded-2xl border border-[#E5EDE7] bg-[#FFFFFF] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E5EDE7] flex items-center justify-between gap-3 text-xs sm:text-sm text-[#647067]">
          <span className="font-mono tabular-nums">
            {bills.length} {bills.length === 1 ? 'bill' : 'bills'} found
          </span>
          {canCreate && billsData?.nextBillNumber && (
            <span className="font-mono tabular-nums text-[#166534] font-medium">
              Next: Bill #{billsData.nextBillNumber}
            </span>
          )}
        </div>

        {loading && !billsData ? (
          <div className="divide-y divide-[#F0F5F1] px-5">
            {[1, 2, 3, 4].map((row) => (
              <div key={row} className="py-4 flex items-center justify-between gap-4">
                <div className="space-y-2">
                  <div className="h-4 w-24 rounded bg-[#EEF3EF] animate-pulse" />
                  <div className="h-3 w-48 rounded bg-[#F0F5F1] animate-pulse" />
                </div>
                <div className="h-5 w-20 rounded bg-[#EEF3EF] animate-pulse" />
              </div>
            ))}
          </div>
        ) : bills.length === 0 ? (
          <EmptyState
            icon={<ReceiptText className="w-6 h-6" />}
            title={
              search || paymentFilter !== 'all'
                ? 'No matching bills found'
                : canCreate
                  ? 'No bills created today'
                  : 'No bills recorded on this date'
            }
            description={
              search || paymentFilter !== 'all'
                ? 'Try clearing your search or choosing a different payment filter.'
                : canCreate
                  ? 'Create your first bill for today to start tracking daily sales.'
                  : 'Choose another date to inspect previous billing history.'
            }
            action={
              search || paymentFilter !== 'all' ? (
                <button
                  type="button"
                  onClick={() => {
                    onSearchChange('');
                    onPaymentFilterChange('all');
                  }}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl border border-[#E5EDE7] text-sm font-semibold text-[#17251C] hover:bg-[#F6FAF7] transition-colors"
                >
                  Clear Filters
                </button>
              ) : canCreate ? (
                <button
                  type="button"
                  onClick={onOpenNewBill}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#166534] text-[#FFFFFF] text-sm font-semibold hover:bg-[#14532D] transition-colors inline-flex items-center gap-2"
                >
                  <Plus className="w-4 h-4 stroke-[2.5]" />
                  Add New Bill
                </button>
              ) : undefined
            }
          />
        ) : (
          <>
            <div className="md:hidden p-4 space-y-3 bg-[#F6FAF7]/60">
              {bills.map((bill) => (
                <BillCard
                  key={bill.id}
                  bill={bill}
                  onView={onViewBill}
                  onEdit={onEditBill}
                  onDelete={onDeleteBill}
                />
              ))}
            </div>

            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[#E5EDE7] text-left text-xs font-semibold text-[#647067]">
                    <th className="py-3 pl-5 pr-3">Bill</th>
                    <th className="py-3 px-3">Time</th>
                    <th className="py-3 px-3">Items</th>
                    <th className="py-3 px-3">Payment breakdown</th>
                    <th className="py-3 px-3">Khatha customer</th>
                    <th className="py-3 px-3">Access</th>
                    <th className="py-3 px-3 text-right">Amount</th>
                    <th className="py-3 pl-3 pr-5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0F5F1]">
                  {bills.map((bill) => (
                    <tr key={bill.id} className="hover:bg-[#F6FAF7] transition-colors">
                      <td className="py-3.5 pl-5 pr-3 font-mono font-semibold tabular-nums text-[#17251C]">
                        #{bill.billNumber}
                      </td>
                      <td className="py-3.5 px-3 font-mono tabular-nums text-[#647067]">
                        {bill.displayTime}
                      </td>
                      <td className="py-3.5 px-3 font-mono tabular-nums text-[#17251C]">
                        {bill.itemCount}
                      </td>
                      <td className="py-3.5 px-3 font-mono text-xs tabular-nums text-[#647067]">
                        {getPaymentSummaryText(bill.payments)}
                      </td>
                      <td className="py-3.5 px-3 text-[#17251C]">
                        {bill.khathaCustomerName || <span className="text-[#94A39B]">—</span>}
                      </td>
                      <td className="py-3.5 px-3 text-xs whitespace-nowrap">
                        {bill.isEditable ? (
                          <span className="text-[#166534] font-medium">Editable</span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[#647067]">
                            <Lock className="w-3 h-3" />
                            Read-only
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono font-bold tabular-nums text-[#166534]">
                        {formatINR(bill.totalAmount)}
                      </td>
                      <td className="py-3.5 pl-3 pr-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => onViewBill(bill)}
                            className="text-xs font-semibold text-[#166534] hover:underline"
                          >
                            View
                          </button>
                          {bill.isEditable && (
                            <button
                              type="button"
                              onClick={() => onEditBill(bill)}
                              className="text-xs font-semibold text-[#17251C] hover:text-[#166534] hover:underline"
                            >
                              Edit
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onDeleteBill(bill)}
                            aria-label={`Delete Bill #${bill.billNumber}`}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#B91C1C] hover:text-[#991B1B] hover:underline"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
