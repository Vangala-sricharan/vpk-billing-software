import { ChevronRight, Lock, Pencil, Trash2 } from 'lucide-react';
import type { BillRecord } from '../types/billing';
import { formatINR, getPaymentSummaryText } from '../utils/format';

interface BillCardProps {
  bill: BillRecord;
  onView: (bill: BillRecord) => void;
  onEdit?: (bill: BillRecord) => void;
  onDelete?: (bill: BillRecord) => void;
}

export function BillCard({ bill, onView, onEdit, onDelete }: BillCardProps) {
  const paymentLine = getPaymentSummaryText(bill.payments);

  return (
    <div className="rounded-xl border border-[#E5EDE7] bg-[#FFFFFF] hover:border-[#C7D9CC] transition-colors p-4">
      <div className="flex items-start justify-between gap-3">
        <button
          type="button"
          onClick={() => onView(bill)}
          className="text-left flex-1 min-w-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#166534] rounded-md"
        >
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-sm sm:text-base font-bold text-[#17251C] font-mono tabular-nums">
              Bill #{bill.billNumber}
            </span>
            <span className="text-base sm:text-lg font-bold text-[#166534] font-mono tabular-nums shrink-0">
              {formatINR(bill.totalAmount)}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs sm:text-sm text-[#647067] mt-1">
            <span className="font-mono tabular-nums">{bill.displayTime}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              {bill.itemCount} {bill.itemCount === 1 ? 'item' : 'items'}
            </span>
            {bill.khathaCustomerName && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#17251C] font-medium truncate max-w-[180px]">
                  {bill.khathaCustomerName}
                </span>
              </>
            )}
          </div>

          {paymentLine && (
            <p className="text-xs text-[#647067] font-mono tabular-nums mt-2">
              {paymentLine}
            </p>
          )}
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 mt-3 pt-3 border-t border-[#F0F5F1]">
        {bill.isEditable ? (
          <span className="text-xs font-medium text-[#166534]">Editable today</span>
        ) : (
          <span className="inline-flex items-center gap-1 text-xs font-medium text-[#647067]">
            <Lock className="w-3 h-3" />
            Read-only
          </span>
        )}

        <div className="flex items-center gap-1.5">
          {bill.isEditable && onEdit && (
            <button
              type="button"
              onClick={() => onEdit(bill)}
              className="min-h-[36px] px-2.5 py-1.5 rounded-lg border border-[#E5EDE7] text-xs font-semibold text-[#17251C] hover:bg-[#F0FDF4] hover:border-[#BBF7D0] hover:text-[#166534] transition-colors inline-flex items-center gap-1 whitespace-nowrap"
            >
              <Pencil className="w-3.5 h-3.5" />
              Edit
            </button>
          )}
          {onDelete && (
            <button
              type="button"
              onClick={() => onDelete(bill)}
              aria-label={`Delete Bill #${bill.billNumber}`}
              className="min-h-[36px] px-2.5 py-1.5 rounded-lg border border-[#FEE2E2] text-xs font-semibold text-[#B91C1C] hover:bg-[#FEF2F2] hover:border-[#FECACA] transition-colors inline-flex items-center gap-1 whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete
            </button>
          )}
          <button
            type="button"
            onClick={() => onView(bill)}
            className="min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#166534] hover:bg-[#F0FDF4] transition-colors inline-flex items-center gap-0.5 whitespace-nowrap"
          >
            Details
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
