// What an error report may say. A report is built here from nothing: what is named below is copied, and everything else
// stays on the phone. This stands right in front of the network (src/crash-sdk.ts), so nothing leaves in any other way.
// The words of an error, its type and the screens are looked up in lists: a food, a search or a name is in none of them.

/** What the app itself says about the moment (src/crash.ts). */
export interface Moment {
  release: string;
  env: string;
  /** The number of the Android build. */
  dist?: string;
  app: 'android' | 'web';
  /** The screens looked at, the one in front last: "today", "progress food", "today > weight". */
  screens: string[];
  /** Where the app's own files are. */
  base: string;
  /** What the browser calls itself. Only its name and big number are read from it. */
  agent: string;
  online: boolean;
}
interface Frame { filename: string; lineno?: number; colno?: number; in_app: true } // prettier-ignore
interface Thrown { type: string; value: string; mechanism?: Record<string, string | number | boolean>; stacktrace?: { frames: Frame[] } } // prettier-ignore
export interface Report {
  event_id?: string;
  timestamp?: number;
  platform: 'javascript';
  level: 'error';
  release: string;
  environment: string;
  dist?: string;
  transaction?: string;
  /** Sentry puts faults from the same line of code together; this keeps the kinds apart. */
  fingerprint?: string[];
  tags: Record<string, string>;
  contexts: ReturnType<typeof engine>;
  user: typeof NOWHERE;
  breadcrumbs: { category: 'screen'; message: string }[];
  exception: { values: Thrown[] };
  debug_meta?: { images: { type: 'sourcemap'; code_file: string; debug_id: string }[] };
  sdk: { name: string; version: string; settings: { infer_ip: 'never' } };
}

const set = (s: string) => new Set(s.split(/\s+/));
/** The screens and sheets with their parts, as the code calls them. */
export const SCREENS = set(`today meals train progress dishes settings welcome explore saved over body food activity day moves workout
  profile targets goals habits app data about account
  ai daydone dish done eats edit exchange foodlog importunit exercise kind liftpick make mealmove mealphoto menudish mpset nutrient nutrition pastw pexchange
  home pickdish plans pro prog quick recipe reports restore sess signin signout steps tape tell toplan water weight whose
  search detail custom scan describe photo thinking review error`);
/** The kinds of error of browsers, of the app and of the libraries in it. */
const TYPES = set(`Error TypeError RangeError ReferenceError SyntaxError URIError EvalError AggregateError SuppressedError InternalError
  CompileError LinkError RuntimeError ExitStatus BindingError DOMException AbortError ConstraintError DataCloneError DataError EncodingError
  HierarchyRequestError InUseAttributeError IndexSizeError InvalidAccessError InvalidCharacterError InvalidModificationError InvalidNodeTypeError
  InvalidStateError NamespaceError NetworkError NoModificationAllowedError NotAllowedError NotFoundError NotReadableError NotSupportedError
  OperationError OverconstrainedError QuotaExceededError ReadOnlyError SecurityError TimeoutError TransactionInactiveError TypeMismatchError
  URLMismatchError UnknownError VersionError WrongDocumentError StoreError Event ErrorEvent ProgressEvent CustomEvent
  AuthApiError AuthError AuthImplicitGrantRedirectError AuthInvalidCredentialsError AuthInvalidJwtError AuthInvalidTokenResponseError
  AuthPKCECodeVerifierMissingError AuthPKCEGrantCodeExchangeError AuthRefreshDiscardedError AuthRetryableFetchError AuthSessionMissingError AuthUnknownError`);
/** Words of browsers and of code that nobody has a reason to type into a food app. */
const TECH = set(`undefined null object function constructor property properties array iterable iterator symbol readonly defined access
  initialization assignment variable assign extensible redefine destructure destructured convert converting operator circular cyclic invocation
  invoked incompatible receiver callable getter evaluating maximum recursion invalid buffer allocation allocate arguments memory finite bounds
  unexpected token valid json input unterminated literal identifier eof unrecognized parse error pattern expression failed fetch fetching network
  connection server request response timeout cancelled canceled signal url dynamically module script import importing preload css execute construct
  transaction database quota cloned document parameter selector unsupported permission device unreachable executed mime wasm async sync disallowed
  plugin implemented exception notifications barcode unhandled uncaught captured thrown unreadable credential credentials oauth provider
  developer console reauth nonce configured audience unacceptable`);
