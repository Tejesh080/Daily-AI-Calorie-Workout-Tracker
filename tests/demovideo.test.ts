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
const { openExercise } = await import('../src/views/exercise');
const { vTrain } = await import('../src/views/train');
const shows = () => (page.html().includes('<iframe') ? 'video' : page.html().includes('data-act="vplay"') ? 'button' : 'nothing');
const press = (what: string, k = '') => app.ACT[what](k, { closest: () => null } as unknown as HTMLElement, {} as Event);
const leaveTrainAndComeBack = () => {
  for (const hash of ['#today', '#train']) {
    vi.stubGlobal('location', { hash });
    page.fire('window hashchange');
  }
};

beforeEach(() => {
  const s = defaultState();
  s.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 100, goalKg: 80, activity: 1.55, pace: 0.5, diet: 'veg' };
  s.lifts.w = { id: 'w', day: 'u1', date: today(), t0: Date.now(), done: 0, plan: [['bench', 2, '5-8', 150]], ex: { bench: [{ kg: 60, r: 8, ok: 1 }, { kg: 60, r: '', ok: 0 }] } } as Session;
  s.active = 'w';
  app.setState(s);
  vi.stubGlobal('location', { hash: '#train' });
  openExercise('bench');
  expect(shows()).toBe('button');
  press('vplay');
  expect(shows()).toBe('video');
});

describe('a technique video that is playing', () => {
  it('stands on the page of the exercise and nowhere in the workout', () => {
    expect(page.html()).toContain('/embed/vcBig73ojpE?');
    expect(page.html()).toContain('Close video');
    expect(vTrain()).not.toContain('<iframe');
    press('vstop');
    expect(shows()).toBe('button');
  });
  it('is closed with the page, so the next look at it starts in silence', () => {
    app.closeSheet();
    openExercise('bench');
    expect(shows()).toBe('button');
  });
  it('is closed when Train is left', () => {
    leaveTrainAndComeBack();
    openExercise('bench');
    expect(shows()).toBe('button');
  });
  it('is closed when another exercise is opened from it, and on the way back', () => {
    press('exalt', 'dbbench');
    expect(shows()).not.toBe('video');
    press('exback');
    expect(shows()).toBe('button');
  });
});

describe('without a connection', () => {
  it('says there is no video now, and says it again when it is pressed', () => {
    press('vstop');
    vi.stubGlobal('navigator', { onLine: false });
    openExercise('bwsquat');
    expect(page.html()).toContain('Offline: no video now');
    press('vplay');
    expect(shows()).toBe('button');
    vi.stubGlobal('navigator', { onLine: true });
  });
  it('an exercise without a video offers none: the man shows it', () => {
    openExercise('goblet');
    expect(shows()).toBe('nothing');
    expect(page.html()).toContain('class="manbox');
  });
});
