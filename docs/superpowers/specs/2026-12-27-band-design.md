# The band of colour and the barbell (27 December 2026)

The owner on the clean finish of the same morning: "I'm still not impressed at it. It still looks the same. AI generated slop in the light theme. The green shade and red shade looks like shit", with a list of skills to read (better-colors, colorize, animate, ai-lights, Figma's 3D transforms, a 3D selector) and the wish for "a 3D component anywhere if it's relevant".

## What was wrong

Lime on black, soft coloured light at the top of a page, and white rounded cards on grey are what generated designs have in common. Changing the shade of the light did not change that.

## What it is now

- **One colour, in one place, large.** The top of every tab is a flat block of mango (`--slab0`), from the edge of the screen to the end of its first card. Everything on it is drawn in one near-black ink: numbers, rings, bars, the chosen tab. The page under it is plain white or black. No glow, no lime, no black card.
- **It is one element that stays.** Its lower edge springs to where the next screen's first card ends (`src/band.ts`), so changing tabs moves one thing instead of swapping pages.
- **Red means one thing.** A day over its target turns the whole band red: the red pours out of the ring, once, before the person's eyes.
- **Data colours only off the band**, one hue each and at least 15 degrees apart: teal protein, indigo carbs, plum fat, blue water, red past a limit. Calories eaten are ink in light mode and mango in dark mode. Icons are ink.
- **The barbell** (`src/barbell3d.ts`, WebGL by hand, no library, 5 KB): Train begins with the first barbell lift of the next workout, with the real plates for its weight. It is turned with a finger; plates slide on when it comes into sight and change while a weight is typed in a workout. The weight and the plates are in words beside it, so a phone that cannot draw it lacks nothing.
- **Cards in a round.** The dishes on Explore turn away at the sides as they are swiped (CSS only, tied to the scroll).

## Left out

- A 3D figure to choose, or 3D on Today: it would say nothing that the number does not.
- A light that runs round a box when the AI answers (ai-lights): the app has its own sign for that.
- A colour for each tab: tried, and it read as four apps.

Other colours for the band were tried on the real screens (peacock, ice blue, cobalt); they are in the prototype for the owner to choose from. To change it, change the `--slab…` tokens and run `tests/richlook.test.ts`, which measures the contrast.
