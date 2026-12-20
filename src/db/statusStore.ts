import { createClient } from '@supabase/supabase-js';
import type { SupabaseClient } from '@supabase/supabase-js';
import fs from 'node:fs';
import path from 'node:path';
import type { DailyUptimeStat, EndpointId, ProbeRecord } from '../types/status.ts';

const MAX_HISTORY_RECORDS = 450;
const MAX_DAILY_STAT_ENTRIES = 540;
const TARGET_COUNT = 3;

const CACHE_DIR = path.resolve(process.cwd(), '.cache');
const CACHE_FILE = path.join(CACHE_DIR, 'probe-cache.json');

export interface PersistedState {
  totalCyclesRun: number;
  totalCyclesEstimated?: boolean;
  lastCheckedAt: string | null;
  history: ProbeRecord[];
  dailyStats: DailyUptimeStat[];
  storageBackend: 'supabase' | 'local-cache';
}

interface DbProbeRow {
  id: string;
  checked_at: string;
  endpoint_id: EndpointId;
  endpoint_name: string;
  target_url: string;
  resolved_url: string;
  ok: boolean;
  status_code: number | null;
  latency_ms: number;
  cold_start_detected: boolean;
  response_preview: string;
  error: string | null;
  trigger_source: ProbeRecord['trigger'];
}

function getSupabaseClient(): SupabaseClient | null {
  const url = (process.env.SUPABASE_URL || '').trim();
  const key = (
    process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    ''
  ).trim();

  if (!url || !key) return null;
  return createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

function toDateKey(iso: string): string {
  return iso.slice(0, 10);
}

export function mergeDailyStats(
  existing: DailyUptimeStat[],
  records: Pick<ProbeRecord, 'timestamp' | 'endpointId' | 'ok' | 'latencyMs' | 'coldStartDetected'>[],
): DailyUptimeStat[] {
  const map = new Map<string, DailyUptimeStat>();
  for (const stat of existing) {
    map.set(`${stat.date}:${stat.endpointId}`, { ...stat });
  }
  for (const rec of records) {
    const date = toDateKey(rec.timestamp);
    const key = `${date}:${rec.endpointId}`;
    const prev = map.get(key) || {
      date,
      endpointId: rec.endpointId,
      totalChecks: 0,
      successfulChecks: 0,
      coldStartCount: 0,
      totalLatencyMs: 0,
    };
    prev.totalChecks += 1;
    if (rec.ok) {
      prev.successfulChecks += 1;
      prev.totalLatencyMs += rec.latencyMs;
    }
    if (rec.coldStartDetected) {
      prev.coldStartCount += 1;
    }
    map.set(key, prev);
  }
  return Array.from(map.values())
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, MAX_DAILY_STAT_ENTRIES);
}

function mapDbRowToProbeRecord(row: DbProbeRow): ProbeRecord {
  return {
    id: row.id,
    timestamp: row.checked_at,
    endpointId: row.endpoint_id,
    endpointName: row.endpoint_name,
    targetUrl: row.target_url,
    resolvedUrl: row.resolved_url,
    ok: row.ok,
    statusCode: row.status_code,
    latencyMs: row.latency_ms,
    coldStartDetected: row.cold_start_detected,
    fallbackUsed: false,
    responsePreview: row.response_preview || '',
    error: row.error,
    trigger: row.trigger_source || 'interval',
  };
}

