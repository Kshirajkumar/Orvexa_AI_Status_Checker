export type EndpointId = 'api-health' | 'api-root' | 'web-portal';

export type HealthState = 'operational' | 'cold-start' | 'degraded' | 'outage' | 'initializing';

export interface ProbeRecord {
  id: string;
  timestamp: string;
  endpointId: EndpointId;
  endpointName: string;
  targetUrl: string;
  resolvedUrl: string;
  ok: boolean;
  statusCode: number | null;
  latencyMs: number;
  coldStartDetected: boolean;
  fallbackUsed: boolean;
  responsePreview: string;
  error: string | null;
  trigger: 'startup' | 'interval' | 'manual' | 'cron';
}

export interface DailyUptimeStat {
  date: string; // YYYY-MM-DD (local server ISO date key)
  endpointId: EndpointId;
  totalChecks: number;
  successfulChecks: number;
  coldStartCount: number;
  totalLatencyMs: number;
}

export interface EndpointSummary {
  id: EndpointId;
  name: string;
  description: string;
  method: 'GET';
  primaryUrl: string;
  fallbackUrl: string | null;
  lastResolvedUrl: string;
  status: HealthState;
  statusCode: number | null;
  lastLatencyMs: number | null;
  avgLatencyMs: number | null;
  p95LatencyMs: number | null;
  uptimePercent: number | null;
  totalChecks: number;
  successfulChecks: number;
  consecutiveFailures: number;
  lastCheckedAt: string | null;
  lastResponsePreview: string;
  lastError: string | null;
  fallbackUsed: boolean;
}

export interface StatusCacheSnapshot {
  overallStatus: HealthState;
  serviceName: string;
  primaryTarget: string;
  intervalMs: number;
  coldStartThresholdMs: number;
  lastCheckedAt: string | null;
  nextCheckAt: string | null;
  serverStartedAt: string;
  totalCyclesRun: number;
  totalCyclesEstimated?: boolean;
  isProbing: boolean;
  endpoints: EndpointSummary[];
  history: ProbeRecord[];
  dailyStats: DailyUptimeStat[];
}
