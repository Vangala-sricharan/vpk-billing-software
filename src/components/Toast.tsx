import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import type { ToastMessage } from '../types/billing';

interface ToastContainerProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed top-4 right-4 left-4 sm:left-auto z-50 flex flex-col gap-2 sm:w-96 pointer-events-none"
      aria-live="polite"
    >
      {toasts.map((toast) => {
        const toneClasses =
          toast.type === 'success'
            ? 'bg-[#FFFFFF] border-[#BBF7D0] text-[#17251C]'
            : toast.type === 'error'
              ? 'bg-[#FFFFFF] border-[#FECACA] text-[#7F1D1D]'
              : 'bg-[#FFFFFF] border-[#E5EDE7] text-[#17251C]';

        const Icon =
          toast.type === 'success'
            ? CheckCircle2
            : toast.type === 'error'
              ? AlertCircle
              : Info;

        const iconColor =
          toast.type === 'success'
            ? 'text-[#166534]'
            : toast.type === 'error'
              ? 'text-[#B91C1C]'
              : 'text-[#647067]';

        return (
          <div
            key={toast.id}
            role="status"
            className={`pointer-events-auto flex items-start gap-3 rounded-xl border px-4 py-3 shadow-sm ${toneClasses}`}
          >
            <Icon className={`w-5 h-5 shrink-0 mt-0.5 ${iconColor}`} />
            <p className="text-sm font-medium leading-snug flex-1">{toast.message}</p>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              className="p-1 -m-1 text-[#647067] hover:text-[#17251C] transition-colors shrink-0"
              aria-label="Dismiss notification"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
