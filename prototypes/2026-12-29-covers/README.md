# The pictures of the workouts, twice

Who chose Female when starting sees the woman on every picture, who chose Male sees the man (owner, 29 December 2026: “How about female cover pics when someone selects female in the app on boarding and same for men”, and then “yes, start with the 3D woman and the covers for both”). These are the tools that draw them. The finished pictures are in `prototypes/2026-12-29-train-new/img/f` and `img/m`: 41 with each of the two, in the same pose, from the same side, on the same ground.

The two people are the owner's own coaches from Tripo. **Their models are not in this repository**, which is public; the owner has them. Drawing costs nothing: it runs on any computer with Blender's Python (`pip install bpy numpy scipy`), about half a minute for a picture.

    COACHES=folder OUT=folder python draw.py woman t-core,w-squat 1120 36
    COACHES=folder OUT=folder python draw.py man film 960 14

| File | What it is |
|---|---|
| `draw.py` | poses one of the two, lights them and draws the picture |
| `shots.json` | what each picture shows: the movement and how far into it (`at`), the side it is seen from (`yaw`), the colour of the ground. `aim` points single limbs, for a walk, a run and a jump. `own` holds what only one of the two needs: a limb, the height of the floor, a camera a little lower. `tuck` smooths the fold her top makes at the waist, needed in the run only |
| `soft.py` | her shoulders bend round the joint, so that a raised arm does not fold like a doll's |
| `tidy.py` | makes her surface calm: small dents and folded slivers go, wrinkles that a pose makes are smoothed, the pocket behind her collar is closed, and the line where cloth meets skin is drawn afresh, with armholes that end just under the armpit |

## A picture for a new workout

1. Add a line to `shots.json`: an exercise the workout is known by, the moment that shows it best, and the ground of its kind (blue `#1B6285` upper body, plum `#803A5B` lower body, ochre `#815B26` full body, burnt orange `#B64C1B` cardio, violet `#534891` core, green `#376B43` at home, teal `#157079` walk or sport).
2. Draw it with both, and look at both: feet on the floor, hands on the bar, nothing cut off, room on the left for the name.
3. Save as WebP at quality 80: 1000 × 625 where it stands large, 800 × 500 in lists, 500 × 625 for a tile.
