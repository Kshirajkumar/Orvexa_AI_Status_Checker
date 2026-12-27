import fs from 'node:fs';
import path from 'node:path';
import type { DailyUptimeStat, ProbeRecord } from '../types/status.ts';

const MAX_HISTORY_RECORDS = 450;
const MAX_DAILY_STAT_ENTRIES = 540;

const CACHE_DIR = path.resolve(process.cwd(), '.cache');
const CACHE_FILE = path.join(CACHE_DIR, 'probe-cache.json');

export interface PersistedState {
  totalCyclesRun: number;
  totalCyclesEstimated?: boolean;
  lastCheckedAt: string | null;
  history: ProbeRecord[];
  dailyStats: DailyUptimeStat[];
  storageBackend: 'local-cache';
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

export async function loadInitialState(): Promise<PersistedState> {
  const state = loadLocalCache();
  console.log(`[cache] Loaded local probe cache (${state.history.length} recent rows; database storage disabled)`);
  return state;
}

export async function persistProbeCycle(
  currentState: PersistedState,
  newRecords: ProbeRecord[],
  checkedAtIso: string,
  options: { persistToLocalCache?: boolean } = {},
): Promise<PersistedState> {
  const nextState: PersistedState = {
    totalCyclesRun: currentState.totalCyclesRun + 1,
    totalCyclesEstimated: currentState.totalCyclesEstimated,
    lastCheckedAt: checkedAtIso,
    history: [...newRecords, ...currentState.history].slice(0, MAX_HISTORY_RECORDS),
    dailyStats: mergeDailyStats(currentState.dailyStats, newRecords),
    storageBackend: 'local-cache',
  };

  if (options.persistToLocalCache !== false) {
    saveLocalCache(nextState);
  }
  return nextState;
}
