import assert from 'node:assert';

// Mock browser globals before importing offlineSync.js
const storage = new Map();
globalThis.localStorage = {
  getItem: (k) => (storage.has(k) ? storage.get(k) : null),
  setItem: (k, v) => storage.set(k, String(v)),
  removeItem: (k) => storage.delete(k),
};
const navState = { onLine: false };
Object.defineProperty(globalThis, 'navigator', {
  value: navState,
  configurable: true,
  writable: true,
});

const { offlineSyncService } = await import('../src/services/offlineSync.js');

console.log('--- RUNNING OFFLINE SYNC QUEUE & DEDUPLICATION TESTS ---');

await offlineSyncService.clearQueue();

// 1. Queue 2 records while offline
const q1 = await offlineSyncService.queueRecord({
  slipId: 'SLIP-OFF-001',
  dailyRateInr: 700,
  overtimeInr: 150,
  advanceInr: 200,
  transcript: 'Offline shift 1',
});
const q2 = await offlineSyncService.queueRecord({
  slipId: 'SLIP-OFF-002',
  dailyRateInr: 800,
  overtimeInr: 0,
  advanceInr: 0,
  transcript: 'Offline shift 2',
});

let queued = await offlineSyncService.getQueuedRecords();
assert.strictEqual(queued.length, 2, 'Should queue 2 offline slips');
console.log('✓ PASS: Queued 2 offline slips in fallback store when offline');

// 2. Restore online and simulate PARTIAL failure (slip 1 succeeds, slip 2 fails 500)
navState.onLine = true;
const seenSlips = [];
globalThis.fetch = async (url, opts) => {
  const payload = JSON.parse(opts.body);
  seenSlips.push(payload.slipId);
  if (payload.slipId === 'SLIP-OFF-001') {
    return { ok: true, status: 200, json: async () => ({ success: true }) };
  }
  return { ok: false, status: 500, json: async () => ({ success: false }) };
};

const partialRes = await offlineSyncService.syncQueuedRecords();
assert.strictEqual(partialRes.count, 1, 'Should sync 1 record');
assert.strictEqual(partialRes.failedCount, 1, 'Should report 1 failed record');

queued = await offlineSyncService.getQueuedRecords();
assert.strictEqual(queued.length, 1, 'Failed slip must remain in queue');
assert.strictEqual(queued[0].slipId, 'SLIP-OFF-002', 'SLIP-OFF-002 must stay queued');
console.log('✓ PASS: Partial sync removed synced item and retained failed item');

// 3. Retry sync when server recovers: only SLIP-OFF-002 is sent (no duplicate SLIP-OFF-001!)
seenSlips.length = 0;
globalThis.fetch = async (url, opts) => {
  const payload = JSON.parse(opts.body);
  seenSlips.push(payload.slipId);
  return { ok: true, status: 200, json: async () => ({ success: true }) };
};

const retryRes = await offlineSyncService.syncQueuedRecords();
assert.strictEqual(retryRes.count, 1);
assert.deepStrictEqual(seenSlips, ['SLIP-OFF-002'], 'Must only sync remaining slip without duplicating SLIP-OFF-001');
queued = await offlineSyncService.getQueuedRecords();
assert.strictEqual(queued.length, 0, 'Queue should be empty after all items sync');
console.log('✓ PASS: Retry synced remaining item cleanly with zero duplicates');

console.log('\n================================================');
console.log('ALL OFFLINE QUEUE & SYNC TESTS PASSED');
console.log('================================================');
