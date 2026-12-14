const { spawn } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');

const activePreviewRenders = new Set();
const RENDER_TIMEOUT_MS = 5 * 60 * 1000;
const WAVEFORM_BARS = 48;
const PREVIEW_BITRATE_KBPS = 96;

function normalizePathKey(p) {
  return String(p || '')
    .replace(/\//g, '\\')
    .replace(/\\+$/, '')
    .trim()
    .toLowerCase();
}

function buildMediaUrl(filePath) {
  return `studiovault-media://preview?file=${encodeURIComponent(path.resolve(filePath))}`;
}

function runProcess(command, args, options = {}) {
  const { timeoutMs = 120000, captureStdout = false } = options;

  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      stdio: ['ignore', captureStdout ? 'pipe' : 'pipe', 'pipe'],
      windowsHide: Boolean(options.windowsHide),
    });

    const stdoutChunks = [];
    const stderrChunks = [];
    let timedOut = false;

    const timer =
      timeoutMs > 0
        ? setTimeout(() => {
            timedOut = true;
            try {
              child.kill();
            } catch {
              // Ignore kill errors
            }
          }, timeoutMs)
        : null;

    if (child.stdout) {
      child.stdout.on('data', (chunk) => {
        if (captureStdout) {
          stdoutChunks.push(chunk);
        }
      });
    }

    if (child.stderr) {
      child.stderr.on('data', (chunk) => {
        if (stderrChunks.length < 64) {
          stderrChunks.push(chunk);
        }
      });
    }

    child.on('error', (err) => {
      if (timer) clearTimeout(timer);
      reject(err);
    });

    child.on('close', (code) => {
      if (timer) clearTimeout(timer);
      const stderrText = Buffer.concat(stderrChunks).toString('utf8');
      const stdoutBuf = captureStdout ? Buffer.concat(stdoutChunks) : Buffer.alloc(0);

      if (timedOut) {
        reject(
          new Error(
            'Process timed out after 5 minutes. Check if FL Studio is waiting on a plugin or license prompt.'
          )
        );
        return;
      }

      resolve({ code: code ?? 1, stdoutBuf, stderrText });
    });
  });
}

async function resolveFfmpegPath() {
  try {
    const bundledPath = require('ffmpeg-static');
    if (typeof bundledPath === 'string' && bundledPath && fs.existsSync(bundledPath)) {
      return bundledPath;
    }
  } catch {
    // Fallback to PATH lookup
  }

  try {
    const res = await runProcess('ffmpeg', ['-version'], {
      timeoutMs: 4000,
      windowsHide: true,
    });
    if (res.code === 0) return 'ffmpeg';
  } catch {
    // Not on PATH
  }

  return null;
}

async function resolveFlStudioExecutable(configuredPath) {
  if (typeof configuredPath === 'string' && configuredPath.trim()) {
    const resolved = path.resolve(configuredPath.trim());
    if (fs.existsSync(resolved)) {
      return resolved;
    }
  }

  const candidateRoots = [
    process.env.ProgramFiles,
    process.env['ProgramFiles(x86)'],
    'C:\\Program Files',
    'C:\\Program Files (x86)',
  ].filter(Boolean);

  for (const root of candidateRoots) {
    const imageLineDir = path.join(root, 'Image-Line');
    if (!fs.existsSync(imageLineDir)) continue;

    try {
      const entries = await fsp.readdir(imageLineDir, { withFileTypes: true });
      const flDirs = entries
        .filter((e) => e.isDirectory() && /^fl studio/i.test(e.name))
        .map((e) => e.name)
        .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));

      for (const dirName of flDirs) {
        for (const exeName of ['FL64.exe', 'FL.exe']) {
          const exePath = path.join(imageLineDir, dirName, exeName);
          if (fs.existsSync(exePath)) {
            return exePath;
          }
        }
      }
    } catch {
      // Ignore inaccessible directories
    }
  }

  return null;
}

