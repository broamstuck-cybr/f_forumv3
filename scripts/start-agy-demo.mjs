#!/usr/bin/env node
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const PORT = Number(process.env.AGY_BRIDGE_PORT || 8799);
const LOCAL_URL = `http://127.0.0.1:${PORT}`;
const DATA_DIR = path.join(ROOT, '.data');
const TOKEN_FILE = path.join(DATA_DIR, 'agy-bridge-token');
const STATUS_FILE = path.join(DATA_DIR, 'agy-tunnel-status.json');
const MODEL_ID = process.env.AGY_SYNC_MODEL || 'gemini-4-hydrogen-medium';
const USER_LIMIT = Number(process.env.AGY_SYNC_USER_LIMIT || 15);
const IP_LIMIT = Number(process.env.AGY_SYNC_IP_LIMIT || 300);
const HEALTH_CHECK_INTERVAL_MS = 20_000;
const HEALTH_CHECK_TIMEOUT_MS = 7_000;

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function ensureBridgeToken() {
  const envToken = (process.env.AGY_BRIDGE_TOKEN || '').trim();
  if (envToken.length >= 16) return envToken;
  fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  if (fs.existsSync(TOKEN_FILE)) {
    const existing = fs.readFileSync(TOKEN_FILE, 'utf8').trim();
    if (existing.length >= 16) return existing;
  }
  const fresh = `ffagy_${crypto.randomBytes(24).toString('hex')}`;
  fs.writeFileSync(TOKEN_FILE, `${fresh}\n`, { encoding: 'utf8', mode: 0o600 });
  return fresh;
}

function writeStatus(patch) {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
    let current = {};
    if (fs.existsSync(STATUS_FILE)) {
      try {
        current = JSON.parse(fs.readFileSync(STATUS_FILE, 'utf8'));
      } catch {
        current = {};
      }
    }
    const next = { ...current, ...patch, updatedAt: new Date().toISOString() };
    fs.writeFileSync(STATUS_FILE, JSON.stringify(next, null, 2), { encoding: 'utf8', mode: 0o600 });
  } catch {
  }
}

async function probeHealth(url, timeoutMs = HEALTH_CHECK_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(`${url}/health`, { signal: controller.signal });
    return resp.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

async function waitForHealth(url, timeoutMs = 20_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await probeHealth(url, 3_500)) return true;
    await sleep(700);
  }
  return false;
}

async function waitForInternet() {
  while (!shuttingDown) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5_000);
    try {
      const resp = await fetch('https://1.1.1.1/cdn-cgi/trace', { signal: controller.signal });
      clearTimeout(timer);
      if (resp.ok) return;
    } catch {
      clearTimeout(timer);
    }
    await sleep(3_000);
  }
}

function runSyncGateway(baseUrl, token) {
  return new Promise((resolve, reject) => {
    const child = spawn('npx', ['tsx', 'scripts/sync-agy-gateway.ts'], {
      cwd: ROOT,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: {
        ...process.env,
        AGY_SYNC_BASE_URL: baseUrl,
        AGY_SYNC_API_KEY: token,
        AGY_SYNC_MODEL: MODEL_ID,
        AGY_SYNC_USER_LIMIT: String(USER_LIMIT),
        AGY_SYNC_IP_LIMIT: String(IP_LIMIT),
      },
    });
    let out = '';
    let err = '';
    child.stdout.on('data', (d) => { out += d.toString('utf8'); });
    child.stderr.on('data', (d) => { err += d.toString('utf8'); });
    child.on('close', (code) => {
      if (code === 0) resolve(out.trim());
      else reject(new Error(err.trim() || `sync exited with ${code}`));
    });
  });
}

let shuttingDown = false;
let bridgeProc = null;
let tunnelProc = null;
let tunnelRestarts = 0;

function killProc(proc) {
  if (!proc || proc.killed) return;
  try {
    proc.kill('SIGTERM');
  } catch {
  }
  setTimeout(() => {
    try {
      if (!proc.killed) proc.kill('SIGKILL');
    } catch {
    }
  }, 2000).unref();
}

function startBridgeLoop(bridgeToken) {
  const launch = () => {
    if (shuttingDown) return;
    bridgeProc = spawn(process.execPath, ['scripts/agy-web-bridge.mjs'], {
      cwd: ROOT,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: {
        ...process.env,
        AGY_BRIDGE_PORT: String(PORT),
        AGY_BRIDGE_TOKEN: bridgeToken,
      },
    });
    bridgeProc.stdout.on('data', (d) => process.stdout.write(d));
    bridgeProc.stderr.on('data', (d) => process.stderr.write(d));
    bridgeProc.on('close', (code) => {
      if (shuttingDown) return;
      console.error(`[agy-daemon] Bridge exited (${code}), restarting in 2s...`);
      setTimeout(launch, 2000);
    });
  };
  launch();
}