/** Words anybody may type. They stay only next to one of the others. */
const EVERYDAY = set(`a an and are as at be been but by cannot cant could couldnt did didnt does doesnt for from had has have if in into is isnt
  it its must no non not of on only or out should so than that the then there this to too was wasnt were when which while with without after
  already because before between during allowed android answer app argument available bad browser call called character closed closing constant
  constraint constraints create define delete denied element enabled encountered entry event exceeded exist exists expected find finished found
  illegal initial internal internet interrupted load loading message occurred offline policy position provided read reader reading refused
  rejection reply requested required requires resource security set setting supported timed unable unknown user value version video web
  google sign account installed build up correctly flow state expired`);
/** Names of the browsers' own parts. */
const PARTS = set(`HTTP WebAssembly structuredClone IDBDatabase IDBObjectStore IDBTransaction IDBFactory IDBRequest indexedDB objectStore
  createObjectStore getAllKeys localStorage sessionStorage setItem getItem removeItem Document HTMLElement HTMLInputElement HTMLMediaElement
  DOMTokenList querySelector querySelectorAll insertBefore removeChild appendChild setAttribute addEventListener classList dataset innerHTML
  textContent setSelectionRange scrollIntoView setPointerCapture getBoundingClientRect getComputedStyle replaceState AbortSignal createObjectURL
  MediaDevices mediaDevices getUserMedia applyConstraints BarcodeDetector CanvasRenderingContext2D getContext drawImage getImageData toDataURL
  ServiceWorker serviceWorker BroadcastChannel postMessage writeText ResizeObserver IntersectionObserver padStart toFixed toLowerCase toISOString
  toLocaleString forEach flatMap writeFile readdir deleteFile`);
/** Those that are English words too: they count only as code, alone in quotes or before "()". "play badminton" leaves nothing. */
const CODE = set(`put get open play map length closest matches instantiate stringify Storage Element Node Window History Navigator Headers
  Clipboard clipboard Blob`);
/** What browsers say in always the same words. A text that is equal to one of these holds nothing of a person. */
const WHOLE = new Set(['Maximum call stack size exceeded', 'Maximum call stack size exceeded.', 'Invalid time value', 'Invalid Date', 'invalid date', 'Invalid string length', 'The string did not match the expected pattern.', 'The operation was aborted.', 'The operation is insecure.', 'The operation is not supported.', 'The operation timed out.', 'The source image could not be decoded.', 'The object is in an invalid state.', 'Could not start video source']);

const text = (v: unknown) => (typeof v === 'string' ? v : '');
const list = (v: unknown): any[] => (Array.isArray(v) ? v : []);
const whole = (v: unknown) => (Number.isSafeInteger(v) && (v as number) >= 0 ? (v as number) : undefined);
const last = <T>(l: T[]): T | undefined => l[l.length - 1];
/** Only what has a value. */
const only = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;

/** At most this many letters of an error are looked at, and sent. */
const LOOK = 600,
  SAY = 300;
/** Marks nobody sees. They are taken out first, so that a word cut in two by one is whole again. */
const HIDDEN = /[\u00ad\u061c\u115f\u1160\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]|\u034f|\u17b4|\u17b5|[\u180b-\u180f]|[\ufe00-\ufe0f]|[\u{e0000}-\u{e0fff}]/gu;
/** What stands around a word. */
const AROUND = '["\'`\\u2018\\u2019\\u201c\\u201d()[\\]{}<>#.,:;!?=|\\u2026-]+',
  BEFORE = new RegExp(`^${AROUND}`),
  AFTER = new RegExp(`${AROUND}$`);