function parseFfmpegDurationSeconds(stderrText) {
  const match = /Duration:\s*(\d{2}):(\d{2}):(\d{2}(?:\.\d+)?)/i.exec(stderrText);
  if (!match) return 0;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  const seconds = Number(match[3]);
  const total = hours * 3600 + minutes * 60 + seconds;
  return Number.isFinite(total) ? Math.round(total * 100) / 100 : 0;
}

function computeWaveformPeaksFromPcm16(pcmBuffer, barsCount = WAVEFORM_BARS) {
  const totalSamples = Math.floor(pcmBuffer.length / 2);
  if (totalSamples < barsCount) {
    return [];
  }

  const samplesPerBar = Math.floor(totalSamples / barsCount);
  const rawPeaks = [];
  let maxPeak = 0;

  for (let bar = 0; bar < barsCount; bar++) {
    const startSample = bar * samplesPerBar;
    const endSample = Math.min(totalSamples, startSample + samplesPerBar);
    const step = Math.max(1, Math.floor((endSample - startSample) / 120));
    let barMax = 0;

    for (let s = startSample; s < endSample; s += step) {
      const sampleVal = Math.abs(pcmBuffer.readInt16LE(s * 2)) / 32768;
      if (sampleVal > barMax) barMax = sampleVal;
    }

    rawPeaks.push(barMax);
    if (barMax > maxPeak) maxPeak = barMax;
  }

  if (maxPeak <= 0.001) {
    return Array.from({ length: barsCount }, () => 0.16);
  }

  return rawPeaks.map((v) =>
    Math.max(0.14, Math.min(1, Math.round((v / maxPeak) * 100) / 100))
  );
}

async function inspectAudioWithFfmpeg(ffmpegPath, audioPath) {
  if (!ffmpegPath) {
    return { durationSeconds: 0, waveformPeaks: [] };
  }

  try {
    const res = await runProcess(
      ffmpegPath,
      ['-i', audioPath, '-ac', '1', '-ar', '8000', '-f', 's16le', 'pipe:1'],
      { timeoutMs: 30000, captureStdout: true, windowsHide: true }
    );

    let durationSeconds = parseFfmpegDurationSeconds(res.stderrText);
    if (durationSeconds <= 0 && res.stdoutBuf.length > 0) {
      durationSeconds = Math.round((res.stdoutBuf.length / 2 / 8000) * 100) / 100;
    }

    const waveformPeaks = computeWaveformPeaksFromPcm16(res.stdoutBuf, WAVEFORM_BARS);
    return { durationSeconds, waveformPeaks };
  } catch {
    return { durationSeconds: 0, waveformPeaks: [] };
  }
}

