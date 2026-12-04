export const BACKEND_AUTO_SYNC_INTERVAL_MS = 60_000;
export const MIN_BACKGROUND_PULL_GAP_MS = 10_000;

export interface BackgroundPullGateInput {
  isOnline: boolean;
  visibilityState: 'visible' | 'hidden' | 'prerender';
  isPullInFlight: boolean;
  lastPullCompletedAt: number;
  now: number;
  minGapMs?: number;
}

export function shouldRunBackgroundPull(input: BackgroundPullGateInput): boolean {
  if (!input.isOnline) {
    return false;
  }
  if (input.visibilityState === 'hidden') {
    return false;
  }
  if (input.isPullInFlight) {
    return false;
  }
  const minGap = input.minGapMs ?? MIN_BACKGROUND_PULL_GAP_MS;
  if (input.lastPullCompletedAt > 0 && input.now - input.lastPullCompletedAt < minGap) {
    return false;
  }
  return true;
}

export function computeSnapshotSignature(value: unknown): string {
  try {
    return JSON.stringify(value) ?? '';
  } catch {
    return '';
  }
}

export function hasSnapshotChanged<T>(previous: T, incoming: T): boolean {
  return computeSnapshotSignature(previous) !== computeSnapshotSignature(incoming);
}
