// A small stand-in for the page, for tests that press the app's own buttons. It keeps what is drawn into the sheet and
// the message, finds a drawn element by its id, and passes on what is typed, so a test can follow a sheet from tap to tap.
import { vi } from 'vitest';

export type El = HTMLInputElement & { calls: string[] };
type Doc = Record<string, ((e: unknown) => void)[]>;

function fake(o: Record<string, unknown> = {}): El {
  const calls: string[] = [],
    cls = new Set<string>();
  const classList = { add: (c: string) => void cls.add(c), remove: (c: string) => void cls.delete(c), toggle: (c: string, on = !cls.has(c)) => void (on ? cls.add(c) : cls.delete(c)), contains: (c: string) => cls.has(c) };
  const e: Record<string, unknown> = {
    calls, classList, innerHTML: '', textContent: '', value: '', dataset: {}, hidden: false, firstElementChild: null, scrollTop: 0, tabIndex: 0, inert: false, isConnected: true, style: { setProperty() {}, removeProperty() {} },
    querySelector: () => fake(), querySelectorAll: () => [], contains: () => true, closest: () => null, getAttribute: () => null, setAttribute() {}, addEventListener() {}, remove() {},
    getBoundingClientRect: () => ({ top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0 }),
    play: async () => {}, focus: () => calls.push('focus'), blur: () => calls.push('blur'), ...o,
  }; // prettier-ignore
  return e as unknown as El;
}

/** Puts the stand-in page in place. Call it before the app's own files are imported. */
export function standIn() {
  let html = '',
    drawn = new Map<string, El>(),
    draws = 0;
  const heard: Doc = {};
  const sheet = fake();
  Object.defineProperty(sheet, 'innerHTML', { get: () => html, set: (v: string) => ((html = v), (drawn = new Map()), draws++) });
  const fixed: Record<string, El> = { '#sheet': sheet, '#toastbox': fake(), '#view': fake(), header: fake(), '#restbar': fake() };
  /** What a box says it is inside of: a class or a form of the open sheet. */
  const closest = (q: string) => {
    const at = q.match(/^\.([\w-]+)$/)?.[1] ? `class="[^"]*\\b${q.slice(1)}\\b` : q.match(/^form\[data-form=([\w-]+)\]$/)?.[1] ? `data-form="${q.slice(15, -1)}"` : '';
    return at && new RegExp(at).test(html) ? fake() : null;
  };
  /** An element of the open sheet by its id: one object for as long as the sheet is not drawn again. */
  const byId = (id: string): El | null => {
    const tag = html.match(new RegExp(`<[^>]*\\bid="${id}"[^>]*>`))?.[0];
    if (!tag) return null;
    if (!drawn.has(id)) drawn.set(id, fake({ id, tagName: tag.match(/^<(\w+)/)![1].toUpperCase(), value: tag.match(/\bvalue="([^"]*)"/)?.[1] ?? '', hidden: /\shidden[\s>]/.test(tag), closest }));
    return drawn.get(id)!;
  };
  const doc = {
    hidden: false,
    activeElement: null as unknown,
    body: fake(),
    documentElement: fake(),
    addEventListener: (k: string, f: (e: unknown) => void) => void (heard[k] ??= []).push(f),
    removeEventListener: (k: string, f: (e: unknown) => void) => void (heard[k] = (heard[k] ?? []).filter((x) => x !== f)),
    querySelector(q: string) {
      if (fixed[q]) return fixed[q];
      if (/^#[\w-]+$/.test(q)) return byId(q.slice(1));
      if (q === '.sheet-b' || q === '#sheet .sheet-b') return html ? fixed['.sheet-b'] ?? (fixed['.sheet-b'] = fake()) : null;
      if (/^\.[\w-]+$/.test(q)) return new RegExp(`class="([^"]* )?${q.slice(1)}[ "]`).test(html) ? fake() : null;
      const attr = q.match(/^#sheet \[([\w-]+)\]$/);
      return attr && new RegExp(`<[^>]*\\s${attr[1]}[\\s>=]`).test(html) ? fake() : null;
    },
    querySelectorAll: () => [] as unknown[],
    getElementById: (id: string) => byId(id),
    // Parts of a sheet cannot be drawn on their own here: a template never matches, so the whole sheet is drawn, or
    // nothing while a box is being typed in. A photo is drawn on a canvas and comes back as a made-up address.
    createElement: () => ({ content: { querySelectorAll: () => [0] }, getContext: () => ({ drawImage() {} }), toDataURL: () => 'data:image/jpeg;base64,AAAA' }),
  };
  vi.stubGlobal('document', doc);
  vi.stubGlobal('window', { addEventListener: (k: string, f: (e: unknown) => void) => void (heard[`window ${k}`] ??= []).push(f), scrollTo() {}, setTimeout: (f: () => void, ms?: number) => setTimeout(f, ms), clearTimeout: (t: number) => clearTimeout(t), setInterval: () => 0, matchMedia: () => ({ matches: true, addEventListener() {} }) });
  vi.stubGlobal('CSS', { escape: (x: string) => x });
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  vi.stubGlobal('location', { hash: '#today' });
  return {
    doc,
    /** What the open sheet shows. */
    html: () => html,
    /** How often the sheet has been drawn. */
    draws: () => draws,
    message: () => fixed['#toastbox'].innerHTML,
    clear: () => void (fixed['#toastbox'].innerHTML = ''),
    byId,
    /** Something heard on the whole page: typing, a change, the app coming back to the front; "window hashchange" for the window. */
    fire: (k: string, e: Record<string, unknown> = {}) => heard[k]?.forEach((f) => f(e)),
    /** Types in a box, found by its id or given with its data attributes. */
    type(box: string | { data: Record<string, string> }, value: string) {
      const t = typeof box === 'string' ? (byId(box) ?? fake({ id: box })) : fake({ dataset: box.data, closest });
      t.value = value;
      heard.input?.forEach((f) => f({ target: t }));
    },
  };
}
