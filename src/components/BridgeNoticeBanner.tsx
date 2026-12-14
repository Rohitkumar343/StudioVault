import React from 'react';
import { AlertCircle, Info, X } from 'lucide-react';

export interface BridgeNotice {
  id: string;
  title: string;
  message: string;
  channel?: string;
  variant?: 'info' | 'error';
}

interface BridgeNoticeBannerProps {
  notice: BridgeNotice | null;
  onDismiss: () => void;
}

export const BridgeNoticeBanner: React.FC<BridgeNoticeBannerProps> = ({
  notice,
  onDismiss,
}) => {
  if (!notice) return null;

  const isError = notice.variant === 'error';

  return (
    <div
      role={isError ? 'alert' : 'status'}
      className={`fixed bottom-24 right-6 z-40 max-w-sm rounded-xl bg-[#171923] border shadow-2xl p-3.5 flex items-start gap-3 ${
        isError ? 'border-rose-500/40' : 'border-[#2E3347]'
      }`}
    >
      <div
        className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
          isError
            ? 'bg-rose-500/15 text-rose-400'
            : 'bg-[#251E3E] text-[#C4B5FD]'
        }`}
      >
        {isError ? (
          <AlertCircle className="w-4 h-4" />
        ) : (
          <Info className="w-4 h-4" />
        )}
      </div>

      <div className="min-w-0 flex-1">
        <div className="text-[13px] font-semibold text-[#F3F4F6]">{notice.title}</div>
        <p className="text-[12px] text-[#9CA3AF] mt-0.5 leading-relaxed">
          {notice.message}
        </p>
        {notice.channel && (
          <div className="mt-1.5 text-[11px] font-mono-tabular text-[#8B5CF6] truncate">
            IPC: {notice.channel}
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss notification"
        className="p-1 rounded text-[#6B7280] hover:text-white shrink-0"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};
