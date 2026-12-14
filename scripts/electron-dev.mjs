import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const ELECTRON_DIR = path.join(ROOT_DIR, 'electron');
const VITE_BIN = path.join(ROOT_DIR, 'node_modules', 'vite', 'bin', 'vite.js');

const require = createRequire(import.meta.url);
const electronBinary = require('electron');

const DEFAULT_PORT = Number(process.env.STUDIOVAULT_DEV_PORT) || 5174;
let devUrl = `http://localhost:${DEFAULT_PORT}`;

let viteProcess = null;
let electronProcess = null;
let isShuttingDown = false;
let isRestartingElectron = false;
let restartTimer = null;

function waitForServer(url, timeoutMs = 30000) {
  const startedAt = Date.now();
  return new Promise((resolve, reject) => {
    const check = () => {
      if (isShuttingDown) {
        reject(new Error('Shutting down before Vite server became ready.'));
        return;
      }
      const req = http.get(url, (res) => {
        res.resume();
        resolve();
      });
      req.on('error', () => {
        if (Date.now() - startedAt > timeoutMs) {
          reject(new Error(`Timed out waiting for Vite dev server at ${url}`));
          return;
        }
        setTimeout(check, 200);
      });
      req.setTimeout(1000, () => {
        req.destroy();
      });
    };
    check();
  });
}

function startElectron() {
  if (isShuttingDown) return;

  console.log(`[StudioVault] Launching Electron -> ${devUrl}`);
  const child = spawn(electronBinary, ['.'], {
    cwd: ROOT_DIR,
    stdio: 'inherit',
    env: {
      ...process.env,
      STUDIOVAULT_DEV_URL: devUrl,
      ELECTRON_DEV: 'true',
      DISABLE_HMR: 'false',
    },
  });

  electronProcess = child;

  child.on('exit', (code, signal) => {
    if (electronProcess === child) {
      electronProcess = null;
    }
    if (isRestartingElectron) {
      isRestartingElectron = false;
      startElectron();
      return;
    }
    if (!isShuttingDown) {
      console.log(
        `[StudioVault] Electron exited (code=${code ?? 'null'}, signal=${signal ?? 'none'}). Stopping Vite dev server...`
      );
      shutdown(code ?? 0);
    }
  });
}

function restartElectron() {
  if (isShuttingDown) return;
  if (!electronProcess) {
    startElectron();
    return;
  }
  console.log('[StudioVault] Detected Electron main/preload change. Restarting Electron...');
  isRestartingElectron = true;
  electronProcess.kill();
}

function watchElectronFiles() {
  if (!fs.existsSync(ELECTRON_DIR)) return null;
  const watcher = fs.watch(ELECTRON_DIR, (_eventType, filename) => {
    if (!filename) return;
    if (!/\.(cjs|mjs|js)$/i.test(String(filename))) return;

    if (restartTimer) {
      clearTimeout(restartTimer);
    }
    restartTimer = setTimeout(() => {
      restartTimer = null;
      restartElectron();
    }, 300);
  });
  return watcher;
}

let electronWatcher = null;

function shutdown(exitCode = 0) {
  if (isShuttingDown) return;
  isShuttingDown = true;

  if (restartTimer) {
    clearTimeout(restartTimer);
    restartTimer = null;
  }
  if (electronWatcher) {
    electronWatcher.close();
    electronWatcher = null;
  }
  if (electronProcess && !electronProcess.killed) {
    electronProcess.kill();
  }
  if (viteProcess && !viteProcess.killed) {
    viteProcess.kill();
  }
  process.exit(exitCode);
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

async function main() {
  console.log('[StudioVault] Starting Vite dev server with HMR enabled...');

  viteProcess = spawn(
    process.execPath,
    [VITE_BIN, '--port', String(DEFAULT_PORT), '--host', 'localhost'],
    {
      cwd: ROOT_DIR,
      stdio: ['inherit', 'pipe', 'inherit'],
      env: {
        ...process.env,
        DISABLE_HMR: 'false',
      },
    }
  );

  viteProcess.stdout.on('data', (chunk) => {
    const text = chunk.toString();
    process.stdout.write(text);
    const match = /https?:\/\/localhost:\d+/i.exec(text);
    if (match) {
      devUrl = match[0];
    }
  });

  viteProcess.on('exit', (code) => {
    if (!isShuttingDown) {
      console.error(`[StudioVault] Vite dev server stopped unexpectedly (code=${code ?? 'null'}).`);
      shutdown(code ?? 1);
    }
  });

  await waitForServer(devUrl);
  electronWatcher = watchElectronFiles();
  startElectron();
}

main().catch((err) => {
  console.error('[StudioVault] Failed to start Electron development mode:', err);
  shutdown(1);
});
