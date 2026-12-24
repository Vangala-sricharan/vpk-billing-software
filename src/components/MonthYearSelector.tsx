import { ChevronLeft, ChevronRight, Calendar } from 'lucide-react';

interface MonthYearSelectorProps {
  selectedMonth: string; // YYYY-MM
  currentMonth: string;  // YYYY-MM
  onChangeMonth: (month: string) => void;
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function shiftMonth(monthStr: string, delta: number): string {
  const [y, m] = monthStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function MonthYearSelector({
  selectedMonth,
  currentMonth,
  onChangeMonth,
}: MonthYearSelectorProps) {
  const [selYear, selMonth] = selectedMonth.split('-').map(Number);
  const [curYear] = currentMonth.split('-').map(Number);

  const minYear = Math.min(curYear - 5, selYear);
  const maxYear = Math.max(curYear + 5, selYear);
  const years: number[] = [];
  for (let y = minYear; y <= maxYear; y++) {
    years.push(y);
  }

  const update = (year: number, month: number) => {
    onChangeMonth(`${year}-${String(month).padStart(2, '0')}`);
  };

  return (
    <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
      <div className="inline-flex items-center rounded-xl border border-[#E5EDE7] bg-[#FFFFFF] overflow-hidden">
        <button
          type="button"
          onClick={() => onChangeMonth(shiftMonth(selectedMonth, -1))}
          className="min-h-[44px] min-w-[42px] flex items-center justify-center text-[#647067] hover:text-[#17251C] hover:bg-[#F6FAF7] transition-colors border-r border-[#E5EDE7]"
          aria-label="Previous month"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <div className="flex items-center px-2.5 gap-1.5 min-h-[44px]">
          <Calendar className="w-4 h-4 text-[#166534] shrink-0 hidden sm:block" />
          <select
            value={selMonth}
            onChange={(e) => update(selYear, Number(e.target.value))}
            aria-label="Select month"
            className="bg-transparent text-sm font-medium text-[#17251C] py-2 pr-1 focus:outline-none cursor-pointer"
          >
            {MONTH_NAMES.map((name, idx) => (
              <option key={name} value={idx + 1}>
                {name}
              </option>
            ))}
          </select>

          <span className="text-[#CBD5CE]" aria-hidden="true">/</span>

          <select
            value={selYear}
            onChange={(e) => update(Number(e.target.value), selMonth)}
            aria-label="Select year"
            className="bg-transparent text-sm font-medium font-mono tabular-nums text-[#17251C] py-2 pr-1 focus:outline-none cursor-pointer"
          >
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={() => onChangeMonth(shiftMonth(selectedMonth, 1))}
          className="min-h-[44px] min-w-[42px] flex items-center justify-center text-[#647067] hover:text-[#17251C] hover:bg-[#F6FAF7] transition-colors border-l border-[#E5EDE7]"
          aria-label="Next month"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {selectedMonth !== currentMonth && (
        <button
          type="button"
          onClick={() => onChangeMonth(currentMonth)}
          className="min-h-[44px] px-4 py-2 rounded-xl border border-[#E5EDE7] bg-[#FFFFFF] text-sm font-medium text-[#166534] hover:bg-[#F0FDF4] transition-colors whitespace-nowrap"
        >
          This Month
        </button>
      )}
    </div>
  );
}
