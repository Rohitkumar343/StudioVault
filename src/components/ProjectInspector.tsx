import React, { useEffect, useState } from 'react';
import {
  Activity,
  ChevronDown,
  Clock,
  Copy,
  Check,
  ExternalLink,
  FileArchive,
  Folder,
  History,
  Layers,
  Loader2,
  Music,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Star,
  X,
} from 'lucide-react';
import { ProjectArtwork } from '../data/artworks';
import type { PreviewProgressEvent } from '../types/electron';
import type { FlProject, FlProjectBackup, ProjectCategory } from '../types/project';
import { formatDurationCompact, formatShortDate, MUSICAL_KEYS } from '../utils/formatters';

interface ProjectInspectorProps {
  project: FlProject | null;
  categories: ProjectCategory[];
  previewGeneration?: PreviewProgressEvent | null;
  onClose: () => void;
  onUpdateProject: (projectId: string, updates: Partial<FlProject>) => void;
  onOpenInFlStudio: (project: FlProject) => void;
  onRevealInExplorer: (project: FlProject) => void;
  onGeneratePreview: (project: FlProject) => void;
  onArchiveAsZip: (project: FlProject) => void;
  onOpenBackupInFlStudio: (backup: FlProjectBackup) => void;
  onRestoreBackupVersion: (project: FlProject, backup: FlProjectBackup) => void;
}

