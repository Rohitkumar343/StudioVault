import React, { useEffect, useRef } from 'react';
import {
  Archive,
  ArchiveRestore,
  ExternalLink,
  FileArchive,
  FileAudio,
  FolderOpen,
  Play,
  Star,
  Tag,
  Trash2,
} from 'lucide-react';
import type { FlProject, ProjectCategory } from '../types/project';

interface ProjectContextMenuProps {
  project: FlProject;
  categories: ProjectCategory[];
  position: { x: number; y: number };
  onClose: () => void;
  onOpenInFlStudio: (project: FlProject) => void;
  onRevealInExplorer: (project: FlProject) => void;
  onPlayPreview: (project: FlProject) => void;
  onGeneratePreview: (project: FlProject) => void;
  onArchiveAsZip: (project: FlProject) => void;
  onToggleFavorite: (projectId: string) => void;
  onToggleArchive: (projectId: string) => void;
  onAssignCategory: (projectId: string, categoryId: string | null) => void;
  onRemoveProject: (projectId: string) => void;
}

export const ProjectContextMenu: React.FC<ProjectContextMenuProps> = ({
  project,
  categories,
  position,
  onClose,
  onOpenInFlStudio,
  onRevealInExplorer,
  onPlayPreview,
  onGeneratePreview,
  onArchiveAsZip,
  onToggleFavorite,
  onToggleArchive,
  onAssignCategory,
  onRemoveProject,
}) => {
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [onClose]);

  const clampedX = Math.min(position.x, window.innerWidth - 240);
  const clampedY = Math.min(position.y, window.innerHeight - 360);

  const itemClass =
    'w-full px-3 py-1.5 text-left text-[12px] text-[#E5E7EB] hover:bg-[#232635] flex items-center gap-2.5 rounded-md transition-colors';

  return (
    <div
      ref={menuRef}
      role="menu"
      style={{ top: Math.max(12, clampedY), left: Math.max(12, clampedX) }}
      className="fixed z-50 w-56 rounded-xl bg-[#171923] border border-[#2A2E40] shadow-2xl p-1.5 select-none"
    >
      <div className="px-2.5 py-1.5 border-b border-[#242736] mb-1">
        <p className="text-[11px] font-semibold text-[#F3F4F6] truncate">{project.displayName}</p>
      </div>

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onOpenInFlStudio(project);
          onClose();
        }}
        className={itemClass}
      >
        <ExternalLink className="w-3.5 h-3.5 text-[#A78BFA]" />
        <span>Open in FL Studio</span>
      </button>

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onRevealInExplorer(project);
          onClose();
        }}
        className={itemClass}
      >
        <FolderOpen className="w-3.5 h-3.5 text-[#9CA3AF]" />
        <span>Reveal in Explorer</span>
      </button>

      {project.hasAudioPreview && (
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            onPlayPreview(project);
            onClose();
          }}
          className={itemClass}
        >
          <Play className="w-3.5 h-3.5 text-[#9CA3AF]" />
          <span>Play Audio Preview</span>
        </button>
      )}

      <div className="my-1 border-t border-[#242736]" />

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onToggleFavorite(project.id);
          onClose();
        }}
        className={itemClass}
      >
        <Star
          className={`w-3.5 h-3.5 ${
            project.isFavorite ? 'text-[#A78BFA] fill-current' : 'text-[#9CA3AF]'
          }`}
        />
        <span>{project.isFavorite ? 'Remove Favorite' : 'Add to Favorites'}</span>
      </button>

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onGeneratePreview(project);
          onClose();
        }}
        className={itemClass}
      >
        <FileAudio className="w-3.5 h-3.5 text-[#9CA3AF]" />
        <span>Generate Preview</span>
      </button>

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onArchiveAsZip(project);
          onClose();
        }}
        className={itemClass}
      >
        <FileArchive className="w-3.5 h-3.5 text-[#9CA3AF]" />
        <span>Archive as ZIP</span>
      </button>

      {/* Move to Category */}
      <div className="my-1 border-t border-[#242736] pt-1">
        <div className="px-2.5 py-1 text-[11px] font-medium text-[#6B7280] flex items-center gap-1.5">
          <Tag className="w-3 h-3" />
          <span>Category</span>
        </div>
        <div className="max-h-32 overflow-y-auto space-y-0.5 px-1">
          {categories.map((cat) => {
            const active = project.categoryId === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  onAssignCategory(project.id, active ? null : cat.id);
                  onClose();
                }}
                className={`w-full px-2 py-1 text-left text-[12px] rounded flex items-center justify-between ${
                  active
                    ? 'bg-[#251E3E] text-[#C4B5FD]'
                    : 'text-[#9CA3AF] hover:bg-[#232635] hover:text-[#F3F4F6]'
                }`}
              >
                <span className="truncate">{cat.name}</span>
                {active && <span className="text-[10px]">Active</span>}
              </button>
            );
          })}
        </div>
      </div>

      <div className="my-1 border-t border-[#242736]" />

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onToggleArchive(project.id);
          onClose();
        }}
        className={itemClass}
      >
        {project.isArchived ? (
          <>
            <ArchiveRestore className="w-3.5 h-3.5 text-[#9CA3AF]" />
            <span>Restore from Archive</span>
          </>
        ) : (
          <>
            <Archive className="w-3.5 h-3.5 text-[#9CA3AF]" />
            <span>Move to Archive</span>
          </>
        )}
      </button>

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onRemoveProject(project.id);
          onClose();
        }}
        className="w-full px-3 py-1.5 text-left text-[12px] text-rose-400 hover:bg-rose-500/10 flex items-center gap-2.5 rounded-md transition-colors"
      >
        <Trash2 className="w-3.5 h-3.5" />
        <span>Remove from Library</span>
      </button>
    </div>
  );
};
