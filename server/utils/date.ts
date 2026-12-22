import { env } from '../config/env.ts';

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const dateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: env.timeZone,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const displayDateFormatter = new Intl.DateTimeFormat('en-IN', {
  timeZone: env.timeZone,
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

const displayTimeFormatter = new Intl.DateTimeFormat('en-IN', {
  timeZone: env.timeZone,
  hour: '2-digit',
  minute: '2-digit',
  hour12: true,
});

export function getTodayBusinessDate(now: Date = new Date()): string {
  const parts = dateFormatter.formatToParts(now);
  const year = parts.find((part) => part.type === 'year')?.value;
  const month = parts.find((part) => part.type === 'month')?.value;
  const day = parts.find((part) => part.type === 'day')?.value;

  if (!year || !month || !day) {
    throw new Error('Failed to compute business date in configured timezone.');
  }

  return `${year}-${month}-${day}`;
}

export function isValidBusinessDate(dateStr: unknown): dateStr is string {
  if (typeof dateStr !== 'string' || !DATE_REGEX.test(dateStr)) {
    return false;
  }

  const [year, month, day] = dateStr.split('-').map(Number);
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }

  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

export function compareBusinessDates(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

export function formatBusinessDateDisplay(dateStr: string): string {
  const [year, month, day] = dateStr.split('-').map(Number);
  const utcMidday = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  return displayDateFormatter.format(utcMidday);
}

export function formatTimeIST(date: Date): string {
  return displayTimeFormatter.format(date).toUpperCase();
}
