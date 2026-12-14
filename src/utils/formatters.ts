import type { CategoryColorToken } from '../types/project';

export function formatDurationCompact(minutes: number): string {
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hrs <= 0) return `${mins}m`;
  return `${hrs}h ${mins.toString().padStart(2, '0')}m`;
}

export function formatAudioTime(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatShortDate(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return isoDate;
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const year = date.getFullYear();
  return `${month}/${day}/${year}`;
}

export const CATEGORY_COLOR_DOT: Record<CategoryColorToken, string> = {
  slate: 'bg-slate-400',
  amber: 'bg-amber-400',
  emerald: 'bg-emerald-400',
  blue: 'bg-blue-400',
  violet: 'bg-violet-400',
  rose: 'bg-rose-400',
  cyan: 'bg-cyan-400',
};

export const CATEGORY_COLOR_OPTIONS: { token: CategoryColorToken; label: string; dotClass: string }[] = [
  { token: 'slate', label: 'Slate', dotClass: 'bg-slate-400' },
  { token: 'amber', label: 'Amber', dotClass: 'bg-amber-400' },
  { token: 'emerald', label: 'Emerald', dotClass: 'bg-emerald-400' },
  { token: 'blue', label: 'Blue', dotClass: 'bg-blue-400' },
  { token: 'violet', label: 'Violet', dotClass: 'bg-violet-400' },
  { token: 'rose', label: 'Rose', dotClass: 'bg-rose-400' },
  { token: 'cyan', label: 'Cyan', dotClass: 'bg-cyan-400' },
];

export const MUSICAL_KEYS = [
  'C Major',
  'C Minor',
  'C# Minor',
  'D Major',
  'D Minor',
  'Eb Major',
  'Eb Minor',
  'E Major',
  'E Minor',
  'F Major',
  'F Minor',
  'F# Minor',
  'G Major',
  'G Minor',
  'Ab Major',
  'Ab Minor',
  'A Major',
  'A Minor',
  'Bb Major',
  'Bb Minor',
  'B Minor',
];
