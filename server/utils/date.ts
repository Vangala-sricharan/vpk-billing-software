import { env } from '../config/env.ts';

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;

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

const shortDayFormatter = new Intl.DateTimeFormat('en-IN', {
  timeZone: env.timeZone,
  day: '2-digit',
  month: 'short',
});

const monthDisplayFormatter = new Intl.DateTimeFormat('en-IN', {
  timeZone: env.timeZone,
  month: 'long',
  year: 'numeric',
});

const displayTimeFormatter = new Intl.DateTimeFormat('en-IN', {
  timeZone: env.timeZone,
  hour: '2-digit',
  minute: '2-digit',
  hour12: true,
});

const hour24Formatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: env.timeZone,
  hour: '2-digit',
  hourCycle: 'h23',
});

export interface TimeSlotDefinition {
  index: number;
  label: string;
  shortLabel: string;
  startHour: number;
  endHour: number;
}

export const HOT_SELLING_TIME_SLOTS: readonly TimeSlotDefinition[] = [
  { index: 0, label: '6 AM – 8 AM', shortLabel: '6–8A', startHour: 6, endHour: 8 },
  { index: 1, label: '8 AM – 10 AM', shortLabel: '8–10A', startHour: 8, endHour: 10 },
  { index: 2, label: '10 AM – 12 PM', shortLabel: '10–12P', startHour: 10, endHour: 12 },
  { index: 3, label: '12 PM – 2 PM', shortLabel: '12–2P', startHour: 12, endHour: 14 },
  { index: 4, label: '2 PM – 4 PM', shortLabel: '2–4P', startHour: 14, endHour: 16 },
  { index: 5, label: '4 PM – 6 PM', shortLabel: '4–6P', startHour: 16, endHour: 18 },
  { index: 6, label: '6 PM – 8 PM', shortLabel: '6–8P', startHour: 18, endHour: 20 },
  { index: 7, label: '8 PM – 10 PM', shortLabel: '8–10P', startHour: 20, endHour: 22 },
  { index: 8, label: '10 PM – 12 AM', shortLabel: '10–12A', startHour: 22, endHour: 0 },
  { index: 9, label: '12 AM – 2 AM', shortLabel: '12–2A', startHour: 0, endHour: 2 },
  { index: 10, label: '2 AM – 4 AM', shortLabel: '2–4A', startHour: 2, endHour: 4 },
  { index: 11, label: '4 AM – 6 AM', shortLabel: '4–6A', startHour: 4, endHour: 6 },
];

export const WEEKDAYS_MONDAY_FIRST = [
  { index: 0, name: 'Monday', short: 'Mon' },
  { index: 1, name: 'Tuesday', short: 'Tue' },
  { index: 2, name: 'Wednesday', short: 'Wed' },
  { index: 3, name: 'Thursday', short: 'Thu' },
  { index: 4, name: 'Friday', short: 'Fri' },
  { index: 5, name: 'Saturday', short: 'Sat' },
  { index: 6, name: 'Sunday', short: 'Sun' },
] as const;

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

export function isValidMonthString(monthStr: unknown): monthStr is string {
  return typeof monthStr === 'string' && MONTH_REGEX.test(monthStr);
}

export function compareBusinessDates(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

export function shiftBusinessDate(dateStr: string, days: number): string {
  const [year, month, day] = dateStr.split('-').map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day + days));
  const y = utc.getUTCFullYear();
  const m = String(utc.getUTCMonth() + 1).padStart(2, '0');
  const d = String(utc.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function shiftMonthString(monthStr: string, deltaMonths: number): string {
  const [year, month] = monthStr.split('-').map(Number);
  const utc = new Date(Date.UTC(year, month - 1 + deltaMonths, 1));
  return `${utc.getUTCFullYear()}-${String(utc.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function getDaysInMonth(year: number, monthNumber: number): number {
  return new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
}

export interface MonthRangeInfo {
  month: string;
  year: number;
  monthNumber: number;
  daysInMonth: number;
  startDate: string;
  endDate: string;
  nextMonthStartDate: string;
  displayMonth: string;
}

export function getMonthRange(monthStr: string): MonthRangeInfo {
  const [yearStr, monthPart] = monthStr.split('-');
  const year = Number(yearStr);
  const monthNumber = Number(monthPart);
  const daysInMonth = getDaysInMonth(year, monthNumber);
  const startDate = `${yearStr}-${monthPart}-01`;
  const endDate = `${yearStr}-${monthPart}-${String(daysInMonth).padStart(2, '0')}`;
  const nextMonthStartDate = shiftBusinessDate(endDate, 1);
  const displayMonth = monthDisplayFormatter.format(
    new Date(Date.UTC(year, monthNumber - 1, 15, 12, 0, 0))
  );

  return {
    month: monthStr,
    year,
    monthNumber,
    daysInMonth,
    startDate,
    endDate,
    nextMonthStartDate,
    displayMonth,
  };
}

export function getWeekdayInfo(dateStr: string): {
  weekdayIndex: number;
  weekdayName: string;
  weekdayShort: string;
} {
  const [year, month, day] = dateStr.split('-').map(Number);
  // UTC midday avoids any timezone offset flipping the calendar day
  const utcDay = new Date(Date.UTC(year, month - 1, day, 12, 0, 0)).getUTCDay();
  // Convert Sunday=0..Saturday=6 to Monday=0..Sunday=6
  const weekdayIndex = (utcDay + 6) % 7;
  const info = WEEKDAYS_MONDAY_FIRST[weekdayIndex];
  return {
    weekdayIndex: info.index,
    weekdayName: info.name,
    weekdayShort: info.short,
  };
}

export interface WeekRangeInfo {
  weekStart: string; // Monday YYYY-MM-DD
  weekEnd: string;   // Sunday YYYY-MM-DD
  dayIndex: number;  // 0 = Monday .. 6 = Sunday
}

export function getWeekRangeForDate(dateStr: string): WeekRangeInfo {
  const { weekdayIndex } = getWeekdayInfo(dateStr);
  const weekStart = shiftBusinessDate(dateStr, -weekdayIndex);
  const weekEnd = shiftBusinessDate(weekStart, 6);
  return {
    weekStart,
    weekEnd,
    dayIndex: weekdayIndex,
  };
}

export function formatBusinessDateDisplay(dateStr: string): string {
  const [year, month, day] = dateStr.split('-').map(Number);
  const utcMidday = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  return displayDateFormatter.format(utcMidday);
}

export function formatShortDayDisplay(dateStr: string): string {
  const [year, month, day] = dateStr.split('-').map(Number);
  const utcMidday = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  return shortDayFormatter.format(utcMidday);
}

export function formatTimeIST(date: Date): string {
  return displayTimeFormatter.format(date).toUpperCase();
}

export function getHourInTimeZone(date: Date): number {
  const raw = hour24Formatter.format(date);
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed)) {
    return 0;
  }
  return parsed === 24 ? 0 : parsed;
}

export function getHotSellingTimeSlotIndex(date: Date): number {
  const hour = getHourInTimeZone(date);
  return Math.floor(((hour - 6 + 24) % 24) / 2);
}
