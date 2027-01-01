import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { S, render, save, toast } from './app';
import { noteFault } from './crash';
import { isNative } from './native';
import { savedElsewhere, within, type Entry } from './state';
import { esc, uid } from './util';

// The photo of a meal the AI read, kept on this phone so that it can be looked at later. The food log holds only its name
// (`Entry.pic`, the same on every food of the meal). The photo itself is kept apart from the log, so nothing that
// goes wrong with one can touch what was eaten: on the website in a database of its own, in the Android app as files.
// Files, because Google's backup of an app stops for good at 25 MB, and only a folder can be left out of it
// (android/app/src/main/res/xml/backup.xml). They are in no backup file and in no account.

/** Small for the lists, large for looking at. */
export type Size = 's' | 'l';
type Sizes = Record<Size, string>;
/** A photo's name is made by uid(), so it says when the photo was taken. cleanEntry() lets no other name in from a backup or an account. */
const takenAt = (id: string) => parseInt(id.slice(0, 8), 36);

/** Where photos are kept. `at` gives an address for an `<img>`, or '' when the photo is not there. */
interface Shelf {
  put(id: string, p: Sizes): Promise<unknown>;
  at(id: string, size: Size): Promise<string>;
  ids(): Promise<string[]>;
  drop(ids: string[]): Promise<unknown>;
  clear(): Promise<unknown>;
}

// ---------- the website ----------
function open(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const q = indexedDB.open('cutto90-photos', 1);
    q.onupgradeneeded = () => q.result.createObjectStore('p');
    q.onsuccess = () => res(q.result);
    q.onerror = () => rej(q.error);
  });
}
async function on<T>(mode: IDBTransactionMode, run: (p: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const db = await open();
  try {
    return await new Promise((res, rej) => {
      const tx = db.transaction('p', mode),
        q = run(tx.objectStore('p'));
      tx.oncomplete = () => res(q?.result);
      tx.onerror = tx.onabort = () => rej(tx.error);
    });
  } finally {
    db.close();
  }
}
const web: Shelf = {
  put: (id, p) => on('readwrite', (o) => void o.put(p, id)),
  at: async (id, size) => ((await on('readonly', (o) => o.get(id))) as Sizes | undefined)?.[size] ?? '',
  ids: async () => ((await on('readonly', (o) => o.getAllKeys())) ?? []).map(String),
  drop: (ids) => on('readwrite', (o) => ids.forEach((id) => o.delete(id))),
  clear: () => on('readwrite', (o) => void o.clear()),
};

// ---------- the Android app ----------
const directory = Directory.Data,
  FOLDER = 'photos';
const file = (id: string, size: Size) => `${id}${size === 's' ? '-s' : ''}.jpg`;
let folder: Promise<string> | null = null;
/** What is in the folder, read once: an address can be given without asking the phone about each photo. */
let there: Promise<Set<string>> | null = null;
const listed = () =>
  (there ??= Filesystem.readdir({ path: FOLDER, directory }).then(
    (r) => new Set(r.files.map((f) => f.name)),
    () => new Set<string>(), // no photo was ever kept
  ));
const files: Shelf = {
  async put(id, p) {
    const names = await listed();
    for (const size of ['l', 's'] as const) {
      const name = file(id, size);
      await Filesystem.writeFile({ path: `${FOLDER}/${name}`, data: p[size].slice(p[size].indexOf(',') + 1), directory, recursive: true });
      names.add(name);
    }
  },
  async at(id, size) {
    if (!(await listed()).has(file(id, size))) return '';
    folder ??= Filesystem.getUri({ path: FOLDER, directory }).then((r) => r.uri.replace(/\/$/, '')); // Android ends a folder with a slash
    return Capacitor.convertFileSrc(`${await folder}/${file(id, size)}`);
  },
  ids: async () => [...new Set([...(await listed())].map((n) => n.replace(/(-s)?\.jpg$/, '')))],
  async drop(ids) {
    const names = await listed(),
      gone = ids.flatMap((id) => (['s', 'l'] as const).map((size) => file(id, size))).filter((name) => names.delete(name));
    // Both sizes at once, and a second try for one the phone would not delete. If that fails too it stays on the list, or
    // "Delete all photos" would find nothing to clear; the next start tries once more (tidyPhotos()).
    const away = (name: string) => Filesystem.deleteFile({ path: `${FOLDER}/${name}`, directory });
    await Promise.all(gone.map((name) => away(name).catch(() => away(name)).catch(() => names.add(name))));
  },
  async clear() {
    if (!(await listed()).size) return;
    await Filesystem.rmdir({ path: FOLDER, directory, recursive: true });
    there = null;
  },
};
const shelf = () => (isNative() ? files : web);

// ---------- keeping one ----------
/** The photo at both sizes. Drawn again on a canvas, it holds the picture and nothing else: no place, no time, no phone. */
async function sized(image: string): Promise<Sizes> {
  const img = new Image();
  img.src = image;
  await img.decode();
  const w = img.naturalWidth,
    h = img.naturalHeight;
  const draw = (scale: number) => {
    const k = Math.min(1, scale),
      c = document.createElement('canvas');
    c.width = Math.round(w * k);
    c.height = Math.round(h * k);
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.75);
  };
  // In a list it fills 48 px on a screen of three pixels to one, so its short side is 144. About 8 and 70 KB.
  return { s: draw(144 / Math.min(w, h)), l: draw(720 / Math.max(w, h)) };
}
/** The last room on the phone is for the food log: with less than this left no photo is kept. */
const LEAVE = 50e6;
class NoRoom extends Error {}
async function room() {
  const e = await navigator.storage?.estimate?.().catch(() => null);
  if (e?.quota && e.quota - (e.usage ?? 0) < LEAVE) throw new NoRoom();
}

