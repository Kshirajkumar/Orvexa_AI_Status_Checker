import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeDailyStats, persistProbeCycle } from '../src/db/statusStore.ts';

test('persistProbeCycle stores records purely in memory/local-cache with no database backend', async () => {
  const initialState = {
    totalCyclesRun: 0,
    lastCheckedAt: null,
    history: [],
    dailyStats: [],
    storageBackend: 'local-cache' as const,
  };
  const records = [
    {
      id: 'probe-1',
      timestamp: '2026-12-27T00:00:00.000Z',
      endpointId: 'api-health' as const,
      endpointName: 'Orvexa Backend Health',
      targetUrl: 'https://api.example.test',
      resolvedUrl: 'https://api.example.test',
      ok: true,
      statusCode: 200,
      latencyMs: 120,
      coldStartDetected: false,
      fallbackUsed: false,
      responsePreview: '',
      error: null,
      trigger: 'interval' as const,
    },
  ];
  const next = await persistProbeCycle(initialState, records, records[0].timestamp, {
    persistToLocalCache: false,
  });
  assert.equal(next.storageBackend, 'local-cache');
  assert.equal(next.totalCyclesRun, 1);
  assert.equal(next.history.length, 1);
  assert.equal(next.dailyStats.length, 1);
});

test('mergeDailyStats aggregates ok and failed checks without duplicates', () => {
  const stats = mergeDailyStats([], [
    { timestamp: '2026-12-27T01:00:00.000Z', endpointId: 'api-health', ok: true, latencyMs: 100, coldStartDetected: false },
    { timestamp: '2026-12-27T02:00:00.000Z', endpointId: 'api-health', ok: false, latencyMs: 500, coldStartDetected: false },
  ]);
  assert.equal(stats.length, 1);
  assert.equal(stats[0].totalChecks, 2);
  assert.equal(stats[0].successfulChecks, 1);
  assert.equal(stats[0].totalLatencyMs, 100);
});
