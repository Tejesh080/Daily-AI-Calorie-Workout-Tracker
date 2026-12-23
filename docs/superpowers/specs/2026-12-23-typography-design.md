# Typography

Status: asked for by the owner on 23 December 2026: "Focus on improvising fonts and typography wherever it feels bad, look for ideas in framer community or anywhere that makes the app look ultra premium." The owner likes the design otherwise, so nothing but the type changed: no feature, no colour, no place of a button. The owner saw it beside Geist and Wix Madefor the same day and chose Red Hat.

## Changed on 24 December 2026

The owner saw it on the phone: "change that thin ass and small looking fonts to something exquisite and easy to read ... The big number font is looking fine, but the other fonts are looking too dull and hard to read, and smaller, very small too." So the figures stay and the words changed:

- **Words: Google Sans Flex** (Google, SIL Open Font License), a new family with an axis for round ends, which is set to its full value here. Its letters are open and wide, so they read well at 14 px, and the round ends fit the pills and the liquid. The build (`scripts/build_fonts.py`) keeps the Latin letters and the weights 400 to 700: 43 KB.
- **Big numbers: the figures of Red Hat Display**, as before, in a file of 4 KB with nothing but figures.
- **Weights** between the usual ones: 450 for text, 480 for small print, 570 for names, 500 for big numbers, 650 for titles. At 400 light words on a dark card looked thin and grey.
- **Sizes** one to two pixels larger, and they grow with the page from 320 to 448 px, so a large phone does not get the text of a small one.
- **Greys** closer to the ink: small print has 9 to 1 on a dark card and 8 to 1 on a light one.

It was left out the day before as "the system font of one kind of phone". With round ends and these figures beside it, it does not look like one, and it is the easiest to read of those tried. The rest of this page is as it was decided on 23 December; where it differs, this part counts.

## What felt bad

Every screen and sheet was photographed and looked at before anything was changed.

- Everything important stood in one stretched, extra bold cut: titles, big numbers, small numbers and names of meals alike. Nothing led, and it looked like a sports poster.
- About 75 more rules were semibold, so the second rank was as crowded as the first.
- The sizes were close together (17, 21, 28 and 40 px), so weight had to do what size should.
- A unit clung to its number ("43g", "7of 7"), and the 1 of "1,283" stood in a hole of its own, because all figures had one width.
- The words of long titles stood so close that "Meal plan" read as one word.

## What premium products do

- The calmest ones use one quiet sans at normal width and let size do the work: Ultrahuman (Geist), WHOOP (Proxima Nova), Oura (Akkurat, with a serif for headlines), CRED (Gilroy).
- The health template looked at closely in the Framer marketplace (Fitty Wearable) sets one very large number per card in a medium weight, its unit small beside or under it, and titles smaller than the number.
- Taken over: those three habits. No code, no text and no font of theirs was copied.

## The typeface

Red Hat, made for Red Hat by MCKL, free under the SIL Open Font License. It comes in two cuts that belong together: Display for large sizes, with round, wide figures that look calm at 60 px, and Text for small ones, with more room between the letters.

- `--disp` is Red Hat Display: titles and big numbers. `--ui` is Red Hat Text: everything else.
- It has no rupee sign. `src/fonts/rupee.woff2` (1 KB) holds the one of Figtree, whose strokes fit, under the same licence.
- The files of the first screen are 61 KB; the old typeface needed 90 KB, and 86 KB more for the first rupee sign.

Also tried on the real screens, and why not:

- Wix Madefor, two cuts as well, and the closest second. It has a rupee sign, but no figures of one width: the rest clock and the columns of a workout would move with every digit.
- Geist: crisp, but many generated sites and dashboards wear it, and the owner asked for no generated look.
- Instrument Sans: one cut for all sizes, a narrow space between words, and no rupee sign either.
- Google Sans Flex and SN Pro: each looks like the system font of one kind of phone.

## The rules

- Three weights: 400 for text, 500 for names and big numbers, 600 for titles, the main button and the open tab. Nothing is made wider or heavier to lead; it is made larger, or what stands around it quieter.
- Nine sizes, as `--fs-*` tokens: 12.5 (labels), 13.5 (small print), 15 (text), 16 (boxes to type in), 18 (a card's title), 20 (a number in a row), 22 (a sheet's title), 32 (the screen's title and a card's number) and 60 (the one number of a screen).
- Letters stand closer the larger they are: -.01em at 18 px, -.02em at 20 and 22, -.03em at 32, -.04em at 60, none in text. The words of a title stand a little further apart.
- Big numbers have figures as wide as they are drawn. Figures of one width are for what counts, is typed or stands in a column.
- A unit is small, grey and in the text cut, with a clear space before it. Under the calories left stands what they are, on a line of its own.
- A number that has to fit a box is sized by how wide its figures are (`numEms()` in `src/views/todaybits.ts`): a comma is a third of a digit.

`tests/type.test.ts` holds all of this, `tests/design.test.ts` the rest of the look.
