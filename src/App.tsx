import { useCallback, useEffect, useState } from 'react';
import { Layout } from './components/Layout';
import { BillFormModal } from './components/BillFormModal';
import { BillDetailModal } from './components/BillDetailModal';
import { DeleteBillModal } from './components/DeleteBillModal';
import { DbStatusBanner } from './components/DbStatusBanner';
import { ToastContainer } from './components/Toast';
import { HomePage } from './pages/HomePage';
import { BillsPage } from './pages/BillsPage';
import { KhathaPage } from './pages/KhathaPage';
import { ReportsPage } from './pages/ReportsPage';
import { api, ApiError } from './services/api';
import type {
  BillFormPayload,
  BillRecord,
  BillsListResponse,
  DashboardResponse,
  DatabaseStatus,
  KhathaFilterState,
  KhathaListResponse,
  NavSection,
  ToastMessage,
} from './types/billing';

function getLocalISTDateFallback(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === 'year')?.value || '2026';
  const m = parts.find((p) => p.type === 'month')?.value || '01';
  const d = parts.find((p) => p.type === 'day')?.value || '01';
  return `${y}-${m}-${d}`;
}

export default function App() {
  const initialDate = getLocalISTDateFallback();

  const [database, setDatabase] = useState<DatabaseStatus | null>(null);
  const [retryingDb, setRetryingDb] = useState(false);

  const [activeSection, setActiveSection] = useState<NavSection>('home');
  const [todayDate, setTodayDate] = useState<string>(initialDate);
  const [selectedDate, setSelectedDate] = useState<string>(initialDate);

  const [dashboard, setDashboard] = useState<DashboardResponse | null>(null);
  const [dashboardLoading, setDashboardLoading] = useState(false);
  const [dashboardError, setDashboardError] = useState<string | null>(null);

  const [billsSearch, setBillsSearch] = useState('');
  const [billsPaymentFilter, setBillsPaymentFilter] = useState<'all' | 'cash' | 'upi' | 'khatha'>('all');
  const [billsData, setBillsData] = useState<BillsListResponse | null>(null);
  const [billsLoading, setBillsLoading] = useState(false);
  const [billsError, setBillsError] = useState<string | null>(null);

  const [khathaSearch, setKhathaSearch] = useState('');
  const [khathaFilter, setKhathaFilter] = useState<KhathaFilterState>(() => ({
    mode: 'daily',
    date: initialDate,
    month: initialDate.slice(0, 7),
  }));
  const [khathaData, setKhathaData] = useState<KhathaListResponse | null>(null);
  const [khathaLoading, setKhathaLoading] = useState(false);
  const [khathaError, setKhathaError] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [formMode, setFormMode] = useState<'create' | 'edit'>('create');
  const [editingBill, setEditingBill] = useState<BillRecord | null>(null);
  const [nextBillNumber, setNextBillNumber] = useState<number>(1);
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [detailBill, setDetailBill] = useState<BillRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<BillRecord | null>(null);
  const [deletingBill, setDeletingBill] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [reportRefreshKey, setReportRefreshKey] = useState(0);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const pushToast = useCallback((type: ToastMessage['type'], message: string) => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    setToasts((prev) => [...prev, { id, type, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const loadHealth = useCallback(async () => {
    try {
      const health = await api.health();
      setDatabase(health.database);
      setTodayDate(health.todayDate);
      setSelectedDate((prev) => prev || health.todayDate);
      return health.database.connected;
    } catch (err) {
      setDatabase({
        configured: false,
        connected: false,
        dbName: 'VPK_Billing',
        host: null,
        error: err instanceof Error ? err.message : 'Unable to reach VPK Billing backend server.',
      });
      return false;
    }
  }, []);

  const fetchDashboard = useCallback(async (date: string) => {
    if (!date) return;
    setDashboardLoading(true);
    setDashboardError(null);
    try {
      const res = await api.getDashboard(date);
      setDashboard(res);
      setTodayDate(res.todayDate);
      if (res.isToday && res.nextBillNumber) {
        setNextBillNumber(res.nextBillNumber);
      }
    } catch (err) {
      setDashboardError(err instanceof Error ? err.message : 'Unable to load dashboard.');
    } finally {
      setDashboardLoading(false);
    }
  }, []);

  const fetchBills = useCallback(
    async (date: string, search: string, payment: 'all' | 'cash' | 'upi' | 'khatha') => {
      if (!date) return;
      setBillsLoading(true);
      setBillsError(null);
      try {
        const res = await api.getBills({ date, search, payment });
        setBillsData(res);
        setTodayDate(res.todayDate);
        if (res.isToday && res.nextBillNumber) {
          setNextBillNumber(res.nextBillNumber);
        }
      } catch (err) {
        setBillsError(err instanceof Error ? err.message : 'Unable to load bills.');
      } finally {
        setBillsLoading(false);
      }
    },
    []
  );

  const fetchKhatha = useCallback(async (search: string, filter: KhathaFilterState) => {
    setKhathaLoading(true);
    setKhathaError(null);
    try {
      const res = await api.getKhatha(search, filter);
      setKhathaData(res);
    } catch (err) {
      setKhathaError(err instanceof Error ? err.message : 'Unable to load Khatha records.');
    } finally {
      setKhathaLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHealth();
  }, [loadHealth]);

  useEffect(() => {
    if (!selectedDate) return;
    if (database && !database.connected) return;
    fetchDashboard(selectedDate);
  }, [database, selectedDate, fetchDashboard]);

  useEffect(() => {
    if (!selectedDate) return;
    if (database && !database.connected) return;
    const timer = window.setTimeout(() => {
      fetchBills(selectedDate, billsSearch, billsPaymentFilter);
    }, billsSearch ? 220 : 0);
    return () => window.clearTimeout(timer);
  }, [database, selectedDate, billsSearch, billsPaymentFilter, fetchBills]);

  useEffect(() => {
    if (activeSection !== 'khatha') return;
    if (database && !database.connected) return;
    const timer = window.setTimeout(() => {
      fetchKhatha(khathaSearch, khathaFilter);
    }, khathaSearch ? 220 : 0);
    return () => window.clearTimeout(timer);
  }, [database, activeSection, khathaSearch, khathaFilter, fetchKhatha]);

  const handleRetryDb = useCallback(async () => {
    setRetryingDb(true);
    try {
      const res = await api.reconnectDatabase();
      setDatabase(res.database);
      setTodayDate(res.todayDate);
      if (res.database.connected) {
        pushToast('success', `Connected to MongoDB database ${res.database.dbName}.`);
        await Promise.all([
          fetchDashboard(selectedDate),
          fetchBills(selectedDate, billsSearch, billsPaymentFilter),
          activeSection === 'khatha' ? fetchKhatha(khathaSearch, khathaFilter) : Promise.resolve(),
        ]);
      }
    } catch (err) {
      if (err instanceof ApiError) {
        await loadHealth();
      }
    } finally {
      setRetryingDb(false);
    }
  }, [
    selectedDate,
    billsSearch,
    billsPaymentFilter,
    activeSection,
    khathaSearch,
    khathaFilter,
    fetchDashboard,
    fetchBills,
    fetchKhatha,
    loadHealth,
    pushToast,
  ]);

  const handleOpenNewBill = async () => {
    if (selectedDate !== todayDate) {
      pushToast('info', 'Switch to today’s date to create a new bill.');
      return;
    }

    setFormError(null);
    setEditingBill(null);
    setFormMode('create');

    try {
      const res = await api.getNextBillNumber(todayDate);
      if (res.canCreate && res.nextBillNumber) {
        setNextBillNumber(res.nextBillNumber);
      } else {
        setTodayDate(res.todayDate);
        setSelectedDate(res.todayDate);
        pushToast('info', 'Business date changed. Refreshed to today.');
      }
    } catch {
      // Backend assigns authoritative sequence number on save
    }

    setFormOpen(true);
  };

  const handleOpenEditBill = (bill: BillRecord) => {
    if (!bill.isEditable) {
      pushToast('error', 'Previous date bills are read-only and cannot be edited.');
      return;
    }
    setDetailBill(null);
    setFormError(null);
    setEditingBill(bill);
    setFormMode('edit');
    setFormOpen(true);
  };

  const handleOpenBillById = async (billId: string) => {
    try {
      const res = await api.getBillById(billId);
      setDetailBill(res.bill);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to load bill details.');
    }
  };

  const handleSubmitBill = async (payload: BillFormPayload) => {
    setFormSubmitting(true);
    setFormError(null);
    try {
      if (formMode === 'edit' && editingBill) {
        const res = await api.updateBill(editingBill.id, payload);
        setFormOpen(false);
        setEditingBill(null);
        pushToast('success', `Bill #${res.bill.billNumber} updated.`);
      } else {
        const res = await api.createBill(payload);
        setNextBillNumber(res.nextBillNumber);
        setFormOpen(false);
        const hasMethod =
          res.bill.payments.cash.enabled ||
          res.bill.payments.upi.enabled ||
          res.bill.payments.khatha.enabled;
        const paymentNote = hasMethod ? '' : ' · Unspecified';
        pushToast(
          'success',
          res.duplicatePrevented
            ? `Bill #${res.bill.billNumber} was already saved.`
            : `Bill #${res.bill.billNumber} saved (₹${res.bill.totalAmount}${paymentNote}). Next bill is #${res.nextBillNumber}.`
        );
      }

      setReportRefreshKey((k) => k + 1);
      await Promise.all([
        fetchDashboard(selectedDate),
        fetchBills(selectedDate, billsSearch, billsPaymentFilter),
        activeSection === 'khatha' || payload.payments.khatha.enabled
          ? fetchKhatha(khathaSearch, khathaFilter)
          : Promise.resolve(),
      ]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to save bill.';
      setFormError(msg);
      pushToast('error', msg);
    } finally {
      setFormSubmitting(false);
    }
  };

  const handleRequestDeleteBill = (bill: BillRecord) => {
    setDetailBill(null);
    setDeleteError(null);
    setDeleteTarget(bill);
  };

  const handleCancelDeleteBill = () => {
    if (deletingBill) return;
    setDeleteTarget(null);
    setDeleteError(null);
  };

  const handleConfirmDeleteBill = async (bill: BillRecord) => {
    if (deletingBill) return;
    setDeletingBill(true);
    setDeleteError(null);
    try {
      const res = await api.deleteBill(bill.id);
      setDeleteTarget(null);
      setDetailBill(null);

      // Remove immediately from visible lists after backend confirms permanent deletion
      setDashboard((prev) =>
        prev
          ? {
              ...prev,
              recentBills: prev.recentBills.filter((item) => item.id !== res.deletedId),
            }
          : prev
      );
      setBillsData((prev) =>
        prev
          ? {
              ...prev,
              bills: prev.bills.filter((item) => item.id !== res.deletedId),
            }
          : prev
      );
      setReportRefreshKey((k) => k + 1);

      pushToast(
        'success',
        res.khathaRemoved
          ? `Bill #${res.billNumber} and its linked Khatha entry were permanently deleted.`
          : `Bill #${res.billNumber} was permanently deleted.`
      );

      // Recalculate totals from remaining MongoDB records
      await Promise.all([
        fetchDashboard(selectedDate),
        fetchBills(selectedDate, billsSearch, billsPaymentFilter),
        activeSection === 'khatha' || res.khathaRemoved
          ? fetchKhatha(khathaSearch, khathaFilter)
          : Promise.resolve(),
      ]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to delete bill.';
      setDeleteError(msg);
      pushToast('error', msg);
    } finally {
      setDeletingBill(false);
    }
  };

  const dbDisconnected = Boolean(database && !database.connected);
  const canCreateBill = Boolean(todayDate && selectedDate === todayDate && !dbDisconnected);

  return (
    <>
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />

      <Layout
        activeSection={activeSection}
        onNavigate={setActiveSection}
        onOpenNewBill={handleOpenNewBill}
        canCreateBill={canCreateBill}
      >
        {database && !database.connected && (
          <div className="mb-6">
            <DbStatusBanner database={database} retrying={retryingDb} onRetry={handleRetryDb} />
          </div>
        )}

        {activeSection === 'home' && (
          <HomePage
            selectedDate={selectedDate}
            todayDate={todayDate}
            dashboard={dashboard}
            loading={dashboardLoading}
            error={dbDisconnected ? null : dashboardError}
            onChangeDate={setSelectedDate}
            onOpenNewBill={handleOpenNewBill}
            onViewBill={setDetailBill}
            onEditBill={handleOpenEditBill}
            onDeleteBill={handleRequestDeleteBill}
            onViewAllBills={() => setActiveSection('bills')}
            onRefresh={() => fetchDashboard(selectedDate)}
          />
        )}

        {activeSection === 'bills' && (
          <BillsPage
            selectedDate={selectedDate}
            todayDate={todayDate}
            search={billsSearch}
            paymentFilter={billsPaymentFilter}
            billsData={billsData}
            loading={billsLoading}
            error={dbDisconnected ? null : billsError}
            onChangeDate={setSelectedDate}
            onSearchChange={setBillsSearch}
            onPaymentFilterChange={setBillsPaymentFilter}
            onOpenNewBill={handleOpenNewBill}
            onViewBill={setDetailBill}
            onEditBill={handleOpenEditBill}
            onDeleteBill={handleRequestDeleteBill}
            onRefresh={() => fetchBills(selectedDate, billsSearch, billsPaymentFilter)}
          />
        )}

        {activeSection === 'khatha' && (
          <KhathaPage
            todayDate={todayDate}
            filter={khathaFilter}
            search={khathaSearch}
            data={khathaData}
            loading={khathaLoading}
            error={dbDisconnected ? null : khathaError}
            dbConnected={!dbDisconnected && Boolean(database?.connected)}
            onFilterChange={setKhathaFilter}
            onSearchChange={setKhathaSearch}
            onRefresh={() => fetchKhatha(khathaSearch, khathaFilter)}
            onOpenBillById={handleOpenBillById}
            onNotify={pushToast}
          />
        )}

        {activeSection === 'reports' && (
          <ReportsPage
            todayDate={todayDate}
            dbConnected={!dbDisconnected && Boolean(database?.connected)}
            refreshKey={reportRefreshKey}
            onViewBill={setDetailBill}
            onNotify={pushToast}
          />
        )}
      </Layout>

      <BillFormModal
        open={formOpen}
        mode={formMode}
        todayDate={todayDate}
        nextBillNumber={nextBillNumber}
        editingBill={editingBill}
        submitting={formSubmitting}
        serverError={formError}
        onClose={() => {
          if (!formSubmitting) setFormOpen(false);
        }}
        onSubmit={handleSubmitBill}
      />

      <BillDetailModal
        bill={detailBill}
        onClose={() => setDetailBill(null)}
        onEdit={handleOpenEditBill}
        onDelete={handleRequestDeleteBill}
      />

      <DeleteBillModal
        bill={deleteTarget}
        deleting={deletingBill}
        error={deleteError}
        onCancel={handleCancelDeleteBill}
        onConfirm={handleConfirmDeleteBill}
      />
    </>
  );
}
