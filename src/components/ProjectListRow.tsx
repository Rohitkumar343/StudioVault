import React from 'react';
import { MoreVertical, Pause, Play, Star } from 'lucide-react';
import { ProjectArtwork } from '../data/artworks';
import type { FlProject, ProjectCategory } from '../types/project';
import {
  CATEGORY_COLOR_DOT,
  formatDurationCompact,
  formatShortDate,
} from '../utils/formatters';

interface ProjectListRowProps {
  project: FlProject;
  category: ProjectCategory | undefined;
  isSelected: boolean;
  isPlaying: boolean;
  onSelect: () => void;
  onPlayToggle: (e: React.MouseEvent) => void;
  onToggleFavorite: (e: React.MouseEvent) => void;
  onOpenContextMenu: (e: React.MouseEvent) => void;
}

export const ProjectListRow: React.FC<ProjectListRowProps> = ({
  project,
  category,
  isSelected,
  isPlaying,
  onSelect,
  onPlayToggle,
  onToggleFavorite,
  onOpenContextMenu,
}) => {
  return (
    <div
      role="row"
      onClick={onSelect}
      onContextMenu={(e) => {
        e.preventDefault();
        onOpenContextMenu(e);
      }}
      className={`group flex items-center gap-3 px-3 py-2.5 rounded-lg cursor-pointer transition-colors duration-150 ${
        isSelected
          ? 'bg-[#1D1F2D] border border-[#8B5CF6]/70'
          : 'bg-[#151720] border border-[#212432] hover:bg-[#191B26] hover:border-[#2F3347]'
      }`}
    >
      {/* Thumbnail + Play button */}
      <div className="relative w-11 h-8 rounded-md overflow-hidden shrink-0 bg-[#0E1016]">
        <ProjectArtwork presetId={project.artworkId} />
        {project.hasAudioPreview && (
          <button
            type="button"
            onClick={onPlayToggle}
            aria-label={isPlaying ? 'Pause preview' : 'Play preview'}
            className={`absolute inset-0 flex items-center justify-center bg-black/55 transition-opacity ${
              isPlaying ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
            }`}
          >
            {isPlaying ? (
              <Pause className="w-3.5 h-3.5 text-[#C4B5FD] fill-current" />
            ) : (
              <Play className="w-3.5 h-3.5 text-white fill-current ml-0.5" />
            )}
          </button>
        )}
      </div>

      {/* Name + Path */}
      <div className="flex-1 min-w-0">
        <div className="text-[13px] font-semibold text-[#F3F4F6] truncate">
          {project.displayName}
        </div>
        <div className="text-[11px] text-[#6B7280] truncate">{project.filePath}</div>
      </div>

      {/* Category */}
      <div className="hidden md:flex items-center gap-2 w-28 shrink-0 text-[12px] text-[#9CA3AF]">
        {category ? (
          <>
            <span className={`w-2 h-2 rounded-full shrink-0 ${CATEGORY_COLOR_DOT[category.color]}`} />
            <span className="truncate">{category.name}</span>
          </>
        ) : (
          <span className="text-[#6B7280]">Uncategorized</span>
        )}
      </div>

      {/* BPM & Key */}
      <div className="hidden lg:block w-28 shrink-0 text-[12px] text-[#9CA3AF] tabular-nums">
        <span>{project.bpm > 0 ? `${project.bpm} BPM` : '— BPM'}</span>
        <span className="text-[#4B5563] mx-1.5">·</span>
        <span>{project.musicalKey}</span>
      </div>

      {/* Duration & Date */}
      <div className="hidden sm:block w-36 shrink-0 text-right text-[12px] text-[#8C92A4] tabular-nums">
        {project.timeSpentMinutes > 0 && (
          <>
            <span>{formatDurationCompact(project.timeSpentMinutes)}</span>
            <span className="text-[#4B5563] mx-1.5">·</span>
          </>
        )}
        <span>{formatShortDate(project.modifiedAt)}</span>
      </div>

      {/* Favorite + Context Menu */}
      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={onToggleFavorite}
          aria-label={project.isFavorite ? 'Remove from favorites' : 'Add to favorites'}
          className={`w-7 h-7 rounded-md flex items-center justify-center transition-colors ${
            project.isFavorite
              ? 'text-[#A78BFA]'
              : 'text-[#6B7280] opacity-0 group-hover:opacity-100 hover:text-[#F3F4F6]'
          }`}
        >
          <Star className={`w-3.5 h-3.5 ${project.isFavorite ? 'fill-current' : ''}`} />
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpenContextMenu(e);
          }}
          aria-label={`Actions for ${project.displayName}`}
          className="w-7 h-7 rounded-md flex items-center justify-center text-[#6B7280] hover:text-[#F3F4F6] hover:bg-[#252938]"
        >
          <MoreVertical className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