/** The addresses of small photos already asked for; '' for one that is not on this phone. */
const small = new Map<string, string>();

/**
 * Keeps the photo of a meal that was just logged, as one photo for all of its foods. The meal is logged whatever becomes
 * of it: a photo that cannot be kept is taken out of the foods again, and the person is told.
 */
export function keepPhoto(image: string, es: readonly Entry[]) {
  const id = uid();
  for (const e of es) e.pic = id;
  small.set(id, image); // until the small one is there
  void (async () => {
    try {
      const p = await sized(image);
      await room();
      await within(Promise.resolve(shelf().put(id, p)), 15_000);
      small.set(id, await shelf().at(id, 's'));
      place();
    } catch (e) {
      if (!(e instanceof NoRoom)) noteFault('photo', e);
      small.set(id, '');
      forget(id);
      save();
      render();
      toast('Couldn’t keep the photo. Your phone may be full.');
    }
  })();
}
/** Every food that can have a photo: those of the log, and those of the favourites. */
const everyFood = (): { pic?: string }[] => [...Object.values(S.days).flatMap((d) => d.e), ...(S.favs ?? []).flatMap((f) => f.es)];
function forget(id: string) {
  for (const e of everyFood()) if (e.pic === id) delete e.pic;
}

// ---------- letting go ----------
const drop = (ids: string[]) => {
  ids.forEach((id) => small.set(id, ''));
  return within(Promise.resolve(shelf().drop(ids)), 15_000).catch(() => {}); // the next start tries again
};
/** Deletes every photo there is. The foods stay. */
export function deletePhotos() {
  for (const e of everyFood()) delete e.pic;
  void clearPhotos().catch(() => {});
}
/** Deletes one photo wherever it stands. The foods stay. */
export function deletePhoto(id: string) {
  forget(id);
  void drop([id]);
}
/** A food with a photo was deleted. The photo goes once Undo is over, unless a food has it again or still. */
export function letGo(id: string) {
  setTimeout(() => {
    if (!everyFood().some((e) => e.pic === id)) void drop([id]);
  }, 30_000);
}
/** Where Android's camera puts the picture it was opened for, at full size, and how Capacitor names it (createImageFile() in its BridgeWebChromeClient). */
const SHOTS = { path: 'Pictures', directory: Directory.External },
  SHOT = /^JPEG_.*\.jpg$/;
/**
 * The camera's own pictures are let go as soon as the app has read one: several MB each, and they stayed for ever, also after
 * "Delete all my data" (audit, 31 December 2026). `until`: one taken after that moment may still be on its way to the app.
 */
