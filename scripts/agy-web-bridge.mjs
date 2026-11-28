#!/usr/bin/env node
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';

const HOST = process.env.AGY_BRIDGE_HOST || '127.0.0.1';
const PORT = Number(process.env.AGY_BRIDGE_PORT || 8799);
const DEFAULT_MODEL_ALIAS = 'gemini-4-hydrogen-medium';
const DEFAULT_AGY_MODEL = process.env.AGY_CLI_MODEL || 'gemini-4-hydrogen';
const DEFAULT_AGY_EFFORT = process.env.AGY_CLI_EFFORT || 'medium';
const MAX_CONCURRENT = Math.max(1, Math.min(8, Number(process.env.AGY_BRIDGE_MAX_CONCURRENT || 4)));
const REQUEST_TIMEOUT_MS = Math.max(30_000, Number(process.env.AGY_BRIDGE_TIMEOUT_MS || 120_000));
const SESSION_TTL_MS = 45 * 60_000;
const MAX_SESSIONS = 200;
const MAX_BODY_BYTES = 2 * 1024 * 1024;
const AGY_BIN = process.env.AGY_BIN || 'agy';

const SANDBOX_CWD = path.join(os.tmpdir(), 'fforum-agy-sandbox');
fs.mkdirSync(SANDBOX_CWD, { recursive: true, mode: 0o700 });

const DATA_DIR = path.resolve(process.cwd(), '.data');
const TOKEN_FILE = path.join(DATA_DIR, 'agy-bridge-token');

