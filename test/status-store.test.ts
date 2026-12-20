import test from 'node:test';
import assert from 'node:assert/strict';
import { insertProbeRowsOnce } from '../src/db/statusStore.ts';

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
