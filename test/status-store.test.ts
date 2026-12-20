import test from 'node:test';
import assert from 'node:assert/strict';
import { insertProbeRowsOnce, loadInitialStateFromDb, persistProbeRowsOnce } from '../src/db/statusStore.ts';

test('startup requests an estimated count and marks the cycle total as approximate', async () => {
  let countMode: unknown;
  const client = {
    from(table: string) {
      assert.equal(table, 'status_probe_logs');
      return {
        select(_columns: string, options?: { count?: string; head?: boolean }) {
          if (options?.head) {
            countMode = options.count;
            return Promise.resolve({ count: 12345, error: null });
          }
          return {
            gte() { return this; },
            order() { return this; },
            limit() { return Promise.resolve({ data: [], error: null }); },
          };
        },
      };
    },
  } as never;
  const state = await loadInitialStateFromDb(client);
  assert.equal(countMode, 'estimated');
  assert.equal(state.totalCyclesRun, 4115);
  assert.equal(state.totalCyclesEstimated, true);
});

test('a failed status probe write is attempted once so the caller can use local-cache fallback', async () => {
  let attempts = 0;
  const expectedError = { message: 'PostgREST unavailable' };
  const client = {
    from(table: string) {
      assert.equal(table, 'status_probe_logs');
      return {
        insert() {
          attempts += 1;
          return Promise.resolve({ error: expectedError });
        },
      };
    },
  } as never;

  const result = await insertProbeRowsOnce(client, []);
  assert.equal(result.error, expectedError);
  assert.equal(attempts, 1);
});

test('status probe rows are persisted as one batch request', async () => {
  let insertedRows: unknown = null;
  let attempts = 0;
  const client = {
    from(table: string) {
      assert.equal(table, 'status_probe_logs');
      return {
        insert(rows: unknown) {
          attempts += 1;
          insertedRows = rows;
          return Promise.resolve({ error: null });
        },
      };
    },
  } as never;
  const state = {
    totalCyclesRun: 1,
    lastCheckedAt: '2026-12-20T00:00:00.000Z',
    history: [],
    dailyStats: [],
    storageBackend: 'supabase' as const,
  };
  const records = Array.from({ length: 15 }, (_, index) => ({
    id: `probe-${index}`,
    timestamp: '2026-12-20T00:01:00.000Z',
    endpointId: 'api-health' as const,
    endpointName: 'Orvexa Backend Health',
    targetUrl: 'https://api.example.test',
    resolvedUrl: 'https://api.example.test',
    ok: true,
    statusCode: 200,
    latencyMs: 100,
    coldStartDetected: false,
    fallbackUsed: false,
    responsePreview: '',
    error: null,
    trigger: 'interval' as const,
  }));
  assert.equal(await persistProbeRowsOnce(state, records, client), true);
  assert.equal(attempts, 1);
  assert.equal((insertedRows as unknown[]).length, 15);
});
