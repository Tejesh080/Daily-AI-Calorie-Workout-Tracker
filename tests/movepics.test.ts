import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LIB } from '../src/data/workouts';
import { exThumb, showsAs } from '../src/illustrations';
import { pairOf, picOf, tells } from '../src/moves/pics';

// The still pictures of the 3D man, drawn by scripts/moves/stills.mjs. They took the place of 22 photos on 28 December 2026.
const files = (d: string) => readdirSync(`src/moves/${d}`).map((f) => `src/moves/${d}/${f}`);

describe('the still pictures of the exercises', () => {
  it('are there for every exercise of the app, small and with both poses', () => {
    for (const k of Object.keys(LIB)) {
      expect(picOf(k), k).toBeTruthy();
      expect(pairOf(k), k).toBeTruthy();
    }
    expect(files('pics')).toHaveLength(Object.keys(LIB).length + 1); // and one of him standing
    expect(files('pairs')).toHaveLength(Object.keys(LIB).length);
  });
  // On nothing they take more room than on their own dark ground did: a pair about 31 KB with his shadow (31 December 2026).
  it('weigh less than 2.8 MB together, his or hers', () => {
    for (const who of ['', 'hers/']) expect([...files(`${who}pics`), ...files(`${who}pairs`)].reduce((a, f) => a + statSync(f).size, 0)).toBeLessThan(2.8e6);
  });
  it('say which of the two poses says most', () => {
    expect([tells('squat'), tells('deadlift'), tells('stepup'), tells('pulldown'), tells('burpee')]).toEqual([1, 0, 0, 1, 1]);
  });
  it('show for an exercise of one’s own the one that moves like it, or him standing', () => {
    const like = (n: string) => showsAs(`u:${n}`, n);
    expect(showsAs('squat', '')).toBe('squat');
    // The app says "moves in much the same way" under it, so nothing that only works the same muscles (28 December 2026).
    const same: Record<string, string> = {
      'Seated leg curl': 'legcurl', 'Hamstring curls': 'legcurl', 'Leg extension drop set': 'legext', 'Single leg extension': 'legext', 'Incline push-up': 'highpushup', 'Push-ups on a chair': 'highpushup',
      'Decline push ups': 'pushup', 'Hindu push-up': 'dand', 'Diamond press-ups': 'pushup', 'Back extension': 'backext', 'Hyperextension': 'backext', 'Face pulls': 'facepull', 'Band pull apart': 'bandapart',
      'Reverse fly': 'revfly', 'Rear delt fly': 'revfly', 'Plate front raise': 'frontraise', 'Cable lateral raise': 'lateral', 'Lat raise': 'lateral', 'Hip abductor': 'abductor', 'Seated calf raise machine': 'seatedcalf',
      'Trap bar deadlift': 'deadlift', 'Stiff leg deadlift': 'rdl', 'DB Romanian deadlift': 'dbrdl', 'Goblet squats': 'goblet', 'Air squat': 'bwsquat', 'Smith machine squat': 'squat', 'Hack squat machine': 'hacksquat',
      'Walking lunge': 'revlunge', 'Dumbbell walking lunge': 'dblunge', 'Rear foot raised split squat': 'bss', 'Single leg glute bridge': 'onebridge', 'Glute bridge': 'bridge', 'Machine chest press': 'chestpress',
      'Flat bench press': 'bench', 'Smith machine bench press': 'bench', 'Dumbbell bench press': 'dbbench', 'Incline barbell bench press': 'incline', 'Pec deck': 'pecdeck', 'Cable crossover': 'cablefly', 'Chest flyes': 'dbfly',
      'Close grip pulldown': 'pulldown', 'Wide grip pull ups': 'fullpullup', 'Weighted chin-up': 'chinup', 'T-bar row': 'row', 'Low cable row': 'cablerow', 'Single arm dumbbell row': 'dbrow', 'Arnold press': 'ohp',
      'Military press': 'barpress', 'Tricep pushdown': 'pushdown', 'Preacher curl': 'curl', 'EZ bar curl': 'barcurl', 'Rope hammer curl': 'hammer', 'Incline dumbbell curl': 'curl', 'Sit ups': 'crunch', 'Hanging leg raise': 'knee',
      'Kettlebell swings': 'swing', 'Bench dips': 'chairdip', 'Wall squat': 'wallsit',
    }; // prettier-ignore
    for (const [n, k] of Object.entries(same)) expect(like(n), n).toBe(k);
    for (const k of new Set(Object.values(same))) expect(LIB[k] && picOf(k), k).toBeTruthy();
    // Nothing of the app moves like these.
    for (const n of ['Shrugs', 'Dumbbell shrug', 'Glute kickback', 'Tricep kickback', 'Upright row', 'Side leg raise', 'Russian twist', 'Ab wheel rollout', 'Dips', 'Skull crusher', 'Side lunge', 'Pistol squat', 'Overhead squat', 'Single leg deadlift', 'Hip adduction', 'Banded hip abduction', 'Nordic curl', 'Wrist curl', 'Reverse pec deck', 'Inverted row', 'Handstand push-up', "Farmer's walk", 'Incline walk', 'Rowing machine', 'Treadmill', 'Cycling', 'Hamstring stretch', 'Zercher']) expect(like(n), n).toBe(''); // prettier-ignore
    expect(showsAs('constructor', 'constructor')).toBe('');
    expect(exThumb('u:Zercher', 'Zercher')).toContain(picOf('stand'));
  });
  it('take no text of the person into the page, and wait until they are near the screen', () => {
    const h = exThumb('u:"><img src=x>', '"><img src=x>');
    expect(h).not.toContain('src=x');
    expect(h).toContain('loading="lazy"');
    expect(h).toMatch(/^<span class="exthumb" aria-hidden="true"><img src="[^"]+" alt=""/);
  });
  it('left nothing of the old photos', () => {
    expect(existsSync('public/demos')).toBe(false);
    const src = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? src(`${d}/${f.name}`) : /\.(ts|css)$/.test(f.name) ? [`${d}/${f.name}`] : []));
    for (const f of src('src')) expect(readFileSync(f, 'utf8'), f).not.toContain('demos/');
  });
});
