import React, { useRef } from 'react';
import {
  Maximize2,
  Pause,
  Play,
  Repeat,
  Shuffle,
  SkipBack,
  SkipForward,
  Star,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { ProjectArtwork } from '../data/artworks';
import type { AudioPlaybackState, FlProject } from '../types/project';
import { formatAudioTime } from '../utils/formatters';

interface AudioPlayerBarProps {
  project: FlProject | null;
  playback: AudioPlaybackState;
  onTogglePlay: () => void;
  onSeek: (seconds: number) => void;
  onNext: () => void;
  onPrevious: () => void;
  onToggleShuffle: () => void;
  onToggleRepeat: () => void;
  onVolumeChange: (volume: number) => void;
  onToggleMute: () => void;
  onToggleFavorite: (projectId: string) => void;
  onInspectActiveProject: () => void;
}

export const AudioPlayerBar: React.FC<AudioPlayerBarProps> = ({
  project,
  playback,
  onTogglePlay,
  onSeek,
  onNext,
  onPrevious,
  onToggleShuffle,
  onToggleRepeat,
  onVolumeChange,
  onToggleMute,
  onToggleFavorite,
  onInspectActiveProject,
}) => {
  const waveformRef = useRef<HTMLDivElement>(null);

  const progressRatio =
    playback.durationSeconds > 0
      ? Math.min(1, Math.max(0, playback.currentTimeSeconds / playback.durationSeconds))
      : 0;

  const handleWaveformClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!project || !waveformRef.current || playback.durationSeconds <= 0) return;
    const rect = waveformRef.current.getBoundingClientRect();
    const clickX = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
    const ratio = clickX / rect.width;
    onSeek(ratio * playback.durationSeconds);
  };

  const peaks =
    project?.waveformPeaks && project.waveformPeaks.length > 0
      ? project.waveformPeaks
      : Array.from({ length: 48 }, () => 0.14);

  const effectiveVolume = playback.isMuted ? 0 : playback.volume;
  const volumePercent = Math.round(effectiveVolume * 100);

  return (
    <footer
      aria-label="Audio preview player"
      className="h-[72px] shrink-0 bg-[#111218] border-t border-[#1E202B] px-4 flex items-center justify-between gap-4 select-none"
    >
      {/* Left: Track Artwork & Title */}
      <div className="flex items-center gap-3 w-[270px] min-w-0 shrink-0">
        <button
          type="button"
          onClick={onInspectActiveProject}
          disabled={!project}
          className="w-11 h-11 rounded-lg overflow-hidden bg-[#181A24] border border-[#242736] shrink-0 focus:outline-none focus:ring-2 focus:ring-[#8B5CF6] disabled:opacity-50"
          title={project ? 'Show in Inspector' : undefined}
        >
          {project ? (
            <ProjectArtwork presetId={project.artworkId} />
          ) : (
            <div className="w-full h-full bg-[#181A24]" />
          )}
        </button>

        <div className="min-w-0 flex-1">
          <div className="text-[13px] font-semibold text-[#F3F4F6] truncate">
            {project
              ? `${project.displayName.replace(/\.flp$/i, '')} (Preview)`
              : 'No Preview Selected'}
          </div>
          <div className="text-[11px] text-[#6B7280] truncate">
            {project ? `${project.bpm} BPM · ${project.musicalKey}` : 'StudioVault'}
          </div>
        </div>

        {project && (
          <button
            type="button"
            onClick={() => onToggleFavorite(project.id)}
            aria-label={project.isFavorite ? 'Remove favorite' : 'Add favorite'}
            className={`p-1.5 rounded-md transition-colors ${
              project.isFavorite
                ? 'text-[#A78BFA]'
                : 'text-[#6B7280] hover:text-[#F3F4F6]'
            }`}
          >
            <Star className={`w-4 h-4 ${project.isFavorite ? 'fill-current' : ''}`} />
          </button>
        )}
      </div>

      {/* Center: Transport + Interactive Waveform + Seek Bar + Duration */}
      <div className="flex-1 max-w-2xl flex items-center gap-4 min-w-0">
        {/* Transport Buttons */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onToggleShuffle}
            aria-label="Toggle shuffle"
            aria-pressed={playback.isShuffle}
            className={`p-1.5 rounded-md transition-colors ${
              playback.isShuffle
                ? 'text-[#A78BFA]'
                : 'text-[#6B7280] hover:text-[#D1D5DB]'
            }`}
          >
            <Shuffle className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onPrevious}
            aria-label="Previous track"
            className="p-1.5 rounded-md text-[#9CA3AF] hover:text-white transition-colors"
          >
            <SkipBack className="w-4 h-4 fill-current" />
          </button>

          <button
            type="button"
            onClick={onTogglePlay}
            disabled={!project}
            aria-label={playback.isPlaying ? 'Pause' : 'Play'}
            className="w-9 h-9 rounded-full bg-[#C4B5FD] hover:bg-[#DDD6FE] text-[#111218] flex items-center justify-center transition-colors disabled:opacity-40"
          >
            {playback.isPlaying ? (
              <Pause className="w-4 h-4 fill-current" />
            ) : (
              <Play className="w-4 h-4 fill-current ml-0.5" />
            )}
          </button>

          <button
            type="button"
            onClick={onNext}
            aria-label="Next track"
            className="p-1.5 rounded-md text-[#9CA3AF] hover:text-white transition-colors"
          >
            <SkipForward className="w-4 h-4 fill-current" />
          </button>

          <button
            type="button"
            onClick={onToggleRepeat}
            aria-label="Toggle repeat"
            aria-pressed={playback.isRepeat}
            className={`p-1.5 rounded-md transition-colors ${
              playback.isRepeat
                ? 'text-[#A78BFA]'
                : 'text-[#6B7280] hover:text-[#D1D5DB]'
            }`}
          >
            <Repeat className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Waveform + Seek Slider */}
        <div className="flex-1 flex flex-col justify-center gap-1 min-w-0">
          <div
            ref={waveformRef}
            onClick={handleWaveformClick}
            role="slider"
            aria-label="Waveform seek bar"
            aria-valuemin={0}
            aria-valuemax={Math.round(playback.durationSeconds)}
            aria-valuenow={Math.round(playback.currentTimeSeconds)}
            tabIndex={0}
            className="h-7 flex items-center gap-[2px] cursor-pointer group"
          >
            {peaks.map((peak, index) => {
              const barRatio = index / peaks.length;
              const isPlayed = barRatio <= progressRatio;
              return (
                <div
                  key={index}
                  style={{ height: `${Math.max(16, Math.round(peak * 100))}%` }}
                  className={`flex-1 rounded-full transition-colors duration-100 ${
                    isPlayed
                      ? 'bg-[#8B5CF6]'
                      : 'bg-[#2B2F3F] group-hover:bg-[#3A3F54]'
                  }`}
                />
              );
            })}
          </div>

          <input
            type="range"
            min={0}
            max={playback.durationSeconds || 100}
            step={0.5}
            value={playback.currentTimeSeconds}
            onChange={(e) => onSeek(Number(e.target.value))}
            disabled={!project}
            aria-label="Track seek slider"
            style={{
              background: `linear-gradient(to right, #8B5CF6 ${
                progressRatio * 100
              }%, #252836 ${progressRatio * 100}%)`,
            }}
            className="sv-slider w-full h-1 rounded-full"
          />
        </div>

        {/* Duration */}
        <div className="text-[12px] text-[#9CA3AF] font-mono-tabular whitespace-nowrap shrink-0">
          {formatAudioTime(playback.currentTimeSeconds)}{' '}
          <span className="text-[#4B5563]">/</span>{' '}
          {formatAudioTime(playback.durationSeconds)}
        </div>
      </div>

      {/* Right: Volume Control & Inspector Focus */}
      <div className="flex items-center gap-2.5 w-48 justify-end shrink-0">
        <button
          type="button"
          onClick={onToggleMute}
          aria-label={playback.isMuted ? 'Unmute' : 'Mute'}
          className="p-1.5 rounded-md text-[#9CA3AF] hover:text-white transition-colors"
        >
          {playback.isMuted || playback.volume === 0 ? (
            <VolumeX className="w-4 h-4" />
          ) : (
            <Volume2 className="w-4 h-4" />
          )}
        </button>

        <input
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={effectiveVolume}
          onChange={(e) => onVolumeChange(Number(e.target.value))}
          aria-label="Volume"
          style={{
            background: `linear-gradient(to right, #8B5CF6 ${volumePercent}%, #252836 ${volumePercent}%)`,
          }}
          className="sv-slider w-24 h-1 rounded-full"
        />

        <button
          type="button"
          onClick={onInspectActiveProject}
          disabled={!project}
          title="Open active project in inspector"
          aria-label="Open active project in inspector"
          className="p-1.5 rounded-md text-[#8C92A4] hover:text-white hover:bg-[#1C1F2B] transition-colors disabled:opacity-40"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </button>
      </div>
    </footer>
  );
};
