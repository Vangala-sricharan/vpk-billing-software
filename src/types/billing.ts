export type NavSection = 'home' | 'bills' | 'khatha' | 'reports';

export interface DatabaseStatus {
  configured: boolean;
  connected: boolean;
  dbName: string;
  host: string | null;
  error: string | null;
  errorKind?: 'missing_uri' | 'bad_auth' | 'network' | 'other' | null;
}

export interface HealthResponse {
  ok: boolean;
  service: string;
  timeZone: string;
  todayDate: string;
  displayDate: string;
  database: DatabaseStatus;
}

export interface PaymentAllocation {
  enabled: boolean;
  amount: number;
}

export interface BillPayments {
  cash: PaymentAllocation;
  upi: PaymentAllocation;
  khatha: PaymentAllocation;
}

export interface BillRecord {
  id: string;
  billNumber: number;
  businessDate: string;
  displayDate: string;
  displayTime: string;
  totalAmount: number;
  itemCount: number;
  payments: BillPayments;
  khathaCustomerName: string;
  notes: string;
  isEditable: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DashboardSummary {
  totalSales: number;
  cashCollection: number;
  upiCollection: number;
  khathaCollection: number;
  totalBills: number;
  totalItems: number;
}

export interface DashboardResponse {
  todayDate: string;
  selectedDate: string;
  displayDate: string;
  isToday: boolean;
  isPast: boolean;
  isFuture: boolean;
  canCreateBill: boolean;
  nextBillNumber: number | null;
  summary: DashboardSummary;
  recentBills: BillRecord[];
}

export interface BillsListResponse {
  todayDate: string;
  selectedDate: string;
  displayDate: string;
  isToday: boolean;
  isPast: boolean;
  isFuture: boolean;
  canCreateBill: boolean;
  nextBillNumber: number | null;
  bills: BillRecord[];
}

export interface KhathaEntryRecord {
  id: string;
  billId: string;
  billNumber: number;
  businessDate: string;
  displayDate: string;
  displayTime?: string;
  customerName: string;
  customerKey: string;
  amount: number;
  billTotalAmount: number;
  createdAt: string;
}

export interface KhathaCustomerSummary {
  customerKey: string;
  customerName: string;
  totalAmount: number;
  entryCount: number;
  lastDate: string;
  lastDisplayDate: string;
}

export type KhathaPeriodMode = 'daily' | 'weekly' | 'monthly';

export interface KhathaFilterState {
  mode: KhathaPeriodMode;
  date: string;  // YYYY-MM-DD (used for daily and weekly)
  month: string; // YYYY-MM (used for monthly)
}

export interface KhathaPeriodInfo {
  mode: KhathaPeriodMode | 'all';
  date: string;
  month: string;
  startDate: string | null;
  endDate: string | null;
  effectiveEndDate: string | null;
  daysInMonth: number | null;
  isCurrentPeriod: boolean;
  isFuturePeriod: boolean;
  label: string;
  displayRange: string;
}

export interface KhathaListResponse {
  todayDate?: string;
  period?: KhathaPeriodInfo;
  summary: {
    totalRecorded: number;
    totalEntries: number;
    totalCustomers: number;
  };
  customers: KhathaCustomerSummary[];
  entries: KhathaEntryRecord[];
}

export interface KhathaCustomerHistoryResponse {
  customerKey: string;
  customerName: string;
  totalAmount: number;
  entryCount: number;
  entries: KhathaEntryRecord[];
}

export interface BillFormPayload {
  businessDate?: string;
  totalAmount: number;
  itemCount: number;
  payments: BillPayments;
  khathaCustomerName: string;
  notes: string;
  clientRequestId?: string;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}

export interface TimeSlotStat {
  index: number;
  label: string;
  shortLabel: string;
  startHour: number;
  endHour: number;
  totalSales: number;
  billCount: number;
  sharePercent: number;
  isPeak: boolean;
}

export interface HotSellingTimeInsight {
  slotIndex: number;
  label: string;
  totalSales: number;
  billCount: number;
}

export interface DailyReportSummary extends DashboardSummary {
  unspecifiedCollection: number;
  averageBillValue: number;
}

export interface DailyReportResponse {
  date: string;
  displayDate: string;
  timeZone: string;
  generatedAt: string;
  generatedLabel: string;
  summary: DailyReportSummary;
  bills: BillRecord[];
  timeSlots: TimeSlotStat[];
  hotSellingTime: HotSellingTimeInsight | null;
}

export interface MonthlyDailyBreakdownRow {
  businessDate: string;
  dayNumber: number;
  displayDate: string;
  shortLabel: string;
  weekdayName: string;
  weekdayShort: string;
  totalSales: number;
  cashCollection: number;
  upiCollection: number;
  khathaCollection: number;
  unspecifiedCollection: number;
  totalBills: number;
  totalItems: number;
  isHighestDate: boolean;
  isFutureDate: boolean;
}

export interface WeekdayPerformanceRow {
  weekdayIndex: number;
  weekdayName: string;
  weekdayShort: string;
  totalSales: number;
  totalBills: number;
  occurrenceCount: number;
  isTopWeekday: boolean;
}

export interface HotSellingDateInsight {
  businessDate: string;
  displayDate: string;
  weekdayName: string;
  totalSales: number;
  totalBills: number;
}

export interface HotSellingWeekdayInsight {
  weekdayName: string;
  totalSales: number;
  totalBills: number;
  occurrenceCount: number;
}

export interface MonthlyComparison {
  previousMonth: string;
  previousDisplayMonth: string;
  previousTotalSales: number;
  previousTotalBills: number;
  salesDelta: number;
  salesDeltaPercent: number | null;
  billsDelta: number;
}

export interface MonthlyReportSummary extends DashboardSummary {
  unspecifiedCollection: number;
  activeDays: number;
  elapsedDays: number;
  averageDailySales: number;
}

export interface MonthlyReportResponse {
  month: string;
  year: number;
  monthNumber: number;
  displayMonth: string;
  timeZone: string;
  startDate: string;
  endDate: string;
  effectiveEndDate: string;
  daysInMonth: number;
  isCurrentMonth: boolean;
  isFutureMonth: boolean;
  isHistoricalMonth: boolean;
  generatedAt: string;
  generatedLabel: string;
  summary: MonthlyReportSummary;
  hotSellingDate: HotSellingDateInsight | null;
  hotSellingWeekday: HotSellingWeekdayInsight | null;
  weekdayBreakdown: WeekdayPerformanceRow[];
  comparison: MonthlyComparison;
  dailyBreakdown: MonthlyDailyBreakdownRow[];
}

export interface WeeklyPaymentMetricComparison {
  current: number;
  previous: number;
  delta: number;
  deltaPercent: number | null;
}

export interface WeeklyDayComparisonRow {
  weekdayIndex: number;
  weekdayName: string;
  weekdayShort: string;
  currentDate: string;
  previousDate: string;
  currentShortDate: string;
  previousShortDate: string;
  currentSales: number;
  previousSales: number;
  currentBills: number;
  previousBills: number;
  includedInComparison: boolean;
}

export interface WeeklyPeriodSummary {
  weekStart: string;
  weekEnd: string;
  effectiveEndDate: string;
  displayRange: string;
  totalSales: number;
  cashCollection: number;
  upiCollection: number;
  khathaCollection: number;
  unspecifiedCollection: number;
  totalBills: number;
}

export interface WeeklyComparisonResponse {
  todayDate: string;
  anchorDate: string;
  timeZone: string;
  isCurrentWeek: boolean;
  isFutureWeek: boolean;
  isIncompleteWeek: boolean;
  elapsedDays: number;
  previousWeekStart: string;
  nextWeekStart: string | null;
  generatedAt: string;
  generatedLabel: string;
  currentWeek: WeeklyPeriodSummary;
  previousWeek: WeeklyPeriodSummary;
  salesDelta: number;
  salesDeltaPercent: number | null;
  billsDelta: number;
  paymentComparison: {
    cash: WeeklyPaymentMetricComparison;
    upi: WeeklyPaymentMetricComparison;
    unspecified: WeeklyPaymentMetricComparison;
    khatha: WeeklyPaymentMetricComparison;
  };
  dailyComparison: WeeklyDayComparisonRow[];
}
