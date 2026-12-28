# The 3D man moves: the trial of 28 December 2026

Not part of the app yet. It showed that the body of “Muscles this week” can do the exercises, so no second model is needed.

In a folder outside the repository, in this order (Python with `numpy`, `scipy` and `bpy`):

1. `node unpack.mjs REPO` reads `src/objects/body-*.bin` into plain points (`light.pts`, `light.tri`).
2. `python cut.py light` opens the armpit. In the model the arm is grown together with the back between 11.9 and 12.95 decimetres, so a raised arm pulled the back along. The cut follows the border of the muscles, and both sides get skin of their own.
3. `python rig.py` puts the bones in and works out which bones each point follows.
4. `python pack.py` splits the upper arm and the forearm in two, so that they twist instead of wringing, keeps four bones for a point and writes `light2.w` (8 bytes a point).

`man.mjs` holds the joints, the five exercises, the bars and dumbbells, the floor and the drawing. It takes the light and the skin from `FRAG` in `src/body3d.ts`.

Not done: the fine body (its open edge falls into pieces in `cut.py` and has to be joined first), the light theme, a real phone.
