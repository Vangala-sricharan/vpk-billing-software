export interface ValidatedPaymentMethod {
  enabled: boolean;
  amount: number;
}

export interface ValidatedBillPayload {
  totalAmount: number;
  totalPaise: number;
  itemCount: number;
  payments: {
    cash: ValidatedPaymentMethod;
    upi: ValidatedPaymentMethod;
    khatha: ValidatedPaymentMethod;
  };
  khathaCustomerName: string;
  khathaCustomerKey: string;
  notes: string;
  clientRequestId?: string;
}

export interface ValidationResult<T> {
  ok: boolean;
  value?: T;
  errors: Record<string, string>;
}

const MAX_AMOUNT_PAISE = 1_000_000_000; // ₹1,00,00,000.00 safety ceiling
const MAX_ITEM_COUNT = 100_000;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function toPaise(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '') {
    return null;
  }

  const numeric = typeof raw === 'number' ? raw : typeof raw === 'string' ? Number(raw.trim()) : NaN;
  if (!Number.isFinite(numeric)) {
    return null;
  }

  const paise = Math.round(numeric * 100);
  if (Math.abs(numeric * 100 - paise) > 0.001) {
    return null;
  }

  return paise;
}

export function fromPaise(paise: number): number {
  return Number((paise / 100).toFixed(2));
}

export function normalizeCustomerKey(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function normalizeCustomerDisplay(name: string): string {
  return name.trim().replace(/\s+/g, ' ');
}

export function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function isValidEmail(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  return trimmed.length > 3 && trimmed.length <= 254 && EMAIL_REGEX.test(trimmed);
}

export function validateBillInput(body: unknown): ValidationResult<ValidatedBillPayload> {
  const errors: Record<string, string> = {};

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, errors: { form: 'Invalid bill payload.' } };
  }

  const data = body as Record<string, unknown>;
  const totalPaise = toPaise(data.totalAmount);

  if (totalPaise === null || totalPaise <= 0 || totalPaise > MAX_AMOUNT_PAISE) {
    errors.totalAmount = 'Enter a valid bill amount greater than ₹0 (up to 2 decimal places).';
  }

  const rawItemCount =
    typeof data.itemCount === 'number'
      ? data.itemCount
      : typeof data.itemCount === 'string' && data.itemCount.trim() !== ''
        ? Number(data.itemCount.trim())
        : NaN;

  if (!Number.isInteger(rawItemCount) || rawItemCount <= 0 || rawItemCount > MAX_ITEM_COUNT) {
    errors.itemCount = 'Number of items must be a positive whole number.';
  }

  const paymentsRaw =
    data.payments && typeof data.payments === 'object' && !Array.isArray(data.payments)
      ? (data.payments as Record<string, unknown>)
      : {};

  const parseMethod = (
    key: 'cash' | 'upi' | 'khatha',
    label: string
  ): { enabled: boolean; paise: number } => {
    const rawMethod =
      paymentsRaw[key] && typeof paymentsRaw[key] === 'object' && !Array.isArray(paymentsRaw[key])
        ? (paymentsRaw[key] as Record<string, unknown>)
        : {};

    const enabled = rawMethod.enabled === true;
    if (!enabled) {
      return { enabled: false, paise: 0 };
    }

    const paise = toPaise(rawMethod.amount);
    if (paise === null || paise <= 0 || paise > MAX_AMOUNT_PAISE) {
      errors[`payments.${key}`] = `${label} amount must be greater than ₹0.`;
      return { enabled: true, paise: 0 };
    }

    return { enabled: true, paise };
  };

  const cash = parseMethod('cash', 'Cash');
  const upi = parseMethod('upi', 'UPI');
  const khatha = parseMethod('khatha', 'Khatha');

  const anyPaymentSelected = cash.enabled || upi.enabled || khatha.enabled;
  const allocatedPaise = cash.paise + upi.paise + khatha.paise;

  if (anyPaymentSelected && totalPaise !== null && totalPaise > 0 && allocatedPaise !== totalPaise) {
    const diff = fromPaise(Math.abs(totalPaise - allocatedPaise));
    if (allocatedPaise < totalPaise) {
      errors.balance = `Payment allocation is short by ₹${diff.toFixed(2)}.`;
    } else {
      errors.balance = `Payment allocation exceeds total by ₹${diff.toFixed(2)}.`;
    }
  }

  const rawCustomerName = typeof data.khathaCustomerName === 'string' ? normalizeCustomerDisplay(data.khathaCustomerName) : '';
  let khathaCustomerName = '';
  let khathaCustomerKey = '';

  if (khatha.enabled) {
    if (!rawCustomerName) {
      errors.khathaCustomerName = 'Customer name is required when Khatha payment is selected.';
    } else if (rawCustomerName.length > 120) {
      errors.khathaCustomerName = 'Customer name must be 120 characters or fewer.';
    } else {
      khathaCustomerName = rawCustomerName;
      khathaCustomerKey = normalizeCustomerKey(rawCustomerName);
    }
  }

  const rawNotes = typeof data.notes === 'string' ? data.notes.trim() : '';
  if (rawNotes.length > 300) {
    errors.notes = 'Notes must be 300 characters or fewer.';
  }

  let clientRequestId: string | undefined;
  if (typeof data.clientRequestId === 'string') {
    const trimmedId = data.clientRequestId.trim();
    if (trimmedId.length >= 8 && trimmedId.length <= 100 && /^[a-zA-Z0-9_-]+$/.test(trimmedId)) {
      clientRequestId = trimmedId;
    }
  }

  if (Object.keys(errors).length > 0 || totalPaise === null) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    errors: {},
    value: {
      totalAmount: fromPaise(totalPaise),
      totalPaise,
      itemCount: rawItemCount,
      payments: {
        cash: { enabled: cash.enabled, amount: fromPaise(cash.paise) },
        upi: { enabled: upi.enabled, amount: fromPaise(upi.paise) },
        khatha: { enabled: khatha.enabled, amount: fromPaise(khatha.paise) },
      },
      khathaCustomerName,
      khathaCustomerKey,
      notes: rawNotes,
      clientRequestId,
    },
  };
}
