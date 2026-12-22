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

export interface KhathaListResponse {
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

export interface DailyReportSummary extends DashboardSummary {
  averageBillValue: number;
}

export interface DailyReportResponse {
  date: string;
  displayDate: string;
  generatedAt: string;
  generatedLabel: string;
  summary: DailyReportSummary;
  bills: BillRecord[];
}

export interface MonthlyDailyBreakdownRow {
  businessDate: string;
  displayDate: string;
  shortLabel: string;
  totalSales: number;
  cashCollection: number;
  upiCollection: number;
  khathaCollection: number;
  totalBills: number;
  totalItems: number;
}

export interface MonthlyReportSummary extends DashboardSummary {
  activeDays: number;
  averageDailySales: number;
}

export interface MonthlyReportResponse {
  month: string;
  year: number;
  monthNumber: number;
  displayMonth: string;
  startDate: string;
  endDate: string;
  generatedAt: string;
  generatedLabel: string;
  summary: MonthlyReportSummary;
  dailyBreakdown: MonthlyDailyBreakdownRow[];
}
