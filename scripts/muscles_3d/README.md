# The muscles in 3D

## In the app: the ten groups on Train

`groups.py` makes the pictures of the card "Muscles this week" (owner, 28 December 2026: "Just create a 3d component for each of the muscle trained clearly with subtle animation"). Each muscle is an outline laid on the body and grown until it meets the next one, raised, with a fine crease between the two and fibres along it. The first look (grey clay, thick furrows, ten pictures) is in commit 2fe88be of the branch `claude/ecstatic-hawking-tj8ocg`. One strip of sixteen pictures for each group lands in `src/objects/muscle-<group>.webp`. The rules for them are in `docs/rules/design.md`. Set up as below, then:

```bash
export MPFB=anny/anny/data/mpfb2 OUT=/tmp/muscles
b3d/bin/python scripts/muscles_3d/groups.py biceps 1 260 8   # one quick picture, to try something
for g in chest back shoulders biceps triceps thighs hamstrings hips calves core; do b3d/bin/python scripts/muscles_3d/groups.py $g; done   # about 20 minutes on 4 cores with four at a time (T=1)
b3d/bin/python scripts/muscles_3d/groups.py --pack
```

**Biceps and triceps come from the owner's own arm** (28 December 2026, after the first ones: "it doesn't spotlight on bicep"): a flexed arm made in Tripo from a picture. `flexed.py` cuts it into its muscles along the creases, lets the trained one rise and lights only that. The arm is not in this repository: it is the owner's, 66 MB, and the repository is public. The owner has it as "muscular arm 3d model.glb". `groups.py` can still make both on the drawn body.

```bash
ARM=arm.glb b3d/bin/python scripts/muscles_3d/flexed.py biceps    # the first run cuts the arm up (OUT/arm.npz, about 45 seconds)
b3d/bin/python scripts/muscles_3d/flexed.py triceps               # then --pack as above
```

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
