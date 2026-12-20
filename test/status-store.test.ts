import test from 'node:test';
import assert from 'node:assert/strict';
import { insertProbeRowsOnce, persistProbeRowsOnce } from '../src/db/statusStore.ts';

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