export async function dropShots(until = Infinity): Promise<void> {
  if (!isNative()) return;
  try {
    const { files } = await Filesystem.readdir(SHOTS);
    await Promise.all(files.filter((f) => SHOT.test(f.name) && !(f.mtime > until)).map((f) => Filesystem.deleteFile({ ...SHOTS, path: `${SHOTS.path}/${f.name}` }).catch(() => {})));
  } catch {
    /* no picture was ever taken, or the next start tries again */
  }
}
/** Reads a picture, and lets go of the file the camera made of it, also where it cannot be read. */
export async function readShot<T>(read: () => Promise<T>): Promise<T> {
  const at = Date.now();
  try {
    return await read();
  } finally {
    void dropShots(at);
  }
}
/** At the start: photos of meals that are gone. Never one of the last ten minutes, which another window may be logging. */
export async function tidyPhotos() {
  await dropShots(); // the app was closed behind the camera, or before it had read the picture
  try {
    const ids = await shelf().ids();
    if (!ids.length || waiting() || (await savedElsewhere())) return;
    const used = new Set(everyFood().map((e) => e.pic)),
      old = ids.filter((id) => !used.has(id) && !(Math.abs(Date.now() - takenAt(id)) < 600_000));
    if (old.length) await drop(old);
  } catch {
    /* another time */
  }
}
/** Until when photos stay that no meal on this phone names: their person has signed out, and signing in brings the meals back. */
const WAIT = 'cutto90.photoswait';
const waiting = () => {
  try {
    return Date.now() < +(localStorage.getItem(WAIT) ?? 0);
  } catch {
    return false;
  }
};
/** Signing out: the photos are in no account, so they wait for 30 days. Nothing in the app shows them meanwhile. */
export function keepPhotos() {
  small.clear();
  try {
    localStorage.setItem(WAIT, String(Date.now() + 30 * 86_400_000));
  } catch {
    /* then the next start takes them away */
  }
}
export async function clearPhotos() {
  small.clear();
  try {
    localStorage.removeItem(WAIT);
  } catch {
    /* nothing waits */
  }
  await within(Promise.resolve(shelf().clear()), 15_000);
}
/** Forgets what is known about the photos on the phone, as after closing the app (for tests). */
export function forgetPhotos() {
  small.clear();
  there = folder = null;
}

// ---------- showing them ----------
export const photoAt = (id: string, size: Size) => shelf().at(id, size).catch(() => '');
export const photoOf = (es: readonly { pic?: string }[]) => es.find((e) => e.pic)?.pic;
export const anyPhoto = () => everyFood().some((e) => e.pic);
/** The small photo as far as it is known now: undefined while the phone is still being asked. */
export const smallPhoto = (id: string) => small.get(id);

const wanted = new Set<string>();
/** Looks up the small photos that were drawn without one, in one go, and puts them in their places. */
function ask(id: string) {
  if (!wanted.size) void Promise.resolve().then(fill);
  wanted.add(id);
}
async function fill() {
  const ids = [...wanted];
  wanted.clear();
  await Promise.all(ids.map(async (id) => small.set(id, await photoAt(id, 's'))));
  place();
}
/** Puts the small photos that are known by now into the page as it stands. */
function place() {
  for (const img of document.querySelectorAll<HTMLImageElement>('img[data-pic]')) {
    const src = small.get(img.dataset.pic!);
    if (src && img.getAttribute('src') !== src) img.src = src;
    else if (src === '' && img.dataset.else != null) {
      // The same on a tile or on the thali, where the photo is no button.
      const { else: other } = img.dataset;
      if (!other) img.remove();
      else {
        delete img.dataset.pic;
        img.classList.remove('own');
        img.src = other;
      }
    } else if (src === '') {
      // Taken on another phone, or gone: the app's picture of such a food takes its place, if there is one.
      const btn = img.closest('.mpic'),
        other = instead.get(img.dataset.pic!);
      if (btn && other) btn.outerHTML = other;
      else btn?.remove();
    }
  }
}
/** What stands in the place of a photo that turns out not to be on this phone. */
const instead = new Map<string, string>();
/** The button with the small photo of a line of a meal, or '' when it has none on this phone. `other`: what to show when the photo is not found. */
export function photoBtn(es: readonly { id?: string; pic?: string }[], name: string, k = es[0].id ?? '', other = ''): string {
  const id = photoOf(es),
    src = id && small.get(id);
  if (!id || src === '') return '';
  if (!src) {
    if (other) instead.set(id, other);
    ask(id);
  }
  return `<button class="mpic" data-act="photo" data-k="${esc(k)}"><img${src ? ` src="${esc(src)}"` : ''} data-pic="${id}" alt="" decoding="async"><span class="sr">Photo of ${esc(name)}</span></button>`;
}
/** The small photo by itself, where it opens nothing: on a tile and on the thali. `other`: the address of the app's picture for when it is not on this phone. */
export function photoImg(es: readonly { pic?: string }[], cls: string, other = ''): string {
  const id = photoOf(es),
    src = id && small.get(id);
  if (!id || src === '') return '';
  if (!src) ask(id);
  return `<img class="${cls} own"${src ? ` src="${esc(src)}"` : ''} data-pic="${id}" data-else="${esc(other)}" alt="" decoding="async" draggable="false">`;
}
