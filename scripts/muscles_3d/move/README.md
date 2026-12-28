# The bones of the 3D man

The body of “Muscles this week” does the exercises, so there is no second model. These scripts give it bones; the result is `src/objects/man-bones.bin`. How he bends, the exercises, the things he holds and the drawing are in `src/moves/`.

In a folder outside the repository, in this order (Python with `numpy`, `scipy` and `bpy`):

1. `node unpack.mjs REPO` reads `src/objects/body-*.bin` into plain points (`light.pts`, `light.tri`).
2. `python cut.py light` opens the armpit. In the model the arm is grown together with the back between 11.9 and 12.95 decimetres, so a raised arm pulled the back along. The cut follows the border of the muscles, and both sides get skin of their own: 19 rows each, calmer the farther they lie in the fold.
3. `python rig.py` puts the bones in and works out which bones each point follows. The new skin follows its edge, as calmly as its rows.
4. `python pack.py` splits the upper arm and the forearm in two, so that they twist instead of wringing, keeps four bones for a point and writes `light2.w` (8 bytes a point).
5. `python ship.py REPO` writes `src/objects/man-bones.bin`: those bones, the new points with the muscle, light and fibres of the edge they hang on, and the new triangles. The app joins them with `body-light.bin` (`readSkin` in `src/body.worker.ts`).

To look at an exercise: `node scripts/moves/look.mjs -o look.png squat bench`. Its numbers: `node scripts/moves/say.mjs squat`. A film: `node scripts/moves/film.mjs squat.mp4 squat`.

Not done: the fine body does not bend (its open edge falls into pieces in `cut.py` and has to be joined first). Across a phone the light one has triangles of three pixels, and the fibres are worked out for each pixel.
