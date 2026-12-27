import type { ReactNode } from 'react';
import { Home, ReceiptText, BookOpen, BarChart3, Plus } from 'lucide-react';
import { AppLogo } from './AppLogo';
import type { NavSection } from '../types/billing';

interface LayoutProps {
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
  onOpenNewBill: () => void;
  canCreateBill: boolean;
  children: ReactNode;
}

const NAV_ITEMS: { id: NavSection; label: string; icon: typeof Home }[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'bills', label: 'Bills', icon: ReceiptText },
  { id: 'khatha', label: 'Khatha', icon: BookOpen },
  { id: 'reports', label: 'Reports', icon: BarChart3 },
];

export function Layout({
  activeSection,
  onNavigate,
  onOpenNewBill,
  canCreateBill,
  children,
}: LayoutProps) {
  return (
    <div className="min-h-screen bg-[#F6FAF7] text-[#17251C] flex flex-col lg:flex-row">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-[#FFFFFF] border-r border-[#E5EDE7] lg:sticky lg:top-0 lg:h-screen">
        <div className="px-5 py-5 border-b border-[#E5EDE7] flex items-center gap-2.5">
          <AppLogo size={32} />
          <span className="text-[15px] font-bold tracking-tight text-[#17251C] whitespace-nowrap">
            VPK Billing Software
          </span>
        </div>

        <div className="px-4 pt-5 pb-3">
          <button
            type="button"
            onClick={onOpenNewBill}
            disabled={!canCreateBill}
            className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#166534] text-[#FFFFFF] text-sm font-semibold hover:bg-[#14532D] active:scale-[0.99] disabled:bg-[#D1DBD4] disabled:text-[#647067] transition-all flex items-center justify-center gap-2 whitespace-nowrap"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            Add New Bill
          </button>
        </div>

        <nav className="flex-1 px-3 py-2 flex flex-col gap-1" aria-label="Main navigation">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const isActive = activeSection === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onNavigate(id)}
                aria-current={isActive ? 'page' : undefined}
                className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-lg flex items-center gap-3 text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-[#F0FDF4] text-[#166534]'
                    : 'text-[#647067] hover:bg-[#F6FAF7] hover:text-[#17251C]'
                }`}
              >
                <Icon className={`w-[18px] h-[18px] shrink-0 ${isActive ? 'stroke-[2.25]' : 'stroke-[1.75]'}`} />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        <div className="px-6 py-4 border-t border-[#E5EDE7]">
          <p className="text-xs font-medium text-[#647067]">VPK Billing Software</p>
          <p className="text-[11px] text-[#849288] mt-0.5">Phase 1 · Retail Billing</p>
        </div>
      </aside>

      {/* Mobile Top Header (compact 52px) */}
      <header className="lg:hidden sticky top-0 z-30 h-[52px] bg-[#FFFFFF]/95 backdrop-blur-sm border-b border-[#E5EDE7] px-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <AppLogo size={28} />
          <span className="text-[15px] font-bold tracking-tight text-[#17251C] whitespace-nowrap truncate">
            VPK Billing Software
          </span>
        </div>

        <button
          type="button"
          onClick={onOpenNewBill}
          disabled={!canCreateBill}
          className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#166534] text-[#FFFFFF] text-xs font-semibold hover:bg-[#14532D] disabled:bg-[#D1DBD4] disabled:text-[#647067] transition-colors inline-flex items-center gap-1 whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
          New Bill
        </button>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 min-w-0 pb-24 lg:pb-10">
        <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-5 lg:py-8">
          {children}
        </div>
      </main>

      {/* Mobile Fixed Bottom Navigation (compact 60px) */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#FFFFFF]/95 backdrop-blur-sm border-t border-[#E5EDE7] pb-safe"
      >
        <div className="grid grid-cols-4 h-[60px]">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const isActive = activeSection === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onNavigate(id)}
                aria-current={isActive ? 'page' : undefined}
                className={`flex flex-col items-center justify-center gap-1 min-h-[44px] transition-colors ${
                  isActive ? 'text-[#166534]' : 'text-[#647067] hover:text-[#17251C]'
                }`}
              >
                <Icon className={`w-5 h-5 ${isActive ? 'stroke-[2.25]' : 'stroke-[1.75]'}`} />
                <span className={`text-[11px] leading-none whitespace-nowrap ${isActive ? 'font-semibold' : 'font-medium'}`}>
                  {label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
