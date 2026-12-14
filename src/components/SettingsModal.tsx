import React, { useEffect, useState } from 'react';
import { Folder, FolderPlus, RotateCcw, Trash2, X } from 'lucide-react';
import type { AppSettings, WatchedFolder } from '../types/project';

interface SettingsModalProps {
  isOpen: boolean;
  settings: AppSettings;
  watchedFolders: WatchedFolder[];
  isElectronRuntime: boolean;
  onClose: () => void;
  onSaveSettings: (next: AppSettings) => void;
  onAddFolderClick: () => void;
  onToggleFolderWatch: (folderId: string) => void;
  onRemoveFolder: (folderId: string) => void;
  onResetMetadata: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  settings,
  watchedFolders,
  isElectronRuntime,
  onClose,
  onSaveSettings,
  onAddFolderClick,
  onToggleFolderWatch,
  onRemoveFolder,
  onResetMetadata,
}) => {
  const [draft, setDraft] = useState<AppSettings>(settings);

  useEffect(() => {
    if (isOpen) {
      setDraft(settings);
    }
  }, [isOpen, settings]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveSettings(draft);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="StudioVault Settings"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
    >
      <div className="w-full max-w-2xl rounded-2xl bg-[#13141B] border border-[#262938] shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#202330] flex items-center justify-between">
          <div>
            <h2 className="text-[17px] font-semibold text-[#F9FAFB]">Settings</h2>
            <p className="text-[12px] text-[#6B7280] mt-0.5">
              FL Studio paths, monitored folders, and local JSON metadata storage
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[#9CA3AF] hover:text-white hover:bg-[#1E212E]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-6 overflow-y-auto">
          {/* Runtime Mode Note */}
          <div className="rounded-xl bg-[#181A24] border border-[#262A3B] px-4 py-3 text-[12px] text-[#9CA3AF] leading-relaxed">
            <span className="font-semibold text-[#E5E7EB]">Runtime Mode: </span>
            {isElectronRuntime
              ? 'Electron Desktop Bridge Connected (Native Windows filesystem & FL Studio IPC active).'
              : 'Web Interface Preview (Electron IPC interfaces ready; native filesystem actions will notify without simulating OS operations).'}
          </div>

          {/* Paths */}
          <div className="space-y-4">
            <h3 className="text-[13px] font-semibold text-[#E5E7EB]">
              FL Studio & Export Paths
            </h3>

            <div>
              <label className="block text-[12px] text-[#9CA3AF] mb-1.5">
                FL Studio Executable Path
              </label>
              <input
                type="text"
                value={draft.flStudioExecutablePath}
                onChange={(e) =>
                  setDraft({ ...draft, flStudioExecutablePath: e.target.value })
                }
                className="w-full h-9 px-3 rounded-lg bg-[#0F1016] border border-[#262A3B] font-mono-tabular text-[12px] text-[#F3F4F6] focus:outline-none focus:border-[#8B5CF6]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[12px] text-[#9CA3AF] mb-1.5">
                  Audio Preview Output Directory
                </label>
                <input
                  type="text"
                  value={draft.previewOutputDirectory}
                  onChange={(e) =>
                    setDraft({ ...draft, previewOutputDirectory: e.target.value })
                  }
                  className="w-full h-9 px-3 rounded-lg bg-[#0F1016] border border-[#262A3B] font-mono-tabular text-[12px] text-[#F3F4F6] focus:outline-none focus:border-[#8B5CF6]"
                />
              </div>

              <div>
                <label className="block text-[12px] text-[#9CA3AF] mb-1.5">
                  ZIP Archive Output Directory
                </label>
                <input
                  type="text"
                  value={draft.archiveOutputDirectory}
                  onChange={(e) =>
                    setDraft({ ...draft, archiveOutputDirectory: e.target.value })
                  }
                  className="w-full h-9 px-3 rounded-lg bg-[#0F1016] border border-[#262A3B] font-mono-tabular text-[12px] text-[#F3F4F6] focus:outline-none focus:border-[#8B5CF6]"
                />
              </div>
            </div>
          </div>

          {/* Monitored Folders */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-[13px] font-semibold text-[#E5E7EB]">
                Monitored Project Folders
              </h3>
              <button
                type="button"
                onClick={onAddFolderClick}
                className="px-2.5 py-1 rounded-lg bg-[#1A1C27] hover:bg-[#232635] border border-[#292D3F] text-[12px] font-medium text-[#E5E7EB] inline-flex items-center gap-1.5"
              >
                <FolderPlus className="w-3.5 h-3.5 text-[#A78BFA]" />
                <span>Add Folder</span>
              </button>
            </div>

            <div className="space-y-2">
              {watchedFolders.length === 0 ? (
                <div className="px-3.5 py-4 rounded-xl bg-[#171923] border border-[#232635] text-[12px] text-[#6B7280] text-center">
                  No monitored folders configured yet.
                </div>
              ) : (
                watchedFolders.map((folder) => (
                  <div
                    key={folder.id}
                    className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl bg-[#171923] border border-[#232635]"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Folder className="w-4 h-4 text-[#A78BFA] shrink-0" />
                      <div className="min-w-0">
                        <div className="text-[13px] font-medium text-[#F3F4F6] truncate">
                          {folder.label}
                        </div>
                        <div className="text-[11px] font-mono-tabular text-[#6B7280] truncate">
                          {folder.path}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onToggleFolderWatch(folder.id)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors ${
                          folder.watchEnabled
                            ? 'bg-[#251E3E] border-[#8B5CF6]/40 text-[#C4B5FD]'
                            : 'bg-[#12131A] border-[#252837] text-[#6B7280]'
                        }`}
                      >
                        {folder.watchEnabled ? 'Watching' : 'Paused'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveFolder(folder.id)}
                        aria-label={`Remove ${folder.label}`}
                        className="p-1.5 rounded-md text-[#6B7280] hover:text-rose-400 hover:bg-[#232634]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Toggles */}
          <div className="space-y-2.5">
            <label className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-[#171923] border border-[#232635] cursor-pointer">
              <span className="text-[13px] text-[#E5E7EB]">
                Scan monitored folders automatically on launch
              </span>
              <input
                type="checkbox"
                checked={draft.autoScanOnLaunch}
                onChange={(e) =>
                  setDraft({ ...draft, autoScanOnLaunch: e.target.checked })
                }
                className="accent-[#8B5CF6] w-4 h-4"
              />
            </label>

            <label className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-[#171923] border border-[#232635] cursor-pointer">
              <span className="text-[13px] text-[#E5E7EB]">
                Enable real-time filesystem watcher for new .flp saves
              </span>
              <input
                type="checkbox"
                checked={draft.watchFileSystemChanges}
                onChange={(e) =>
                  setDraft({ ...draft, watchFileSystemChanges: e.target.checked })
                }
                className="accent-[#8B5CF6] w-4 h-4"
              />
            </label>
          </div>

          {/* Footer Actions */}
          <div className="pt-2 border-t border-[#202330] flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={onResetMetadata}
              className="px-3 py-2 rounded-lg text-[12px] font-medium text-[#9CA3AF] hover:text-[#F3F4F6] hover:bg-[#1B1E2A] inline-flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Clear Local Metadata</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg bg-[#1A1C27] hover:bg-[#232635] text-[13px] font-medium text-[#D1D5DB]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] text-[13px] font-semibold text-white"
              >
                Save Changes
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
