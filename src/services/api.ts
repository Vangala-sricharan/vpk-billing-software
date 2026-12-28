import type {
  BillFormPayload,
  BillRecord,
  BillsListResponse,
  DailyReportResponse,
  DashboardResponse,
  HealthResponse,
  KhathaCustomerHistoryResponse,
  KhathaFilterState,
  KhathaListResponse,
  MonthlyReportResponse,
  WeeklyComparisonResponse,
} from '../types/billing';

export class ApiError extends Error {
  status: number;
  code: string;
  errors?: Record<string, string>;

  constructor(status: number, code: string, message: string, errors?: Record<string, string>) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.errors = errors;
  }
}

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '')
  .trim()
  .replace(/\/+$/, '')
  .replace(/\/api$/i, '');

function buildApiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return API_BASE_URL ? `${API_BASE_URL}${normalizedPath}` : normalizedPath;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    ...(options.headers as Record<string, string> | undefined),
  };

  const response = await fetch(buildApiUrl(path), {
    ...options,
    headers,
  });

  let data: Record<string, unknown> = {};
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    try {
      data = (await response.json()) as Record<string, unknown>;
    } catch {
      data = {};
    }
  }

  if (!response.ok) {
    const code = typeof data.code === 'string' ? data.code : 'REQUEST_FAILED';
    const message =
      typeof data.message === 'string'
        ? data.message
        : `Request failed with status ${response.status}.`;
    const errors =
      data.errors && typeof data.errors === 'object'
        ? (data.errors as Record<string, string>)
        : undefined;

    throw new ApiError(response.status, code, message, errors);
  }

  return data as unknown as T;
}

export const api = {
  health(): Promise<HealthResponse> {
    return request<HealthResponse>('/api/health');
  },

  reconnectDatabase(): Promise<HealthResponse> {
    return request<HealthResponse>('/api/health/reconnect', { method: 'POST' });
  },

  getDashboard(date: string): Promise<DashboardResponse> {
    const query = date ? `?date=${encodeURIComponent(date)}` : '';
    return request<DashboardResponse>(`/api/dashboard${query}`);
  },

  getBills(params: { date: string; search?: string; payment?: string }): Promise<BillsListResponse> {
    const qs = new URLSearchParams();
    if (params.date) qs.set('date', params.date);
    if (params.search?.trim()) qs.set('search', params.search.trim());
    if (params.payment && params.payment !== 'all') qs.set('payment', params.payment);
    return request<BillsListResponse>(`/api/bills?${qs.toString()}`);
  },

  getNextBillNumber(date: string): Promise<{
    todayDate: string;
    businessDate: string;
    canCreate: boolean;
    nextBillNumber: number | null;
  }> {
    return request(`/api/bills/next-number?date=${encodeURIComponent(date)}`);
  },

  getBillById(id: string): Promise<{ bill: BillRecord; todayDate: string }> {
    return request(`/api/bills/${encodeURIComponent(id)}`);
  },

  createBill(payload: BillFormPayload): Promise<{
    bill: BillRecord;
    nextBillNumber: number;
    duplicatePrevented?: boolean;
  }> {
    return request('/api/bills', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateBill(id: string, payload: BillFormPayload): Promise<{ bill: BillRecord }> {
    return request(`/api/bills/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  deleteBill(id: string): Promise<{
    ok: boolean;
    deletedId: string;
    billNumber: number;
    businessDate: string;
    khathaRemoved: boolean;
  }> {
    return request(`/api/bills/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  getKhatha(search?: string, filter?: KhathaFilterState): Promise<KhathaListResponse> {
    const qs = new URLSearchParams();
    if (search?.trim()) qs.set('search', search.trim());
    if (filter) {
      qs.set('mode', filter.mode);
      if (filter.mode === 'monthly') {
        if (filter.month) qs.set('month', filter.month);
      } else if (filter.date) {
        qs.set('date', filter.date);
      }
    }
    const query = qs.toString();
    return request<KhathaListResponse>(`/api/khatha${query ? `?${query}` : ''}`);
  },

  getCustomerKhathaHistory(customerKey: string): Promise<KhathaCustomerHistoryResponse> {
    return request<KhathaCustomerHistoryResponse>(
      `/api/khatha/customers/${encodeURIComponent(customerKey)}`
    );
  },

  getDailyReport(date: string): Promise<DailyReportResponse> {
    return request<DailyReportResponse>(`/api/reports/daily?date=${encodeURIComponent(date)}`);
  },

  getMonthlyReport(month: string): Promise<MonthlyReportResponse> {
    return request<MonthlyReportResponse>(`/api/reports/monthly?month=${encodeURIComponent(month)}`);
  },

  downloadDailyReportPdf(date: string): Promise<void> {
    return downloadPdf(
      `/api/reports/daily/pdf?date=${encodeURIComponent(date)}`,
      `VPK-Daily-Report-${date}.pdf`
    );
  },

  downloadMonthlyReportPdf(month: string): Promise<void> {
    return downloadPdf(
      `/api/reports/monthly/pdf?month=${encodeURIComponent(month)}`,
      `VPK-Monthly-Report-${month}.pdf`
    );
  },

  downloadKhathaReportPdf(search?: string, filter?: KhathaFilterState): Promise<void> {
    const qs = new URLSearchParams();
    if (search?.trim()) qs.set('search', search.trim());
    let periodSlug = '';
    if (filter) {
      qs.set('mode', filter.mode);
      if (filter.mode === 'monthly') {
        if (filter.month) {
          qs.set('month', filter.month);
          periodSlug = `-monthly-${filter.month}`;
        }
      } else if (filter.date) {
        qs.set('date', filter.date);
        periodSlug = `-${filter.mode}-${filter.date}`;
      }
    }
    const searchSuffix = search?.trim()
      ? `-${search.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_').slice(0, 40)}`
      : '';
    const query = qs.toString();
    return downloadPdf(
      `/api/reports/khatha/pdf${query ? `?${query}` : ''}`,
      `VPK-Khatha-Report${periodSlug}${searchSuffix}.pdf`
    );
  },

  getWeeklyComparison(date?: string): Promise<WeeklyComparisonResponse> {
    const qs = date ? `?date=${encodeURIComponent(date)}` : '';
    return request<WeeklyComparisonResponse>(`/api/reports/weekly${qs}`);
  },

  downloadWeeklyComparisonPdf(date?: string): Promise<void> {
    const qs = date ? `?date=${encodeURIComponent(date)}` : '';
    const suffix = date || 'current';
    return downloadPdf(
      `/api/reports/weekly/pdf${qs}`,
      `VPK-Weekly-Comparison-${suffix}.pdf`
    );
  },
};

async function downloadPdf(path: string, fallbackFilename: string): Promise<void> {
  const response = await fetch(buildApiUrl(path), {
    method: 'GET',
    headers: { Accept: 'application/pdf' },
  });

  if (!response.ok) {
    let message = `Unable to export PDF (status ${response.status}).`;
    let code = 'PDF_EXPORT_FAILED';
    const contentType = response.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      try {
        const data = (await response.json()) as { message?: string; code?: string };
        if (typeof data.message === 'string') message = data.message;
        if (typeof data.code === 'string') code = data.code;
      } catch {
        // Keep default message
      }
    }
    throw new ApiError(response.status, code, message);
  }

  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = fallbackFilename;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}
