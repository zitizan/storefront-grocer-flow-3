import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BACKEND_AUTO_SYNC_INTERVAL_MS,
  hasSnapshotChanged,
  shouldRunBackgroundPull,
} from './backgroundSync';

test('BACKEND_AUTO_SYNC_INTERVAL_MS equals 1 minute (60,000 ms)', () => {
  assert.equal(BACKEND_AUTO_SYNC_INTERVAL_MS, 60_000);
});

test('shouldRunBackgroundPull prevents overlapping, offline, hidden, or rapid duplicate pulls', () => {
  const now = 1_700_000_100_000;

  assert.equal(
    shouldRunBackgroundPull({
      isOnline: true,
      visibilityState: 'visible',
      isPullInFlight: false,
      lastPullCompletedAt: 0,
      now,
    }),
    true,
  );

  assert.equal(
    shouldRunBackgroundPull({
      isOnline: false,
      visibilityState: 'visible',
      isPullInFlight: false,
      lastPullCompletedAt: 0,
      now,
    }),
    false,
  );

  assert.equal(
    shouldRunBackgroundPull({
      isOnline: true,
      visibilityState: 'hidden',
      isPullInFlight: false,
      lastPullCompletedAt: 0,
      now,
    }),
    false,
  );

  assert.equal(
    shouldRunBackgroundPull({
      isOnline: true,
      visibilityState: 'visible',
      isPullInFlight: true,
      lastPullCompletedAt: 0,
      now,
    }),
    false,
  );

  assert.equal(
    shouldRunBackgroundPull({
      isOnline: true,
      visibilityState: 'visible',
      isPullInFlight: false,
      lastPullCompletedAt: now - 3_000,
      now,
    }),
    false,
  );

  assert.equal(
    shouldRunBackgroundPull({
      isOnline: true,
      visibilityState: 'visible',
      isPullInFlight: false,
      lastPullCompletedAt: now - 60_000,
      now,
    }),
    true,
  );
});

test('hasSnapshotChanged avoids unnecessary state updates when backend data is unchanged', () => {
  const a = [{ id: '1', name: 'Organic Mango', stock: 12 }];
  const b = [{ id: '1', name: 'Organic Mango', stock: 12 }];
  const c = [{ id: '1', name: 'Organic Mango', stock: 11 }];

  assert.equal(hasSnapshotChanged(a, b), false);
  assert.equal(hasSnapshotChanged(a, c), true);
});
