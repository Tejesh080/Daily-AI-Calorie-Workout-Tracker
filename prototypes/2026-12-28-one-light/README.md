# One light: a prototype of the redesign

A page to look at and touch, made on 28 December 2026 from the owner's redesign document. It is not part of the app: nothing in `src/` uses it, and the app's build does not contain it.

Open it with `npx vite prototypes/2026-12-28-one-light`, or any other local web server.

| File | What it has |
|---|---|
| `light.js` | The spring (stiffness 140, damping 18), the light behind the glass (WebGL), the thread of light |
| `parts.js` | Rolling numbers, the ruler dial, the switch, the glowing arcs, the stack of plates |
| `app.js` | The screens. The target uses the formula of `src/nutrients.ts`, the food the numbers of `public/foods.json` |
| `style.css` | Colours, glass, type, layout |
| `tools/relight.py` | Turns the app's own dish pictures into the dark ones here: `python3 relight.py <folder>` (needs `opencv-python-headless` and `numpy`) |

The fonts are Instrument Sans and Instrument Serif, under the SIL Open Font License (`fonts/`).
