import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AiItem } from '../src/ai';
import { NKEYS } from '../src/nutrients';
import { cleanEntry, defaultState, type Entry } from '../src/state';
import { standIn } from './page';

// The photo of a meal the AI read (the owner, 25 December 2026: "the food gets logged, but there is no image that is being
// shown. If I want to see later what exactly have I tracked"). It is kept apart from the food log, so nothing that
// goes wrong with a photo can touch what was eaten.
const phone = vi.hoisted(() => ({ native: false, files: new Map<string, string>(), full: false, made: new Map<string, number>(), /** how many times the large size will not be deleted */ stuck: 0 }));
vi.mock('@capacitor/core', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  Capacitor: { isNativePlatform: () => phone.native, getPlatform: () => (phone.native ? 'android' : 'web'), isPluginAvailable: () => true, convertFileSrc: (u: string) => u.replace('file://', 'https://localhost/_capacitor_file_') },
  registerPlugin: () => ({ update: async () => {} }),
}));
vi.mock('@capacitor/filesystem', () => ({
  Directory: { Cache: 'CACHE', Data: 'DATA', External: 'EXTERNAL' },
  Encoding: { UTF8: 'utf8' },
  Filesystem: {
    writeFile: async (o: { path: string; data: string; directory: string }) => {
      if (phone.full) throw new Error('ENOSPC');
      phone.files.set(`${o.directory}/${o.path}`, o.data);
      return { uri: '' };
    },
    getUri: async (o: { path: string }) => ({ uri: `file:///data/files/${o.path}/` }),
    readdir: async (o: { path: string; directory: string }) => {
      const at = `${o.directory}/${o.path ? `${o.path}/` : ''}`,
        names = [...phone.files.keys()].filter((k) => k.startsWith(at)).map((k) => k.slice(at.length));
      if (!names.length && o.path) throw new Error('Directory does not exist');
      return { files: names.map((name) => ({ name, type: 'file', mtime: phone.made.get(`${at}${name}`) })) };
    },
    deleteFile: async (o: { path: string; directory: string }) => {
      if (phone.stuck && !/-s\.jpg$/.test(o.path) && phone.stuck--) throw new Error('EBUSY');
      if (!phone.files.delete(`${o.directory}/${o.path}`)) throw new Error('File does not exist');
    },
    rmdir: async (o: { path: string; directory: string }) => void [...phone.files.keys()].filter((k) => k.startsWith(`${o.directory}/${o.path}/`)).forEach((k) => phone.files.delete(k)),
  },
}));

const page = standIn();
const app = await import('../src/app');
const photos = await import('../src/photos');
const { copyEntries, removeEntry } = await import('../src/logic');
const { againFrom, copyMeal, draftOf } = await import('../src/entryedit');
const { clearPhone } = await import('../src/clear');
const ai = await import('../src/ai');
const view = await import('../src/views/ai');
const { mealRow } = await import('../src/views/today');
const { mealRows } = await import('../src/views/foodlog');
await import('../src/views/mealphoto');

const T = '2026-12-25',
  AT = new Date(2026, 11, 25, 13).getTime(),
  SHOT = 'data:image/jpeg;base64,BIGPHOTO';
