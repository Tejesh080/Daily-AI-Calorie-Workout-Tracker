# The look, in every part (Stage 4)

25 December 2026. The owner: "I want banger, visuals and in Apple level quality in each section it should all feel ultra rich and premium."

## What was wrong

Today had a face: the slab with the one number that matters, made of light, grain and weight. Every other part was a pile of cards of the same dark grey, one under the other, with nothing in them that led. The parts could be told apart only by reading.

## What it is

The look the owner likes stays as it is. It goes everywhere.

1. **One slab for each part.** The black or cream card of Today holds what a part is about: the next workout and its sets, the sets done while training, the numbers of a finished workout, the week, the chart of each part of Progress, water, steps, the targets in Settings. One on a screen, or nothing leads.
2. **Drawings made of the person's own numbers** (`src/views/emblems.ts`). A dish is a ring of where its calories come from, in the place of its picture until the owner has made one. The sets of a workout are a bar each, and a ticked one fills. The muscles of the week are rings, full at ten sets. The week is seven columns against the target. Water stands in its slab as high as the day has come.
3. **A light for each part.** Behind the frosted cards: embers and dusk for Today, warm for food, cool for training, green for progress, nearly none for Settings. Only the data colours, only behind everything, still.
4. **Depth in what counts.** The bars of a chart are brightest at the top, the part that says how much, and go deeper towards the ground.
5. **The + menu in colour**: each tile has the colour of what it is for, on its icon and as a light in its corner.

## Left alone

Today's layout, the type, the words, every flow and every tap. No food is drawn. Nothing loops, nothing takes longer than 300 ms, and with Reduced motion nothing moves.

## Checked

320, 360 and 448 px, up to 200% text, light and dark, Chrome 80, 84 and 88, and Safari's engine as of iOS 15, 17 and 26. `tests/richlook.test.ts` holds the rules.
