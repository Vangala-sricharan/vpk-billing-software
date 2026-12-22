import { Calendar, ChevronLeft, ChevronRight, Lock } from 'lucide-react';
import { formatDateLong, shiftBusinessDate } from '../utils/format';

interface DateSelectorProps {
  selectedDate: string;
  todayDate: string;
  onChangeDate: (nextDate: string) => void;
}

export function DateSelector({ selectedDate, todayDate, onChangeDate }: DateSelectorProps) {
  const isToday = selectedDate === todayDate;
  const isPast = selectedDate < todayDate;
  const isFuture = selectedDate > todayDate;

  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div>
        <h2 className="text-lg sm:text-xl font-bold tracking-tight text-[#17251C]">
          {formatDateLong(selectedDate)}
        </h2>
        <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm text-[#647067] mt-0.5">
          {isToday && (
            <>
              <span className="font-medium text-[#166534]">Today</span>
              <span aria-hidden="true">·</span>
              <span>Creating and editing enabled</span>
            </>
          )}
          {isPast && (
            <>
              <span className="inline-flex items-center gap-1 font-medium text-[#647067]">
                <Lock className="w-3.5 h-3.5" />
                Read-only
              </span>
              <span aria-hidden="true">·</span>
              <span>Previous date records cannot be modified</span>
            </>
          )}
          {isFuture && (
            <>
              <span className="inline-flex items-center gap-1 font-medium text-[#B45309]">
                <Lock className="w-3.5 h-3.5" />
                Future date
              </span>
              <span aria-hidden="true">·</span>
              <span>Bill creation is restricted to today</span>
            </>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
        <div className="inline-flex items-center rounded-xl border border-[#E5EDE7] bg-[#FFFFFF] overflow-hidden">
          <button
            type="button"
            onClick={() => onChangeDate(shiftBusinessDate(selectedDate, -1))}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center text-[#647067] hover:text-[#17251C] hover:bg-[#F6FAF7] transition-colors border-r border-[#E5EDE7]"
            aria-label="Previous day"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <label className="relative flex items-center min-h-[44px] px-3 cursor-pointer hover:bg-[#F6FAF7] transition-colors">
            <Calendar className="w-4 h-4 text-[#166534] mr-2 shrink-0" />
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => {
                if (e.target.value) {
                  onChangeDate(e.target.value);
                }
              }}
              aria-label="Select business date"
              className="bg-transparent text-sm font-medium text-[#17251C] font-mono tabular-nums focus:outline-none cursor-pointer"
            />
          </label>

          <button
            type="button"
            onClick={() => onChangeDate(shiftBusinessDate(selectedDate, 1))}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center text-[#647067] hover:text-[#17251C] hover:bg-[#F6FAF7] transition-colors border-l border-[#E5EDE7]"
            aria-label="Next day"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {!isToday && (
          <button
            type="button"
            onClick={() => onChangeDate(todayDate)}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-[#E5EDE7] bg-[#FFFFFF] text-sm font-medium text-[#166534] hover:bg-[#F0FDF4] transition-colors whitespace-nowrap shrink-0"
          >
            Today
          </button>
        )}
      </div>
    </div>
  );
}
