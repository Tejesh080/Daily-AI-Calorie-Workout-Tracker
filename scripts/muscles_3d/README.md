# The biceps in 3D, a trial that is parked

On 28 December 2026 the owner asked for a 3D picture of the muscles that were trained, first a biceps "in various styles", to pick one. Seven were made ([styles.webp](styles.webp), in this order), and then the owner parked the idea: "Leave the 3D generation of muscle's idea for now." Nothing of it is in the app, and nothing here is part of the build.

1. `anatomy`: real anatomy, a red muscle on bones. My pick: it is the only one that shows at a glance what works.
2. `clay`: clay.
3. `night`: black with the biceps in lime. It nearly disappears on a dark card.
4. `glass`: a glass arm with the muscle inside.
5. `solo`: muscle and bone only.
6. `body`: the whole body with the biceps lit. The face has a faint line at the mouth.
7. `facets`: folded paper.

To go on with it:

```bash
python3 -m venv b3d && b3d/bin/pip install bpy pillow opencv-python-headless
pip download anny --no-deps -d anny && cd anny && unzip -q anny-*.whl   # the body: MakeHuman's base mesh, CC0, in anny/data/mpfb2
MPFB=anny/anny/data/mpfb2 b3d/bin/python scripts/muscles_3d/looks.py anatomy 1000 96   # style, size in px, quality; about 50 seconds
```

`body.py` reads the body and bends its joints, `arm.py` cuts out the arm, models the muscle and the bones and sets the light, `looks.py` holds the styles (one function each, by the names above). The pictures land in `/tmp/muscles` (`OUT` changes that). The materials and the light come from `scripts/objects_3d.py`.

What is still to be decided before it can go into the app: the style, whether it is one picture for each of the 11 muscle groups or a body that lights up, and where it stands (the rings on Train and the end of a workout are the two candidates).
