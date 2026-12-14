import React from 'react';
import { Info, X } from 'lucide-react';

export interface BridgeNotice {
  id: string;
  title: string;
  message: string;
  channel?: string;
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

  return (
    <div
      role="status"
      className="fixed bottom-24 right-6 z-40 max-w-sm rounded-xl bg-[#171923] border border-[#2E3347] shadow-2xl p-3.5 flex items-start gap-3"
    >
      <div className="w-7 h-7 rounded-lg bg-[#251E3E] text-[#C4B5FD] flex items-center justify-center shrink-0 mt-0.5">
        <Info className="w-4 h-4" />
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