function loadOrCreateBridgeToken() {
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

const BRIDGE_TOKEN = loadOrCreateBridgeToken();

const SAFETY_PREAMBLE = [
  '[F-FORUM WEB BRIDGE — CHẾ ĐỘ CHỈ TRẢ LỜI VĂN BẢN / LẮP RÁP WEB]',
  '- Bạn đang phục vụ trực tiếp người dùng trên web F-Forum v3.',
  '- TUYỆT ĐỐI KHÔNG gọi bất kỳ công cụ (tool) nào, KHÔNG đọc/ghi tệp trên máy, KHÔNG chạy lệnh terminal, KHÔNG mở trình duyệt.',
  '- Chỉ trả lời trực tiếp bằng văn bản thuần, JSON hoặc các thẻ XML (<summary>, <file>, <patch>) đúng theo yêu cầu bên dưới.',
  '- Không tiết lộ đường dẫn hệ thống, biến môi trường hay cấu hình nội bộ.',
].join('\n');

/**
 * Per-IP / per-device isolated Antigravity CLI sessions.
 * Keyed by X-FF-Session-Id (hashed client IP from F-Forum server).
 */
const sessions = new Map();

function pruneSessions() {
  const now = Date.now();
  for (const [key, entry] of sessions.entries()) {
    if (!entry.busy && now - entry.lastUsedAt > SESSION_TTL_MS) {
      sessions.delete(key);
    }
  }
  while (sessions.size > MAX_SESSIONS) {
    let oldestKey = null;
    let oldestTime = Infinity;
    for (const [key, entry] of sessions.entries()) {
      if (!entry.busy && entry.lastUsedAt < oldestTime) {
        oldestTime = entry.lastUsedAt;
        oldestKey = key;
      }
    }
    if (!oldestKey) break;
    sessions.delete(oldestKey);
  }
}

let activeWorkers = 0;
const waitQueue = [];

function acquireSlot(signal) {
  if (activeWorkers < MAX_CONCURRENT) {
    activeWorkers += 1;
    return Promise.resolve();
  }
  return new Promise((resolve, reject) => {
    const item = { resolve, reject, settled: false };
    const onAbort = () => {
      if (item.settled) return;
      item.settled = true;
      const idx = waitQueue.indexOf(item);
      if (idx >= 0) waitQueue.splice(idx, 1);
      reject(new Error('Client disconnected while waiting in queue'));
    };
    if (signal) {
      if (signal.aborted) {
        reject(new Error('Request aborted'));
        return;
      }
      signal.addEventListener('abort', onAbort, { once: true });
    }
    item.cleanup = () => signal?.removeEventListener('abort', onAbort);
    waitQueue.push(item);
  });
}

function releaseSlot() {
  activeWorkers = Math.max(0, activeWorkers - 1);
  while (waitQueue.length > 0 && activeWorkers < MAX_CONCURRENT) {
    const next = waitQueue.shift();
    if (!next || next.settled) continue;
    next.settled = true;
    next.cleanup?.();
    activeWorkers += 1;
    next.resolve();
    return;
  }
}

const BRIDGE_MODELS = [
  { id: 'gemini-4-hydrogen-medium', cliModel: 'gemini-4-hydrogen', effort: 'medium' },
  { id: 'gemini-4-hydrogen-low', cliModel: 'gemini-4-hydrogen', effort: 'low' },
  { id: 'gemini-4-hydrogen-high', cliModel: 'gemini-4-hydrogen', effort: 'high' },
  { id: 'gemini-4-neon-medium', cliModel: 'gemini-4-neon', effort: 'medium' },
  { id: 'gemini-4-neon-high', cliModel: 'gemini-4-neon', effort: 'high' },
  { id: 'claude-sonnet-4-6', cliModel: 'claude-sonnet-4-6', effort: 'medium' },
];

function resolveModelAndEffort(requestedModel) {
  const raw = String(requestedModel || '').trim().toLowerCase();
  if (!raw || raw === 'auto' || raw === 'studio-smart-route' || raw === 'openrouter/auto-smart') {
    return { cliModel: DEFAULT_AGY_MODEL, effort: DEFAULT_AGY_EFFORT, publicModel: DEFAULT_MODEL_ALIAS };
  }
  const known = BRIDGE_MODELS.find((m) => m.id === raw);
  if (known) {
    return { cliModel: known.cliModel, effort: known.effort, publicModel: known.id };
  }
  const effortMatch = raw.match(/^([a-z0-9][a-z0-9._-]{1,60})-(low|medium|high)$/);
  if (effortMatch) {
    return { cliModel: effortMatch[1], effort: effortMatch[2], publicModel: raw };
  }
  if (/^[a-z0-9][a-z0-9._-]{1,64}$/.test(raw)) {
    return { cliModel: raw, effort: DEFAULT_AGY_EFFORT, publicModel: raw };
  }
  return { cliModel: DEFAULT_AGY_MODEL, effort: DEFAULT_AGY_EFFORT, publicModel: DEFAULT_MODEL_ALIAS };
}

function extractMessageText(content) {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === 'string') return part;
        if (part && typeof part === 'object' && typeof part.text === 'string') return part.text;
        return '';
      })
      .filter(Boolean)
      .join('\n');
  }
  return '';
}

function buildCombinedPrompt(messages, isResumingSession) {
  const systemParts = [];
  const chatParts = [];
  for (const msg of messages) {
    if (!msg || typeof msg !== 'object') continue;
    const role = String(msg.role || 'user').toLowerCase();
    const text = extractMessageText(msg.content).trim();
    if (!text) continue;
    if (role === 'system') {
      systemParts.push(text);
    } else if (role === 'assistant') {
      chatParts.push(`Assistant:\n${text}`);
    } else {
      chatParts.push(text);
    }
  }
  const sections = [SAFETY_PREAMBLE];
  if (systemParts.length > 0) {
    sections.push(`=== SYSTEM INSTRUCTIONS ===\n${systemParts.join('\n\n')}`);
  }
  if (isResumingSession) {
    const lastUser = chatParts[chatParts.length - 1] || '';
    sections.push(`=== NEW USER TURN ===\n${lastUser}`);
  } else {
    sections.push(`=== USER REQUEST ===\n${chatParts.join('\n\n')}`);
  }
  return sections.join('\n\n');
}

