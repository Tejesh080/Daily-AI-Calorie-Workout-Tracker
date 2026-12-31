// The two pages of a preview. A preview of the website has an address of its own, where nobody can sign in, so it also has
// a page, example.html, that puts the sample account (scripts/sample.mjs) in place and opens the app, and one, new.html, that
// opens it as a new person finds it: the opening, the first page and, after its button, the questions (`signinok` in
// src/views/settings.ts). For looking at a branch on a phone. The website itself and the app never have them (vite.config.ts,
// tests/example.test.ts).
import { sampleAccount } from './sample.mjs';

/**
 * The log as if it ended today: every day moved by the days that went by since `from`, every time to the same time on the
 * clock here, and of today only what lies behind. It runs in the browser, so it may name nothing outside of itself.
 */
export function moved(json, from, now) {
  const at = (d) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)),
    day = (t) => new Date(t).toISOString().slice(0, 10),
    here = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()),
    by = here - at(from);
  const state = JSON.parse(
    json.replace(/20\d\d-\d\d-\d\d/g, (d) => day(at(d) + by)),
    (_k, v) => {
      if (typeof v !== 'number' || v < 1.5e12) return v;
      const w = new Date(v + 5.5 * 36e5 + by); // what the clock says in India, where the sample account lives
      return new Date(w.getUTCFullYear(), w.getUTCMonth(), w.getUTCDate(), w.getUTCHours(), w.getUTCMinutes()).getTime();
    },
  );
  const last = state.days[day(here)];
  if (last) last.e = last.e.filter((e) => e.t <= now.getTime());
  return state;
}

/** Takes away what was tried here before, and opens the app at `at`. */
function afresh(at, before = () => {}) {
  const gone = (name) => new Promise((ok) => Object.assign(indexedDB.deleteDatabase(name), { onsuccess: ok, onerror: ok, onblocked: ok }));
  Promise.all([gone('cutto90'), gone('cutto90-photos')])
    .catch(() => {})
    .then(() => {
      localStorage.clear();
      sessionStorage.clear(); // so the opening plays
      before();
      location.replace(at);
    });
}

/** Puts the log where the first versions of the app kept theirs, from where the app takes it over. */
function start(json, from) {
  afresh('./#today', () => {
    localStorage.setItem('cutto90.state', JSON.stringify(moved(json, from, new Date())));
    localStorage.setItem('cutto90.home', String(Date.now() + 365 * 864e5));
  });
}

/** The page's own rules allow no code inside of it, so its script is a file. */
const page = (as, script) => `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Cals and Reps ${as}</title>
<body style="margin:0;padding:24px;background:#3b3a78;color:#fff;font:17px/1.4 sans-serif">
<p>Opening Cals and Reps ${as}…</p>
<script src="./${script}"></script>
</body>
</html>
`;

/** The files of the two pages, by name. */
export function examplePage() {
  const { state, today } = sampleAccount('india');
  return {
    'example.html': page('with an example log', 'example.js'),
    'example.js': `${moved}\n${afresh}\n${start}\nstart(${JSON.stringify(JSON.stringify(state))}, '${today}');\n`,
    'new.html': page('as a new person', 'new.js'),
    'new.js': `${afresh}\nafresh('./');\n`,
  };
}