const food = (id: string, o: Partial<Entry> = {}): Entry => ({ id, slot: 'l', name: 'Rajma', fid: null, g: 200, v: NKEYS.map((k) => (k === 'kcal' ? 300 : 5)), t: AT, ...o });
const settle = async () => {
  for (let i = 0; i < 30; i++) await new Promise((r) => setImmediate(r));
};
const press = (a: string, k = '') => app.ACT[a](k, { closest: () => null } as unknown as HTMLElement, {} as Event);
const day = () => app.S.days[T]?.e ?? [];
const put = (...es: Entry[]) => void (app.S.days[T] = { e: es });
/** Logs a food with a photo, and waits until the photo is on the phone. */
async function kept(...es: Entry[]) {
  put(...es);
  photos.keepPhoto(SHOT, es);
  await settle();
  return es[0].pic!;
}
const words = (html: string) => html.replace(/<svg.*?<\/svg>/gs, '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim(); // prettier-ignore

beforeEach(() => {
  vi.useFakeTimers({ now: AT, toFake: ['Date'] });
  Object.assign(phone, { native: false, full: false, stuck: 0 });
  phone.files.clear();
  globalThis.indexedDB = new IDBFactory();
  // A photo is drawn on a canvas at two sizes: here each says how large it was asked for.
  vi.stubGlobal('Image', class { src = ''; naturalWidth = 1024; naturalHeight = 768; decode = async () => {}; }); // prettier-ignore
  const make = page.doc.createElement;
  page.doc.createElement = (() => {
    const c = { ...(make as () => object)(), width: 0, height: 0, toDataURL: () => `data:image/jpeg;base64,W${c.width}` };
    return c;
  }) as never;
  photos.forgetPhotos();
  app.setState({ ...defaultState(), profile: { sex: 'm', age: 30, heightCm: 178, startKg: 82, goalKg: 75, activity: 1.55, pace: 0.5, diet: 'veg' } });
  app.closeSheet();
  return () => (page.doc.createElement = make);
});
afterEach(() => vi.useRealTimers());

describe.each([
  ['on the website', false],
  ['in the Android app', true],
])('a photo %s', (_, native) => {
  beforeEach(() => void (phone.native = native));

  it('is kept small and large, and is there after the app was closed', async () => {
    const id = await kept(food('a'));
    photos.forgetPhotos(); // as after a start
    expect(await photos.photoAt(id, 's')).toMatch(native ? /_capacitor_file_\/data\/files\/photos\/\w+-s\.jpg$/ : /^data:image\/jpeg;base64,W192$/);
    expect(await photos.photoAt(id, 'l')).toMatch(native ? /photos\/\w+\.jpg$/ : /W720$/);
    if (native) expect([...phone.files.values()].sort()).toEqual(['W192', 'W720']);
  });
  it('goes a little after its meal is deleted, so that Undo still finds it', async () => {
    vi.useRealTimers();
    vi.useFakeTimers({ now: AT, toFake: ['Date', 'setTimeout'] });
    const e = food('a');
    put(e);
    photos.keepPhoto(SHOT, [e]);
    await settle();
    removeEntry('a');
    await vi.advanceTimersByTimeAsync(5000);
    expect(await photos.photoAt(e.pic!, 's')).not.toBe('');
    await vi.advanceTimersByTimeAsync(60_000);
    expect(await photos.photoAt(e.pic!, 's')).toBe('');
  });
  it('stays while another meal has it, and while the meal came back', async () => {
    vi.useRealTimers();
    vi.useFakeTimers({ now: AT, toFake: ['Date', 'setTimeout'] });
    const e = food('a');
    put(e, food('b'));
    photos.keepPhoto(SHOT, [e]);
    await settle();
    day()[1].pic = e.pic;
    removeEntry('a');
    await vi.advanceTimersByTimeAsync(60_000);
    expect(await photos.photoAt(e.pic!, 's')).not.toBe('');
  });
  it('of a meal that is gone is cleared out at the next start, never one just taken', async () => {
    const old = await kept(food('a'));
    vi.setSystemTime(AT + 3600_000);
    const now = await kept(food('b'));
    put(); // both meals went, one of them a moment ago in another window
    await photos.tidyPhotos();
    photos.forgetPhotos();
    expect([await photos.photoAt(old, 's'), !!(await photos.photoAt(now, 's'))]).toEqual(['', true]);
  });
  it('goes with "Delete all my data"', async () => {
    const id = await kept(food('a'));
    await clearPhone();
    photos.forgetPhotos();
    expect([await photos.photoAt(id, 's'), await photos.photoAt(id, 'l'), [...phone.files.keys()]]).toEqual(['', '', []]);
  });
});

describe('a phone that cannot keep the photo', () => {
  const was = navigator;
  const noRoom = () => vi.stubGlobal('navigator', { ...was, storage: { estimate: async () => ({ quota: 1e9, usage: 0.99e9 }) } });
  it.each([
    ['has no room for it', () => void (phone.native = phone.full = true)],
    ['is nearly full, and the food log needs the rest', noRoom],
    ['has a database that will not open', () => void (globalThis.indexedDB = { open: () => { throw new Error('no'); } } as never)], // prettier-ignore
  ])('%s: the meal stays logged, without a photo, and says so', async (_why, broken) => {
    broken();
    const e = food('a');
    put(e);
    photos.keepPhoto(SHOT, [e]);
    expect(e.pic).toBeTruthy();
    await settle();
    expect(day()).toEqual([food('a')]);
    expect(words(page.message())).toContain('Couldn’t keep the photo');
    vi.stubGlobal('navigator', was);
  });
});

// On 27 December 2026 the check on Android 15 found the large size of a photo still there after "Delete photo".
describe('a phone that will not delete a file', () => {
  beforeEach(() => void (phone.native = true));
  const left = () => [...phone.files.keys()].filter((k) => k.includes('photos/')).length;
  it('is asked a second time', async () => {
    const id = await kept(food('a'));
    phone.stuck = 1;
    photos.deletePhoto(id);
    await settle();
    expect(left()).toBe(0);
  });
  it('has it cleared with "Delete all photos", and at the next start', async () => {
    for (const later of [() => photos.clearPhotos(), () => (photos.forgetPhotos(), vi.setSystemTime(AT + 900_000), photos.tidyPhotos())]) {
      phone.files.clear();
      photos.forgetPhotos();
      const id = await kept(food('a'));
      phone.stuck = 2;
      photos.deletePhoto(id);
      await settle();
      expect(left()).toBe(1);
      expect(day()[0].pic).toBeUndefined();
      await later();
      await settle();
      expect(left()).toBe(0);
    }
  });
});

describe('"Keep meal photos" in Settings', () => {
  it('is on until it is switched off, and then no photo is kept while the meal is logged as before', async () => {
    const { settingsAll } = await import('../src/views/settings');
    const log = () => {
      view.showReview([ai.aiRow({ name: 'Rajma', search: 'rajma', portion: '1 bowl', grams: 200, kcal: 300, protein: 10, carbs: 40, fat: 8, from: 'estimate', packaged: false, confidence: 'high' } as AiItem, [])], { slot: 'l', date: T, image: SHOT, title: '' });
      press('aisave');
      return day().at(-1)!;
    };
    expect(log().pic).toBeTruthy();
    expect(settingsAll()).toMatch(/data-act="phototoggle"[^>]*aria-pressed="true"/);
    press('phototoggle');
    expect(settingsAll()).toMatch(/data-act="phototoggle"[^>]*aria-pressed="false"/);
    expect([day().length, log().pic, day().length]).toEqual([1, undefined, 2]);
    press('photosdel'); // two taps
    expect(day()[0].pic).toBeTruthy();
    vi.spyOn(performance, 'now').mockReturnValue(performance.now() + 1000);
    press('photosdel');
    vi.mocked(performance.now).mockRestore();
    expect(day().map((e) => e.pic)).toEqual([undefined, undefined]);
    press('phototoggle');
    expect(app.S.prefs.photos).toBeUndefined();
  });
});

describe('a favourite with a photo', () => {
  it('keeps it when the meal is deleted, and lets it go when it is taken out itself', async () => {
    const { removeFav, toggleFav } = await import('../src/favs');
    vi.useRealTimers();
    vi.useFakeTimers({ now: AT, toFake: ['Date', 'setTimeout'] });
    const e = food('a');
    put(e);
    photos.keepPhoto(SHOT, [e]);
    await settle();
    toggleFav([e], 'Rajma');
    removeEntry('a');
    await vi.advanceTimersByTimeAsync(60_000);
    vi.setSystemTime(AT + 2 * 864e5);
    await photos.tidyPhotos();
    expect(await photos.photoAt(e.pic!, 's')).not.toBe('');
    removeFav(app.S.favs![0].id);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(await photos.photoAt(e.pic!, 's')).toBe('');
  });
});

describe('logging with a photo', () => {
  const item = (name: string, kcal: number): AiItem => ({ name, search: name, portion: '1 bowl', grams: 200, kcal, protein: 10, carbs: 40, fat: 8, from: 'estimate', packaged: false, confidence: 'high' }) as AiItem;
  it('gives every food of the meal the same photo, and a described meal none', () => {
    const rows = () => [item('Rajma', 300), item('Rice', 250)].map((i) => ai.aiRow(i, []));
    view.showReview(rows(), { slot: 'l', date: T, image: SHOT, title: 'Rajma chawal' });
    press('aisave');
    expect(new Set(day().map((e) => e.pic)).size).toBe(1);
    expect(day()[0].pic).toMatch(/^[a-z0-9]{9,20}$/);
    put();
    view.showReview(rows(), { slot: 'l', date: T });
    press('aisave');
    expect(day().map((e) => e.pic)).toEqual([undefined, undefined]);
  });
  it('goes along when the meal is copied or logged again', async () => {
    const id = await kept(food('a'));
    copyEntries(T, '2026-12-24');
    copyMeal({ date: T, slot: 'l' }, { date: '2026-12-23', slot: 'd' }, T);
    againFrom(draftOf(T, day()[0]), '2026-12-22');
    expect(['2026-12-24', '2026-12-23', '2026-12-22'].map((d) => app.S.days[d].e[0].pic)).toEqual([id, id, id]);
  });
});

describe('what a save may say about a photo', () => {
  it('is only a name that this app gives, so a backup can never lead to another file', () => {
    const pic = (x: unknown) => cleanEntry({ ...food('a'), pic: x }, T)!.pic;
    expect(pic('mjl2k3f8abcde')).toBe('mjl2k3f8abcde');
    for (const bad of ['../../x', 'a/b', '', 7, null, {}, 'a'.repeat(40), '"><img src=x>']) expect(pic(bad)).toBeUndefined();
  });
});

describe('on screen', () => {
  it('stands before the meal on Today and in the food log, once for a meal of several foods', async () => {
    const dish = { id: 'd1', n: 'Rajma chawal' };
    await kept(food('a', { dish }), food('b', { name: 'Rice', dish }));
    if (!mealRow(T, 'l').includes('mfoods')) press('mealopen', 'l');
    for (const html of [mealRow(T, 'l'), mealRows(day())]) {
      expect(html.match(/data-act="photo"/g)).toHaveLength(1);
      expect(html).toMatch(/<img src="data:image\/jpeg;base64,W192"[^>]* alt=""/);
      expect(words(html)).toContain('Photo of Rajma chawal');
    }
  });
  it('leaves no gap once it is known that the photo is not on this phone', async () => {
    put(food('a', { name: 'Aunty’s special', pic: 'mjl2k3f8abcde' }));
    expect(mealRows(day())).toContain('data-pic="mjl2k3f8abcde"');
    await settle();
    expect(mealRows(day())).not.toContain('mpic');
  });
  it('shows the app’s picture of such a food in its place, if there is one', async () => {
    put(food('a', { pic: 'mjl2k3f8abcdf' }));
    expect(mealRows(day())).toContain('<button class="mpic" data-act="photo"');
    await settle();
    expect(mealRows(day())).toMatch(/<span class="mpic ofrow" aria-hidden="true"><img src="[^"]*rajma-curry/);
  });
  it('opens large with what the meal gave, and goes back to where it was opened', async () => {
    await kept(food('a'));
    press('foodlog');
    press('photo', 'a');
    await settle();
    expect(words(page.html())).toMatch(/^Rajma Lunch, today at 1:00 pm.*300 kcal.*Edit food Delete photo$/);
    expect(page.html()).toMatch(/<img[^>]*alt="Photo of Rajma"/);
    app.closeSheet(); // the X, the background, Escape and the phone's back button all do this
    expect(app.sheet).toBe('foodlog');
    app.closeSheet();
    expect(app.sheet).toBe(null);
    press('photo', 'a');
    app.closeSheet();
    expect(app.sheet).toBe(null);
  });
  it('is deleted by itself after two taps, everywhere it stands, and the food stays', async () => {
    const id = await kept(food('a'));
    copyEntries(T, '2026-12-24');
    press('photo', 'a');
    press('photodel');
    expect(day()[0].pic).toBe(id);
    await new Promise((r) => setTimeout(r, app.ARM_MIN_MS + 30));
    press('photodel');
    await settle();
    expect([day()[0].pic, app.S.days['2026-12-24'].e[0].pic, day()[0].name]).toEqual([undefined, undefined, 'Rajma']);
    expect(await photos.photoAt(id, 'l')).toBe('');
  });
});

