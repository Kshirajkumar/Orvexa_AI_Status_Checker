import express from 'express';
import type { Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import dotenv from 'dotenv';
import type {
  EndpointId,
  EndpointSummary,
  HealthState,
  ProbeRecord,
  StatusCacheSnapshot,
} from './src/types/status.ts';

dotenv.config();

function normalizeBaseUrl(raw: string | undefined, fallback: string): string {
  const trimmed = (raw || '').trim().replace(/\/+$/, '');
  if (!trimmed) return fallback;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

const PORT = Number(process.env.PORT) || 3000;
const parsedInterval = Number(process.env.PROBE_INTERVAL_MS);
const PROBE_INTERVAL_MS =
  Number.isFinite(parsedInterval) && parsedInterval >= 60_000
    ? parsedInterval
    : 60_000;
const TARGET_API_URL = normalizeBaseUrl(process.env.TARGET_API_URL, 'https://api.getorvexa.in');
const TARGET_WEB_URL = normalizeBaseUrl(process.env.TARGET_WEB_URL, 'https://www.getorvexa.in');
const CRON_SECRET = process.env.CRON_SECRET || '';
const COLD_START_THRESHOLD_MS = 3000;
const PROBE_TIMEOUT_MS = 18_000;
const MAX_HISTORY_RECORDS = 864;
const MANUAL_COOLDOWN_MS = 8_000;

const CACHE_DIR = path.resolve(process.cwd(), '.cache');
const CACHE_FILE = path.join(CACHE_DIR, 'probe-cache.json');

interface TargetConfig {
  id: EndpointId;
  name: string;
  description: string;
  primaryUrl: string;
}

const TARGETS: TargetConfig[] = [
  {
    id: 'api-health',
    name: 'Orvexa Backend Health',
    description: 'Primary Render keep-alive target verifying API readiness at /api/v1/health.',
    primaryUrl: `${TARGET_API_URL}/api/v1/health`,
  },
  {
    id: 'api-root',
    name: 'Orvexa API Gateway',
    description: 'Root JSON service descriptor endpoint for api.getorvexa.in.',
    primaryUrl: `${TARGET_API_URL}/`,
  },
  {
    id: 'web-portal',
    name: 'Orvexa Web Portal',
    description: 'Main public product and client portal website availability.',
    primaryUrl: TARGET_WEB_URL,
  },
];

interface PersistedState {
  totalCyclesRun: number;
  lastCheckedAt: string | null;
  history: ProbeRecord[];
}

const serverStartedAt = new Date().toISOString();
let persistedState: PersistedState = loadPersistedState();
let nextCheckAt: string | null = new Date(Date.now() + PROBE_INTERVAL_MS).toISOString();
let activeProbePromise: Promise<StatusCacheSnapshot> | null = null;
let lastManualTriggerAt = 0;

function loadPersistedState(): PersistedState {
  try {
    if (fs.existsSync(CACHE_FILE)) {
      const raw = fs.readFileSync(CACHE_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      if (Array.isArray(parsed.history)) {
        return {
          totalCyclesRun: typeof parsed.totalCyclesRun === 'number' ? parsed.totalCyclesRun : 0,
          lastCheckedAt: typeof parsed.lastCheckedAt === 'string' ? parsed.lastCheckedAt : null,
          history: parsed.history.slice(0, MAX_HISTORY_RECORDS),
        };
      }
    }
  } catch (err) {
    console.warn('[probe-cache] Unable to load existing cache file:', err);
  }
  return {
    totalCyclesRun: 0,
    lastCheckedAt: null,
    history: [],
  };
}

function savePersistedState(state: PersistedState): void {
  try {
    fs.mkdirSync(CACHE_DIR, { recursive: true });
    const tempFile = `${CACHE_FILE}.tmp`;
    fs.writeFileSync(tempFile, JSON.stringify(state), 'utf-8');
    fs.renameSync(tempFile, CACHE_FILE);
  } catch (err) {
    console.warn('[probe-cache] Failed to persist cache:', err);
  }
}

async function fetchWithTimeout(
  url: string,
): Promise<{ ok: boolean; statusCode: number | null; latencyMs: number; preview: string; error: string | null }> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);
  const startedAt = performance.now();

  try {
    const response = await fetch(url, {
      method: 'GET',
      signal: controller.signal,
      headers: {
        'User-Agent': 'Orvexa-KeepAlive-Prober/1.0 (+https://getorvexa.in)',
        Accept: 'application/json, text/html;q=0.8',
        'Cache-Control': 'no-cache',
        'X-Orvexa-Keepalive': 'true',
      },
    });

    const latencyMs = Math.round(performance.now() - startedAt);
    const contentType = response.headers.get('content-type') || '';
    const text = await response.text();
    let preview = '';

    if (contentType.includes('application/json')) {
      preview = text.slice(0, 420);
    } else {
      const titleMatch = text.match(/<title[^>]*>([^<]+)<\/title>/i);
      preview = titleMatch
        ? `HTML (${response.status}): ${titleMatch[1].trim()}`
        : `HTTP ${response.status} (${text.length} bytes)`;
    }

    return {
      ok: response.ok,
      statusCode: response.status,
      latencyMs,
      preview,
      error: response.ok ? null : `HTTP ${response.status} ${response.statusText}`,
    };
  } catch (err) {
    const latencyMs = Math.round(performance.now() - startedAt);
    const message =
      err instanceof Error
        ? err.name === 'AbortError'
          ? `Request timed out after ${PROBE_TIMEOUT_MS}ms`
          : err.message
        : 'Network error';
    return {
      ok: false,
      statusCode: null,
      latencyMs,
      preview: '',
      error: message,
    };
  } finally {
    clearTimeout(timeoutId);
  }
}

async function probeTarget(
  target: TargetConfig,
  trigger: ProbeRecord['trigger'],
): Promise<ProbeRecord> {
  const timestamp = new Date().toISOString();
  const result = await fetchWithTimeout(target.primaryUrl);

  return {
    id: `${target.id}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp,
    endpointId: target.id,
    endpointName: target.name,
    targetUrl: target.primaryUrl,
    resolvedUrl: target.primaryUrl,
    ok: result.ok,
    statusCode: result.statusCode,
    latencyMs: result.latencyMs,
    coldStartDetected: result.ok && result.latencyMs >= COLD_START_THRESHOLD_MS,
    fallbackUsed: false,
    responsePreview: result.preview,
    error: result.error,
    trigger,
  };
}

function computePercentile(sortedValues: number[], percentile: number): number | null {
  if (sortedValues.length === 0) return null;
  const idx = Math.min(
    sortedValues.length - 1,
    Math.max(0, Math.ceil((percentile / 100) * sortedValues.length) - 1),
  );
  return sortedValues[idx];
}

function computeEndpointSummary(target: TargetConfig, allHistory: ProbeRecord[]): EndpointSummary {
  const records = allHistory.filter((item) => item.endpointId === target.id);
  const latest = records[0] || null;
  const okRecords = records.filter((item) => item.ok);
  const latencies = okRecords.map((item) => item.latencyMs).sort((a, b) => a - b);

  let consecutiveFailures = 0;
  for (const item of records) {
    if (!item.ok) consecutiveFailures += 1;
    else break;
  }

  let status: HealthState = 'initializing';
  if (latest) {
    if (!latest.ok) {
      status = consecutiveFailures >= 2 ? 'outage' : 'degraded';
    } else if (latest.coldStartDetected) {
      status = 'cold-start';
    } else {
      status = 'operational';
    }
  }

  const avgLatencyMs =
    latencies.length > 0
      ? Math.round(latencies.reduce((sum, val) => sum + val, 0) / latencies.length)
      : null;

  const uptimePercent =
    records.length > 0 ? Number(((okRecords.length / records.length) * 100).toFixed(2)) : null;

  return {
    id: target.id,
    name: target.name,
    description: target.description,
    method: 'GET',
    primaryUrl: target.primaryUrl,
    fallbackUrl: null,
    lastResolvedUrl: target.primaryUrl,
    status,
    statusCode: latest ? latest.statusCode : null,
    lastLatencyMs: latest && latest.ok ? latest.latencyMs : null,
    avgLatencyMs,
    p95LatencyMs: computePercentile(latencies, 95),
    uptimePercent,
    totalChecks: records.length,
    successfulChecks: okRecords.length,
    consecutiveFailures,
    lastCheckedAt: latest ? latest.timestamp : null,
    lastResponsePreview: latest ? latest.responsePreview : '',
    lastError: latest ? latest.error : null,
    fallbackUsed: false,
  };
}

function buildSnapshot(): StatusCacheSnapshot {
  const endpoints = TARGETS.map((target) => computeEndpointSummary(target, persistedState.history));
  const apiEndpoint = endpoints.find((ep) => ep.id === 'api-health') || endpoints[0];

  let overallStatus: HealthState = 'initializing';
  if (endpoints.some((ep) => ep.status !== 'initializing')) {
    if (apiEndpoint.status === 'outage') {
      overallStatus = 'outage';
    } else if (endpoints.some((ep) => ep.status === 'outage' || ep.status === 'degraded')) {
      overallStatus = 'degraded';
    } else if (endpoints.some((ep) => ep.status === 'cold-start')) {
      overallStatus = 'cold-start';
    } else {
      overallStatus = 'operational';
    }
  }

  return {
    overallStatus,
    serviceName: 'Orvexa Backend API',
    primaryTarget: TARGET_API_URL,
    intervalMs: PROBE_INTERVAL_MS,
    coldStartThresholdMs: COLD_START_THRESHOLD_MS,
    lastCheckedAt: persistedState.lastCheckedAt,
    nextCheckAt,
    serverStartedAt,
    totalCyclesRun: persistedState.totalCyclesRun,
    isProbing: activeProbePromise !== null,
    endpoints,
    history: persistedState.history,
  };
}

async function runProbeCycle(trigger: ProbeRecord['trigger']): Promise<StatusCacheSnapshot> {
  if (activeProbePromise) {
    return activeProbePromise;
  }

  activeProbePromise = (async () => {
    try {
      const results = await Promise.all(TARGETS.map((target) => probeTarget(target, trigger)));
      const nowIso = new Date().toISOString();

      persistedState = {
        totalCyclesRun: persistedState.totalCyclesRun + 1,
        lastCheckedAt: nowIso,
        history: [...results, ...persistedState.history].slice(0, MAX_HISTORY_RECORDS),
      };
      nextCheckAt = new Date(Date.now() + PROBE_INTERVAL_MS).toISOString();
      savePersistedState(persistedState);

      const apiCheck = results.find((r) => r.endpointId === 'api-health');
      console.log(
        `[keep-alive:${trigger}] api=${apiCheck?.ok ? 'OK' : 'FAIL'} status=${apiCheck?.statusCode ?? '--'} latency=${apiCheck?.latencyMs ?? 0}ms`,
      );

      return buildSnapshot();
    } finally {
      activeProbePromise = null;
    }
  })();

  return activeProbePromise;
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json());

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      service: 'orvexa-status-monitor',
      uptimeSeconds: Math.round(process.uptime()),
      lastCheckedAt: persistedState.lastCheckedAt,
      nextCheckAt,
    });
  });

  app.get('/api/status', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(buildSnapshot());
  });

  app.post('/api/probe', async (_req: Request, res: Response) => {
    const now = Date.now();
    if (now - lastManualTriggerAt < MANUAL_COOLDOWN_MS && persistedState.history.length > 0) {
      res.json(buildSnapshot());
      return;
    }
    lastManualTriggerAt = now;
    const snapshot = await runProbeCycle('manual');
    res.json(snapshot);
  });

  app.get('/api/cron/pulse', async (req: Request, res: Response) => {
    if (CRON_SECRET) {
      const authHeader = req.headers.authorization || '';
      const querySecret = typeof req.query.secret === 'string' ? req.query.secret : '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : querySecret;
      if (token !== CRON_SECRET) {
        res.status(401).json({ ok: false, error: 'Unauthorized cron pulse' });
        return;
      }
    }

    const lastTime = persistedState.lastCheckedAt ? Date.parse(persistedState.lastCheckedAt) : 0;
    const isFresh = Date.now() - lastTime < 20_000;
    const snapshot = isFresh ? buildSnapshot() : await runProbeCycle('cron');

    res.json({
      ok: true,
      overallStatus: snapshot.overallStatus,
      lastCheckedAt: snapshot.lastCheckedAt,
      nextCheckAt: snapshot.nextCheckAt,
      totalCyclesRun: snapshot.totalCyclesRun,
    });
  });

  const isProd = process.env.NODE_ENV === 'production' || fs.existsSync(path.resolve('dist/index.html'));

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (isProd) {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir, { maxAge: '1h' }));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Orvexa Status & Keep-Alive server listening on port ${PORT}`);
    console.log(`Background keep-alive interval: ${PROBE_INTERVAL_MS / 1000}s -> ${TARGET_API_URL}/api/v1/health`);

    void runProbeCycle('startup');

    setInterval(() => {
      void runProbeCycle('interval');
    }, PROBE_INTERVAL_MS);
  });
}

void startServer();
