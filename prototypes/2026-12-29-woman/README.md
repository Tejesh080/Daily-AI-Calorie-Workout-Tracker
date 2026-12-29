# The 3D woman

Who chose Female sees a woman do the exercises, who chose Male sees the man (owner, 29 December 2026: “we'll create an animated female doing workouts too in 3D”, and then “yes, start with the 3D woman and the covers for both”). **Nothing of this is in the app yet.** It waits here until the owner has seen her and said yes.

She does all 74 exercises that the man does, so nobody sees a mix of the two. She passes the same 328 rules of form (`tests/moveform.test.ts`): bar over the feet, elbows where the words say, hands on the bar, nothing through the floor.

## What is here

- `her-body.bin` and `her-bones.bin`: her body as the app would ship it, 1.9 MB, 1.2 MB packed. The man is 1.8 MB, 1.1 MB packed. The app's own readers open them (`readBody`, `readSkin`).
- `app.patch`: what the app needs for her. `git apply prototypes/2026-12-29-woman/app.patch`, then copy the two files to `src/objects/`, `pics/` and `pairs/` to `src/moves/hers/`, and what is in `his/` over `src/moves/`. In it:
  - `src/moves/hers.ts` holds her own positions. Her shoulders are narrower, her back is flatter and her seat fuller, so she grips closer, lies a little lower and sits a little further back.
  - `src/moves/bones.ts` has her skeleton beside his. Arms and legs are as long as his, hands are smaller.
  - `src/moves/machines.ts` puts the pads that lie on somebody closer to her.
  - `src/studio.ts` and `src/moves/man.ts` draw hair, and let a muscle shine through the cloth over it.
  - `src/moves/man.ts` and `src/moves/props.ts` fit the picture around the fingertips and around feet in the air. Before, it was fitted around the grip, and the app of today cuts the man's fingertips off in the bird dog. `node scripts/moves/edge.mjs` says which exercises touch the edge: only cables, posts, machines and walls run out of the picture.
  - For now `?her` in the address, or `WHO=her` for the scripts, says who it is. In the app the profile will say it.
- `pics/` and `pairs/`: the small picture of each of the 74 exercises and its two poses, with her (`WHO=her node scripts/moves/stills.mjs`).
- `his/`: his small pictures and poses, drawn again with the view that no longer cuts off fingertips.
- `body/`: how her body is made.

## How her body is made

Her shape is the owner's own model of a woman, made in Tripo. **It is not in this repository**, which is public; the owner has it. The muscles are the app's man, laid over her shape at half their height, with her own head, a tied knot of hair, a sports top and shorts.

Python with `numpy`, `scipy` and `bpy`, in a folder with her model as `woman-re.glb`, an empty folder `../shots` beside it, and what `scripts/muscles_3d/move` leaves (`w.npz`, `light2.side.npy`, `bones.json`, `reader.mjs`):

1. `node skin.mjs REPO` reads the man's finished surface out of the app's own files.
2. `python fit.py` moves that surface to her joints and pulls it onto her skin.
3. `python relief.py` stands her up on the skeleton she moves with, her muscles calmer than his.
4. `python head.py` cuts out her head, tells hair from skin and makes it lighter.
5. `python dress.py` cuts the top and the shorts into the surface and smooths the cloth.
6. `python finish.py` joins head and neck, irons the cloth, and works out where a muscle shines through it and the soft shadows.
7. `python line.py` lays the middle seam of the shorts and the front of the top level with the cloth beside them.
8. `python rig2.py` works out which bones each point follows, four at most.
9. `python ship.py FOLDER` writes the two files.

To check her: `WHO=her node scripts/moves/look.mjs -o look.png squat bench` draws an exercise, `sheet.mjs` all of them, `near.mjs` a close-up. `WHO=her npx vitest run tests/moveform.test.ts` runs the rules on her. `dump.mjs`, then `python lean.py` says for each exercise where she rests and how deep, beside him.

## Before the Play Store

A trainer should look at her movements, as at his.
