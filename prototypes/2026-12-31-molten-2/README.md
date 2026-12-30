# Molten Sun

One prototype to look at and touch, made on 31 December 2026: Molten (`../2026-12-31-molten-and-water/`) once more, from the opening and the questions to Today, Meals, Add, Train and Progress.

| What the owner said about Molten | What it is here |
|---|---|
| “This current too much reaction to the background interactivity when swiped is too distracting” | The molten metal is gone, except on the loading page. Behind the screen is a room with sunlight on the wall or the table. It does not know that there is a finger. Its colour and light change once, when a screen or a meal changes, and then it rests |
| “Grab some elements or things or colors … from the app that is already existing” | The two athletes in 3D, the food photographs, the glass of water, the scale, the shoe, the liquid in the meters, and the colours of the app's sections |
| “Add titanium in a subtle way somewhere” | The + in the bar, the coin with the tick, the wheel that turns a number, the footprints on the scale and the rims of the scale and the thali |

Kept from Molten: large white letters, a piece of glass that glides onto what is chosen, the bar at the bottom, and another colour for every screen.

Everything from the app does something:

- **The sun** throws the shadow of the athlete on the wall and of the food on the table. On Today it stands where the clock of the phone says.
- **Height:** the athlete grows and shrinks with the number.
- **Your week:** the athlete sits, walks, squats or runs, as the answer says.
- **Weight:** the scale shows the number that the wheel turns to.
- **Daily target:** four dishes of the app that add up to it. With another pace their plates get larger or smaller.
- **Add:** what is tapped or typed lands on the thali.
- **Train:** the exercise, the muscles it works, and a side to see it from.
- **Today:** a tap on the glass pours water.

Build it and open the folder with any small web server (the athlete's body is a file of its own):

    node prototypes/2026-12-31-molten-2/tools/build.mjs folder

| File | What it has |
|---|---|
| `room.js`, `light.js` | The room: the sun through a window, the shadows, and the change from one room to the next |
| `glass.js` | The glass on what is chosen, the tubes of liquid and the titanium wheel |
| `mirror.js` | The liquid metal of the loading page |
| `water.js` | The glass of water of the app (`src/tumbler.ts`) |
| `athlete/` | The app's athletes, drawn into this room. Their bodies are read from `src/objects/` when it is built |
| `app.js`, `style.css` | The screens |
| `tools/stills.mjs` | Takes the two pictures of the first question from the 3D bodies |
| `tools/things.py` | The scale and the thali, drawn in Blender with `scripts/objects_3d.py` |

It also uses, unchanged, `../2026-12-31-launch/shared/core.js` and `life.js`, `dishes.js`, `ui.js` and `ui.css` of `../2026-12-31-molten-and-water/shared/`.

- **Less motion:** who has that switched on in the phone gets the same screens without the movement.
- **No WebGL 2:** plain colours, a solid plate on what is chosen, and no moving athlete.
- **Slow phones:** everything is drawn with fewer pixels when pictures come late. It has only been seen in a browser on a computer without a graphics card, so the speed on a real phone is not known yet.
- The sign-in button only goes to the next step. Nothing is saved or sent, the past six weeks are made up, and a rest between two sets goes by eight times as fast.
- In a wide window a list beside the phone goes straight to any screen.

There is no logo in it, on purpose: that comes later. It is not part of the app: nothing in `src/` uses it, and the app's build does not contain it.

The font is Mona Sans, under the SIL Open Font License (`../2026-12-31-molten-and-water/fonts/`).
