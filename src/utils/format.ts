const inrWholeFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const inrDecimalFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatINR(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const hasDecimals = Math.abs(safe - Math.round(safe)) > 0.001;
  return hasDecimals ? inrDecimalFormatter.format(safe) : inrWholeFormatter.format(safe);
}

export function formatINRExact(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return inrDecimalFormatter.format(safe);
}

export function shiftBusinessDate(dateStr: string, days: number): string {
  const [year, month, day] = dateStr.split('-').map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day + days));
  const y = utc.getUTCFullYear();
  const m = String(utc.getUTCMonth() + 1).padStart(2, '0');
  const d = String(utc.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatDateLong(dateStr: string): string {
  const [year, month, day] = dateStr.split('-').map(Number);
  if (!year || !month || !day) return dateStr;
  const utcMidday = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(utcMidday);
}

export function parsePaise(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num < 0) return null;
  const paise = Math.round(num * 100);
  if (Math.abs(num * 100 - paise) > 0.001) return null;
  return paise;
}

export function getPaymentSummaryText(payments: {
  cash: { enabled: boolean; amount: number };
  upi: { enabled: boolean; amount: number };
  khatha: { enabled: boolean; amount: number };
}): string {
  const parts: string[] = [];
  if (payments.cash.enabled && payments.cash.amount > 0) {
    parts.push(`Cash ${formatINR(payments.cash.amount)}`);
  }
  if (payments.upi.enabled && payments.upi.amount > 0) {
    parts.push(`UPI ${formatINR(payments.upi.amount)}`);
  }
  if (payments.khatha.enabled && payments.khatha.amount > 0) {
    parts.push(`Khatha ${formatINR(payments.khatha.amount)}`);
  }
  return parts.length > 0 ? parts.join(' · ') : 'Unspecified';
}

export function getCurrentISTTimeLabel(): string {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  })
    .format(new Date())
    .toUpperCase();
}