describe('what the person is told', () => {
  const policy = readFileSync('docs/PRIVACY.md', 'utf8');
  it('in the privacy policy: kept on this phone only, and how it goes', () => {
    for (const x of ['small copy of that photo with the meal, only on this device', 'not where or when it was taken', 'not part of a backup you save', 'Delete a photo by itself, or with its meal']) expect(policy).toContain(x);
    expect(policy).not.toContain('is not saved by the app');
  });
});

// The audit of 31 December 2026: the camera writes each picture at full size into a folder of the app, and nothing ever took one
// away, not "Delete all my data" either. A few of them also ended Google's backup of the app.
describe('the camera’s own pictures, on Android', () => {
  const shot = (name: string, at = AT) => (phone.files.set(`EXTERNAL/Pictures/${name}`, 'x'), phone.made.set(`EXTERNAL/Pictures/${name}`, at));
  const left = () => [...phone.files.keys()].filter((k) => k.startsWith('EXTERNAL/')).map((k) => k.slice(18));
  beforeEach(() => void ((phone.native = true), phone.made.clear()));
  it('go once the app has read them, and one taken meanwhile stays', async () => {
    shot('JPEG_20261225_130000_1.jpg', AT - 1000);
    shot('JPEG_20261225_130100_2.jpg', AT + 5000);
    shot('somebody-elses.png', AT - 1000);
    await photos.dropShots(AT);
    expect(left()).toEqual(['JPEG_20261225_130100_2.jpg', 'somebody-elses.png']);
  });
  it('go at the next start where the app was closed before, and with "Delete all my data" and signing out', async () => {
    shot('JPEG_a.jpg');
    await photos.tidyPhotos();
    expect(left()).toEqual([]);
    for (const signingOut of [false, true]) {
      shot('JPEG_b.jpg');
      await clearPhone(signingOut);
      expect(left()).toEqual([]);
    }
  });
  it('are let go by both boxes of the AI sheet, read or not', () => {
    const code = readFileSync('src/views/ai.ts', 'utf8');
    for (const read of ['photoToDataUrl(file)', 'labelToDataUrl(file)']) expect(code).toContain(`await readShot(() => ${read})`);
  });
  it('are no fault where there are none, or on the website', async () => {
    await expect(photos.dropShots()).resolves.toBeUndefined();
    phone.native = false;
    await expect(photos.dropShots()).resolves.toBeUndefined();
  });
});

// Google's backup of an app stops for good once the app has more than 25 MB, and says nothing. A few months of photos are
// more than that, so they stand in a folder of their own that the backup leaves out.
describe('the phone’s own backup', () => {
  const xml = (f: string) => readFileSync(`android/app/src/main/${f}`, 'utf8');
  it('leaves the photos out, and nothing else', () => {
    expect(xml('AndroidManifest.xml')).toMatch(/android:fullBackupContent="@xml\/backup_old"[\s\S]*android:dataExtractionRules="@xml\/backup"|android:dataExtractionRules="@xml\/backup"[\s\S]*android:fullBackupContent="@xml\/backup_old"/);
    for (const f of ['res/xml/backup.xml', 'res/xml/backup_old.xml']) {
      const rules = xml(f).replace(/<!--[\s\S]*?-->/g, '');
      expect(rules.match(/<(include|exclude)[^>]*>/g), f).toEqual(['<exclude domain="file" path="photos/" />', '<exclude domain="external" path="Pictures/" />']);
    }
  });
});
