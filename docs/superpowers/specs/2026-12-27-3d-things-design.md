# A glass that fills, a shoe and a scale (27 December 2026)

What the owner asked for: "just add in live a 3d object of water bottle or a glass that keeps filling in a dynamic way when ever someone logs some water and in the today screen add 3d symbols water, steps and weight ... a custom designed component that looks clean and fancy".

## What it is

- **The glass.** A heavy tumbler. Full is the day's goal, so it says at a glance what the bar and the number say. In the water sheet it stands beside the number and the week; on Today it stands small over Water, with the + beside it. A glass or a bottle that is added is poured in from above the card: the stream lands, the water splashes, takes air down, swings and comes to rest. Taking a glass off lets it sink. A finger on the big one makes a wave.
- **The shoe** over Steps and **the scale** over Weight, in the same light. Saving steps lets the shoe take a step, saving a weigh-in presses the scale.

## How it is made

Modelled in code (`scripts/objects_3d.py`) and rendered with Blender, so glass is real glass: thick at the foot, bright at its edges on dark, dark at its edges on light. Two sets of pictures, for the slab and the cards, which are opposite in light and in dark mode.

Considered and left out:

| Way | Why not |
|---|---|
| three.js or a glass worked out live on the graphics chip | a new library or a heavy shader, nothing on phones without it, and a glass is the same from every side, so turning it shows nothing |
| a film of a glass filling | one speed, one amount; ours has to go from any level to any other |
| ready-made 3D icons | everybody has them |

What a phone loads: about 120 KB for Today, and about 100 KB more the first time the water sheet opens, whose slab is the other way round; both are kept. At rest it costs nothing: no clock runs.
