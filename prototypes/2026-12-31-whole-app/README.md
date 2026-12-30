# The whole app, three ways

Three prototypes to look at and touch, made on 31 December 2026: the opening, the questions, the target, and then every section, Today, Meals, Add, Train and Progress. The owner liked the first three (`../2026-12-31-launch/`) and asked for three more in other styles, with the sections made new and easier to understand. There is no logo and no picture in them, on purpose: those come later. They are not part of the app: nothing in `src/` uses them, and the app's build does not contain them.

Each has one rule that explains every screen, so that little text is needed.

| Folder | The rule | The sections |
|---|---|---|
| `ink/` | The page fills up as you eat: marbled ink is eaten, clear water is left | A food falls into the page as a drop. A dish at a time in Meals. A set is done by pulling a comb down through the bars. Progress is a landscape of layers with a drop to read it |
| `silk/` | What you eat is woven in, the loose threads are what’s left | Every food is a stripe with its own woven figure. Add takes threads from spools. The rest between two sets is a curtain that goes up. In Progress every day hangs as a ribbon. What can be pressed is always on the gold border |
| `courtyard/` | The sun on the wall is what you have left today, and it sinks as you eat | One stands in a courtyard and turns to the next wall for the next section. Meals stand in niches, food is put on a brass plate on the floor, every set is a step, and the weight goes down stairs to a red door |

Build them and open the files, which need no server and no internet:

    node prototypes/2026-12-31-whole-app/tools/build.mjs folder

| File | What it has |
|---|---|
| `../2026-12-31-launch/shared/core.js` | The clock, the springs, the control for dragging a number, and the target with the formula of `src/nutrients.ts` |
| `shared/life.js` | What all three know: foods, today, six weeks of weigh-ins, a workout. It draws nothing |
| `shared/dishes.js` | Dishes of the app, for Meals |
| `shared/kit.js`, `shared/looks.js` | Rolling digits, dragging, Undo, going from screen to screen; what a food looks like, by its name |
| `*/scene.js` | What is drawn on the graphics chip (WebGL 2): the ink, the cloth, the house with its sun and shadows |
| `*/app.js` | The screens, and what the scene does on them |

- **Less motion:** who has that switched on in the phone gets the same screens without the movement.
- **No WebGL 2:** the same screens in plain colours.
- **Slow phones:** the scene draws fewer pixels when pictures come late. It has only been seen in a browser on a computer without a graphics card, so the speed on a real phone is not known yet.
- The sign-in button only goes to the next step. Nothing is saved or sent, the past six weeks are made up, and a rest between two sets goes by eight times as fast.
- In a wide window a list beside the phone goes straight to any screen.

The fonts are Besley, Eczar and Anybody, under the SIL Open Font License (`fonts/`).