async function runTunnelCycle(bridgeToken) {
  await waitForInternet();
  if (shuttingDown) return;

  console.log('[agy-daemon] Opening Cloudflare Tunnel (HTTP/2)...');
  const tunnel = spawn(
    'cloudflared',
    ['tunnel', '--no-autoupdate', '--protocol', 'http2', '--url', LOCAL_URL],
    {
      cwd: ROOT,
      stdio: ['ignore', 'pipe', 'pipe'],
    }
  );
  tunnelProc = tunnel;

  let tunnelExited = false;
  let exitResolver = null;
  const exitPromise = new Promise((resolve) => {
    exitResolver = resolve;
  });

  const tunnelUrl = await new Promise((resolve, reject) => {
    let resolved = false;
    const timeout = setTimeout(() => {
      if (!resolved) {
        resolved = true;
        killProc(tunnel);
        reject(new Error('Timed out waiting for Cloudflare Tunnel URL'));
      }
    }, 35_000);

    const onOutput = (chunk) => {
      const text = chunk.toString('utf8');
      const match = text.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/i);
      if (match && !resolved) {
        resolved = true;
        clearTimeout(timeout);
        resolve(match[0]);
      }
    };
    tunnel.stdout.on('data', onOutput);
    tunnel.stderr.on('data', onOutput);
    tunnel.on('close', (code) => {
      tunnelExited = true;
      exitResolver?.(code);
      if (!resolved) {
        resolved = true;
        clearTimeout(timeout);
        reject(new Error(`cloudflared exited early (${code})`));
      }
    });
  });

  console.log(`[agy-daemon] Tunnel URL: ${tunnelUrl}`);
  await waitForHealth(tunnelUrl, 25_000);

  let synced = false;
  for (let attempt = 1; attempt <= 3 && !shuttingDown; attempt += 1) {
    try {
      const syncOut = await runSyncGateway(tunnelUrl, bridgeToken);
      console.log(`[agy-daemon] Synced to fforum3.vercel.app: ${syncOut}`);
      synced = true;
      break;
    } catch (err) {
      console.error(
        `[agy-daemon] Sync attempt ${attempt} failed:`,
        err instanceof Error ? err.message : String(err)
      );
      await sleep(3_000);
    }
  }

  writeStatus({
    tunnelUrl,
    model: MODEL_ID,
    healthy: true,
    synced,
    restarts: tunnelRestarts,
    lastSyncedAt: new Date().toISOString(),
  });

  let consecutiveFails = 0;
  while (!shuttingDown && !tunnelExited) {
    const race = await Promise.race([
      exitPromise.then(() => 'exited'),
      sleep(HEALTH_CHECK_INTERVAL_MS).then(() => 'tick'),
    ]);
    if (race === 'exited' || shuttingDown) break;

    const ok = await probeHealth(tunnelUrl, HEALTH_CHECK_TIMEOUT_MS);
    if (ok) {
      consecutiveFails = 0;
      writeStatus({ healthy: true, lastCheckAt: new Date().toISOString() });
    } else {
      consecutiveFails += 1;
      console.warn(`[agy-daemon] Tunnel health check failed (${consecutiveFails}/2)`);
      if (consecutiveFails >= 2) {
        console.warn('[agy-daemon] Network/tunnel dropped, reconnecting...');
        writeStatus({ healthy: false, lastCheckAt: new Date().toISOString() });
        killProc(tunnel);
        break;
      }
    }
  }
}

async function main() {
  const bridgeToken = ensureBridgeToken();

  const shutdown = () => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log('\n[agy-daemon] Shutting down cleanly...');
    killProc(tunnelProc);
    killProc(bridgeProc);
    writeStatus({ healthy: false, stoppedAt: new Date().toISOString() });
    setTimeout(() => process.exit(0), 600);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  startBridgeLoop(bridgeToken);
  const localReady = await waitForHealth(LOCAL_URL, 15_000);
  if (!localReady) {
    console.error('[agy-daemon] Failed to start local Antigravity bridge.');
    shutdown();
    return;
  }

  while (!shuttingDown) {
    try {
      await runTunnelCycle(bridgeToken);
    } catch (err) {
      console.error(
        '[agy-daemon] Tunnel cycle error:',
        err instanceof Error ? err.message : String(err)
      );
    }
    if (shuttingDown) break;
    tunnelRestarts += 1;
    await sleep(3_000);
  }
}

main().catch((err) => {
  console.error('[agy-daemon] Fatal error:', err instanceof Error ? err.message : String(err));
  process.exit(1);
});
