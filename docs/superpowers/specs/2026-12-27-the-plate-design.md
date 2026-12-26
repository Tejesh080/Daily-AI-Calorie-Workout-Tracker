# The plate: a look of our own

27 December 2026. **Not chosen.** The owner looked at the prototype and stayed with the present design, with a cleaner finish: `2026-12-27-clean-finish-design.md`. Nothing of this is in the app.

The owner: "The app looks so bad. There is hell lot of text everywhere … make our app look more ultra premium. Add cool animations, custom designed components that makes the app look super distinctive compared to apples and whoop level ecosystem apps."

## What was wrong

Neon lime on black, outlined glass boxes, a grid of tiles, rings like Apple's, a muddy wash with grain behind it all, and a small grey sentence under nearly everything. Tidy, and it could be anyone's. Our icon is a red and yellow barbell on cobalt, and the app looked nothing like it.

## The idea

Cals and Reps both live on a plate. Each tab is one round object, drawn as a real thing, and each has the colour of a gym plate:

| Tab | Object | Ground | What it says |
|---|---|---|---|
| Today | a steel thali with four bowls | banana-leaf green (10 kg) | calories left in the middle, eaten round the rim, each meal's food in its bowl; an empty bowl is the + |
| Meals | a wheel of round dishes | turmeric yellow (15 kg) | turned to choose, one button to add |
| Train | a rubber bumper plate, the workout's name pressed into it | red (25 kg) | a notch in the rim for each set, lit when it is done |
| Progress | a scale's dial | the icon's cobalt (20 kg) | turned back through the last 30 days |

Under the object lies a plain sheet with the rest: a steel glass that fills with water, ten footprints for the steps, a small dial for the weight, the muscles of the week as plates on a bar, and a tiffin for each day with a box for each meal (red where the day went over).

- **Material**: spun steel and rubber, made of CSS gradients, no pictures. The light on the steel turns as the page scrolls.
- **Words**: a picture or a number instead of a sentence. What is left out for the eye stays for a screen reader, in the button's own name.
- **Colour**: the ground belongs to the tab. Data keeps to protein green, carbs yellow, fat blue, water cyan, and red only for too much. The lime goes.
- **Motion**: going to another tab, the plate rolls over into the next one and the colour goes with it (View Transitions, where the browser has them). Food drops into its bowl, the number runs down and the rim closes. A finished set lights its notch and the plate gives a clank. Nothing that moves stops a tap, and Reduced motion switches all of it off. The rolling takes 0.42 s and a number 0.7 s, over the 0.3 s that `tests/motion.test.ts` allows: with a yes, the test names these as exceptions, as it does for the moment the day goes over its target.

## Still to solve when it goes into the app

- What the prototype leaves out: the warning about nutrients, a day over its target (the rim turns red), another day than today, several foods with no picture (the drawing of the meal stands in the bowl), the plan and saved dishes, body size, the food log.
- Large text, 320 px, a tablet, Chrome 80 to 122 and iOS 15 to 17: a plain round plate where the browser cannot draw the steel or roll it.
- Speed on a cheap phone: the steel is still while nothing is touched, and nothing on it is blurred.
- The names of the exercises say "4 × 5–8" here; the app says "4 sets of 5–8" for whoever has never trained. That stays in words on the open exercise.
- The screenshots for the Play Store are taken again. The icon stays.

## Approaches looked at

1. **The plate** (chosen for the prototype): one idea for the whole app, taken from its name, its icon and an Indian kitchen.
2. Polish of what is there, fewer words and calmer glass: cheaper, and still anyone's app.
3. A ready component set in the style of the owner's links: made for landing pages, and what everybody else copies too. Ideas were taken from it (a dial with stops, things that stack, a gauge that fills), no code.