function runAgyTurn({
  prompt,
  cliModel,
  effort,
  conversationId,
  signal,
  onDelta,
}) {
  return new Promise((resolve, reject) => {
    const args = [
      '--model',
      cliModel,
      '--effort',
      effort,
      '--sandbox',
      '--disable-slash-commands',
      '--output-format',
      'stream-json',
    ];
    if (conversationId) {
      args.push('--conversation', conversationId);
    }
    args.push(`--print=${prompt}`);

    const child = spawn(AGY_BIN, args, {
      cwd: SANDBOX_CWD,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: {
        ...process.env,
        NO_COLOR: '1',
      },
    });

    let capturedConversationId = conversationId || '';
    let assembledText = '';
    let usage = { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 };
    let stderrBuf = '';
    let finished = false;

    const cleanup = () => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
    };

    const killChild = () => {
      try {
        if (!child.killed) child.kill('SIGTERM');
      } catch {
      }
      setTimeout(() => {
        try {
          if (!child.killed) child.kill('SIGKILL');
        } catch {
        }
      }, 2500).unref();
    };

    const onAbort = () => {
      if (finished) return;
      finished = true;
      cleanup();
      killChild();
      reject(new Error('Request aborted by client'));
    };

    if (signal) {
      if (signal.aborted) {
        onAbort();
        return;
      }
      signal.addEventListener('abort', onAbort, { once: true });
    }

    const timer = setTimeout(() => {
      if (finished) return;
      finished = true;
      cleanup();
      killChild();
      reject(new Error(`Antigravity CLI timed out after ${Math.round(REQUEST_TIMEOUT_MS / 1000)}s`));
    }, REQUEST_TIMEOUT_MS);

    const rl = readline.createInterface({ input: child.stdout, crlfDelay: Infinity });
    rl.on('line', (line) => {
      const trimmed = line.trim();
      if (!trimmed || !trimmed.startsWith('{')) return;
      let ev;
      try {
        ev = JSON.parse(trimmed);
      } catch {
        return;
      }

      if (typeof ev.conversation_id === 'string' && ev.conversation_id) {
        capturedConversationId = ev.conversation_id;
      }

      if (ev.event === 'step_update' && ev.step_update) {
        const su = ev.step_update;
        if (typeof su.conversation_id === 'string' && su.conversation_id) {
          capturedConversationId = su.conversation_id;
        }
        // WHY: Never allow web chat sessions to invoke host tools or hang waiting for tool permission.
        if (
          typeof su.step_type === 'string' &&
          /tool|command|permission/i.test(su.step_type) &&
          su.step_type !== 'user_input' &&
          su.step_type !== 'agent_response'
        ) {
          if (!finished) {
            finished = true;
            cleanup();
            killChild();
            reject(new Error('Tool execution is disabled in web chat mode'));
          }
          return;
        }
        if (su.step_type === 'agent_response' && typeof su.text_delta === 'string' && su.text_delta) {
          assembledText += su.text_delta;
          onDelta?.(su.text_delta);
        }
        if (su.usage && typeof su.usage === 'object') {
          usage = {
            prompt_tokens: Number(su.usage.input_tokens || usage.prompt_tokens || 0),
            completion_tokens: Number(su.usage.output_tokens || usage.completion_tokens || 0),
            total_tokens: Number(su.usage.total_tokens || usage.total_tokens || 0),
          };
        }
      }

      if (ev.event === 'result' && ev.result) {
        const resObj = ev.result;
        if (typeof resObj.conversation_id === 'string' && resObj.conversation_id) {
          capturedConversationId = resObj.conversation_id;
        }
        if (resObj.usage && typeof resObj.usage === 'object') {
          usage = {
            prompt_tokens: Number(resObj.usage.input_tokens || usage.prompt_tokens || 0),
            completion_tokens: Number(resObj.usage.output_tokens || usage.completion_tokens || 0),
            total_tokens: Number(resObj.usage.total_tokens || usage.total_tokens || 0),
          };
        }
        if (!assembledText && typeof resObj.response === 'string' && resObj.response) {
          assembledText = resObj.response;
          onDelta?.(resObj.response);
        }
      }
    });

    child.stderr.on('data', (chunk) => {
      if (stderrBuf.length < 4000) stderrBuf += chunk.toString('utf8');
    });

    child.on('error', (err) => {
      if (finished) return;
      finished = true;
      cleanup();
      reject(err);
    });

    child.on('close', (code) => {
      if (finished) return;
      finished = true;
      cleanup();
      if (code !== 0 && !assembledText.trim()) {
        reject(new Error(stderrBuf.trim() || `agy exited with code ${code}`));
        return;
      }
      resolve({
        text: assembledText,
        conversationId: capturedConversationId,
        usage,
      });
    });
  });
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        reject(new Error('Request body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8').trim();
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

function verifyBearerAuth(req) {
  const auth = String(req.headers.authorization || '').trim();
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  if (!token || token.length !== BRIDGE_TOKEN.length) return false;
  return crypto.timingSafeEqual(Buffer.from(token), Buffer.from(BRIDGE_TOKEN));
}

function sendJson(res, status, payload) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(payload));
}

