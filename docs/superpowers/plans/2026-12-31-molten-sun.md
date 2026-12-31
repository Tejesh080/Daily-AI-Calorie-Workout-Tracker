# Molten Sun: the order of work

Design: `docs/superpowers/specs/2026-12-31-molten-sun-design.md`. Branch `feature/molten-sun`. One part after the other, each one finished, looked at on a phone’s size, tested, committed and pushed before the next begins. Nothing goes to `main` without the owner’s yes.

**Done means, for every part:** every function of the old screen is still there; it was looked at at 320, 360 and 412 px, at 200% text, with less motion; `npm run lint`, `npm test` and `npm run build` pass; the rule files and tests that described the old look say what counts now.

- [x] **1. The foundation.** `src/fonts/text.woff2` (Mona Sans, `scripts/build_fonts.py`), `src/rooms/*.webp` and `src/rooms.css` (`scripts/rooms.mjs`), `src/room.ts` (`toRoom(name)`: which room is shown, one melts into the next), tokens and materials in `src/styles.css` (glass, titanium, plate, liquid), header, bar, buttons, switches, sheets, messages. Tests: `rooms`, `theme`, `type`, `glass`, `oldphones`, `design`.
- [x] **2. Today.** What is left as the largest thing, the thick meter, three meters, the meals as plates, water, steps and weight as things. The week, the food log, vitamins and minerals, swiping and favourites stay.
- [x] **3. Add food.** The thali, the field to type or say it, foods as tiles; search, photo, barcode, label, home recipe; Edit food; the check screen of the AI. Food is taken first and logged with one button (`src/thali.ts`, `src/views/thali.ts`); a person who has logged nothing yet sees everyday foods of the meal (`src/everyday.ts`). Tests: `thali`, `everyday`, `loglayout`, `aisheet`, `glass`.
- [x] **4. Meals.** The large dish to look through, its neighbours below, lists, saved meals, an opened dish. Dishes without the marble table.
- [x] **5. Train.** The athlete in the room with a shadow, the list of the workout, the wheel for the weight, sets, rest, the page of an exercise, plans, history.
- [x] **6. Progress.** One large number and one line of liquid for each part, the week, body size, the weigh-in with the scale and the wheel. Tests: `pills`, `weightnumbers`, `progressparts`, `chartday`.
- [x] **7. The opening, the questions, the target.** Liquid metal that drains away, one question at a time, the cream page.
- [x] **8. Settings and every other sheet.** With water, steps, history, the body map, dates, reminders and the messages that come rarely.
- [x] **9. The whole of it once more** on small, old and wide screens, with large text and with less motion. About 90 screens looked at in pictures, the accessibility audit without a fault, the Android device check, and the sign-in check.
- [x] **10. Rules, pictures for the README and the store, `docs/NEXT.md`, a link for the owner’s phone.** The splash screen, the widget and the colours of the web app too.

## What is most likely to go wrong for a person

1. Words over the sunny part of a room that are hard to read, after scrolling. Held by the measured limit in `tests/rooms.test.ts`.
2. An old phone that shows nothing because a new property is unknown to it. Held by `tests/oldphones.test.ts`; nothing here may need more than Chrome 80.
3. A button of the old screen that has no place in the new one. Each part begins with a list of the `data-act` of its screen, and `tests/actions.test.ts` holds that every one has a handler.
4. Large text that pushes numbers out of their place. Looked at at 200% for each part.
5. The home screen widget, the splash screen and the bars of the phone that still have the old colours. Part 10.
