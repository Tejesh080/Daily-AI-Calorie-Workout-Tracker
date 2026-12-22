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
    for (const s of ['Your own targets', 'Type your own numbers, for example from your dietitian.', 'Calories (kcal)', 'Using your own targets.', 'Meals and training', 'Export food log', 'A file for Excel or Google Sheets.', 'Strong, Hevy or MyFitnessPal exports.', 'General fitness information. Not medical advice or a medical device.', 'Plain Indian foods: Indian Food Composition Tables 2017'])
      expect(settings, s).toContain(s);
    for (const s of ['Custom daily targets', 'Override the calculated', 'Energy (kcal)', 'using your custom', 'Using your custom', 'Plan and training', 'Food log as a spreadsheet', 'Vibration feedback', 'stored on this device', 'never sent to a server', 'Paneer:', 'Sex (for', 'What do you eat', 'Importing the same file twice'])
      expect(settings, s).not.toContain(s);
  });
  it('says the data stays on this phone, and keeps the privacy line on the website', () => {
    expect(settings).toContain('Your log, weight and workouts stay on this phone.');
    expect(settings).toContain('The website counts anonymous page views, nothing from your log.');
  });
  it('welcome is shorter and keeps the safety note', () => {
    // For everyone, not only lifters: the app has plans for walking, home and the gym.
    expect(settings).toContain('Log what you eat, walk or train at home or in the gym, and watch your weight trend.');
    expect(settings).not.toContain('4-day strength programme');
    expect(settings).not.toContain('Eat well, train well');
    expect(settings).not.toContain('Free, private and offline.');
    expect(settings).toContain('Show meal plan on Today');
    expect(settings).toContain('Log, swap or ignore each meal. You can turn this off later.');
    expect(settings).not.toContain('tick off');
    expect(settings).toContain('Your data stays on this phone. General fitness guidance, not medical advice. If you are pregnant, have a medical condition or have had an eating disorder, talk to your doctor first.');
    expect(settings).toContain('Enter a goal weight to see your daily targets');
    expect(settings).not.toContain('Fill in your goal');
  });
});

describe('Reminders text', () => {
  async function card() {
    vi.stubGlobal('document', { addEventListener: () => {} });
    try {
      return (await import('../src/views/remind')).remindCard();
    } finally {
      vi.unstubAllGlobals();
    }
  }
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
  it('drops the paragraph that repeats the ticks, and shortens the rest', () => {
    const pro = read('src/views/pro.ts');
    expect(pro).not.toContain('the way you\'d tell a friend');
    expect(pro).toContain('You check every item before it is saved');
    // No price, "coming soon" or billing line before Play Billing exists: the sheet is for testers until then.
    expect(pro).not.toContain('Coming soon');
    expect(pro).not.toContain('Billed through Google Play');
    expect(pro).toContain('Being tested now. Everything else in the app is free.');
    expect(pro).not.toContain('Every item shown for you to edit');
  });
});

describe('welcome and the privacy pages', () => {
  it('says why sex is asked at welcome, and only there', () => {
    // settings.ts needs a page to load, so this reads its source like the tests above.
    expect(settings).toContain("${why ? '<small class=\"note\" style=\"display:block;margin-top:4px\">Sets your calorie target</small>' : ''}");
    expect(settings).toContain('${sexSeg(true)}${bodyFields({}, \'Current weight\')}');
    expect(settings).toContain('return sexSeg() + bodyFields(p, ');
  });
  it('names the export button as it reads in the app', () => {
    for (const f of ['docs/PRIVACY.md', 'public/privacy.html', 'docs/RELEASE_CHECKLIST.md']) {
      expect(read(f), f).toContain('Settings, Export food log');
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
    const card = remindCard();
    expect(card).toContain('class="switch srow"');
    expect(card).toContain('data-k="weigh"');
    const view = settings.slice(settings.indexOf('function vSettings'), settings.indexOf("view('settings'"));
    expect(view).not.toContain('class="switch"');
    expect(view.match(/switchRow\(/g)?.length).toBe(3);
    expect(css).toMatch(/\.srow\{[^}]*min-height:56px/);
  });
  it('titles every card inside the card, and Delete all my data keeps its two taps', () => {
    expect(settings).toContain('<div class="card"><h2>Your data</h2>');
    expect(settings).not.toContain('class="sec"');
    expect(settings).toContain("arm('wipe'");
    expect(settings).toContain("isArmed('wipe') ? 'Tap again to delete everything'");
  });
  it('About credits are note-sized with the version on its own line', () => {
    expect(settings).toContain('<p class="note about-v">Cals and Reps ${esc(VERSION)}</p>');
    expect(settings).not.toContain('<p>Cals and Reps ${esc(VERSION)}</p>');
    expect(settings).toContain('<div class="note about">');
  });
});
