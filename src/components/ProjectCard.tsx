import React from 'react';
import { Check, MoreVertical, Pause, Play } from 'lucide-react';
import { ProjectArtwork } from '../data/artworks';
import type { FlProject, ProjectCategory } from '../types/project';
import { formatDurationCompact, formatShortDate } from '../utils/formatters';

interface ProjectCardProps {
  project: FlProject;
  category: ProjectCategory | undefined;
  isSelected: boolean;
  isPlaying: boolean;
  onSelect: () => void;
  onPlayToggle: (e: React.MouseEvent) => void;
  onOpenContextMenu: (e: React.MouseEvent) => void;
}

export const ProjectCard: React.FC<ProjectCardProps> = ({
  project,
  category,
  isSelected,
  isPlaying,
  onSelect,
  onPlayToggle,
  onOpenContextMenu,
}) => {
  return (
    <article
      onClick={onSelect}
      onContextMenu={(e) => {
        e.preventDefault();
        onOpenContextMenu(e);
      }}
      className={`group rounded-xl overflow-hidden bg-[#161821] transition-colors duration-150 cursor-pointer flex flex-col ${
        isSelected
          ? 'border border-[#8B5CF6] ring-1 ring-[#8B5CF6]/40 bg-[#1B1D29]'
          : 'border border-[#232634] hover:border-[#34394E] hover:bg-[#1A1C27]'
      }`}
    >
      {/* Artwork Thumbnail */}
      <div className="relative aspect-[16/9] w-full overflow-hidden bg-[#101218]">
        <ProjectArtwork presetId={project.artworkId} />

        {/* Subtle Category Label */}
        {category && (
          <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md bg-[#0E1016]/80 backdrop-blur-sm border border-white/10 text-[10px] font-semibold tracking-wider text-[#E5E7EB] uppercase">
            {category.name}
          </span>
        )}

        {/* Selected Check Indicator */}
        {isSelected && (
          <span
            aria-label="Selected project"
            className="absolute top-2.5 right-2.5 w-5 h-5 rounded-md bg-[#8B5CF6] text-white flex items-center justify-center"
          >
            <Check className="w-3.5 h-3.5 stroke-[2.5]" />
          </span>
        )}

        {/* Quick Play / Pause Hover Trigger */}
        {project.hasAudioPreview && (
          <button
            type="button"
            onClick={onPlayToggle}
            aria-label={isPlaying ? `Pause ${project.displayName}` : `Play ${project.displayName}`}
            className={`absolute bottom-2.5 right-2.5 w-8 h-8 rounded-full flex items-center justify-center transition-opacity duration-150 ${
              isPlaying
                ? 'bg-[#8B5CF6] text-white opacity-100'
                : 'bg-[#0E1016]/85 text-white border border-white/15 opacity-0 group-hover:opacity-100 hover:bg-[#8B5CF6]'
            }`}
          >
            {isPlaying ? (
              <Pause className="w-3.5 h-3.5 fill-current" />
            ) : (
              <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
            )}
          </button>
        )}
      </div>

      {/* Card Body */}
      <div className="px-3.5 py-3 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-[14px] font-semibold text-[#F3F4F6] truncate">
            {project.displayName}
          </h3>
          <p className="text-[11px] text-[#8C92A4] mt-1 flex items-center gap-1.5 tabular-nums truncate">
            <span>{formatShortDate(project.modifiedAt)}</span>
            {project.timeSpentMinutes > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span>{formatDurationCompact(project.timeSpentMinutes)}</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span>{project.bpm > 0 ? `${project.bpm} BPM` : '— BPM'}</span>
          </p>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpenContextMenu(e);
          }}
          aria-label={`Actions for ${project.displayName}`}
          className="w-7 h-7 rounded-md shrink-0 flex items-center justify-center text-[#6B7280] hover:text-[#F3F4F6] hover:bg-[#242837] transition-colors"
        >
          <MoreVertical className="w-4 h-4" />
        </button>
      </div>
    </article>
  );
};
