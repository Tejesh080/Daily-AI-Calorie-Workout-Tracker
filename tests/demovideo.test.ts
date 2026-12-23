import { beforeEach, describe, expect, it, vi } from 'vitest';
import { standIn } from './page';
import { defaultState, type Session } from '../src/state';
import { today } from '../src/util';

// The technique video in a workout. Found on 22 December 2026 by the Android check: a video left playing when Train was
// left started again from the beginning, with its sound, on the way back, in the middle of a gym. It did the same in the
// next workout with that exercise.
const page = standIn();
vi.stubGlobal('navigator', { onLine: true });
const app = await import('../src/app');
const { vTrain } = await import('../src/views/train');
const shows = () => (vTrain().includes('<iframe') ? 'video' : vTrain().includes('data-act="vplay"') ? 'button' : 'nothing');
const press = (what: string, k = '') => app.ACT[what](k, {} as HTMLElement, {} as Event);
const leaveTrainAndComeBack = () => {
  for (const hash of ['#today', '#train']) {
    vi.stubGlobal('location', { hash });
    page.fire('window hashchange');
  }
};

let workout = 0;
beforeEach(() => {
  const s = defaultState();
  s.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 100, goalKg: 80, activity: 1.55, pace: 0.5, diet: 'veg' };
  const id = `w${++workout}`;
  s.lifts[id] = { id, day: 'u1', date: today(), t0: Date.now(), done: 0, plan: [['bench', 2, '5-8', 150]], ex: { bench: [{ kg: 60, r: 8, ok: 1 }, { kg: 60, r: '', ok: 0 }] } } as Session;
  s.active = id;
  app.setState(s);
  vi.stubGlobal('location', { hash: '#train' });
  if (shows() === 'nothing') press('form', 'bench');
  if (shows() === 'video') press('vstop', 'bench');
  expect(shows()).toBe('button');
  press('vplay', 'bench');
  expect(shows()).toBe('video');
});

describe('a technique video that is playing', () => {
  it('is closed when Train is left, and waits for a tap on the way back', () => {
    leaveTrainAndComeBack();
    expect(shows()).toBe('button');
  });
  it('is closed at the end of the workout, so the next one with that exercise starts in silence', () => {
    vi.useFakeTimers();
    for (const end of ['finish', 'discard'] as const) {
      const s = app.S.lifts[app.S.active!];
      if (shows() === 'button') press('vplay', 'bench');
      press(end);
      if (app.S.active) {
        vi.advanceTimersByTime(600); // the second tap of "Tap again to discard"
        press(end);
      }
      expect(app.S.active, end).toBeNull();
      app.S.lifts.next = { ...s, id: 'next', t0: Date.now(), done: 0 };
      app.S.active = 'next';
      expect(shows(), end).toBe('button');
    }
    vi.useRealTimers();
  });
  it('goes on while Train stays open', () => {
    page.fire('window hashchange');
    expect(shows()).toBe('video');
  });
});

// A friend's iPhone, 23 December 2026: "There are no prop images or videos". Home workouts was chosen there, and its seven
// exercises had a small drawing and nothing to play.
describe('an exercise without a photo', () => {
  beforeEach(() => {
    const s = app.S.lifts[app.S.active!];
    s.plan = [['bwsquat', 3, '10-20', 60]];
    s.ex = { bwsquat: [{ kg: '', r: '', ok: 0 }] };
    if (shows() === 'nothing') press('form', 'bwsquat');
    if (shows() === 'video') press('vstop', 'bwsquat');
  });
  it('has the same large picture with a video to play, on its drawing', () => {
    const h = vTrain();
    expect(shows()).toBe('button');
    expect(h).toMatch(/<button class="player draw"[^>]*data-k="bwsquat"[^>]*><svg class="art"/);
    expect(h).toContain('Play video');
    expect(h).not.toContain('demos/bwsquat.jpg');
    expect(h).not.toContain('Show photos instead');
    press('vplay', 'bwsquat');
    expect(shows()).toBe('video');
    expect(vTrain()).toContain('/embed/l83R5PblSMA?');
    expect(vTrain()).toContain('Close video');
  });
  it('never promises photos it does not have when there is no connection', () => {
    vi.stubGlobal('navigator', { onLine: false });
    expect(vTrain()).toContain('Offline: no video now');
    expect(vTrain()).not.toContain('photos');
    press('vplay', 'bwsquat');
    expect(shows()).toBe('button');
    vi.stubGlobal('navigator', { onLine: true });
  });
});
