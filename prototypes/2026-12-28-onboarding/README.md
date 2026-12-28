# Onboarding, second prototype (28 December 2026)

A page to look at and touch, not part of the app's build. It replaces the welcome and setup screens of
`../2026-12-28-one-light`, after the owner's notes on them: no glow on buttons and cards, no words behind the food, no
rings around it, no stacked discs, no text boxes.

    npx vite prototypes/2026-12-28-onboarding

| File | What it is |
|---|---|
| `components/aurora-stream.js` | the one stream of light: folded silk, drawn by a small WebGL shader |
| `components/glass-panel.js` | smoked glass: blur 18, rim from the top left, 3% grain, tilt up to 4 degrees |
| `components/tick-dial.js` | a large number over a ruler: drag, flick, wheel, arrow keys, or tap the number and type |
| `components/pill-track.js` | one choice of a few |
| `components/precision-gauge.js` | the daily target: ruler, ring and list are one line in three shapes |
| `components/odometer.js` | numbers on wheels |
| `components/motion.js` | the one spring (120, 20) and the one clock everything runs on |
| `app.js`, `index.html`, `style.css` | the five screens; the target uses the same sums as `src/nutrients.ts` |
| `tools/still.py` | makes `img/table.webp` from the app's own pictures of dal, roti and chai |

The fonts are Instrument Sans and Instrument Serif, both under the SIL Open Font License (`fonts/OFL-*.txt`).