async function waitForStableFile(filePath, maxWaitMs = 2000) {
  const deadline = Date.now() + maxWaitMs;
  while (Date.now() <= deadline) {
    try {
      const stat = await fsp.stat(filePath);
      if (stat.isFile() && stat.size > 0) {
        return stat;
      }
    } catch {
      // File may still be flushing
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  return null;
}

function getCacheFilePath(projectFilePath, cacheDir) {
  const stem = path.basename(projectFilePath, path.extname(projectFilePath));
  const safeSlug =
    stem
      .replace(/[^a-zA-Z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'project';
  const hash = crypto
    .createHash('sha1')
    .update(normalizePathKey(projectFilePath))
    .digest('hex')
    .slice(0, 12);
  return path.join(cacheDir, `${safeSlug}-${hash}.mp3`);
}

async function generateProjectPreview({
  projectId,
  projectFilePath,
  outputDirectory,
  flStudioExecutablePath,
  defaultCacheDir,
  allowedPreviewDirs,
  onProgress,
}) {
  if (typeof projectFilePath !== 'string' || !projectFilePath.trim()) {
    return {
      supported: true,
      ok: false,
      channel: 'studiovault:fl:render-preview',
      message: 'Selected project has no valid local .flp file path.',
    };
  }

  const resolvedFlpPath = path.resolve(projectFilePath.trim());
  if (!resolvedFlpPath.toLowerCase().endsWith('.flp')) {
    return {
      supported: true,
      ok: false,
      channel: 'studiovault:fl:render-preview',
      message: 'Audio preview generation is only supported for valid .flp project files.',
    };
  }

  const lockKey = normalizePathKey(resolvedFlpPath);
  if (activePreviewRenders.has(lockKey)) {
    return {
      supported: true,
      ok: false,
      channel: 'studiovault:fl:render-preview',
      message: 'Preview generation is already in progress for this project.',
    };
  }
  activePreviewRenders.add(lockKey);

  try {
    onProgress?.({
      projectId,
      stage: 'validating',
      message: 'Validating project file and cache...',
      progressPercent: 10,
    });

    let flpStat;
    try {
      flpStat = await fsp.stat(resolvedFlpPath);
      if (!flpStat.isFile()) {
        throw new Error('Not a file.');
      }
    } catch {
      return {
        supported: true,
        ok: false,
        channel: 'studiovault:fl:render-preview',
        message: `Project file was not found on disk: ${resolvedFlpPath}. Re-scan your folder if it was moved or deleted.`,
      };
    }

    const cacheDir =
      typeof outputDirectory === 'string' && outputDirectory.trim()
        ? path.resolve(outputDirectory.trim())
        : defaultCacheDir;
    await fsp.mkdir(cacheDir, { recursive: true });
    allowedPreviewDirs.add(path.resolve(cacheDir));

    const cacheMp3Path = getCacheFilePath(resolvedFlpPath, cacheDir);
    const ffmpegPath = await resolveFfmpegPath();

    // Reuse existing cached MP3 preview when present, non-empty, and newer than the .flp
    try {
      const cacheStat = await fsp.stat(cacheMp3Path);
      if (cacheStat.isFile() && cacheStat.size > 1024 && cacheStat.mtimeMs >= flpStat.mtimeMs) {
        onProgress?.({
          projectId,
          stage: 'cache-hit',
          message: 'Loading valid cached 96 kbps preview...',
          progressPercent: 85,
        });

        const audioInfo = await inspectAudioWithFfmpeg(ffmpegPath, cacheMp3Path);
        return {
          supported: true,
          ok: true,
          channel: 'studiovault:fl:render-preview',
          message: 'Loaded cached 96 kbps MP3 preview.',
          data: {
            projectId,
            outputAudioPath: cacheMp3Path,
            playableUrl: buildMediaUrl(cacheMp3Path),
            durationSeconds: audioInfo.durationSeconds,
            bitrateKbps: PREVIEW_BITRATE_KBPS,
            waveformPeaks: audioInfo.waveformPeaks,
            cached: true,
          },
        };
      }
    } catch {
      // Cache miss or stale preview; continue to FL Studio render
    }

    const flExe = await resolveFlStudioExecutable(flStudioExecutablePath);
    if (!flExe) {
      return {
        supported: true,
        ok: false,
        channel: 'studiovault:fl:render-preview',
        message:
          'FL Studio executable (FL64.exe) could not be found. Set your FL Studio path in Settings and try again.',
      };
    }

    if (!ffmpegPath) {
      return {
        supported: true,
        ok: false,
        channel: 'studiovault:fl:render-preview',
        message:
          'FFmpeg binary for 96 kbps MP3 encoding was not found. Run npm install in your project folder or ensure ffmpeg is on your system PATH.',
      };
    }

    // Choose a temporary render format that will not overwrite any pre-existing user export next to the .flp
    const projectDir = path.dirname(resolvedFlpPath);
    const projectStem = path.basename(resolvedFlpPath, path.extname(resolvedFlpPath));
    let chosenFormat = null;
    let tempRenderPath = null;

    for (const fmt of ['wav', 'flac', 'mp3']) {
      const candidate = path.join(projectDir, `${projectStem}.${fmt}`);
      if (!fs.existsSync(candidate)) {
        chosenFormat = fmt;
        tempRenderPath = candidate;
        break;
      }
    }

    if (!chosenFormat || !tempRenderPath) {
      return {
        supported: true,
        ok: false,
        channel: 'studiovault:fl:render-preview',
        message:
          'Cannot safely render temporary audio because .wav, .flac, and .mp3 exports already exist alongside this .flp file.',
      };
    }

    const tempMp3CachePath = `${cacheMp3Path}.tmp-${Date.now()}.mp3`;

    try {
      onProgress?.({
        projectId,
        stage: 'rendering',
        message: `Rendering ${path.basename(resolvedFlpPath)} with FL Studio...`,
        progressPercent: 35,
      });

      const flResult = await runProcess(
        flExe,
        ['/R', `/E${chosenFormat}`, resolvedFlpPath],
        { timeoutMs: RENDER_TIMEOUT_MS }
      );

      const renderedStat = await waitForStableFile(tempRenderPath, 2500);
      if (flResult.code !== 0 || !renderedStat) {
        const detail = flResult.stderrText.trim();
        return {
          supported: true,
          ok: false,
          channel: 'studiovault:fl:render-preview',
          message: detail
            ? `FL Studio render failed (exit code ${flResult.code}): ${detail}`
            : `FL Studio exited (code ${flResult.code}) without producing rendered audio. Ensure FL Studio is licensed and the project opens without blocking dialogs.`,
        };
      }

      onProgress?.({
        projectId,
        stage: 'encoding',
        message: 'Encoding 96 kbps MP3 preview into local cache...',
        progressPercent: 75,
      });

      const encResult = await runProcess(
        ffmpegPath,
        [
          '-y',
          '-i',
          tempRenderPath,
          '-vn',
          '-codec:a',
          'libmp3lame',
          '-b:a',
          `${PREVIEW_BITRATE_KBPS}k`,
          tempMp3CachePath,
        ],
        { timeoutMs: 120000, windowsHide: true }
      );

      if (encResult.code !== 0 || !fs.existsSync(tempMp3CachePath)) {
        return {
          supported: true,
          ok: false,
          channel: 'studiovault:fl:render-preview',
          message: `Failed to encode 96 kbps MP3 preview: ${encResult.stderrText.trim() || 'FFmpeg error.'}`,
        };
      }

      await fsp.rename(tempMp3CachePath, cacheMp3Path);

      onProgress?.({
        projectId,
        stage: 'finalizing',
        message: 'Loading preview into audio player...',
        progressPercent: 95,
      });

      const audioInfo = await inspectAudioWithFfmpeg(ffmpegPath, cacheMp3Path);

      return {
        supported: true,
        ok: true,
        channel: 'studiovault:fl:render-preview',
        message: `Generated 96 kbps MP3 preview (${path.basename(cacheMp3Path)}).`,
        data: {
          projectId,
          outputAudioPath: cacheMp3Path,
          playableUrl: buildMediaUrl(cacheMp3Path),
          durationSeconds: audioInfo.durationSeconds,
          bitrateKbps: PREVIEW_BITRATE_KBPS,
          waveformPeaks: audioInfo.waveformPeaks,
          cached: false,
        },
      };
    } finally {
      await fsp.unlink(tempRenderPath).catch(() => {});
      await fsp.unlink(tempMp3CachePath).catch(() => {});
    }
  } catch (err) {
    return {
      supported: true,
      ok: false,
      channel: 'studiovault:fl:render-preview',
      message: err?.message || 'Unexpected error during audio preview generation.',
    };
  } finally {
    activePreviewRenders.delete(lockKey);
  }
}

module.exports = {
  generateProjectPreview,
  buildMediaUrl,
};
