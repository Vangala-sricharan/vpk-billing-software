import { AlertTriangle, RefreshCw } from 'lucide-react';
import type { DatabaseStatus } from '../types/billing';

interface DbStatusBannerProps {
  database: DatabaseStatus;
  retrying: boolean;
  onRetry: () => void;
}

export function DbStatusBanner({ database, retrying, onRetry }: DbStatusBannerProps) {
  if (database.connected) return null;

  const isAuthError =
    database.errorKind === 'bad_auth' ||
    Boolean(database.error && /bad auth|authentication failed/i.test(database.error));

  return (
    <div
      role="alert"
      className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-4 py-3.5 text-[#78350F]"
    >
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-[#B45309] shrink-0 mt-0.5" />
          <div className="text-sm leading-relaxed">
            <p className="font-semibold text-[#78350F]">
              {isAuthError
                ? 'MongoDB Atlas rejected the credentials in MONGODB_URI'
                : 'MongoDB Atlas connection is required'}
            </p>
            <p className="text-[#92400E] mt-0.5">
              {database.error ||
                `Unable to reach database "${database.dbName}". Check MONGODB_URI in your server environment.`}
            </p>
            {isAuthError && (
              <ul className="mt-2 list-disc pl-5 space-y-1 text-xs text-[#92400E]">
                <li>Confirm the database username and password in Atlas → Database Access.</li>
                <li>Remove any angle brackets (<code>&lt; &gt;</code>) left around the password.</li>
                <li>URL-encode special characters in the password (for example: <code>@</code> → <code>%40</code>, <code>#</code> → <code>%23</code>, <code>:</code> → <code>%3A</code>).</li>
              </ul>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={onRetry}
          disabled={retrying}
          className="inline-flex items-center justify-center gap-2 min-h-[40px] px-4 py-2 rounded-lg bg-[#FFFFFF] border border-[#FCD34D] text-sm font-medium text-[#78350F] hover:bg-[#FEF3C7] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 self-start"
        >
          <RefreshCw className={`w-4 h-4 ${retrying ? 'animate-spin' : ''}`} />
          {retrying ? 'Checking...' : 'Retry Connection'}
        </button>
      </div>
    </div>
  );
}
