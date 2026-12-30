# Launch screen and first questions, three ways

Three prototypes to look at and touch, made on 31 December 2026: the opening of the app, the welcome, the seven questions and the daily target. The owner did not want the design before them (a barbell that turns into a bowl of dal) and asked for three new ones. There is no logo and no picture in them, on purpose: those come later. They are not part of the app: nothing in `src/` uses them, and the app's build does not contain them.

| Folder | The idea |
|---|---|
| `mercury/` | One piece of liquid metal. It starts as a mirror over the whole screen and drains into a drop; dal, roti and chai fall into it and add up. Every answer changes the drop, and at the end it splits into protein, carbs and fat. The wall takes a new colour at every step |
| `daylight/` | Black print on paper, in the light of a window. A piece of real glass lies on it: over the word dal it shows 126. The glass moves to the chosen answer, the hour of the day changes with every step, and at the end it splits the light into protein, carbs and fat |
| `titanium/` | A plate of brushed titanium. A flame cuts the name out of it, and the metal takes the colours it really takes when it gets hot. Every number is cut into the plate and melts into the next one. At the end a weld in three colours stands for protein, carbs and fat |

Build them and open the files, which need no server and no internet:

    node prototypes/2026-12-31-launch/tools/build.mjs folder

| File | What it has |
|---|---|
| `shared/core.js` | One clock for everything that moves, springs, the control for dragging a number, the steps, the smaller phone in a short window, and the target with the formula of `src/nutrients.ts` |
| `*/scene.js` | What is drawn on the graphics chip (WebGL 2): the metal, the glass and its light, the plate and its heat |
| `*/app.js` | The steps, and what the scene does at each of them |

- **Less motion:** who has that switched on in the phone gets the same screens without the movement.
- **No WebGL 2:** the same steps with plain colours.
- **Slow phones:** the scene draws fewer pixels when pictures come late. It has only been seen in a browser on a computer without a graphics card, so the speed on a real phone is not known yet.
- The sign-in button only goes to the next step. Nothing is saved or sent.

The fonts are Mona Sans, Anek Latin and Rozha One, under the SIL Open Font License (`fonts/`).
