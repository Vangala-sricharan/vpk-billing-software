import { useEffect } from 'react';
import { AlertTriangle, Trash2, X } from 'lucide-react';
import type { BillRecord } from '../types/billing';
import { formatINRExact } from '../utils/format';

interface DeleteBillModalProps {
  bill: BillRecord | null;
  deleting: boolean;
  error: string | null;
  onCancel: () => void;
  onConfirm: (bill: BillRecord) => Promise<void>;
}

export function DeleteBillModal({
  bill,
  deleting,
  error,
  onCancel,
  onConfirm,
}: DeleteBillModalProps) {
  useEffect(() => {
    if (!bill) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !deleting) {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [bill, deleting, onCancel]);

  if (!bill) return null;

  const hasKhatha = bill.payments.khatha.enabled && bill.payments.khatha.amount > 0;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-[#17251C]/45 backdrop-blur-[1px] sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-bill-title"
    >
      <div className="w-full sm:max-w-md bg-[#FFFFFF] rounded-t-3xl sm:rounded-2xl border border-[#E5EDE7] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E5EDE7] flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-[#FEF2F2] text-[#B91C1C] flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <h2 id="delete-bill-title" className="text-base sm:text-lg font-bold text-[#17251C]">
              Delete Bill #{bill.billNumber}
            </h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={deleting}
            className="min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center text-[#647067] hover:text-[#17251C] hover:bg-[#F6FAF7] transition-colors"
            aria-label="Close delete confirmation"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-5 py-5 space-y-4">
          <div className="rounded-xl border border-[#E5EDE7] bg-[#F6FAF7] divide-y divide-[#E5EDE7] text-sm">
            <div className="px-4 py-2.5 flex items-center justify-between gap-3">
              <span className="text-[#647067]">Bill number</span>
              <span className="font-mono font-bold tabular-nums text-[#17251C]">
                #{bill.billNumber}
              </span>
            </div>
            <div className="px-4 py-2.5 flex items-center justify-between gap-3">
              <span className="text-[#647067]">Bill date</span>
              <span className="font-medium text-[#17251C]">{bill.displayDate}</span>
            </div>
            <div className="px-4 py-2.5 flex items-center justify-between gap-3">
              <span className="text-[#647067]">Total amount</span>
              <span className="font-mono font-bold tabular-nums text-[#166534]">
                {formatINRExact(bill.totalAmount)}
              </span>
            </div>
          </div>

          <p className="text-sm text-[#17251C] leading-relaxed">
            Are you sure you want to permanently delete this bill? This action cannot be undone.
          </p>

          {hasKhatha && (
            <p className="text-xs text-[#647067] leading-relaxed">
              The linked Khatha entry of{' '}
              <span className="font-mono font-semibold text-[#17251C]">
                {formatINRExact(bill.payments.khatha.amount)}
              </span>
              {bill.khathaCustomerName ? ` for ${bill.khathaCustomerName}` : ''} will also be removed.
            </p>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-sm text-[#991B1B]"
            >
              {error}
            </div>
          )}

          <div className="flex items-center gap-3 pt-1 pb-safe">
            <button
              type="button"
              onClick={onCancel}
              disabled={deleting}
              className="flex-1 min-h-[48px] px-4 py-2.5 rounded-xl border border-[#E5EDE7] bg-[#FFFFFF] text-sm font-semibold text-[#17251C] hover:bg-[#F6FAF7] disabled:opacity-60 transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => onConfirm(bill)}
              disabled={deleting}
              className="flex-[1.35] min-h-[48px] px-4 py-2.5 rounded-xl bg-[#B91C1C] text-[#FFFFFF] text-sm font-semibold hover:bg-[#991B1B] active:scale-[0.99] disabled:opacity-60 transition-all inline-flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <Trash2 className="w-4 h-4 shrink-0" />
              {deleting ? 'Deleting...' : 'Delete Permanently'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