export const ProjectInspector: React.FC<ProjectInspectorProps> = ({
  project,
  categories,
  previewGeneration,
  onClose,
  onUpdateProject,
  onOpenInFlStudio,
  onRevealInExplorer,
  onGeneratePreview,
  onArchiveAsZip,
  onOpenBackupInFlStudio,
  onRestoreBackupVersion,
}) => {
  const [copiedPath, setCopiedPath] = useState(false);
  const [isAddingTag, setIsAddingTag] = useState(false);
  const [tagDraft, setTagDraft] = useState('');
  const [bpmDraft, setBpmDraft] = useState('');
  const [notesDraft, setNotesDraft] = useState('');
  const [isEditingNotes, setIsEditingNotes] = useState(false);

  useEffect(() => {
    if (project) {
      setBpmDraft(String(project.bpm));
      setNotesDraft(project.notes);
      setIsAddingTag(false);
      setTagDraft('');
      setIsEditingNotes(false);
    }
  }, [project]);

  if (!project) {
    return null;
  }

  const handleCopyPath = async () => {
    try {
      await navigator.clipboard.writeText(project.filePath);
      setCopiedPath(true);
      setTimeout(() => setCopiedPath(false), 1600);
    } catch {
      // Clipboard API unavailable
    }
  };

  const handleAddTag = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = tagDraft.trim();
    if (!cleaned) {
      setIsAddingTag(false);
      return;
    }
    if (!project.tags.some((t) => t.toLowerCase() === cleaned.toLowerCase())) {
      onUpdateProject(project.id, { tags: [...project.tags, cleaned] });
    }
    setTagDraft('');
    setIsAddingTag(false);
  };

  const handleRemoveTag = (tagToRemove: string) => {
    onUpdateProject(project.id, {
      tags: project.tags.filter((t) => t !== tagToRemove),
    });
  };

  const commitBpm = () => {
    const parsed = Number.parseInt(bpmDraft, 10);
    if (!Number.isNaN(parsed) && parsed >= 20 && parsed <= 300) {
      onUpdateProject(project.id, { bpm: parsed });
    } else {
      setBpmDraft(String(project.bpm));
    }
  };

  const commitNotes = () => {
    onUpdateProject(project.id, { notes: notesDraft.trim() });
    setIsEditingNotes(false);
  };

  return (
    <aside
      aria-label="Project inspector"
      className="w-[340px] shrink-0 bg-[#121318] border-l border-[#1E202B] flex flex-col overflow-y-auto"
    >
      <div className="p-4 space-y-4">
        {/* Artwork Header */}
        <div className="relative aspect-[16/10] w-full rounded-xl overflow-hidden bg-[#0E1016] border border-[#232634]">
          <ProjectArtwork presetId={project.artworkId} />

          <button
            type="button"
            onClick={() =>
              onUpdateProject(project.id, { isFavorite: !project.isFavorite })
            }
            aria-label={project.isFavorite ? 'Remove favorite' : 'Mark favorite'}
            className="absolute top-2.5 left-2.5 w-8 h-8 rounded-full bg-[#0E1016]/75 border border-white/10 flex items-center justify-center text-[#E5E7EB] hover:text-white transition-colors"
          >
            <Star
              className={`w-4 h-4 ${
                project.isFavorite ? 'text-[#A78BFA] fill-current' : ''
              }`}
            />
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close inspector"
            className="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-[#0E1016]/75 border border-white/10 flex items-center justify-center text-[#D1D5DB] hover:text-white hover:bg-[#1E202B] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Project Title & File Path */}
        <div>
          <h2 className="text-[18px] font-semibold text-[#F9FAFB] leading-snug break-words">
            {project.displayName}
          </h2>

          <div className="mt-2 flex items-start gap-2 text-[12px] text-[#8C92A4]">
            <Folder className="w-3.5 h-3.5 mt-0.5 shrink-0 text-[#6B7280]" />
            <span className="font-mono-tabular text-[11px] leading-relaxed break-all flex-1">
              {project.filePath}
            </span>
            <button
              type="button"
              onClick={handleCopyPath}
              title="Copy file path"
              aria-label="Copy file path"
              className="p-1 rounded text-[#6B7280] hover:text-[#F3F4F6] hover:bg-[#1E212D] shrink-0 transition-colors"
            >
              {copiedPath ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>

        {/* Category Selector + Editable Tags */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative inline-flex items-center">
              <select
                aria-label="Project category"
                value={project.categoryId ?? ''}
                onChange={(e) =>
                  onUpdateProject(project.id, {
                    categoryId: e.target.value || null,
                  })
                }
                className="appearance-none bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-[12px] font-medium pl-3 pr-7 py-1.5 rounded-lg cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#A78BFA] transition-colors"
              >
                <option value="" className="bg-[#171923] text-[#E5E7EB]">
                  Uncategorized
                </option>
                {categories.map((cat) => (
                  <option
                    key={cat.id}
                    value={cat.id}
                    className="bg-[#171923] text-[#E5E7EB]"
                  >
                    {cat.name}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-white/90 absolute right-2 pointer-events-none" />
            </div>

            {!isAddingTag ? (
              <button
                type="button"
                onClick={() => setIsAddingTag(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#181A24] hover:bg-[#202331] border border-[#262938] text-[12px] font-medium text-[#D1D5DB] transition-colors"
              >
                <Plus className="w-3.5 h-3.5 text-[#9CA3AF]" />
                <span>Add Tag</span>
              </button>
            ) : (
              <form onSubmit={handleAddTag} className="inline-flex items-center gap-1">
                <input
                  type="text"
                  value={tagDraft}
                  onChange={(e) => setTagDraft(e.target.value)}
                  onBlur={handleAddTag}
                  placeholder="Tag name..."
                  autoFocus
                  maxLength={20}
                  className="w-28 px-2.5 py-1 text-[12px] rounded-lg bg-[#101117] border border-[#8B5CF6] text-[#F3F4F6] focus:outline-none"
                />
              </form>
            )}
          </div>

          {project.tags.length > 0 && (
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-[#9CA3AF]">
              {project.tags.map((tag, idx) => (
                <span key={tag} className="inline-flex items-center gap-1 group">
                  {idx > 0 && <span className="text-[#4B5563]">·</span>}
                  <span>{tag}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveTag(tag)}
                    aria-label={`Remove tag ${tag}`}
                    className="opacity-0 group-hover:opacity-100 text-[#6B7280] hover:text-rose-400 transition-opacity"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* 2x2 Musical Metadata Grid */}
        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-xl bg-[#171923] border border-[#232635] px-3 py-2.5 flex items-center gap-2.5">
            <Activity className="w-4 h-4 text-[#8C92A4] shrink-0" />
            <div className="min-w-0 flex-1">
              <div className="text-[11px] text-[#6B7280]">BPM</div>
              <input
                type="number"
                min={20}
                max={300}
                aria-label="BPM"
                value={bpmDraft}
                onChange={(e) => setBpmDraft(e.target.value)}
                onBlur={commitBpm}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.currentTarget.blur();
                  }
                }}
                className="w-full bg-transparent text-[14px] font-semibold text-[#F3F4F6] tabular-nums focus:outline-none"
              />
            </div>
          </div>

          <div className="rounded-xl bg-[#171923] border border-[#232635] px-3 py-2.5 flex items-center gap-2.5">
            <Music className="w-4 h-4 text-[#8C92A4] shrink-0" />
            <div className="min-w-0 flex-1">
              <div className="text-[11px] text-[#6B7280]">Key</div>
              <select
                aria-label="Musical Key"
                value={project.musicalKey}
                onChange={(e) =>
                  onUpdateProject(project.id, { musicalKey: e.target.value })
                }
                className="w-full bg-transparent text-[13px] font-semibold text-[#F3F4F6] focus:outline-none cursor-pointer truncate"
              >
                {MUSICAL_KEYS.map((keyName) => (
                  <option
                    key={keyName}
                    value={keyName}
                    className="bg-[#171923] text-[#F3F4F6]"
                  >
                    {keyName}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="rounded-xl bg-[#171923] border border-[#232635] px-3 py-2.5 flex items-center gap-2.5">
            <Clock className="w-4 h-4 text-[#8C92A4] shrink-0" />
            <div className="min-w-0">
              <div className="text-[11px] text-[#6B7280]">Duration</div>
              <div className="text-[14px] font-semibold text-[#F3F4F6] tabular-nums">
                {formatDurationCompact(project.timeSpentMinutes)}
              </div>
            </div>
          </div>

          <div className="rounded-xl bg-[#171923] border border-[#232635] px-3 py-2.5 flex items-center gap-2.5">
            <Layers className="w-4 h-4 text-[#8C92A4] shrink-0" />
            <div className="min-w-0">
              <div className="text-[11px] text-[#6B7280]">Samples</div>
              <div className="text-[14px] font-semibold text-[#F3F4F6] tabular-nums">
                {project.samplesCount}
              </div>
            </div>
          </div>
        </div>

        {/* Primary & Secondary Electron Action Buttons */}
        <div className="space-y-2.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenInFlStudio(project)}
              className="flex-1 h-10 px-4 rounded-xl bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-[13px] font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
            >
              <ExternalLink className="w-4 h-4" />
              <span>Open in FL Studio</span>
            </button>

            <button
              type="button"
              onClick={() => onRevealInExplorer(project)}
              title="Reveal in Windows Explorer"
              aria-label="Reveal in Windows Explorer"
              className="w-10 h-10 rounded-xl bg-[#171923] hover:bg-[#1F2230] border border-[#262938] text-[#D1D5DB] flex items-center justify-center shrink-0 transition-colors"
            >
              <Folder className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {(() => {
              const isGeneratingThis = previewGeneration?.projectId === project.id;
              return (
                <button
                  type="button"
                  onClick={() => onGeneratePreview(project)}
                  disabled={Boolean(previewGeneration)}
                  className="h-9 px-3 rounded-xl bg-[#171923] hover:bg-[#1F2230] border border-[#262938] text-[12px] font-medium text-[#E5E7EB] inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {isGeneratingThis ? (
                    <Loader2 className="w-3.5 h-3.5 text-[#A78BFA] animate-spin" />
                  ) : (
                    <Play className="w-3.5 h-3.5 text-[#9CA3AF]" />
                  )}
                  <span>{isGeneratingThis ? 'Generating...' : 'Generate Preview'}</span>
                </button>
              );
            })()}

            <button
              type="button"
              onClick={() => onArchiveAsZip(project)}
              className="h-9 px-3 rounded-xl bg-[#171923] hover:bg-[#1F2230] border border-[#262938] text-[12px] font-medium text-[#E5E7EB] inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <FileArchive className="w-3.5 h-3.5 text-[#9CA3AF]" />
              <span>Archive as ZIP</span>
            </button>
          </div>

          {previewGeneration && previewGeneration.projectId === project.id && (
            <div
              role="status"
              aria-live="polite"
              className="rounded-xl bg-[#161822] border border-[#2A2D3D] px-3 py-2.5 space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="text-[#D1D5DB] truncate">
                  {previewGeneration.message}
                </span>
                <span className="text-[#A78BFA] font-mono-tabular shrink-0">
                  {previewGeneration.progressPercent}%
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-[#242736] overflow-hidden">
                <div
                  className="h-full bg-[#8B5CF6] transition-all duration-300"
                  style={{
                    width: `${Math.max(8, Math.min(100, previewGeneration.progressPercent))}%`,
                  }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Project Notes */}
        <div className="pt-1">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-[13px] font-semibold text-[#E5E7EB]">Notes</h3>
            <button
              type="button"
              onClick={() => {
                if (isEditingNotes) {
                  commitNotes();
                } else {
                  setIsEditingNotes(true);
                }
              }}
              aria-label={isEditingNotes ? 'Save notes' : 'Edit notes'}
              className="p-1 rounded text-[#8C92A4] hover:text-[#F3F4F6] hover:bg-[#1D202C] transition-colors"
            >
              {isEditingNotes ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Pencil className="w-3.5 h-3.5" />
              )}
            </button>
          </div>

          {isEditingNotes ? (
            <textarea
              value={notesDraft}
              onChange={(e) => setNotesDraft(e.target.value)}
              onBlur={commitNotes}
              rows={4}
              autoFocus
              placeholder="Write arrangement, mixing, or plugin notes..."
              className="w-full rounded-xl bg-[#151720] border border-[#8B5CF6] p-3 text-[12px] text-[#E5E7EB] leading-relaxed focus:outline-none resize-none"
            />
          ) : (
            <div
              onClick={() => setIsEditingNotes(true)}
              className="rounded-xl bg-[#161822] border border-[#232635] hover:border-[#32364B] p-3 text-[12px] text-[#9CA3AF] leading-relaxed min-h-[84px] cursor-text transition-colors"
            >
              {project.notes ? (
                project.notes
              ) : (
                <span className="text-[#6B7280]">
                  Click to add arrangement or mix notes...
                </span>
              )}
            </div>
          )}
        </div>

        {/* Associated FL Studio Backups */}
        {project.backups && project.backups.length > 0 && (
          <div className="pt-1">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-[13px] font-semibold text-[#E5E7EB] flex items-center gap-1.5">
                <History className="w-3.5 h-3.5 text-[#A78BFA]" />
                <span>Backups</span>
              </h3>
              <span className="text-[11px] text-[#6B7280] tabular-nums">
                {project.backups.length}
              </span>
            </div>

            <div className="space-y-1.5">
              {project.backups.map((backup) => (
                <div
                  key={backup.id}
                  title={backup.filePath}
                  className="rounded-xl bg-[#161822] border border-[#232635] px-3 py-2 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-[12px] font-medium text-[#E5E7EB] truncate">
                      {backup.backupLabel}
                    </div>
                    <div className="text-[11px] text-[#6B7280] tabular-nums truncate">
                      {formatShortDate(backup.modifiedAt)} · {backup.fileName}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onOpenBackupInFlStudio(backup)}
                      title="Open backup in FL Studio"
                      aria-label={`Open ${backup.fileName} in FL Studio`}
                      className="p-1.5 rounded-lg text-[#9CA3AF] hover:text-white hover:bg-[#222636] transition-colors"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onRestoreBackupVersion(project, backup)}
                      title="Restore this backup version"
                      aria-label={`Restore ${backup.fileName}`}
                      className="p-1.5 rounded-lg text-[#A78BFA] hover:text-white hover:bg-[#251E3E] transition-colors"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
