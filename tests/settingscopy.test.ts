import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { setState } from '../src/app';
import { defaultState } from '../src/state';
import { planReminders } from '../src/reminders';

const read = (p: string) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const settings = read('src/views/settings.ts');

beforeEach(() => {
  const s = defaultState();
  s.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 100, goalKg: 90, activity: 1.55, pace: 0.5, diet: 'veg' };
  setState(s);
});

describe('Settings text', () => {
  it('uses one name per thing', () => {
    for (const s of ['Your own targets', 'Type your own numbers, for example from your dietitian.', 'Calories (kcal)', 'Using your own targets.', 'Meals and training', 'Export food log', 'A file for Excel or Google Sheets.', 'Strong, Hevy or MyFitnessPal exports.', 'General fitness information. Not medical advice or a medical device.', '<dt>Indian food tables</dt><dd>Indian Food Composition Tables 2017'])
      expect(settings, s).toContain(s);
    for (const s of ['Custom daily targets', 'Override the calculated', 'Energy (kcal)', 'using your custom', 'Using your custom', 'Plan and training', 'Food log as a spreadsheet', 'Vibration feedback', 'stored on this device', 'never sent to a server', 'Paneer:', 'Sex (for', 'What do you eat', 'Importing the same file twice'])
      expect(settings, s).not.toContain(s);
  });
  it('says the data stays on this phone, and keeps the privacy line on the website', () => {
    expect(settings).toContain('Your log, weight and workouts stay on this phone.');
    expect(settings).toContain('The website counts anonymous page views, nothing from your log.');
  });
  it('welcome is shorter and keeps the safety note', () => {
    expect(settings).not.toContain('4-day strength programme');
    expect(settings).not.toContain('Eat well, train well');
    expect(settings).not.toContain('Free, private and offline.');
    expect(settings).not.toContain('meal plan on Today');
    expect(settings).not.toContain('tick off');
    expect(settings).toContain('>General fitness guidance, not medical advice. If you are pregnant, have a medical condition or have had an eating disorder, talk to your doctor first.');
    expect(settings).toContain('Enter a goal weight and choose your normal week to see your daily target');
    expect(settings).not.toContain('Fill in your goal');
  });
});

describe('Reminders text', () => {
  async function card() {
    vi.stubGlobal('document', { addEventListener: () => {} });
    try {
      return (await import('../src/views/remind')).remindCard(true);
    } finally {
      vi.unstubAllGlobals();
    }
  }
  it('has no switches where nothing can be switched on: on the website one line says where they work', async () => {
    vi.stubGlobal('document', { addEventListener: () => {} });
    const h = (await import('../src/views/remind')).remindCard(false);
    vi.unstubAllGlobals();
    expect(h).toContain('Reminders work in the Android app.');
    expect(h).not.toMatch(/switch|disabled|<input/);
  });
  it('says the skipping rule once', async () => {
    const html = await card();
    expect(read('src/views/remind.ts')).toContain('Each one is skipped once you have done it that day.');
    expect(html).toContain('Only on your gym days');
    for (const s of ['Skipped once you have weighed in', 'Skipped once three things', 'skipped after a workout'])
      expect(html).not.toContain(s);
  });
  it('the gym notification names the next workout and nothing else', () => {
    const now = new Date(2026, 10, 26, 8, 0);
    const p = planReminders(now, { gym: '18:00' }, [0, 1, 2, 3, 4, 5, 6], 'Upper A', () => ({ weighed: false, logged: 0, trained: false }));
    expect(p[0].body).toBe('Upper A is next.');
  });
});

describe('Pro sheet text', () => {
  it('says what it does in one short paragraph, not in a row of ticks', () => {
    const pro = read('src/views/pro.ts');
    expect(pro).not.toContain('the way you\'d tell a friend');
    // To who comes from Train it speaks of a workout instead (tests/tellworkout.test.ts reads the whole of it).
    for (const x of ['Write what you ate, or take a photo of your plate.', 'Write or say what you did, in your own words.', 'You check everything before it’s saved.']) expect(pro).toContain(x);
    expect(pro).not.toContain('<ul');
    // No price, "coming soon" or billing line before Play Billing exists. What turns it on is an account.
    expect(pro).not.toContain('Coming soon');
    expect(pro).not.toContain('Billed through Google Play');
    expect(pro).toContain('AI logging needs an account, so that everyone gets their share.');
    expect(pro).not.toContain('Every item shown for you to edit');
  });
});

