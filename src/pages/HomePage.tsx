import { Plus, ReceiptText, ArrowRight, AlertCircle, RefreshCw, Trash2 } from 'lucide-react';
import { DateSelector } from '../components/DateSelector';
import { KpiStrip } from '../components/KpiStrip';
import { BillCard } from '../components/BillCard';
import { EmptyState } from '../components/EmptyState';
import type { BillRecord, DashboardResponse } from '../types/billing';
import { formatINR, getPaymentSummaryText } from '../utils/format';

interface HomePageProps {
  selectedDate: string;
  todayDate: string;
  dashboard: DashboardResponse | null;
  loading: boolean;
  error: string | null;
  onChangeDate: (date: string) => void;
  onOpenNewBill: () => void;
  onViewBill: (bill: BillRecord) => void;
  onEditBill: (bill: BillRecord) => void;
  onDeleteBill: (bill: BillRecord) => void;
  onViewAllBills: () => void;
  onRefresh: () => void;
}

const EMPTY_SUMMARY = {
  totalSales: 0,
  cashCollection: 0,
  upiCollection: 0,
  khathaCollection: 0,
  totalBills: 0,
  totalItems: 0,
};

export function HomePage({
  selectedDate,
  todayDate,
  dashboard,
  loading,
  error,
  onChangeDate,
  onOpenNewBill,
  onViewBill,
  onEditBill,
  onDeleteBill,
  onViewAllBills,
  onRefresh,
}: HomePageProps) {
  const canCreate = selectedDate === todayDate;
  const recentBills = dashboard?.recentBills || [];

  return (
    <div className="space-y-6">
      {/* Page Header & Date Picker */}
      <div className="flex flex-col gap-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#17251C]">
              Praveen Billing Software
            </h1>
            <p className="text-sm text-[#647067] mt-0.5">
              Simple shop billing management for daily sales, Cash and UPI payments, Khatha records, and business reports.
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

        {/* Prominent Mobile Add New Bill CTA */}
        <button
          type="button"
          onClick={onOpenNewBill}
          disabled={!canCreate}
          className="sm:hidden w-full min-h-[52px] px-5 py-3 rounded-xl bg-[#166534] text-[#FFFFFF] text-base font-semibold hover:bg-[#14532D] active:scale-[0.99] disabled:bg-[#D1DBD4] disabled:text-[#647067] transition-all flex items-center justify-center gap-2"
        >
          <Plus className="w-5 h-5 stroke-[2.5]" />
          {canCreate ? 'Add New Bill' : 'Switch to Today to Add Bill'}
        </button>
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

      {/* Daily Summary KPIs */}
      <KpiStrip summary={dashboard?.summary || EMPTY_SUMMARY} loading={loading && !dashboard} />

      {/* Recent Bills Section */}
      <section className="rounded-2xl border border-[#E5EDE7] bg-[#FFFFFF] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E5EDE7] flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#17251C]">Recent bills</h2>
            <p className="text-xs text-[#647067] mt-0.5 font-mono tabular-nums">
              {canCreate && dashboard?.nextBillNumber
                ? `Next bill number: #${dashboard.nextBillNumber}`
                : `${recentBills.length} shown for selected date`}
            </p>
          </div>
          <button
            type="button"
            onClick={onViewAllBills}
            className="min-h-[40px] px-3 py-1.5 rounded-lg text-sm font-semibold text-[#166534] hover:bg-[#F0FDF4] transition-colors inline-flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            View all
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {loading && !dashboard ? (
          <div className="divide-y divide-[#F0F5F1] px-5">
            {[1, 2, 3].map((row) => (
              <div key={row} className="py-4 flex items-center justify-between gap-4">
                <div className="space-y-2">
                  <div className="h-4 w-24 rounded bg-[#EEF3EF] animate-pulse" />
                  <div className="h-3 w-44 rounded bg-[#F0F5F1] animate-pulse" />
                </div>
                <div className="h-5 w-20 rounded bg-[#EEF3EF] animate-pulse" />
              </div>
            ))}
          </div>
        ) : recentBills.length === 0 ? (
          <EmptyState
            icon={<ReceiptText className="w-6 h-6" />}
            title={canCreate ? 'No bills recorded today yet' : 'No bills for this date'}
            description={
              canCreate
                ? 'Start by adding your first bill. Bill numbering automatically begins at #1 each day.'
                : 'Select another date using the date picker or return to today to create a new bill.'
            }
            action={
              canCreate ? (
                <button
                  type="button"
                  onClick={onOpenNewBill}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#166534] text-[#FFFFFF] text-sm font-semibold hover:bg-[#14532D] transition-colors inline-flex items-center gap-2"
                >
                  <Plus className="w-4 h-4 stroke-[2.5]" />
                  Add First Bill
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onChangeDate(todayDate)}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl border border-[#E5EDE7] text-sm font-semibold text-[#166534] hover:bg-[#F0FDF4] transition-colors"
                >
                  Go to Today
                </button>
              )
            }
          />
        ) : (
          <>
            {/* Mobile card list */}
            <div className="md:hidden p-4 space-y-3 bg-[#F6FAF7]/60">
              {recentBills.map((bill) => (
                <BillCard
                  key={bill.id}
                  bill={bill}
                  onView={onViewBill}
                  onEdit={onEditBill}
                  onDelete={onDeleteBill}
                />
              ))}
            </div>

            {/* Desktop compact data table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[#E5EDE7] text-left text-xs font-semibold text-[#647067]">
                    <th className="py-3 pl-5 pr-3">Bill</th>
                    <th className="py-3 px-3">Time</th>
                    <th className="py-3 px-3">Items</th>
                    <th className="py-3 px-3">Payments</th>
                    <th className="py-3 px-3">Khatha customer</th>
                    <th className="py-3 px-3 text-right">Amount</th>
                    <th className="py-3 pl-3 pr-5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0F5F1]">
                  {recentBills.map((bill) => (
                    <tr
                      key={bill.id}
                      className="hover:bg-[#F6FAF7] transition-colors"
                    >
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
      </section>

      {/* Product Overview */}
      <section
        aria-labelledby="about-billing-heading"
        className="rounded-2xl border border-[#E5EDE7] bg-[#FFFFFF] p-5 sm:p-6"
      >
        <h2 id="about-billing-heading" className="text-base font-bold text-[#17251C]">
          Core Billing Capabilities
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mt-4 text-sm text-[#647067]">
          <div>
            <h3 className="font-semibold text-[#17251C]">Shop Billing Management</h3>
            <p className="mt-1">
              Record daily retail bills quickly with date-based bill numbering, editing, and deletion.
            </p>
          </div>
          <div>
            <h3 className="font-semibold text-[#17251C]">Daily Sales Tracking</h3>
            <p className="mt-1">
              Review daily sales totals, bill counts, item counts, and recent transactions by date.
            </p>
          </div>
          <div>
            <h3 className="font-semibold text-[#17251C]">Cash and UPI Payment Tracking</h3>
            <p className="mt-1">
              Monitor Cash, UPI, split, and unspecified payments with clear daily reconciliation.
            </p>
          </div>
          <div>
            <h3 className="font-semibold text-[#17251C]">Khatha Management</h3>
            <p className="mt-1">
              Maintain customer Khatha credit records and review recorded entries by customer.
            </p>
          </div>
          <div>
            <h3 className="font-semibold text-[#17251C]">Daily and Monthly Reports</h3>
            <p className="mt-1">
              Inspect calendar-accurate daily, weekly comparison, and monthly sales analytics.
            </p>
          </div>
          <div>
            <h3 className="font-semibold text-[#17251C]">PDF Report Generation</h3>
            <p className="mt-1">
              Export clean daily, monthly, weekly comparison, and Khatha summary reports as PDFs.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
