# Molten Sun: the new look of the app

31 December 2026. The owner, of the prototype: “Yes this looks good, save the old look safely and on new branch build this look carefully one by one.”

- The approved prototype: branch `claude/elegant-sagan-x25fio`, folder `prototypes/2026-12-31-molten-2`. When a detail is not written here, that one counts.
- The old look: branch `old-look` on GitHub, commit `967ca87`. Nothing in this work changes what is stored on a phone in a way the old look could not read, so going back is always possible.

## What it is

A calm room in the sun stands behind every screen. It has another colour on every screen, and its light changes once, when another screen comes, then it rests. No finger and no scrolling moves it (the owner, of the version before: “this current too much reaction to the background interactivity when swiped is too distracting”). In front of it stand large white words, clear glass that glides onto what is chosen, meters filled with liquid, photographs of food with a shadow, the glass of water, the shoe, the scale and the athlete.

- **Glass** lies on the one thing that is chosen: an answer, a tab, a day, a set. Never on everything.
- **Titanium** is rare (the owner: “too much of it hurts eyes we have to use it sparingly”): the +, the tick, the wheel for a weight, the rims of the scale and the thali, the footprints.
- **Liquid metal** is on the opening page and nowhere else.
- **Lime** is for what grows: protein, progress, the muscles at work. Not for large buttons. The main button is white with dark words, the easiest thing to find on every colour.

## Decisions

1. **One look.** The rooms have colour whatever the phone’s light or dark setting says, as in the prototype. `light-dark()` and the second set of colours go. The page with the daily target is the one cream room with dark words.
2. **The rooms are pictures.** The light of the prototype is worked out once, by its own code (`scripts/rooms.mjs`), and kept as small pictures in `src/rooms/`. The app shows them and lets one melt into the next. It looks the same in Chrome 80 and Safari 15, needs no 3D graphics, costs no battery, and is there with the first paint. The prototype’s own way (worked out live) and a plain gradient were the other two: the first is heavy for a cheap phone, the second has no sun.
3. **Words stay readable everywhere.** No spot of a room is lighter than white words can stand on with 4.5 to 1, because pages scroll and words come by every spot. `scripts/rooms.mjs` measures it and `tests/rooms.test.ts` holds it.
4. **Glass is made in the stylesheet**: a lit rim, light thrown on the wall, a shadow. Where the browser can (`canRefract()`), it also bends what is behind it.
5. **A sheet is a room too**, in the colour of what it is about, so the sheets for food are green, for water teal, for training plum.
6. **Every function stays.** The prototype shows a part of the app. What it does not show keeps its place and takes the look.
7. **One typeface**: Mona Sans, a little wider for titles, numbers and buttons. No word under 13 px, none thinner than 540.

## Rooms

| Room | Where | Wall |
|---|---|---|
| morning, day, evening, night | Today, by the clock | `#157079`, `#1B6285`, `#6A4A8C`, `#3B3A78` |
| breakfast, lunch, snack, dinner | Meals, by the meal chosen; a list of dishes | `#157079`, `#1B6285`, `#815B26`, `#803A5B` |
| food | Add, everything that logs or changes food | `#376B43` |
| train, rest, done | Train, a workout, the rest between sets, a finished one | `#803A5B`, `#1B6285`, `#534891` |
| weight, plate, strength | Progress, by its part | `#534891`, `#157079`, `#803A5B` |
| scale | the sheets for weight, water and steps | `#157079` |
| quiet | Settings and its sheets | `#3B3A78` |
| orange, target and the questions | the welcome | `#B64C1B`, `#E9DFCB`, as in the prototype |
