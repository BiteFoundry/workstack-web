import { existsSync } from 'node:fs';
import { STATUS_CODES } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';

const HOST = process.env.HOST || '0.0.0.0';
const PORT = Number(process.env.PORT || 5000);
const MODE = process.env.NODE_ENV || 'development';
const DIST_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const INDEX_HTML = path.join(DIST_DIR, 'index.html');
const PROBE_TIMEOUT_MS = 5000;

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '256kb' }));

app.get('/health', (_req, res) => {
  res.json({ ok: true, service: 'workstack-web', version: '0.1.0', mode: MODE });
});

app.get('/api/v1/info', (_req, res) => {
  res.json({
    ok: true,
    app: 'BiteFoundry WorkStack Web',
    views: ['focus', 'board', 'inbox', 'review', 'objectives'],
    plugins: 9,
  });
});

class ProbeError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

const ALLOWED_BRIDGE_ORIGIN = (() => {
  const envUrl = process.env.WORKSTACK_API_URL?.trim();
  if (!envUrl) return null;
  try {
    return new URL(envUrl).origin;
  } catch {
    return null;
  }
})();

function isLoopbackHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return h === 'localhost' || h === '127.0.0.1' || h === '::1' || h === '[::1]';
}

/** Accepts http(s) URLs on loopback or the configured WORKSTACK_API_URL origin. */
function parseBaseUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  try {
    const url = new URL(raw.trim());
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    if (!isLoopbackHost(url.hostname) && url.origin !== ALLOWED_BRIDGE_ORIGIN) return null;
    return url.origin + url.pathname.replace(/\/+$/, '');
  } catch {
    return null;
  }
}

async function getJson(url: string, token: string): Promise<unknown> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const { pathname } = new URL(url);

  let res: globalThis.Response;
  try {
    res = await fetch(url, { headers, signal: AbortSignal.timeout(PROBE_TIMEOUT_MS) });
  } catch (err) {
    const timedOut = err instanceof Error && err.name === 'TimeoutError';
    throw new ProbeError(timedOut ? `Timed out after 5s on ${pathname}` : `Could not reach ${new URL(url).origin}`, 502);
  }
  if (res.status === 401) throw new ProbeError('WorkStack API rejected the token (401)', 401);
  if (!res.ok) throw new ProbeError(`${pathname} returned HTTP ${res.status}`, 502);
  try {
    return await res.json();
  } catch {
    throw new ProbeError(`${pathname} did not return JSON`, 502);
  }
}

function pickList(body: unknown, key: string): unknown[] {
  if (Array.isArray(body)) return body;
  const b = body as Record<string, unknown> | null;
  const nested = b?.data as Record<string, unknown> | undefined;
  const list = b?.[key] ?? nested?.[key];
  return Array.isArray(list) ? list : [];
}

app.post('/api/bridge/probe', async (req, res) => {
  const { baseUrl, token } = (req.body ?? {}) as { baseUrl?: unknown; token?: unknown };
  const base = parseBaseUrl(baseUrl);
  if (!base) {
    res.status(400).json({
      ok: false,
      error: 'baseUrl must target localhost/127.0.0.1 or the configured WORKSTACK_API_URL origin',
    });
    return;
  }
  const bearer = typeof token === 'string' ? token.trim() : '';
  try {
    const [health, tasksBody, inboxBody, pluginsBody] = await Promise.all([
      getJson(`${base}/health`, bearer),
      getJson(`${base}/api/v1/tasks`, bearer),
      getJson(`${base}/api/v1/inbox`, bearer).catch(() => null),
      getJson(`${base}/api/v1/plugins`, bearer).catch(() => null),
    ]);
    res.json({
      ok: true,
      health,
      tasks: pickList(tasksBody, 'tasks'),
      inbox: pickList(inboxBody, 'items'),
      plugins: pickList(pluginsBody, 'plugins'),
    });
  } catch (err) {
    const status = err instanceof ProbeError ? err.status : 502;
    const error = err instanceof ProbeError ? err.message : 'Bridge probe failed';
    res.status(status).json({ ok: false, error });
  }
});

app.use('/api', (_req, res) => {
  res.status(404).json({ ok: false, error: 'Not found' });
});

if (MODE === 'production' || existsSync(INDEX_HTML)) {
  app.use(express.static(DIST_DIR));
  // Express 5 (path-to-regexp v8) wildcard syntax; '*' throws PathError.
  app.get('/{*splat}', (_req, res) => {
    res.sendFile(INDEX_HTML);
  });
}

// JSON errors without stack traces (malformed body, oversized payload, missing build, ...).
app.use((err: { status?: number; expose?: boolean; message?: string }, _req: Request, res: Response, _next: NextFunction) => {
  const status = err.status && err.status >= 400 && err.status < 600 ? err.status : 500;
  if (status >= 500) console.error('[workstack-web]', err.message);
  res.status(status).json({ ok: false, error: err.expose && err.message ? err.message : STATUS_CODES[status] });
});

app.listen(PORT, HOST, () => {
  console.log(`[workstack-web] listening on http://${HOST}:${PORT} (${MODE})`);
});
