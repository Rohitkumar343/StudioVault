/**
 * HTMLAudioElement-backed preview player for playing real audio preview files
 * (e.g. Electron local file URLs or custom `studiovault-media://` protocol URLs).
 */

type TickListener = (currentTimeSeconds: number, durationSeconds: number) => void;
type EndListener = () => void;
type ErrorListener = (message: string) => void;

class PreviewAudioEngine {
  private audio: HTMLAudioElement | null = null;
  private onTick: TickListener | null = null;
  private onEnded: EndListener | null = null;
  private onError: ErrorListener | null = null;
  private currentSource: string | null = null;

  constructor() {
    if (typeof window !== 'undefined' && typeof Audio !== 'undefined') {
      this.audio = new Audio();
      this.audio.preload = 'metadata';

      this.audio.addEventListener('timeupdate', () => {
        if (!this.audio) return;
        const duration = Number.isFinite(this.audio.duration) ? this.audio.duration : 0;
        this.onTick?.(this.audio.currentTime, duration);
      });

      this.audio.addEventListener('loadedmetadata', () => {
        if (!this.audio) return;
        const duration = Number.isFinite(this.audio.duration) ? this.audio.duration : 0;
        this.onTick?.(this.audio.currentTime, duration);
      });

      this.audio.addEventListener('ended', () => {
        this.onEnded?.();
      });

      this.audio.addEventListener('error', () => {
        this.onError?.('Audio preview file could not be loaded in this runtime.');
      });
    }
  }

  configureCallbacks(
    onTick: TickListener,
    onEnded: EndListener,
    onError?: ErrorListener
  ) {
    this.onTick = onTick;
    this.onEnded = onEnded;
    this.onError = onError ?? null;
  }

  loadSource(sourceUrl: string | null) {
    if (!this.audio) return;
    if (this.currentSource === sourceUrl) return;

    this.audio.pause();
    this.currentSource = sourceUrl;

    if (!sourceUrl) {
      this.audio.removeAttribute('src');
      this.audio.load();
      return;
    }

    this.audio.src = sourceUrl;
    this.audio.load();
  }

  async play(): Promise<boolean> {
    if (!this.audio || !this.currentSource) return false;
    try {
      await this.audio.play();
      return true;
    } catch {
      this.onError?.('Unable to play audio preview.');
      return false;
    }
  }

  pause() {
    this.audio?.pause();
  }

  seek(seconds: number) {
    if (!this.audio || !this.currentSource) return;
    const max = Number.isFinite(this.audio.duration) ? this.audio.duration : seconds;
    this.audio.currentTime = Math.max(0, Math.min(max, seconds));
    this.onTick?.(this.audio.currentTime, Number.isFinite(this.audio.duration) ? this.audio.duration : 0);
  }

  setVolume(volume: number, muted: boolean) {
    if (!this.audio) return;
    this.audio.volume = Math.max(0, Math.min(1, volume));
    this.audio.muted = muted;
  }
}

export const audioEngine = new PreviewAudioEngine();
