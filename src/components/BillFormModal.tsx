import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { X, AlertCircle, CheckCircle2 } from 'lucide-react';
import type { BillFormPayload, BillRecord } from '../types/billing';
import { formatDateLong, formatINRExact, getCurrentISTTimeLabel, parsePaise } from '../utils/format';

interface BillFormModalProps {
  open: boolean;
  mode: 'create' | 'edit';
  todayDate: string;
  nextBillNumber: number;
  editingBill: BillRecord | null;
  submitting: boolean;
  serverError: string | null;
  onClose: () => void;
  onSubmit: (payload: BillFormPayload) => Promise<void>;
}

function generateRequestId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `req_${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
}

function toInputString(val: number): string {
  if (!val || val <= 0) return '';
  return Number.isInteger(val) ? String(val) : val.toFixed(2);
}

export function BillFormModal({
  open,
  mode,
  todayDate,
  nextBillNumber,
  editingBill,
  submitting,
  serverError,
  onClose,
  onSubmit,
}: BillFormModalProps) {
  const [totalAmount, setTotalAmount] = useState('');
  const [itemCount, setItemCount] = useState('1');

  const [cashEnabled, setCashEnabled] = useState(false);
  const [cashAmount, setCashAmount] = useState('');

  const [upiEnabled, setUpiEnabled] = useState(false);
  const [upiAmount, setUpiAmount] = useState('');

  const [khathaEnabled, setKhathaEnabled] = useState(false);
  const [khathaAmount, setKhathaAmount] = useState('');
  // Preserve any existing customer name silently when editing a historical Khatha bill.
  // Customer name is NOT required or requested for new Khatha bills.
  const [preservedKhathaCustomer, setPreservedKhathaCustomer] = useState('');

  const [notes, setNotes] = useState('');
  const [requestId, setRequestId] = useState('');
  const [clockLabel, setClockLabel] = useState(getCurrentISTTimeLabel());
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (!open) return;

    setTouched(false);
    setClockLabel(getCurrentISTTimeLabel());

    if (mode === 'edit' && editingBill) {
      setTotalAmount(toInputString(editingBill.totalAmount));
      setItemCount(String(editingBill.itemCount));
      setCashEnabled(editingBill.payments.cash.enabled);
      setCashAmount(toInputString(editingBill.payments.cash.amount));
      setUpiEnabled(editingBill.payments.upi.enabled);
      setUpiAmount(toInputString(editingBill.payments.upi.amount));
      setKhathaEnabled(editingBill.payments.khatha.enabled);
      setKhathaAmount(toInputString(editingBill.payments.khatha.amount));
      setPreservedKhathaCustomer(editingBill.khathaCustomerName || '');
      setNotes(editingBill.notes || '');
      setRequestId('');
    } else {
      setTotalAmount('');
      setItemCount('1');
      setCashEnabled(false);
      setCashAmount('');
      setUpiEnabled(false);
      setUpiAmount('');
      setKhathaEnabled(false);
      setKhathaAmount('');
      setPreservedKhathaCustomer('');
      setNotes('');
      setRequestId(generateRequestId());
    }
  }, [open, mode, editingBill]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, submitting, onClose]);

  const validation = useMemo(() => {
    const errors: Record<string, string> = {};
    const totalPaise = parsePaise(totalAmount);

    if (totalPaise === null || totalPaise <= 0) {
      errors.totalAmount = 'Enter a total bill amount greater than ₹0.';
    }

    const parsedItems = itemCount.trim() === '' ? NaN : Number(itemCount.trim());
    if (!Number.isInteger(parsedItems) || parsedItems <= 0) {
      errors.itemCount = 'Items must be a positive whole number.';
    }

    const anyPaymentSelected = cashEnabled || upiEnabled || khathaEnabled;

    const cashPaise = cashEnabled ? parsePaise(cashAmount) : 0;
    const upiPaise = upiEnabled ? parsePaise(upiAmount) : 0;
    const khathaPaise = khathaEnabled ? parsePaise(khathaAmount) : 0;

    if (cashEnabled && (cashPaise === null || cashPaise <= 0)) {
      errors.cash = 'Enter a positive Cash amount.';
    }
    if (upiEnabled && (upiPaise === null || upiPaise <= 0)) {
      errors.upi = 'Enter a positive UPI amount.';
    }
    if (khathaEnabled && (khathaPaise === null || khathaPaise <= 0)) {
      errors.khatha = 'Enter a positive Khatha amount.';
    }

    const allocatedPaise =
      (cashPaise && cashPaise > 0 ? cashPaise : 0) +
      (upiPaise && upiPaise > 0 ? upiPaise : 0) +
      (khathaPaise && khathaPaise > 0 ? khathaPaise : 0);

    const remainingPaise = (totalPaise ?? 0) - allocatedPaise;

    // Only enforce exact payment allocation when at least one payment method is selected
    if (anyPaymentSelected && totalPaise !== null && totalPaise > 0 && remainingPaise !== 0) {
      errors.balance =
        remainingPaise > 0
          ? `Remaining balance: ${formatINRExact(remainingPaise / 100)}`
          : `Over-allocated by: ${formatINRExact(Math.abs(remainingPaise) / 100)}`;
    }

    const isValid = Object.keys(errors).length === 0;
    return {
      isValid,
      errors,
      anyPaymentSelected,
      totalPaise: totalPaise ?? 0,
      cashPaise: cashPaise ?? 0,
      upiPaise: upiPaise ?? 0,
      khathaPaise: khathaPaise ?? 0,
      allocatedPaise,
      remainingPaise,
      itemCount: Number.isInteger(parsedItems) ? parsedItems : 0,
    };
  }, [totalAmount, itemCount, cashEnabled, cashAmount, upiEnabled, upiAmount, khathaEnabled, khathaAmount]);

  if (!open) return null;

  const billDisplayNumber = mode === 'edit' && editingBill ? editingBill.billNumber : nextBillNumber;

  const fillRemainingFor = (method: 'cash' | 'upi' | 'khatha') => {
    const totalPaise = parsePaise(totalAmount) ?? 0;
    if (totalPaise <= 0) return;

    const otherPaise =
      (method !== 'cash' && cashEnabled ? Math.max(0, parsePaise(cashAmount) ?? 0) : 0) +
      (method !== 'upi' && upiEnabled ? Math.max(0, parsePaise(upiAmount) ?? 0) : 0) +
      (method !== 'khatha' && khathaEnabled ? Math.max(0, parsePaise(khathaAmount) ?? 0) : 0);

    const neededPaise = Math.max(0, totalPaise - otherPaise);
    const val = neededPaise > 0 ? toInputString(neededPaise / 100) : '';

    if (method === 'cash') {
      setCashEnabled(true);
      setCashAmount(val);
    } else if (method === 'upi') {
      setUpiEnabled(true);
      setUpiAmount(val);
    } else {
      setKhathaEnabled(true);
      setKhathaAmount(val);
    }
  };

  const handleToggleMethod = (method: 'cash' | 'upi' | 'khatha', checked: boolean) => {
    if (method === 'cash') {
      setCashEnabled(checked);
      if (!checked) {
        setCashAmount('');
      } else if (!cashAmount && validation.remainingPaise > 0) {
        setCashAmount(toInputString(validation.remainingPaise / 100));
      }
    } else if (method === 'upi') {
      setUpiEnabled(checked);
      if (!checked) {
        setUpiAmount('');
      } else if (!upiAmount && validation.remainingPaise > 0) {
        setUpiAmount(toInputString(validation.remainingPaise / 100));
      }
    } else {
      setKhathaEnabled(checked);
      if (!checked) {
        setKhathaAmount('');
      } else if (!khathaAmount && validation.remainingPaise > 0) {
        setKhathaAmount(toInputString(validation.remainingPaise / 100));
      }
    }
  };

  const handleTotalChange = (next: string) => {
    setTotalAmount(next);
    // Keep single selected payment method synced automatically for fast counter billing
    if (mode === 'create') {
      if (cashEnabled && !upiEnabled && !khathaEnabled) {
        setCashAmount(next);
      } else if (upiEnabled && !cashEnabled && !khathaEnabled) {
        setUpiAmount(next);
      } else if (khathaEnabled && !cashEnabled && !upiEnabled) {
        setKhathaAmount(next);
      }
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (!validation.isValid || submitting) return;

    const payload: BillFormPayload = {
      businessDate: mode === 'create' ? todayDate : editingBill?.businessDate,
      totalAmount: Number((validation.totalPaise / 100).toFixed(2)),
      itemCount: validation.itemCount,
      payments: {
        cash: {
          enabled: cashEnabled,
          amount: cashEnabled ? Number((validation.cashPaise / 100).toFixed(2)) : 0,
        },
        upi: {
          enabled: upiEnabled,
          amount: upiEnabled ? Number((validation.upiPaise / 100).toFixed(2)) : 0,
        },
        khatha: {
          enabled: khathaEnabled,
          amount: khathaEnabled ? Number((validation.khathaPaise / 100).toFixed(2)) : 0,
        },
      },
      khathaCustomerName: khathaEnabled ? preservedKhathaCustomer : '',
      notes: notes.trim(),
      ...(mode === 'create' && requestId ? { clientRequestId: requestId } : {}),
    };

    await onSubmit(payload);
  };

  const isBalanced = validation.anyPaymentSelected && validation.totalPaise > 0 && validation.remainingPaise === 0;
  const isOver = validation.anyPaymentSelected && validation.totalPaise > 0 && validation.remainingPaise < 0;
  const isUnspecifiedQuickEntry = !validation.anyPaymentSelected;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#17251C]/40 backdrop-blur-[1px] sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bill-form-title"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full sm:max-w-lg max-h-[94vh] bg-[#FFFFFF] rounded-t-3xl sm:rounded-2xl border border-[#E5EDE7] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#E5EDE7] flex items-center justify-between gap-4 shrink-0">
          <div>
            <h2 id="bill-form-title" className="text-lg font-bold text-[#17251C]">
              {mode === 'edit' ? `Edit Bill #${billDisplayNumber}` : 'New Bill'}
            </h2>
            <p className="text-xs text-[#647067] font-mono tabular-nums mt-0.5">
              Bill #{billDisplayNumber} · {formatDateLong(mode === 'edit' && editingBill ? editingBill.businessDate : todayDate)} ·{' '}
              {mode === 'edit' && editingBill ? editingBill.displayTime : `${clockLabel} IST`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center text-[#647067] hover:text-[#17251C] hover:bg-[#F6FAF7] transition-colors"
            aria-label="Close bill form"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
          {serverError && (
            <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 flex items-start gap-2.5 text-sm text-[#991B1B]">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{serverError}</span>
            </div>
          )}

          {/* Total Bill Amount & Item Count */}
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-4">
            <div className="sm:col-span-3">
              <label htmlFor="bill-total" className="block text-sm font-semibold text-[#17251C] mb-1.5">
                Total bill amount (₹)
              </label>
              <input
                id="bill-total"
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0"
                placeholder="0"
                autoFocus
                value={totalAmount}
                onChange={(e) => handleTotalChange(e.target.value)}
                className="w-full min-h-[52px] px-4 py-2.5 rounded-xl border border-[#E5EDE7] bg-[#FFFFFF] text-2xl font-bold font-mono tabular-nums text-[#17251C] focus:outline-none focus:border-[#166534] focus:ring-2 focus:ring-[#22C55E]/20"
              />
              {touched && validation.errors.totalAmount && (
                <p className="text-xs text-[#B91C1C] mt-1">{validation.errors.totalAmount}</p>
              )}
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="bill-items" className="block text-sm font-semibold text-[#17251C] mb-1.5">
                Items
              </label>
              <input
                id="bill-items"
                type="number"
                inputMode="numeric"
                step="1"
                min="1"
                value={itemCount}
                onChange={(e) => setItemCount(e.target.value)}
                className="w-full min-h-[52px] px-3.5 py-2.5 rounded-xl border border-[#E5EDE7] bg-[#FFFFFF] text-xl font-bold font-mono tabular-nums text-[#17251C] focus:outline-none focus:border-[#166534] focus:ring-2 focus:ring-[#22C55E]/20"
              />
              {touched && validation.errors.itemCount && (
                <p className="text-xs text-[#B91C1C] mt-1">{validation.errors.itemCount}</p>
              )}
            </div>
          </div>

          {/* Optional Payment Method Section (Cash, UPI & Khatha) */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <span className="text-sm font-semibold text-[#17251C]">
                Payment method <span className="font-normal text-[#647067]">(optional)</span>
              </span>
              <span className="text-xs text-[#647067]">Leave unchecked for quick entry</span>
            </div>

            <div className="divide-y divide-[#E5EDE7] rounded-xl border border-[#E5EDE7] bg-[#FFFFFF]">
              {/* Cash */}
              <div className="p-3.5">
                <div className="flex items-center justify-between gap-3">
                  <label className="flex items-center gap-3 min-h-[42px] cursor-pointer flex-1 select-none">
                    <input
                      type="checkbox"
                      checked={cashEnabled}
                      onChange={(e) => handleToggleMethod('cash', e.target.checked)}
                      className="w-5 h-5 rounded accent-[#166534] cursor-pointer"
                    />
                    <span className="text-sm font-semibold text-[#17251C]">Cash</span>
                  </label>

                  {cashEnabled ? (
                    <div className="flex items-center gap-2">
                      {validation.remainingPaise > 0 && (
                        <button
                          type="button"
                          onClick={() => fillRemainingFor('cash')}
                          className="text-xs font-medium text-[#166534] hover:underline whitespace-nowrap"
                        >
                          Fill rest
                        </button>
                      )}
                      <input
                        type="number"
                        inputMode="decimal"
                        step="0.01"
                        min="0"
                        placeholder="0.00"
                        aria-label="Cash amount"
                        value={cashAmount}
                        onChange={(e) => setCashAmount(e.target.value)}
                        className="w-32 min-h-[44px] px-3 py-2 rounded-lg border border-[#E5EDE7] text-right font-mono tabular-nums text-sm font-semibold text-[#17251C] focus:outline-none focus:border-[#166534] focus:ring-2 focus:ring-[#22C55E]/20"
                      />
                    </div>
                  ) : (
                    validation.totalPaise > 0 &&
                    validation.remainingPaise > 0 && (
                      <button
                        type="button"
                        onClick={() => fillRemainingFor('cash')}
                        className="text-xs font-medium text-[#166534] hover:underline whitespace-nowrap"
                      >
                        Full {formatINRExact(validation.remainingPaise / 100)}
                      </button>
                    )
                  )}
                </div>
                {cashEnabled && touched && validation.errors.cash && (
                  <p className="text-xs text-[#B91C1C] mt-1 pl-8">{validation.errors.cash}</p>
                )}
              </div>

              {/* UPI */}
              <div className="p-3.5">
                <div className="flex items-center justify-between gap-3">
                  <label className="flex items-center gap-3 min-h-[42px] cursor-pointer flex-1 select-none">
                    <input
                      type="checkbox"
                      checked={upiEnabled}
                      onChange={(e) => handleToggleMethod('upi', e.target.checked)}
                      className="w-5 h-5 rounded accent-[#166534] cursor-pointer"
                    />
                    <span className="text-sm font-semibold text-[#17251C]">UPI</span>
                  </label>

                  {upiEnabled ? (
                    <div className="flex items-center gap-2">
                      {validation.remainingPaise > 0 && (
                        <button
                          type="button"
                          onClick={() => fillRemainingFor('upi')}
                          className="text-xs font-medium text-[#166534] hover:underline whitespace-nowrap"
                        >
                          Fill rest
                        </button>
                      )}
                      <input
                        type="number"
                        inputMode="decimal"
                        step="0.01"
                        min="0"
                        placeholder="0.00"
                        aria-label="UPI amount"
                        value={upiAmount}
                        onChange={(e) => setUpiAmount(e.target.value)}
                        className="w-32 min-h-[44px] px-3 py-2 rounded-lg border border-[#E5EDE7] text-right font-mono tabular-nums text-sm font-semibold text-[#17251C] focus:outline-none focus:border-[#166534] focus:ring-2 focus:ring-[#22C55E]/20"
                      />
                    </div>
                  ) : (
                    validation.totalPaise > 0 &&
                    validation.remainingPaise > 0 && (
                      <button
                        type="button"
                        onClick={() => fillRemainingFor('upi')}
                        className="text-xs font-medium text-[#166534] hover:underline whitespace-nowrap"
                      >
                        Full {formatINRExact(validation.remainingPaise / 100)}
                      </button>
                    )
                  )}
                </div>
                {upiEnabled && touched && validation.errors.upi && (
                  <p className="text-xs text-[#B91C1C] mt-1 pl-8">{validation.errors.upi}</p>
                )}
              </div>

              {/* Khatha */}
              <div className="p-3.5">
                <div className="flex items-center justify-between gap-3">
                  <label className="flex items-center gap-3 min-h-[42px] cursor-pointer flex-1 select-none">
                    <input
                      type="checkbox"
                      checked={khathaEnabled}
                      onChange={(e) => handleToggleMethod('khatha', e.target.checked)}
                      className="w-5 h-5 rounded accent-[#166534] cursor-pointer"
                    />
                    <span className="text-sm font-semibold text-[#17251C]">Khatha</span>
                  </label>

                  {khathaEnabled ? (
                    <div className="flex items-center gap-2">
                      {validation.remainingPaise > 0 && (
                        <button
                          type="button"
                          onClick={() => fillRemainingFor('khatha')}
                          className="text-xs font-medium text-[#166534] hover:underline whitespace-nowrap"
                        >
                          Fill rest
                        </button>
                      )}
                      <input
                        type="number"
                        inputMode="decimal"
                        step="0.01"
                        min="0"
                        placeholder="0.00"
                        aria-label="Khatha amount"
                        value={khathaAmount}
                        onChange={(e) => setKhathaAmount(e.target.value)}
                        className="w-32 min-h-[44px] px-3 py-2 rounded-lg border border-[#E5EDE7] text-right font-mono tabular-nums text-sm font-semibold text-[#17251C] focus:outline-none focus:border-[#166534] focus:ring-2 focus:ring-[#22C55E]/20"
                      />
                    </div>
                  ) : (
                    validation.totalPaise > 0 &&
                    validation.remainingPaise > 0 && (
                      <button
                        type="button"
                        onClick={() => fillRemainingFor('khatha')}
                        className="text-xs font-medium text-[#166534] hover:underline whitespace-nowrap"
                      >
                        Full {formatINRExact(validation.remainingPaise / 100)}
                      </button>
                    )
                  )}
                </div>
                {khathaEnabled && touched && validation.errors.khatha && (
                  <p className="text-xs text-[#B91C1C] mt-1 pl-8">{validation.errors.khatha}</p>
                )}
              </div>
            </div>

            {mode === 'edit' && khathaEnabled && preservedKhathaCustomer && (
              <p className="text-xs text-[#647067] mt-2">
                Recorded Khatha customer:{' '}
                <span className="font-semibold text-[#17251C]">{preservedKhathaCustomer}</span>
              </p>
            )}
          </div>

          {/* Dynamic Payment Status / Balance Indicator */}
          {isUnspecifiedQuickEntry ? (
            <div className="rounded-xl border border-[#E5EDE7] bg-[#F6FAF7] px-4 py-3 flex items-center justify-between gap-3 text-sm text-[#647067]">
              <span>Payment status</span>
              <span className="font-medium text-[#17251C]">Unspecified / Not Recorded</span>
            </div>
          ) : (
            <div
              className={`rounded-xl border px-4 py-3 flex items-center justify-between gap-3 text-sm ${
                isBalanced
                  ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#166534]'
                  : isOver
                    ? 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
                    : 'bg-[#F6FAF7] border-[#E5EDE7] text-[#17251C]'
              }`}
            >
              <div className="flex items-center gap-2 font-medium">
                {isBalanced ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : isOver ? (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                ) : null}
                <span>
                  {isBalanced
                    ? 'Balanced'
                    : isOver
                      ? 'Over-allocated'
                      : 'Remaining balance'}
                </span>
              </div>
              <span className="font-mono font-bold tabular-nums">
                {formatINRExact(Math.abs(validation.remainingPaise) / 100)}
              </span>
            </div>
          )}

          {/* Optional Note */}
          <div>
            <label htmlFor="bill-notes" className="block text-sm font-medium text-[#647067] mb-1.5">
              Note (optional)
            </label>
            <input
              id="bill-notes"
              type="text"
              maxLength={300}
              placeholder="Optional reference note"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E5EDE7] text-sm text-[#17251C] focus:outline-none focus:border-[#166534] focus:ring-2 focus:ring-[#22C55E]/20"
            />
          </div>
        </div>

        {/* Always-Visible Pinned Footer Actions */}
        <div className="px-5 py-4 border-t border-[#E5EDE7] bg-[#FFFFFF] flex items-center gap-3 shrink-0 pb-safe">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="flex-1 min-h-[48px] px-4 py-2.5 rounded-xl border border-[#E5EDE7] bg-[#FFFFFF] text-sm font-semibold text-[#17251C] hover:bg-[#F6FAF7] transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!validation.isValid || submitting}
            className="flex-[2] min-h-[48px] px-5 py-2.5 rounded-xl bg-[#166534] text-[#FFFFFF] text-sm font-semibold hover:bg-[#14532D] active:scale-[0.99] disabled:bg-[#D1DBD4] disabled:text-[#647067] transition-all"
          >
            {submitting
              ? 'Saving...'
              : mode === 'edit'
                ? 'Save Changes'
                : `Save Bill #${billDisplayNumber}`}
          </button>
        </div>
      </form>
    </div>
  );
}
