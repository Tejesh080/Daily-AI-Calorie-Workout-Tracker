# Train, made new (29 December 2026)

A drawing to tap through, not part of the app's build, and not approved yet. What it shows and why:
`docs/superpowers/specs/2026-12-29-train-new-design.md`. How it would be built: `docs/superpowers/plans/2026-12-29-train-new.md`.

    node prototypes/2026-12-29-train-new/open.mjs

| File | What it is |
|---|---|
| `index.html` | the plan, beside a phone (on a narrow screen a switch on top changes between the two) |
| `app.js`, `app.css` | every screen of the new Train. The colours, sizes and fonts are the app's |
| `data.js` | the app's 74 exercises, the four workouts of its plan, the 28 ready ones, the drawings of sports (Phosphor Icons, MIT) |
| `day.js` | the day it begins with. All numbers are made up |
| `img/f/`, `img/m/` | the same pictures twice, with the woman and with the man: who chose Female when starting sees `f`, who chose Male sees `m`, and nobody a mix |
| `w-*`, `t-*` in them | pictures of the workouts and of the kinds: the owner's two coaches from Tripo, drawn in Blender in the poses of the app's own movements (`prototypes/2026-12-29-covers/`) |
| `squat.*` | the coach doing one rep, as a short film |
| `four-*`, `body.webp` | the 3D woman and the 3D man of the exercises (`prototypes/2026-12-29-woman/`) |
| `s-*`, `after.webp`, and `img/before.webp` | screens of the drawing, and one day as it looks in the present app and in the plan |

The small pictures of the exercises and the fonts are not stored twice: `open.mjs` takes his from `src/moves`, hers from
`prototypes/2026-12-29-woman` and the fonts from `src/fonts`. In the app the 3D coach moves on the page of an exercise. Here two pictures
take turns. The switch Female and Male on top, and Coach behind the wheel, change who is shown.

## The ways through it

Whoever builds it walks these in the app too, at 320, 360 and 448 px, dark and light, once with the woman and once with the man.

1. Search, “bench”, open the first: it moves at once, three times, then “Show it again”. One tick takes last time's numbers and says so. Done.
2. Search, “squat 60 8 8 6”, Log, then Undo.
3. Search, “bench 40 3x8 then squats 60 5x5 and 20 min cycling”, Fill it in, Save all. History has all three.
4. Start on the large card, tick every set of the first exercise, rest, Skip: the next exercise is there. Back: Go on stands on the first page. End.
5. New, Add exercises, two of them, a name, one set more: the name is still there. Save: it stands first under My workouts.
6. Each kind, with its chips. Two chips that nothing fits say so. A workout, then “+ My workouts”.
7. History, a day before today, one of its exercises, back to the same place.
8. Walk or sport, Cricket, 35 minutes, Log.
9. The wheel, Coach, the other one, back: every picture is the other coach now, and the numbers are the same.
