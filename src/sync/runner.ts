// Decides when the sync engine runs: 2 seconds after the last local change, and right away when the
// app starts, comes back to the foreground or gets its network back (the caller wires those events
// to syncNow). One sync at a time; errors are retried with waits that double from 2 seconds up to
// 5 minutes, and an account with no room left is asked again every 5 minutes. Nothing here touches
// the screens or storage directly; the caller passes those in.

export const CHANGE_DELAY_MS = 2000;
export const FIRST_RETRY_MS = 2000;
export const MAX_RETRY_MS = 5 * 60 * 1000;
/** A change while the account is full: it may be what makes room, and is tried soon. */
export const FULL_DELAY_MS = 10_000;

export type SyncStatus =
  | { state: 'syncing' }
  | { state: 'synced'; at: number }
  | { state: 'offline' }
  /** The account has no room for what this phone sent. Everything is on the phone; what other phones changed still came down. */
  | { state: 'full' }
  | { state: 'error'; error: string };

export interface SyncRunnerOptions {
  /** One sync round, normally SyncEngine.sync. `full`: the account had no room for what was sent. */
  sync(): Promise<{ pushed: number; pulled: number; full?: boolean }>;
  /** Save the app data first, then the sync progress. Runs after every attempt, failed or not. */
  persist(): Promise<void>;
  /** Called when changes came down from the account, so the screens can be redrawn. */
  onPulled(): void;
  onStatus(s: SyncStatus): void;
  isOnline(): boolean;
  now?(): number;
}

type Timer = ReturnType<typeof setTimeout>;

export class SyncRunner {
  private readonly o: SyncRunnerOptions;
  private running: Promise<void> | null = null;
  private again = false;
  private stopped = false;
  private failures = 0;
  /** Whether the account had no room at the last round. */
  private full = false;
  private changeTimer: Timer | null = null;
  private retryTimer: Timer | null = null;

  constructor(o: SyncRunnerOptions) {
    this.o = o;
  }

  /**
   * Call after every local save. While a retry wait is running, the retry picks the change up; but a full account is asked
   * again soon, or what was deleted to make room would wait for five minutes.
   */
  changed(): void {
    if (this.stopped || (this.retryTimer && !this.full)) return;
    this.clearTimers();
    this.changeTimer = setTimeout(() => {
      this.changeTimer = null;
      void this.syncNow();
    }, this.full ? FULL_DELAY_MS : CHANGE_DELAY_MS);
  }

  /** Sync now (app start, resume, network back). Resolves when this and any queued run are done. */
  syncNow(): Promise<void> {
    if (this.stopped) return Promise.resolve();
    if (this.running) {
      this.again = true;
      return this.running;
    }
    this.running = (async () => {
      do {
        this.again = false;
        await this.attempt();
      } while (this.again && !this.stopped);
    })().finally(() => {
      this.running = null;
    });
    return this.running;
  }

  /** Stop all timers and refuse further runs (sign-out). */
  stop(): void {
    this.stopped = true;
    this.clearTimers();
  }

  private clearTimers() {
    if (this.changeTimer) clearTimeout(this.changeTimer);
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.changeTimer = this.retryTimer = null;
  }

  private async attempt(): Promise<void> {
    this.clearTimers();
    if (!this.o.isOnline()) {
      this.o.onStatus({ state: 'offline' });
      return;
    }
    this.o.onStatus({ state: 'syncing' });
    let pulled = 0;
    let full = false;
    let err: unknown = null;
    try {
      const r = await this.o.sync();
      pulled = r.pulled;
      full = !!r.full;
    } catch (e) {
      err = e;
    }
    try {
      await this.o.persist();
    } catch (e) {
      err ??= e;
    }
    if (pulled > 0) this.o.onPulled();
    if (this.stopped) return;
    this.full = err === null && full;
    if (err === null) this.failures = 0;
    if (err === null && !full) {
      this.o.onStatus({ state: 'synced', at: (this.o.now ?? Date.now)() });
      return;
    }
    if (err === null) this.o.onStatus({ state: 'full' });
    else {
      this.failures++;
      this.o.onStatus({ state: 'error', error: err instanceof Error ? err.message : String(err) });
    }
    // Stopped by whoever was told just now (the account is gone): nothing more is asked.
    if (this.stopped) return;
    // A full account stays full: it is asked again at the longest wait, not every few seconds.
    const wait = err === null ? MAX_RETRY_MS : Math.min(FIRST_RETRY_MS * 2 ** (this.failures - 1), MAX_RETRY_MS);
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      void this.syncNow();
    }, wait);
  }
}