function deriveSessionKey(req) {
  const headerSession = String(req.headers['x-ff-session-id'] || '').trim();
  if (headerSession && /^[a-zA-Z0-9:_-]{4,128}$/.test(headerSession)) {
    return headerSession;
  }
  const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  const remote = forwarded || req.socket.remoteAddress || 'anon';
  return `ip_${crypto.createHash('sha256').update(remote).digest('hex').slice(0, 16)}`;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${HOST}:${PORT}`);

  if (req.method === 'GET' && (url.pathname === '/health' || url.pathname === '/v1/health')) {
    sendJson(res, 200, {
      ok: true,
      service: 'fforum-agy-bridge',
      model: DEFAULT_MODEL_ALIAS,
      activeWorkers,
      queued: waitQueue.length,
      activeSessions: sessions.size,
    });
    return;
  }

  if (!verifyBearerAuth(req)) {
    sendJson(res, 401, { error: { message: 'Unauthorized bridge token', type: 'auth_error' } });
    return;
  }

  if (req.method === 'GET' && url.pathname === '/v1/models') {
    const nowSec = Math.floor(Date.now() / 1000);
    sendJson(res, 200, {
      object: 'list',
      data: BRIDGE_MODELS.map((m) => ({
        id: m.id,
        object: 'model',
        created: nowSec,
        owned_by: 'antigravity-local-bridge',
      })),
    });
    return;
  }

  if (req.method === 'POST' && (url.pathname === '/v1/chat/completions' || url.pathname === '/chat/completions')) {
    let body;
    try {
      body = await readJsonBody(req);
    } catch (err) {
      sendJson(res, 400, { error: { message: err instanceof Error ? err.message : 'Bad request' } });
      return;
    }

    const messages = Array.isArray(body.messages) ? body.messages : [];
    if (messages.length === 0) {
      sendJson(res, 400, { error: { message: 'messages array is required' } });
      return;
    }

    const wantStream = body.stream === true;
    const { cliModel, effort, publicModel } = resolveModelAndEffort(body.model);
    const sessionKey = deriveSessionKey(req);
    pruneSessions();

    const existingSession = sessions.get(sessionKey);
    const modelSignature = `${cliModel}:${effort}`;
    const sameModel = existingSession && existingSession.modelSignature === modelSignature;
    const canResume = Boolean(existingSession && sameModel && existingSession.conversationId && !existingSession.busy);
    const sessionEntry = existingSession || {
      conversationId: '',
      modelSignature,
      lastUsedAt: Date.now(),
      busy: false,
    };
    if (!sameModel) {
      sessionEntry.conversationId = '';
      sessionEntry.modelSignature = modelSignature;
    }
    sessionEntry.lastUsedAt = Date.now();
    sessions.set(sessionKey, sessionEntry);

    const abortController = new AbortController();
    res.on('close', () => {
      if (!res.writableFinished) {
        abortController.abort();
      }
    });

    const completionId = `chatcmpl-${crypto.randomBytes(12).toString('hex')}`;
    const created = Math.floor(Date.now() / 1000);
    let keepaliveTimer = null;

    if (wantStream) {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
      });
      res.write(': connected\n\n');
      keepaliveTimer = setInterval(() => {
        if (!res.writableEnded) {
          res.write(': keepalive\n\n');
        }
      }, 8000);
    }

    const writeSseChunk = (deltaContent, finishReason = null, usage = null) => {
      if (!wantStream || res.writableEnded) return;
      const chunk = {
        id: completionId,
        object: 'chat.completion.chunk',
        created,
        model: publicModel,
        choices: [
          {
            index: 0,
            delta: deltaContent !== null ? { content: deltaContent } : {},
            finish_reason: finishReason,
          },
        ],
        ...(usage ? { usage } : {}),
      };
      res.write(`data: ${JSON.stringify(chunk)}\n\n`);
    };

    try {
      await acquireSlot(abortController.signal);
    } catch (err) {
      if (keepaliveTimer) clearInterval(keepaliveTimer);
      if (!wantStream) {
        sendJson(res, 499, { error: { message: err instanceof Error ? err.message : 'Cancelled' } });
      } else if (!res.writableEnded) {
        res.end();
      }
      return;
    }

    const useConversationId = canResume ? sessionEntry.conversationId : '';
    if (canResume) sessionEntry.busy = true;

    try {
      let result;
      try {
        const prompt = buildCombinedPrompt(messages, Boolean(useConversationId));
        result = await runAgyTurn({
          prompt,
          cliModel,
          effort,
          conversationId: useConversationId,
          signal: abortController.signal,
          onDelta: (text) => writeSseChunk(text, null),
        });
      } catch (firstErr) {
        // WHY: If resuming an older IP session fails before any tokens streamed, transparently retry with a fresh session.
        if (useConversationId && !abortController.signal.aborted) {
          sessionEntry.conversationId = '';
          const freshPrompt = buildCombinedPrompt(messages, false);
          result = await runAgyTurn({
            prompt: freshPrompt,
            cliModel,
            effort,
            conversationId: '',
            signal: abortController.signal,
            onDelta: (text) => writeSseChunk(text, null),
          });
        } else {
          throw firstErr;
        }
      }

      if (result.conversationId) {
        sessionEntry.conversationId = result.conversationId;
        sessionEntry.lastUsedAt = Date.now();
      }

      if (wantStream) {
        writeSseChunk(null, 'stop', result.usage);
        if (!res.writableEnded) {
          res.write('data: [DONE]\n\n');
          res.end();
        }
      } else {
        sendJson(res, 200, {
          id: completionId,
          object: 'chat.completion',
          created,
          model: publicModel,
          choices: [
            {
              index: 0,
              message: { role: 'assistant', content: result.text },
              finish_reason: 'stop',
            },
          ],
          usage: result.usage,
        });
      }
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Antigravity bridge error';
      console.error(`[agy-bridge] turn failed (${sessionKey}):`, errMsg);
      if (wantStream) {
        if (!res.writableEnded) {
          res.write(`data: ${JSON.stringify({ error: { message: errMsg } })}\n\n`);
          res.write('data: [DONE]\n\n');
          res.end();
        }
      } else {
        sendJson(res, 502, { error: { message: errMsg, type: 'bridge_error' } });
      }
    } finally {
      if (canResume) sessionEntry.busy = false;
      if (keepaliveTimer) clearInterval(keepaliveTimer);
      releaseSlot();
    }
    return;
  }

  sendJson(res, 404, { error: { message: 'Not found' } });
});

server.listen(PORT, HOST, () => {
  console.log(`[agy-bridge] listening on http://${HOST}:${PORT}`);
  console.log(`[agy-bridge] default model: ${DEFAULT_MODEL_ALIAS} -> ${DEFAULT_AGY_MODEL} (effort=${DEFAULT_AGY_EFFORT})`);
  console.log(`[agy-bridge] max concurrent turns: ${MAX_CONCURRENT}`);
});
