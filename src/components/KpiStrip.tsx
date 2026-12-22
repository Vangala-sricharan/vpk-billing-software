import type { DashboardSummary } from '../types/billing';
import { formatINR } from '../utils/format';

interface KpiStripProps {
  summary: DashboardSummary;
  loading?: boolean;
}

export function KpiStrip({ summary, loading = false }: KpiStripProps) {
  const cards = [
    {
      label: 'Total sales',
      value: formatINR(summary.totalSales),
      detail: `${summary.totalBills} ${summary.totalBills === 1 ? 'bill' : 'bills'} recorded`,
      primary: true,
    },
    {
      label: 'Cash collection',
      value: formatINR(summary.cashCollection),
      detail: 'Direct cash payments',
      primary: false,
    },
    {
      label: 'UPI collection',
      value: formatINR(summary.upiCollection),
      detail: 'Digital UPI payments',
      primary: false,
    },
    {
      label: 'Khatha collection',
      value: formatINR(summary.khathaCollection),
      detail: 'Customer credit recorded',
      primary: false,
    },
    {
      label: 'Total bills',
      value: String(summary.totalBills),
      detail: 'Numbered sequentially',
      primary: false,
    },
    {
      label: 'Total items',
      value: String(summary.totalItems),
      detail: 'Items sold for date',
      primary: false,
    },
  ];

  return (
    <div className="grid grid-cols-2 md:grid-cols-3 gap-3 sm:gap-4">
      {cards.map((card) => (
        <div
          key={card.label}
          className={`rounded-2xl border p-4 sm:p-5 ${
            card.primary
              ? 'bg-[#166534] border-[#166534] text-[#FFFFFF] col-span-2 md:col-span-1'
              : 'bg-[#FFFFFF] border-[#E5EDE7] text-[#17251C]'
          }`}
        >
          <p
            className={`text-xs sm:text-sm font-medium ${
              card.primary ? 'text-[#DCFCE7]' : 'text-[#647067]'
            }`}
          >
            {card.label}
          </p>
          {loading ? (
            <div
              className={`h-8 w-28 rounded-md mt-2 animate-pulse ${
                card.primary ? 'bg-[#14532D]' : 'bg-[#EEF3EF]'
              }`}
            />
          ) : (
            <p
              className={`text-2xl sm:text-[26px] font-bold tracking-tight font-mono tabular-nums mt-1.5 leading-none ${
                card.primary ? 'text-[#FFFFFF]' : 'text-[#17251C]'
              }`}
            >
              {card.value}
            </p>
          )}
          <p
            className={`text-xs mt-2 ${
              card.primary ? 'text-[#BBF7D0]' : 'text-[#647067]'
            }`}
          >
            {card.detail}
          </p>
        </div>
      ))}
    </div>
  );
}
