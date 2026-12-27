import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SyncRunner, type SyncStatus } from '../src/sync/runner';

/** A runner whose sync() results are scripted per call; records every call, status and save. */
function setup(results: (number | Error | Promise<number> | { full: true; pulled: number })[] = []) {
  const log: string[] = [];
  const statuses: SyncStatus[] = [];
  let online = true;
  let active = 0;
  let maxActive = 0;
  const runner = new SyncRunner({
    async sync() {
      active++;
      maxActive = Math.max(maxActive, active);
      log.push('sync');
      try {
        const r = results.length ? await results.shift()! : 0;
        if (r instanceof Error) throw r;
        return typeof r === 'number' ? { pushed: 0, pulled: r } : { pushed: 0, ...r };
      } finally {
        active--;
      }
    },
    async persist() {
      log.push('persist');
    },
    onPulled: () => log.push('pulled'),
    onStatus: (s) => statuses.push(s),
    isOnline: () => online,
    now: () => 1000,
  });
  return {
    runner,
    log,
    statuses,
    syncs: () => log.filter((x) => x === 'sync').length,
    maxActive: () => maxActive,
    setOnline: (v: boolean) => (online = v),
  };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('when to sync', () => {
  it('syncs 2 seconds after the last local change', async () => {
    const t = setup();
    t.runner.changed();
    await vi.advanceTimersByTimeAsync(1500);
    t.runner.changed();
    await vi.advanceTimersByTimeAsync(1999);
    expect(t.syncs()).toBe(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(t.syncs()).toBe(1);
  });

  it('saves after every attempt and reports the result', async () => {
    const t = setup([0, new Error('Failed to fetch')]);
    await t.runner.syncNow();
    expect(t.log).toEqual(['sync', 'persist']);
    expect(t.statuses).toEqual([{ state: 'syncing' }, { state: 'synced', at: 1000 }]);
    await t.runner.syncNow();
    expect(t.log).toEqual(['sync', 'persist', 'sync', 'persist']);
    expect(t.statuses.at(-1)).toEqual({ state: 'error', error: 'Failed to fetch' });
  });

  it('refreshes the screens only when something came down', async () => {
    const t = setup([0, 3]);
    await t.runner.syncNow();
    expect(t.log).not.toContain('pulled');
    await t.runner.syncNow();
    expect(t.log).toEqual(['sync', 'persist', 'sync', 'persist', 'pulled']);
  });

  it('never runs two syncs at once, and runs once more if asked during a sync', async () => {
    let release!: (n: number) => void;
    const slow = new Promise<number>((res) => (release = res));
    const t = setup([slow, 0]);
    const first = t.runner.syncNow();
    const second = t.runner.syncNow();
    const third = t.runner.syncNow();
    expect(t.syncs()).toBe(1);
    release(0);
    await Promise.all([first, second, third]);
    expect(t.syncs()).toBe(2);
    expect(t.maxActive()).toBe(1);
  });

  it('retries after errors, waiting 2 s, 4 s, 8 s and so on, never more than 5 minutes', async () => {
    const t = setup(Array.from({ length: 12 }, () => new Error('down')));
    await t.runner.syncNow();
    const waits: number[] = [];
    for (let i = 0; i < 10; i++) {
      const before = t.syncs();
      let waited = 0;
      while (t.syncs() === before) {
        await vi.advanceTimersByTimeAsync(1000);
        waited += 1000;
      }
      waits.push(waited);
    }
    expect(waits).toEqual([2000, 4000, 8000, 16000, 32000, 64000, 128000, 256000, 300000, 300000]);
  });

  // A full account stays full: asking it again every few seconds helps nobody. Only a change here may make room.
  it('says that the account is full, and asks it again every 5 minutes while nothing changes', async () => {
    const full = { full: true as const, pulled: 0 };
    const t = setup([full, full, 0]);
    await t.runner.syncNow();
    expect(t.log).toEqual(['sync', 'persist']);
    expect(t.statuses).toEqual([{ state: 'syncing' }, { state: 'full' }]);
    await vi.advanceTimersByTimeAsync(299_999);
    expect(t.syncs()).toBe(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(t.syncs()).toBe(2);
    expect(t.statuses.at(-1)).toEqual({ state: 'full' });
    await vi.advanceTimersByTimeAsync(300_000);
    expect(t.syncs()).toBe(3);
    expect(t.statuses.at(-1)).toEqual({ state: 'synced', at: 1000 });
  });

  it('asks a full account at once when the app is opened again or "Sync now" is tapped', async () => {
    const t = setup([{ full: true, pulled: 0 }, 0]);
    await t.runner.syncNow();
    await t.runner.syncNow();
    expect(t.syncs()).toBe(2);
    expect(t.statuses.at(-1)).toEqual({ state: 'synced', at: 1000 });
    await vi.advanceTimersByTimeAsync(600_000);
    expect(t.syncs()).toBe(2); // the wait of the full account is over with it
  });

  it('shows what came down from a full account', async () => {
    const t = setup([{ full: true, pulled: 2 }]);
    await t.runner.syncNow();
    expect(t.log).toEqual(['sync', 'persist', 'pulled']);
  });

  it('starts the waits again from 2 s after a successful sync', async () => {
    const t = setup([new Error('down'), new Error('down'), 0, new Error('down')]);
    await t.runner.syncNow();
    await vi.advanceTimersByTimeAsync(2000);
    await vi.advanceTimersByTimeAsync(4000);
    expect(t.syncs()).toBe(3);
    expect(t.statuses.at(-1)?.state).toBe('synced');
    await t.runner.syncNow();
    await vi.advanceTimersByTimeAsync(1999);
    expect(t.syncs()).toBe(4);
    await vi.advanceTimersByTimeAsync(1);
    expect(t.syncs()).toBe(5);
  });

  it('local changes do not cut a retry wait short', async () => {
    const t = setup([new Error('down'), new Error('down'), 0]);
    await t.runner.syncNow();
    await vi.advanceTimersByTimeAsync(2000);
    expect(t.syncs()).toBe(2);
    t.runner.changed();
    await vi.advanceTimersByTimeAsync(3000);
    expect(t.syncs()).toBe(2);
    await vi.advanceTimersByTimeAsync(1000);
    expect(t.syncs()).toBe(3);
  });

  it('waits for the network instead of retrying while offline', async () => {
    const t = setup();
    t.setOnline(false);
    await t.runner.syncNow();
    expect(t.syncs()).toBe(0);
    expect(t.statuses).toEqual([{ state: 'offline' }]);
    await vi.advanceTimersByTimeAsync(600000);
    expect(t.syncs()).toBe(0);
    t.setOnline(true);
    await t.runner.syncNow();
    expect(t.syncs()).toBe(1);
  });

  it('does nothing after it is stopped', async () => {
    const t = setup([new Error('down')]);
    await t.runner.syncNow();
    t.runner.changed();
    t.runner.stop();
    await vi.advanceTimersByTimeAsync(600000);
    await t.runner.syncNow();
    expect(t.syncs()).toBe(1);
  });

  // 27 December 2026: what was deleted to make room waited for up to five minutes.
  it('tries a change soon while the account is full, and once for many of them', async () => {
    let syncs = 0;
    const runner = new SyncRunner({ sync: async () => (syncs++, { pushed: 0, pulled: 0, full: true }), persist: async () => {}, onPulled: () => {}, onStatus: () => {}, isOnline: () => true });
    await runner.syncNow();
    for (let i = 0; i < 5; i++) runner.changed();
    await vi.advanceTimersByTimeAsync(9000);
    expect(syncs).toBe(1);
    await vi.advanceTimersByTimeAsync(2000);
    expect(syncs).toBe(2);
    await vi.advanceTimersByTimeAsync(290_000); // and by itself it still waits the five minutes
    expect(syncs).toBe(2);
    runner.stop();
  });

  // The account was deleted somewhere else: the app stops the runner from inside the report of the error.
  it('asks nothing more once it is stopped from inside its own report', async () => {
    const timers = vi.getTimerCount();
    let syncs = 0;
    const runner: SyncRunner = new SyncRunner({
      sync: async () => {
        syncs++;
        throw new Error('gone');
      },
      persist: async () => {},
      onPulled: () => {},
      onStatus: (s) => {
        if (s.state === 'error') runner.stop();
      },
      isOnline: () => true,
    });
    await runner.syncNow();
    expect(vi.getTimerCount()).toBe(timers);
    await vi.advanceTimersByTimeAsync(600_000);
    expect(syncs).toBe(1);
  });

  it('reports a failed save as an error', async () => {
    const t = setup();
    const runner = new SyncRunner({
      sync: async () => ({ pushed: 1, pulled: 0 }),
      persist: async () => {
        throw new Error('QuotaExceededError');
      },
      onPulled: () => {},
      onStatus: (s) => t.statuses.push(s),
      isOnline: () => true,
    });
    await runner.syncNow();
    expect(t.statuses.at(-1)).toEqual({ state: 'error', error: 'QuotaExceededError' });
    runner.stop();
  });
});
