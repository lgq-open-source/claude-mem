/** Live observer inputs are disposable, not a durable job queue. */
export const LIVE_OBSERVER_MAX_AGE_MS = 15 * 60_000;
export const LIVE_OBSERVER_MAX_SESSION_MESSAGES = 256;
export const LIVE_OBSERVER_MAX_TOTAL_MESSAGES = 2_048;
/** Bounds the in-RAM payload independently of message count (a tool result can be MBs). */
export const LIVE_OBSERVER_MAX_SESSION_BYTES = 32 * 1024 * 1024;
export const LIVE_OBSERVER_MAX_TOTAL_BYTES = 256 * 1024 * 1024;

export function isLiveObserverEvent(kind: string): kind is 'observation' | 'file_edit' | 'summarize' {
  return kind === 'observation' || kind === 'file_edit' || kind === 'summarize';
}

export function isExpiredObserverEvent(capturedAt: number, now = Date.now()): boolean {
  return !Number.isFinite(capturedAt) || now - capturedAt >= LIVE_OBSERVER_MAX_AGE_MS;
}