/** What a word is: 2 one of code, 1 an everyday one, 0 none that may stay. `code`: it stands there as code. */
function kind(word: string, code: boolean): 0 | 1 | 2 {
  const parts = word.split(/[.-]/);
  let k: 0 | 1 | 2 = 0;
  for (const part of parts) {
    const w = part.replace(/['\u2019]/g, '').toLowerCase();
    if (PARTS.has(part) || TYPES.has(part) || ((code || parts.length > 1) && CODE.has(part))) k = 2;
    // Letters are looked at before they are made small: the sign for kelvin would become a k.
    else if (!/^[A-Za-z'\u2019]+$/.test(part) || !(TECH.has(w) || EVERYDAY.has(w))) return 0;
    else if (TECH.has(w)) k = 2;
    else k = k || 1;
  }
  return k;
}
/**
 * What an error says, in the words of the browser and the app: whatever is not on a list becomes "…" and a number "#".
 * "Cannot read properties of undefined (reading 'paneer')" is "Cannot read properties of undefined (reading …". Browsers put
 * values into such a text without any mark, so each word is looked up, and everyday words stay only in a stretch that has a
 * word of code as well: every food in the database gives exactly "…" (tests/crashclean.test.ts).
 */
export function cleanText(s: string): string {
  if (WHOLE.has(s) || /^HTTP [1-5]\d\d$/.test(s)) return s;
  const out: string[] = [];
  /** The words since the last gap, and whether one of them is a word of code. */
  let run: string[] = [],
    sure = false;
  const gap = (more: boolean) => {
    if (sure) out.push(...run);
    if ((more || (run.length && !sure)) && last(out) !== '…') out.push('…');
    run = [];
    sure = false;
  };
  for (const piece of s.slice(0, LOOK).replace(HIDDEN, '').split(/\s+/)) {
    const word = piece.replace(BEFORE, '').replace(AFTER, '');
    if (!word) continue;
    const k = /^-?\d[\d.,]*$/.test(word) ? 1 : kind(word, /\w\(\)/.test(piece) || /^\(?(["'`])\w+\1\W*$/.test(piece));
    if (!k) gap(true);
    else run.push(/^-?\d/.test(word) ? '#' : piece);
    if (k === 2) sure = true;
  }
  gap(false);
  return out.join(' ').slice(0, SAY);
}

/** One of the app's own files, named without the address it came from ("app:///assets/index-Z0OAfdQA.js"), or '' for anything else. */
export function ownFile(url: string, base: string): string {
  if (!base || !url.startsWith(base)) return '';
  const path = url.slice(base.length).split(/[?#]/)[0] || 'index.html';
  return /^(assets\/[A-Za-z][\w-]{0,40}-[\w-]{8}\.js|index\.html|old\.js)$/.test(path) ? `app:///${path}` : '';
}

/** The browser and the phone's system with their big number only ("Chrome 143" on "Android 15"), never the model of the phone. */
export function engine(agent: string): { browser?: { name: string; version?: string }; os?: { name: string; version?: string } } {
  const num = (re: RegExp) => re.exec(agent)?.[1],
    ios = /\b(?:iPhone|iPad|iPod)\b/.test(agent);
  const named = (name: string, version?: string) => only({ name, version });
  const chrome = num(/Chrome\/(\d{1,4})\b/),
    firefox = num(/Firefox\/(\d{1,4})\b/),
    safari = num(/Version\/(\d{1,3})\b.*Safari\//);
  return only({
    // Every browser on an iPhone is Safari inside.
    browser: ios ? named('Safari', safari) : firefox ? named('Firefox', firefox) : chrome ? named('Chrome', chrome) : safari ? named('Safari', safari) : undefined,
    // Chrome says "Android 10; K" on every phone.
    os: ios ? named('iOS', num(/ OS (\d{1,3})_/)) : /Android/.test(agent) ? named('Android', num(/Android (?!10; K\))(\d{1,3})\b/)) : undefined,
  });
}

const HOW = set('generic chained onerror');
/**
 * The faults nobody notices: the saved data did not open, a save went to the spare place or nowhere, a part of the app or the
 * food list did not load, the steps could not be read, the photo of a meal could not be kept. And the numbers that cannot be right (src/datacheck.ts): of a food,
 * of a target, of a weight, of a day's water or steps, or a day's total that is not the sum of its foods.
 */
const WHATS = ['database', 'save-spare', 'save-lost', 'part', 'foods', 'steps', 'photo', 'food-number', 'target-number', 'weight-number', 'day-number', 'total'] as const;
export type What = (typeof WHATS)[number];
/**
 * The place of every report ("ZZ" stands for no country). When a report has none, Sentry works out the city from the
 * connection it came over and keeps that, also when it is set to keep no IP addresses. It does the same with the internet
 * provider, unless the tag for it is there already.
 */
const NOWHERE = { geo: { country_code: 'ZZ' } },
  NO_PROVIDER = { 'client.as.number': '0' };
function cleanError(v: any, base: string): Thrown {
  const frames = list(v.stacktrace?.frames).flatMap((f): Frame[] => {
    const filename = ownFile(text(f?.filename), base);
    return filename ? [only({ filename, lineno: whole(f.lineno), colno: whole(f.colno), in_app: true as const })] : [];
  });
  const m = v.mechanism,
    type = text(v.type);
  return {
    type: TYPES.has(type) ? type : 'Error',
    value: cleanText(text(v.value)),
    ...(m && typeof m === 'object' && {
      mechanism: only({ type: HOW.has(text(m.type)) ? (m.type as string) : 'generic', handled: m.handled === true, exception_id: whole(m.exception_id), parent_id: whole(m.parent_id), is_exception_group: m.is_exception_group === true || undefined }) as Thrown['mechanism'],
    }),
    ...(frames.length && { stacktrace: { frames: frames.slice(-50) } }),
  };
}

const HEX = /^[0-9a-f]{32}$/,
  UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
/** The report made of an event of the Sentry client, or null when it says nothing about a fault of the app. */
export function cleanReport(e: any, at: Moment): Report | null {
  try {
    const thrown = list(e?.exception?.values).slice(-5);
    if (!thrown.length) return null;
    const values = thrown.map((v) => cleanError(v, at.base));
    // It happened somewhere, and nowhere in the app: a browser extension.
    if (thrown.some((v) => list(v.stacktrace?.frames).length) && !values.some((v) => v.stacktrace)) return null;
    const used = new Set(values.flatMap((v) => v.stacktrace?.frames.map((f) => f.filename) ?? []));
    const images = list(e.debug_meta?.images).flatMap((i) => {
      const code_file = ownFile(text(i?.code_file), at.base);
      return used.has(code_file) && i.type === 'sourcemap' && UUID.test(text(i.debug_id)) ? [{ type: 'sourcemap' as const, code_file, debug_id: i.debug_id as string }] : [];
    });
    const screens = at.screens.slice(-10).map((s) => (s.split(/ > | /).every((w) => SCREENS.has(w)) ? s : 'other'));
    const what = WHATS.find((w) => w === e.tags?.what);
    return only({
      event_id: HEX.test(text(e.event_id)) ? (e.event_id as string) : undefined,
      timestamp: typeof e.timestamp === 'number' && e.timestamp > 1.7e9 && e.timestamp < 1e10 ? (e.timestamp as number) : undefined,
      platform: 'javascript' as const,
      level: 'error' as const,
      release: at.release,
      environment: at.env,
      dist: at.dist,
      transaction: last(screens),
      fingerprint: what && ['{{ default }}', what],
      tags: only({ what, app: at.app, screen: last(screens), online: at.online ? 'yes' : 'no', ...NO_PROVIDER }) as Record<string, string>,
      contexts: engine(at.agent),
      user: NOWHERE,
      breadcrumbs: screens.map((message) => ({ category: 'screen' as const, message })),
      exception: { values },
      debug_meta: images.length ? { images } : undefined,
      sdk: { name: 'sentry.javascript.browser', version: /^\d+\.\d+\.\d+$/.test(text(e.sdk?.version)) ? (e.sdk.version as string) : '0.0.0', settings: { infer_ip: 'never' as const } },
    });
  } catch {
    return null; // a report must never be a fault of its own
  }
}
