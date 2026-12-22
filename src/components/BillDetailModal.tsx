import { useEffect } from 'react';
import { X, Lock, Pencil, Trash2 } from 'lucide-react';
import type { BillRecord } from '../types/billing';
import { formatINRExact } from '../utils/format';

interface BillDetailModalProps {
  bill: BillRecord | null;
  onClose: () => void;
  onEdit: (bill: BillRecord) => void;
  onDelete?: (bill: BillRecord) => void;
}

export function BillDetailModal({ bill, onClose, onEdit, onDelete }: BillDetailModalProps) {
  useEffect(() => {
    if (!bill) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [bill, onClose]);

  if (!bill) return null;

  const paymentRows = [
    { label: 'Cash', enabled: bill.payments.cash.enabled, amount: bill.payments.cash.amount },
    { label: 'UPI', enabled: bill.payments.upi.enabled, amount: bill.payments.upi.amount },
    { label: 'Khatha', enabled: bill.payments.khatha.enabled, amount: bill.payments.khatha.amount },
  ].filter((row) => row.enabled && row.amount > 0);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#17251C]/40 backdrop-blur-[1px] sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bill-detail-title"
    >
      <div className="w-full sm:max-w-md bg-[#FFFFFF] rounded-t-3xl sm:rounded-2xl border border-[#E5EDE7] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E5EDE7] flex items-center justify-between gap-4">
          <div>
            <h2 id="bill-detail-title" className="text-lg font-bold text-[#17251C] font-mono tabular-nums">
              Bill #{bill.billNumber}
            </h2>
            <p className="text-xs text-[#647067] mt-0.5">
              {bill.displayDate} · <span className="font-mono tabular-nums">{bill.displayTime}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center text-[#647067] hover:text-[#17251C] hover:bg-[#F6FAF7] transition-colors"
            aria-label="Close bill details"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-5 py-5 space-y-5">
          <div className="flex items-baseline justify-between gap-4 pb-4 border-b border-[#E5EDE7]">
            <div>
              <p className="text-xs font-medium text-[#647067]">Total bill amount</p>
              <p className="text-3xl font-bold font-mono tabular-nums text-[#166534] mt-1">
                {formatINRExact(bill.totalAmount)}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs font-medium text-[#647067]">Items</p>
              <p className="text-xl font-bold font-mono tabular-nums text-[#17251C] mt-1">
                {bill.itemCount}
              </p>
            </div>
          </div>

          <div>
            <h3 className="text-xs font-semibold text-[#647067] mb-2">Payment breakdown</h3>
            <div className="divide-y divide-[#F0F5F1] rounded-xl border border-[#E5EDE7]">
              {paymentRows.length > 0 ? (
                paymentRows.map((row) => (
                  <div key={row.label} className="px-4 py-3 flex items-center justify-between text-sm">
                    <span className="font-medium text-[#17251C]">{row.label}</span>
                    <span className="font-mono font-semibold tabular-nums text-[#17251C]">
                      {formatINRExact(row.amount)}
                    </span>
                  </div>
                ))
              ) : (
                <div className="px-4 py-3 flex items-center justify-between text-sm">
                  <span className="font-medium text-[#647067]">Unspecified / Not Recorded</span>
                  <span className="font-mono font-semibold tabular-nums text-[#17251C]">
                    {formatINRExact(bill.totalAmount)}
                  </span>
                </div>
              )}
            </div>
          </div>

          {bill.khathaCustomerName && (
            <div className="flex items-center justify-between gap-3 text-sm pt-1">
              <span className="text-[#647067]">Khatha customer</span>
              <span className="font-semibold text-[#17251C] text-right">{bill.khathaCustomerName}</span>
            </div>
          )}

          {bill.notes && (
            <div className="text-sm pt-1">
              <p className="text-xs font-medium text-[#647067] mb-1">Note</p>
              <p className="text-[#17251C] leading-relaxed">{bill.notes}</p>
            </div>
          )}

          <div className="pt-2 flex items-center justify-between gap-3 border-t border-[#E5EDE7]">
            {bill.isEditable ? (
              <span className="text-xs font-medium text-[#166534]">Editable (today’s bill)</span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#647067]">
                <Lock className="w-3.5 h-3.5" />
                Read-only (previous date)
              </span>
            )}
          </div>

          <div className="flex items-center gap-2.5 pb-safe">
            {onDelete && (
              <button
                type="button"
                onClick={() => onDelete(bill)}
                aria-label={`Delete Bill #${bill.billNumber}`}
                className="min-h-[46px] px-4 py-2.5 rounded-xl border border-[#FEE2E2] bg-[#FFFFFF] text-sm font-semibold text-[#B91C1C] hover:bg-[#FEF2F2] hover:border-[#FECACA] transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <Trash2 className="w-4 h-4 shrink-0" />
                Delete
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="flex-1 min-h-[46px] px-4 py-2.5 rounded-xl border border-[#E5EDE7] text-sm font-semibold text-[#17251C] hover:bg-[#F6FAF7] transition-colors"
            >
              Close
            </button>
            {bill.isEditable && (
              <button
                type="button"
                onClick={() => onEdit(bill)}
                className="flex-1 min-h-[46px] px-4 py-2.5 rounded-xl bg-[#166534] text-[#FFFFFF] text-sm font-semibold hover:bg-[#14532D] transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <Pencil className="w-4 h-4" />
                Edit Bill
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
