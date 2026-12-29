import { afterEach, describe, expect, it, vi } from 'vitest';
import { backAction, haptic, isNative, shareText } from '../src/native';
import { videoSrc } from '../src/video';

describe('Android back button', () => {
  it('closes an open sheet first', () => {
    expect(backAction({ sheetOpen: true, tab: 'meals' })).toBe('closed-sheet');
    expect(backAction({ sheetOpen: true, tab: 'today' })).toBe('closed-sheet');
  });
  it('returns to Today from any other tab', () => {
    expect(backAction({ sheetOpen: false, tab: 'train', inside: true })).toBe('inside'); // another day, another part, an open workout
    expect(backAction({ sheetOpen: false, tab: 'train', inside: false })).toBe('today');
    expect(backAction({ sheetOpen: false, tab: 'meals' })).toBe('today');
    // a list of dishes is opened from Meals, so back goes there
    expect(backAction({ sheetOpen: false, tab: 'dishes' })).toBe('meals');
    expect(backAction({ sheetOpen: false, tab: 'settings' })).toBe('today');
  });
  it('leaves the app from Today or onboarding', () => {
    expect(backAction({ sheetOpen: false, tab: 'today' })).toBe('exit');
    expect(backAction({ sheetOpen: false, tab: 'welcome' })).toBe('exit');
    expect(backAction({ sheetOpen: false, tab: 'welcome', step: false })).toBe('exit');
  });
  // Found on 22 December 2026: back on the welcome's last step closed the app, and everything filled in was gone.
  it('goes back one step in the welcome', () => {
    expect(backAction({ sheetOpen: false, tab: 'welcome', step: true })).toBe('step');
    expect(backAction({ sheetOpen: false, tab: 'welcome', step: true })).toBe('step');
    expect(backAction({ sheetOpen: false, tab: 'today', step: true })).toBe('exit');
  });
});

describe('platform helpers', () => {
  it('is not native under Node', () => {
    expect(isNative()).toBe(false);
  });
  it('haptics never throw where vibration is unsupported', () => {
    expect(() => haptic('tap')).not.toThrow();
    expect(() => haptic('success')).not.toThrow();
  });
});

describe('technique videos', () => {
  const relay = 'https://calsandreps.vercel.app';
  it('embeds YouTube directly on the web', () => {
    expect(videoSrc('vcBig73ojpE', false, relay)).toBe('https://www.youtube-nocookie.com/embed/vcBig73ojpE?autoplay=1&playsinline=1&rel=0');
  });
  it('goes through the relay page inside the app', () => {
    expect(videoSrc('-hyAJdSFzT4', true, relay)).toBe('https://calsandreps.vercel.app/yt.html?v=-hyAJdSFzT4');
  });
  it('rejects anything that is not a YouTube id', () => {
    expect(videoSrc('abc"><script>', false, relay)).toBe('');
    expect(videoSrc('abc def', true, relay)).toBe('');
    expect(videoSrc('', true, relay)).toBe('');
  });
});

describe('shareText', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('copies when there is no share sheet', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    expect(await shareText('t', 'x')).toBe('copied');
  });
  it('reports a cancelled share sheet as cancelled', async () => {
    vi.stubGlobal('navigator', { share: () => Promise.reject(new DOMException('closed', 'AbortError')) });
    expect(await shareText('t', 'x')).toBe('cancelled');
  });
  it('reports a blocked clipboard as failed', async () => {
    vi.stubGlobal('navigator', { clipboard: { writeText: () => Promise.reject(new DOMException('blocked', 'NotAllowedError')) } });
    expect(await shareText('t', 'x')).toBe('failed');
  });
});
