import React, { useState } from 'react';
import { FolderPlus, X } from 'lucide-react';

interface AddFolderModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirmFolder: (label: string, path: string, watchEnabled: boolean) => void;
  onRequestNativePicker: () => void;
}

export const AddFolderModal: React.FC<AddFolderModalProps> = ({
  isOpen,
  onClose,
  onConfirmFolder,
  onRequestNativePicker,
}) => {
  const [label, setLabel] = useState('');
  const [path, setPath] = useState('D:\\Music Projects\\');
  const [watchEnabled, setWatchEnabled] = useState(true);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedPath = path.trim();
    if (!trimmedPath) return;
    const derivedLabel =
      label.trim() ||
      trimmedPath.split(/[\\/]/).filter(Boolean).pop() ||
      'FL Projects';
    onConfirmFolder(derivedLabel, trimmedPath, watchEnabled);
    setLabel('');
    setPath('D:\\Music Projects\\');
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Add Monitored Folder"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
    >
      <div className="w-full max-w-md rounded-2xl bg-[#13141B] border border-[#262938] shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#202330] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <FolderPlus className="w-4 h-4 text-[#A78BFA]" />
            <h2 className="text-[15px] font-semibold text-[#F9FAFB]">
              Add Project Folder
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1 rounded-lg text-[#9CA3AF] hover:text-white hover:bg-[#1E212E]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div>
            <label className="block text-[12px] text-[#9CA3AF] mb-1.5">
              Folder Label
            </label>
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g. Client Commissions"
              autoFocus
              className="w-full h-9 px-3 rounded-lg bg-[#0F1016] border border-[#262A3B] text-[13px] text-[#F3F4F6] placeholder-[#6B7280] focus:outline-none focus:border-[#8B5CF6]"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-[12px] text-[#9CA3AF]">
                Windows Directory Path
              </label>
              <button
                type="button"
                onClick={onRequestNativePicker}
                className="text-[11px] font-medium text-[#A78BFA] hover:text-[#C4B5FD]"
              >
                Browse via Electron
              </button>
            </div>
            <input
              type="text"
              value={path}
              onChange={(e) => setPath(e.target.value)}
              placeholder="D:\Music Projects\Beats"
              className="w-full h-9 px-3 rounded-lg bg-[#0F1016] border border-[#262A3B] font-mono-tabular text-[12px] text-[#F3F4F6] focus:outline-none focus:border-[#8B5CF6]"
            />
          </div>

          <label className="flex items-center gap-2.5 text-[12px] text-[#D1D5DB] cursor-pointer">
            <input
              type="checkbox"
              checked={watchEnabled}
              onChange={(e) => setWatchEnabled(e.target.checked)}
              className="accent-[#8B5CF6] w-4 h-4"
            />
            <span>Monitor folder for new or updated .flp files</span>
          </label>

          <div className="pt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-lg bg-[#1A1C27] hover:bg-[#232635] text-[12px] font-medium text-[#D1D5DB]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] text-[12px] font-semibold text-white"
            >
              Register Folder
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
