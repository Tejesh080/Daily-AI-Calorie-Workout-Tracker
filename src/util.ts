export const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T | null;

const ENT: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
/** Text of the AI or the server with the marks of printed text: ’ and “ ” for the keyboard's. */
export const printed = (s: string) => s.replace(/([\p{L}\d])'(?=\p{L}|\s|$)/gu, '$1’').replace(/"([^"]*)"/g, '“$1”');
export const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ENT[c]);

export const pad = (n: number) => String(n).padStart(2, '0');
export const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseDate = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};
export const addDays = (s: string, n: number) => {
  const d = parseDate(s);
  d.setDate(d.getDate() + n);
  return iso(d);
};
export const today = () => iso(new Date());
/** Monday = 0 */
export const dowOf = (s: string) => (parseDate(s).getDay() + 6) % 7;
export const daysBetween = (a: string, b: string) => Math.round((parseDate(b).getTime() - parseDate(a).getTime()) / 864e5);

export const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const DAYN = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const nice = (s: string, year = false) => {
  const d = parseDate(s);
  return `${d.getDate()}\u00a0${MON[d.getMonth()]}${year ? ' ' + d.getFullYear() : ''}`;
};

/** A day that may lie far back: "3 Jan", and "3 Jan 2026" where the next 3 January could be meant without its year. */
export const niceBack = (d: string, t = today()) => nice(d, d.slice(0, 4) !== t.slice(0, 4) && daysBetween(d, t) > 183);

/** "Today", "Yesterday", "Tomorrow", or the day and date ("Tue 24 Nov"), with the year once it is not this year. */
export function dayLabel(d: string, t = today()): string {
  if (d === t) return 'Today';
  if (d === addDays(t, -1)) return 'Yesterday';
  if (d === addDays(t, 1)) return 'Tomorrow';
  return `${DAYS[dowOf(d)]} ${nice(d, d.slice(0, 4) !== t.slice(0, 4))}`;
}
/** A day inside a sentence: "today", "yesterday", "tomorrow" or "Tue 24 Nov". */
export const dayWord = (d: string, t = today()) => dayLabel(d, t).replace(/^(To|Yester)day$|^Tomorrow$/, (x) => x.toLowerCase());
/** The same after what happened then: "today", "yesterday" or "on Tue 24 Nov". */
export const onDay = (d: string, t = today()) => dayWord(d, t).replace(/^(?!today|yesterday|tomorrow)/, 'on ');
/** A 24-hour "HH:MM" as "9:49 am". Empty for anything else. */
export function timeLabel(hhmm: string): string {
  const m = /^(\d{1,2}):(\d{2})/.exec(hhmm);
  if (!m) return '';
  const h = +m[1];
  return `${h % 12 || 12}:${m[2]} ${h < 12 ? 'am' : 'pm'}`;
}
/** The clock time of a timestamp, as "2:07 pm". */
export const clock12 = (t: number) => {
  const d = new Date(t);
  return timeLabel(`${pad(d.getHours())}:${pad(d.getMinutes())}`);
};

export const LOCALE = 'en-IN';
export const fmt = (n: number) => Math.round(n).toLocaleString(LOCALE);
/**
 * A portion's name, whole. The food database kept 40 letters of each, so a long one ends in the middle of a note or a word:
 * "1 leg (Sum of drumstick+thigh+back meat", "1 can drained solids, bone and skin remo". What is left hanging is taken off.
 */
