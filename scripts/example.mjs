// The example log of a preview. A preview of the website has an address of its own, where nobody can sign in, so it also has
// a page, example.html, that puts the sample account (scripts/sample.mjs) in place and opens the app. For looking at a branch
// on a phone. The website itself and the app never have it (vite.config.ts, tests/example.test.ts).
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

/** Puts the log where the first versions of the app kept theirs, from where the app takes it over. What was tried here before is gone. */
function start(json, from) {
  const gone = (name) => new Promise((ok) => Object.assign(indexedDB.deleteDatabase(name), { onsuccess: ok, onerror: ok, onblocked: ok }));
  Promise.all([gone('cutto90'), gone('cutto90-photos')])
    .catch(() => {})
    .then(() => {
      localStorage.clear();
      localStorage.setItem('cutto90.state', JSON.stringify(moved(json, from, new Date())));
      localStorage.setItem('cutto90.home', String(Date.now() + 365 * 864e5));
      location.replace('./#today');
    });
}

/** The files of the page, by name. */
export function examplePage() {
  const { state, today } = sampleAccount('india');
  return {
    'example.html': `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Cals and Reps with an example log</title>
<body style="margin:0;padding:24px;background:#3b3a78;color:#fff;font:17px/1.4 sans-serif">
<p>Opening Cals and Reps with an example log…</p>
<script src="./example.js"></script>
</body>
</html>
`,
    'example.js': `${moved}\n${start}\nstart(${JSON.stringify(JSON.stringify(state))}, '${today}');\n`,
  };
}