function loadLocalCache(): PersistedState {
  try {
    if (fs.existsSync(CACHE_FILE)) {
      const raw = fs.readFileSync(CACHE_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      if (Array.isArray(parsed.history)) {
        const history = parsed.history.slice(0, MAX_HISTORY_RECORDS);
        const dailyStats =
          Array.isArray(parsed.dailyStats) && parsed.dailyStats.length > 0
            ? parsed.dailyStats.slice(0, MAX_DAILY_STAT_ENTRIES)
            : mergeDailyStats([], history);
        return {
          totalCyclesRun: typeof parsed.totalCyclesRun === 'number' ? parsed.totalCyclesRun : 0,
          totalCyclesEstimated: parsed.totalCyclesEstimated === true,
          lastCheckedAt: typeof parsed.lastCheckedAt === 'string' ? parsed.lastCheckedAt : null,
          history,
          dailyStats,
          storageBackend: 'local-cache',
        };
      }
    }
  } catch (err) {
    console.warn('[probe-cache] Unable to load local cache file:', err);
  }
  return {
    totalCyclesRun: 0,
    lastCheckedAt: null,
    history: [],
    dailyStats: [],
    storageBackend: 'local-cache',
  };
}

function saveLocalCache(state: PersistedState): void {
  try {
    fs.mkdirSync(CACHE_DIR, { recursive: true });
    const tempFile = `${CACHE_FILE}.tmp`;
    fs.writeFileSync(tempFile, JSON.stringify(state), 'utf-8');
    fs.renameSync(tempFile, CACHE_FILE);
  } catch (err) {
    console.warn('[probe-cache] Failed to write local cache:', err);
  }
}

/** One best-effort write per probe cycle; failures fall back to local cache, never an immediate Supabase retry. */
export async function insertProbeRowsOnce(supabase: SupabaseClient, rows: DbProbeRow[]) {
  return supabase.from('status_probe_logs').insert(rows);
}

export async function loadInitialStateFromDb(supabase: SupabaseClient | null = getSupabaseClient()): Promise<PersistedState> {
  if (!supabase) {
    console.log('[db] SUPABASE_URL / SUPABASE_SECRET_KEY not set — using local .cache storage');
    return loadLocalCache();
  }

  try {
    const [latestRes, countRes, calendarRes] = await Promise.all([
      supabase
        .from('status_probe_logs')
        .select('*')
        .order('checked_at', { ascending: false })
        .limit(MAX_HISTORY_RECORDS),
      supabase.from('status_probe_logs').select('id', { count: 'estimated', head: true }),
      supabase
        .from('status_probe_logs')
        .select('checked_at, endpoint_id, ok, latency_ms, cold_start_detected')
        .gte('checked_at', new Date(Date.now() - 60 * 24 * 60 * 60 * 1000).toISOString())
        .order('checked_at', { ascending: false })
        .limit(6000),
    ]);

    if (latestRes.error) {
      throw new Error(latestRes.error.message);
    }

    const history = ((latestRes.data || []) as DbProbeRow[]).map(mapDbRowToProbeRecord);
    const totalRows = countRes.count ?? history.length;
    const calendarRows = (calendarRes.data || []) as Pick<
      DbProbeRow,
      'checked_at' | 'endpoint_id' | 'ok' | 'latency_ms' | 'cold_start_detected'
    >[];

    const dailyStats = mergeDailyStats(
      [],
      calendarRows.map((row) => ({
        timestamp: row.checked_at,
        endpointId: row.endpoint_id,
        ok: row.ok,
        latencyMs: row.latency_ms,
        coldStartDetected: row.cold_start_detected,
      })),
    );

    console.log(
      `[db] Connected to Supabase table status_probe_logs (${history.length} recent rows loaded, ~${totalRows} total)`,
    );

    return {
      totalCyclesRun: Math.ceil(totalRows / TARGET_COUNT),
      totalCyclesEstimated: true,
      lastCheckedAt: history[0]?.timestamp ?? null,
      history,
      dailyStats,
      storageBackend: 'supabase',
    };
  } catch (err) {
    console.error('[db] Failed reading status_probe_logs from Supabase, falling back to local cache:', err);
    return loadLocalCache();
  }
}

export async function persistProbeCycle(
  currentState: PersistedState,
  newRecords: ProbeRecord[],
  checkedAtIso: string,
  options: { persistToDatabase?: boolean; persistToLocalCache?: boolean } = {},
): Promise<PersistedState> {
  const nextState: PersistedState = {
    totalCyclesRun: currentState.totalCyclesRun + 1,
    totalCyclesEstimated: currentState.totalCyclesEstimated,
    lastCheckedAt: checkedAtIso,
    history: [...newRecords, ...currentState.history].slice(0, MAX_HISTORY_RECORDS),
    dailyStats: mergeDailyStats(currentState.dailyStats, newRecords),
    storageBackend: currentState.storageBackend,
  };

  const supabase = options.persistToDatabase === false ? null : getSupabaseClient();
  if (supabase) {
    const dbRows: DbProbeRow[] = newRecords.map((rec) => ({
      id: rec.id,
      checked_at: rec.timestamp,
      endpoint_id: rec.endpointId,
      endpoint_name: rec.endpointName,
      target_url: rec.targetUrl,
      resolved_url: rec.resolvedUrl,
      ok: rec.ok,
      status_code: rec.statusCode,
      latency_ms: rec.latencyMs,
      cold_start_detected: rec.coldStartDetected,
      response_preview: rec.responsePreview,
      error: rec.error,
      trigger_source: rec.trigger,
    }));

    const { error } = await insertProbeRowsOnce(supabase, dbRows);
    if (error) {
      console.error('[db] Failed inserting probe rows into status_probe_logs:', error.message);
      saveLocalCache(nextState);
    } else {
      nextState.storageBackend = 'supabase';
    }
  } else {
    if (options.persistToLocalCache !== false) saveLocalCache(nextState);
  }

  return nextState;
}

export async function persistProbeRowsOnce(
  currentState: PersistedState,
  records: ProbeRecord[],
  supabase: SupabaseClient | null = getSupabaseClient(),
): Promise<boolean> {
  if (!supabase) {
    saveLocalCache({ ...currentState, storageBackend: 'local-cache' });
    return false;
  }
  const dbRows: DbProbeRow[] = records.map((rec) => ({
    id: rec.id,
    checked_at: rec.timestamp,
    endpoint_id: rec.endpointId,
    endpoint_name: rec.endpointName,
    target_url: rec.targetUrl,
    resolved_url: rec.resolvedUrl,
    ok: rec.ok,
    status_code: rec.statusCode,
    latency_ms: rec.latencyMs,
    cold_start_detected: rec.coldStartDetected,
    response_preview: rec.responsePreview,
    error: rec.error,
    trigger_source: rec.trigger,
  }));
  const { error } = await insertProbeRowsOnce(supabase, dbRows);
  if (error) {
    console.error('[db] Failed inserting batched probe rows into status_probe_logs:', error.message);
    saveLocalCache({ ...currentState, storageBackend: 'local-cache' });
    return false;
  }
  return true;
}
