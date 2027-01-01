# The muscles in 3D

## In the app: the body on Train

The card "Muscles this week" shows one body in real 3D that turns with a finger (owner, 28 December 2026). The model is the owner's own, made in Tripo from pictures of the front, the back and the side: 3 million faces, 96 MB. **It is not in this repository**, which is public; the owner has it. What the app ships are two files made from it, `src/objects/body-light.bin` and `src/objects/body-fine.bin`: one half of the body, whose mirror image is the other half. `src/body.worker.ts` reads them, `src/body3d.ts` draws them, `src/views/musclebody.ts` is the card. The rules are in `docs/rules/design.md`.

The ten strips of pictures that stood there before, and the tools for them (`groups.py`, `flexed.py`), are in commit fa26d87.

To make the two files again (set up as below, with `pip install scipy` too; about six minutes, nothing is random, so the same model gives the same files):

```bash
export BODY=body.glb OUT=/tmp/body T=4 && mkdir -p $OUT
cd scripts/muscles_3d/body3d
python bodylight.py          # half a million faces of it, to work on
python bodymeasure.py        # how far each point lies in a groove or on a bulge
python pieces.py .06         # cut along the grooves into about 220 pieces
python assign.py             # which piece belongs to which muscle: change the lists here to move a border
python bodybake.py           # both halves alike, soft shadows; full.png in OUT shows the muscles in ten colours
python bodyhalf.py           # the fine and the light half, from the full model
for n in light fine; do
  python shape.py $n         # clean muscles, trunks with drawn hems, every border cut in as a smooth curve
  python detail.py $n ../../../src/objects/body-$n.bin   # rolled hems, furrows, the run of the fibres, and the file
done
```

After that, draw the still pictures of it again: `node scripts/muscles_3d/tiles.mjs` (half a minute, needs the Chromium of Playwright). It draws the body with the code of the app and writes `src/objects/muscles/NAME.webp`, one muscle close up, for “By muscle” and beside an exercise without a movement, and `src/objects/bodymap.webp`, the whole body with each muscle by itself to lay over it, for the muscles of a workout (`src/views/bodymap.ts`).

`python` is the one of the environment below (`b3d/bin/python`). A new model has other pieces, so `assign.py` starts from nothing: `pieces.py` paints their numbers on the body.

## The trial before it: seven styles of a biceps

Earlier on 28 December 2026 the owner asked for a 3D picture of the muscles that were trained, first a biceps "in various styles", to pick one. Seven were made ([styles.webp](styles.webp), in this order), and then the owner parked the idea: "Leave the 3D generation of muscle's idea for now." None of these seven is in the app.

1. `anatomy`: real anatomy, a red muscle on bones. My pick: it is the only one that shows at a glance what works.
2. `clay`: clay.
3. `night`: black with the biceps in lime. It nearly disappears on a dark card.
4. `glass`: a glass arm with the muscle inside.
5. `solo`: muscle and bone only.
6. `body`: the whole body with the biceps lit. The face has a faint line at the mouth.
7. `facets`: folded paper.

To make them, and to set up for the ten groups:

```bash
python3 -m venv b3d && b3d/bin/pip install bpy pillow opencv-python-headless
pip download anny --no-deps -d anny && cd anny && unzip -q anny-*.whl   # the body: MakeHuman's base mesh, CC0, in anny/data/mpfb2
MPFB=anny/anny/data/mpfb2 b3d/bin/python scripts/muscles_3d/looks.py anatomy 1000 96   # style, size in px, quality; about 50 seconds
```

`body.py` reads the body and bends its joints, `arm.py` cuts out the arm, models the muscle and the bones and sets the light, `looks.py` holds the styles (one function each, by the names above). The pictures land in `/tmp/muscles` (`OUT` changes that). The materials and the light come from `scripts/objects_3d.py`.