describe('welcome and the privacy pages', () => {
  it('says why sex is asked at welcome, and only there', () => {
    // settings.ts needs a page to load, so this reads its source like the tests above.
    expect(settings).toContain("${why ? '<small class=\"note\" style=\"display:block;margin-top:4px\">Your calorie target depends on it</small>' : ''}");
    expect(settings).toContain('${sexSeg(true)}${bodyFields({}, \'Current weight\')}');
    expect(settings).toContain('return sexSeg() + bodyFields(p, ');
  });
  it('names the export button as it reads in the app', () => {
    for (const f of ['docs/PRIVACY.md', 'public/privacy.html', 'docs/RELEASE_CHECKLIST.md']) {
      expect(read(f), f).toContain('Settings, Your data, Export food log');
      expect(read(f), f).not.toContain('Food log as a spreadsheet');
    }
  });
});

describe('Settings rows', () => {
  const css = read('src/styles.css');
  it('switches are list rows with the label on the left and the switch on the right', async () => {
    const { switchRow, remindCard } = await import('../src/views/remind');
    const html = switchRow('haptoggle', true, 'Vibration', 'A short buzz');
    expect(html).toContain('class="switch srow"');
    expect(html).toContain('data-act="haptoggle"');
    expect(html).toContain('aria-pressed="true"');
    expect(html.indexOf('Vibration')).toBeLessThan(html.indexOf('<i></i>'));
    const card = remindCard(true);
    expect(card).toContain('class="switch srow"');
    expect(card).toContain('data-k="weigh"');
    const view = settings.slice(settings.indexOf('function parts()'), settings.indexOf("view('settings'"));
    expect(view).not.toContain('class="switch"');
    expect(view.match(/switchRow\(/g)?.length).toBe(3); // vibration, meal photos, error reports
    expect(css).toMatch(/\.srow\{[^}]*min-height:56px/);
  });
  it('titles every card inside the card, and Delete all my data keeps its two taps', () => {
    // A page of Settings has its name in the header, so the card in it does not say it again.
    expect(settings).not.toMatch(/<h2(?: class="full")?>(?:Your data|About|Daily goals|Your own targets|Profile and targets|Meals and training)</);
    expect(settings).not.toContain('class="sec"');
    expect(settings).toContain("arm('wipe'");
    expect(settings).toContain("isArmed('wipe') ? 'Tap again to delete everything'");
  });
  it('About has the version on its own line, and each credit is an entry of its own: nine of them ran into one block of text', () => {
    expect(settings).toContain('<p class="note about-v">Cals and Reps ${esc(VERSION)}</p>');
    expect(settings).not.toContain('<p>Cals and Reps ${esc(VERSION)}</p>');
    const list = settings.match(/<dl class="credits">([\s\S]*?)<\/dl>/)?.[1] ?? '';
    expect(list.match(/<div><dt>[^<]+<\/dt><dd>/g)).toHaveLength(10);
    for (const x of ['USDA FoodData Central: SR Legacy and FNDDS 2021 to 2023, public domain', 'Indian Nutrient Databank by Vijayakumar, Dubasi, Awasthi and Jaacks', 'CC BY 4.0', 'with a few dishes corrected', 'Indian Food Composition Tables 2017 (ICMR-NIN)', 'ICMR-NIN Nutrient Requirements for Indians, 2020', 'Open Food Facts (Open Database Licence)', 'zxing-wasm', 'YouTube', 'Phosphor Icons', 'Red Hat']) expect(list).toContain(x);
    expect(list).not.toContain('Free Exercise DB'); // the photos are gone, the 3D man is the owner’s own
    expect(settings).not.toContain('<br>');
    expect(css).toMatch(/\.credits\{display:grid;gap:10px/);
    expect(css).toMatch(/\.credits dt\{[^}]*color:var\(--ink\)/);
  });
});
