import React from 'react';
import { FolderPlus, LayoutGrid, List, RefreshCw, Search, X } from 'lucide-react';
import type { ScanProgressState, SortField, ViewMode } from '../types/project';

interface LibraryToolbarProps {
  title: string;
  projectCount: number;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
  sortField: SortField;
  onSortFieldChange: (field: SortField) => void;
  onAddFolder: () => void;
  onScanFolders: () => void;
  scanProgress: ScanProgressState;
}

export const LibraryToolbar: React.FC<LibraryToolbarProps> = ({
  title,
  projectCount,
  searchQuery,
  onSearchChange,
  searchInputRef,
  viewMode,
  onViewModeChange,
  sortField,
  onSortFieldChange,
  onAddFolder,
  onScanFolders,
  scanProgress,
}) => {
  return (
    <div className="px-6 pt-5 pb-4 shrink-0 border-b border-[#1A1C26]">
      <div className="flex items-baseline justify-between gap-4 mb-4">
        <div>
          <h1 className="text-[22px] font-semibold text-[#F9FAFB] tracking-tight leading-tight">
            {title}
          </h1>
          <p className="text-[12px] text-[#6B7280] mt-0.5 tabular-nums">
            {projectCount} {projectCount === 1 ? 'project' : 'projects'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="sv-sort" className="text-[12px] text-[#6B7280] whitespace-nowrap">
            Sort by
          </label>
          <select
            id="sv-sort"
            value={sortField}
            onChange={(e) => onSortFieldChange(e.target.value as SortField)}
            className="bg-[#151720] border border-[#242736] text-[#D1D5DB] text-[12px] font-medium rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-[#8B5CF6]"
          >
            <option value="modifiedAt">Last Modified</option>
            <option value="displayName">Project Name</option>
            <option value="bpm">BPM</option>
            <option value="timeSpentMinutes">Time Spent</option>
          </select>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        {/* Search Bar */}
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search projects, tags, keys, BPM..."
            aria-label="Search projects"
            className="w-full h-9 pl-9 pr-16 rounded-lg bg-[#151720] border border-[#242736] text-[13px] text-[#F3F4F6] placeholder-[#6B7280] focus:outline-none focus:border-[#8B5CF6] transition-colors"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded text-[#6B7280] hover:text-[#F3F4F6]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          ) : (
            <span className="hidden sm:inline-flex items-center gap-1 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none">
              <kbd className="px-1.5 py-0.5 text-[10px] font-mono-tabular text-[#9CA3AF] bg-[#1E212D] border border-[#2C3042] rounded">
                Ctrl
              </kbd>
              <kbd className="px-1.5 py-0.5 text-[10px] font-mono-tabular text-[#9CA3AF] bg-[#1E212D] border border-[#2C3042] rounded">
                K
              </kbd>
            </span>
          )}
        </div>

        {/* Add Folder & Scan Actions */}
        <button
          type="button"
          onClick={onAddFolder}
          disabled={scanProgress.isScanning}
          className="h-9 px-3.5 rounded-lg bg-[#171923] hover:bg-[#1E212E] border border-[#262938] text-[13px] font-medium text-[#E5E7EB] inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
        >
          <FolderPlus className="w-4 h-4 text-[#9CA3AF]" />
          <span>Add Folder</span>
        </button>

        <button
          type="button"
          onClick={onScanFolders}
          disabled={scanProgress.isScanning}
          className="h-9 px-3.5 rounded-lg bg-[#171923] hover:bg-[#1E212E] border border-[#262938] text-[13px] font-medium text-[#E5E7EB] inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 disabled:opacity-70"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 text-[#9CA3AF] ${
              scanProgress.isScanning ? 'animate-spin text-[#A78BFA]' : ''
            }`}
          />
          <span>{scanProgress.isScanning ? 'Scanning...' : 'Scan'}</span>
        </button>

        {/* List / Card View Toggle */}
        <div
          role="group"
          aria-label="View mode"
          className="h-9 p-0.5 rounded-lg bg-[#151720] border border-[#242736] inline-flex items-center shrink-0"
        >
          <button
            type="button"
            onClick={() => onViewModeChange('grid')}
            aria-label="Card view"
            title="Card view"
            aria-pressed={viewMode === 'grid'}
            className={`w-8 h-8 rounded-md flex items-center justify-center transition-colors ${
              viewMode === 'grid'
                ? 'bg-[#8B5CF6] text-white'
                : 'text-[#8C92A4] hover:text-[#F3F4F6]'
            }`}
          >
            <LayoutGrid className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onViewModeChange('list')}
            aria-label="List view"
            title="List view"
            aria-pressed={viewMode === 'list'}
            className={`w-8 h-8 rounded-md flex items-center justify-center transition-colors ${
              viewMode === 'list'
                ? 'bg-[#8B5CF6] text-white'
                : 'text-[#8C92A4] hover:text-[#F3F4F6]'
            }`}
          >
            <List className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Live Scanning Progress Row */}
      {scanProgress.isScanning && (
        <div
          role="status"
          aria-live="polite"
          className="mt-3 px-3 py-2 rounded-lg bg-[#151720] border border-[#2A2D3D] flex items-center justify-between gap-3 text-[12px]"
        >
          <span className="text-[#D1D5DB] truncate">
            Scanning <span className="font-medium text-[#F3F4F6]">{scanProgress.currentFolderLabel}</span> for .flp projects...
          </span>
          <span className="text-[#8C92A4] tabular-nums whitespace-nowrap shrink-0">
            {scanProgress.inspectedFilesCount} files inspected · {scanProgress.discoveredProjectsCount} .flp found
          </span>
        </div>
      )}
    </div>
  );
};
