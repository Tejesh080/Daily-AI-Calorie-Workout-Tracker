# Molten and Water

Two prototypes to look at and touch, made on 31 December 2026: the opening, the questions, the target, and then every section, Today, Meals, Add, Train and Progress. They follow from what the owner said about the ones before.

| From | Kept | Left out |
|---|---|---|
| Mercury (`../2026-12-31-launch/`) | The colours behind the screen, with more changes between them; the opening; molten metal that follows a finger | Metal in front of the screen, and drops that change with the answers |
| Daylight (`../2026-12-31-launch/`) | A piece of glass that glides onto the answer | The rainbow at the end |
| Titanium (`../2026-12-31-launch/`) | Brushed metal, on one button and a tick | Large areas of it |
| Silk, Courtyard and Ink (`../2026-12-31-whole-app/`) | Nothing: too hard to use, and the choices were not clear | All of it |

So in both of them every choice is a line of plain text on its own plate, the background is only a background, and one rule holds on every screen: **glass lies on what is chosen, and the big button at the bottom does it.**

| Folder | What it is |
|---|---|
| `molten/` | The three together. Molten metal in coloured light moves behind the screen, slowly by itself and away from a finger. Each question and each section has its own colours, which spread from the place that was touched. The button is titanium. A bar at the bottom leads to the sections |
| `water/` | Another way in the same direction, and a light one: clear water in the sun, white things that float on it, large letters. There is no bar at the bottom. Today is the home page with a door to each section, and every section has its own colour. Numbers are chosen on a tape, and Meals shows one dish at a time |

Build them and open the files, which need no server and no internet:

    node prototypes/2026-12-31-molten-and-water/tools/build.mjs folder

| File | What it has |
|---|---|
| `../2026-12-31-launch/shared/core.js` | The clock, the springs, and the target with the formula of `src/nutrients.ts` |
| `shared/life.js`, `shared/dishes.js` | What both know: foods, today, six weeks of weigh-ins, a workout, dishes of the app. They draw nothing |
| `shared/glass.js` | The glass. The words are ordinary text; only under the glass they are drawn again, bent and a little larger |
| `shared/ui.js`, `shared/ui.css` | Choosing, dragging a number, rolling digits, Undo, going from screen to screen |
| `*/scene.js` | The background, drawn on the graphics chip (WebGL 2) |
| `*/app.js` | The screens |

- **Less motion:** who has that switched on in the phone gets the same screens without the movement.
- **No WebGL 2:** plain colours, and a solid plate on what is chosen in place of the glass.
- **Slow phones:** the background draws fewer pixels when pictures come late. Both have only been seen in a browser on a computer without a graphics card, so the speed on a real phone is not known yet.
- The sign-in button only goes to the next step. Nothing is saved or sent, the past six weeks are made up, and a rest between two sets goes by eight times as fast.
- In a wide window a list beside the phone goes straight to any screen.

There is no logo and no picture in them, on purpose: those come later. They are not part of the app: nothing in `src/` uses them, and the app's build does not contain them.

The fonts are Mona Sans (Molten), and Rozha One and Anek Latin (Water), under the SIL Open Font License (`fonts/`).