export function portionName(label: string) {
  if (label.length !== 40 && !/[(,]/.test(label)) return label;
  let s = label.replace(/\s*\([^()]*$/, ''); // a note that never ends
  if (s === label && label.length === 40 && !label.endsWith(')')) {
    // Back to the last comma or bracket, else by one word. One cut between two words has every word whole.
    const at = Math.max(label.lastIndexOf(')') + 1, label.lastIndexOf(','));
    if (label.includes(')') || !label.endsWith(' ')) s = at > 0 ? label.slice(0, at) : label.replace(/\s+\S*$/, '').replace(/(\s+(of|with|to|or|and|in|for|from))+$/, '');
  }
  return s.replace(/\(\s+/g, '(').replace(/\s+\)/g, ')').replace(/[\s,]+$/, '') || label;
}

/** A camera, wherever a photo can be taken or chosen. */
export const camSvg = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3l2-2.5h6L17 8h3v11H4Z"/><circle cx="12" cy="13" r="3.5"/></svg>';
/** Joins each number to its unit ("220 g", "1 L", "3 min"), so that a line never ends between the two. */
export const withUnits = (s: string) => s.replace(/(\d) (g|kg|mg|ml|L|kcal|min|s)(?![\w-])/g, '$1\u00a0$2');
/** An amount of food: "1,250 g", and "2.5 g" for a small one. */
/** "145 calories", "1 calorie". */
export const calories = (n: number, gap = ' ') => `${fmt(n)}${gap}calorie${Math.round(n) === 1 ? '' : 's'}`;
export const grams = (g: number) => `${(g < 100 ? Math.round(g * 10) / 10 : Math.round(g)).toLocaleString(LOCALE)} g`;

/** Whether an object has this key itself: "constructor" is a name somebody can type. Object.hasOwn came with Chrome 93. */
export const hasKey = (o: object, k: string): boolean => Object.prototype.hasOwnProperty.call(o, k);

export const sum = <T>(a: readonly T[], f: (x: T) => number) => a.reduce((s, x) => s + f(x), 0);
export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
/** A deep copy of saved data (plain values, lists and objects). structuredClone came to phone browsers only in 2022. */
export const copyOf = <T>(x: T): T => (typeof structuredClone === 'function' ? structuredClone(x) : JSON.parse(JSON.stringify(x)));
/** Where an email address may go to the next line when it is too long for one: after a dot or the @. */
export const breaks = (escaped: string) => escaped.replace(/[.@]/g, '$&<wbr>');
export const mail = (s: string) => breaks(esc(s));
/**
 * A signal that ends a request after `ms`, so a stalled connection says something. AbortSignal.timeout came with Chrome
 * 103: in an older phone browser the call itself failed, nothing was sent, and that read as "You're offline".
 */
export function timeLimit(ms: number): AbortSignal {
  if (typeof AbortSignal.timeout === 'function') return AbortSignal.timeout(ms);
  const c = new AbortController();
  setTimeout(() => c.abort(), ms);
  return c.signal;
}
/**
 * A text without half characters and zero bytes. An emoji is two characters to a computer: a name cut between them shows
 * an empty box, and the account's database refuses it together with everything sent beside it.
 */
export const whole = (s: string) => s.replace(/[\ud800-\udfff]/gu, '').split('\0').join('');
/** The first `n` characters of a text, without half an emoji at the end. */
export const cut = (s: string, n: number) => whole(s.slice(0, n));
/** Whether a request failed because its time was up and not for want of a network. An older browser calls that AbortError. */
export const timedOut = (e: unknown) => /^(Timeout|Abort)Error$/.test((e as Error | null)?.name ?? '');
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
/** A worked-out number without its long tail, for saving: 5 significant figures, so 1,124 calories stay 1,124. */
export const sig = (x: number) => (x === 0 ? 0 : Number(x.toPrecision(5)));
/**
 * A number as typed: "62.5", "62,5", "1,250" or "1,23,456.5". With both marks the last one is the decimal point. A
 * comma alone is one before one or two digits, or after a lone 0; before three digits it stands between thousands.
 * Null for anything that is not a number.
 */
export const num = (v: unknown): number | null => {
  let n = v;
  if (typeof v !== 'number') {
    const t = String(v ?? '').trim();
    const comma = t.lastIndexOf(',') > t.lastIndexOf('.') && (t.includes('.') || /^-?\d*,\d{1,2}(?![\d,])|^-?0,\d/.test(t));
    n = parseFloat(comma ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, ''));
  }
  return Number.isFinite(n) ? (n as number) : null;
};

export const tickSvg = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
/** Back to the screen or the day it belongs to: an arrow the way back, not the bent one that means undo. */
export const backSvg = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 6-6 6 6 6"/></svg>';
export const upSvg = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6"/></svg>';
export const downSvg = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M6 13l6 6 6-6"/></svg>';
export const minusSvg = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h12"/></svg>';
export const plusSvg = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';

/** A weight change with its sign ("−2.5", "+1.0"), or no sign when it rounds to zero, so it never reads "-0.0". */
export function signedKg(change: number, digits = 1): string {
  const t = Math.abs(change).toFixed(digits);
  if (+t === 0) return t;
  return (change < 0 ? '\u2212' : '+') + t;
}

/** The parts of an input that decide whether tapping it selects what is in it. */
export interface BoxLike {
  type: string;
  value: string;
  inputMode?: string;
  readOnly?: boolean;
  disabled?: boolean;
}
/**
 * Whether a box should select its value when it takes focus, so the first key typed replaces it: a number box
 * (type number, or a text box with a number keyboard, like steps) that has something in it and can be typed in.
 * Correcting this morning's 84.5 to 84.2 is then a tap and "84.2", not four backspaces first.
 */
export function selectOnFocus(el: BoxLike): boolean {
  if (el.readOnly || el.disabled || el.value === '') return false;
  return el.type === 'number' || (el.type === 'text' && (el.inputMode === 'numeric' || el.inputMode === 'decimal'));
}

/** 53-bit string hash (cyrb53) as short text; enough to notice that something changed, never for security. */
export function hash(str: string): string {
  let h1 = 0xdeadbeef,
    h2 = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}
/** The longest id the account takes (supabase/migrations). */
export const MAX_ID = 64;
/** An id the account can take: a longer one keeps its start and ends in a code of the whole, the same every time. */
export const shortId = (id: string) => (id.length <= MAX_ID ? whole(id) : `${cut(id, 50)}-${hash(id)}`);

/**
 * Whether a word can name something in a saved list. "constructor" and "__proto__" cannot: every object in JavaScript has
 * them already, so a look-up finds those instead of nothing.
 */
export const canName = (k: string) => !!k && !(k in {});

/**
 * Whether an amount is said in parts of something: "½ cup", "1/3 pack", "1.5 bowls", "half the pack". Nobody can measure
 * that, so the app says its grams instead (owner, 26 December 2026).
 */
export const asParts = (amount: string) => /[\u00bc-\u00be\u2153\u2154\u215b]|\d\s*\/\s*\d|\d\.\d|\b(?:half|halves|quarters?|thirds?)\b/i.test(amount);

export const xSvg = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
