// Original line drawings in the app's style, drawn here as SVG so they work offline, follow light and dark mode
// (colours come from classes in styles.css) and cost no download. Two uses:
// - exercises without a demo photo (your own, or imported ones): a figure doing that kind of movement
// - empty states: no food, no workouts and no weigh-ins yet
// Every figure is drawn from joint points by fig(), so all poses share one line weight and one look.

import { EX } from "./data/workouts";
import type { Slot } from "./state";
import { esc } from "./util";

type P = [number, number];
interface Body {
  head: P;
  neck: P;
  hip: P;
  /** shoulder to elbow to hand, one per visible arm */
  arms: [P, P][];
  /** hip to knee to foot, one per visible leg */
  legs: [P, P][];
}

const pt = ([x, y]: P) => `${x} ${y}`;
const line = (a: P, ...rest: P[]) =>
  `M${pt(a)}${rest.map((p) => "L" + pt(p)).join("")}`;

/** The figure: back limbs first and lighter, so the near arm and leg read in front. */
function fig(b: Body) {
  const limb = (from: P, [mid, end]: [P, P], far: boolean) =>
    `<path class="${far ? "bf" : "b"}" d="${line(from, mid, end)}"/>`;
  const far = (xs: [P, P][], from: P) =>
    xs
      .slice(1)
      .map((x) => limb(from, x, true))
      .join("");
  const near = (xs: [P, P][], from: P) =>
    xs[0] ? limb(from, xs[0], false) : "";
  return `${far(b.legs, b.hip)}${far(b.arms, b.neck)}<path class="b t" d="${line(b.neck, b.hip)}"/>${near(b.legs, b.hip)}<circle class="hd" cx="${b.head[0]}" cy="${b.head[1]}" r="7"/>${near(b.arms, b.neck)}`;
}

// Equipment
const floor = (y = 84) => `<path class="g" d="M8 ${y}H112"/>`;
const plate = ([x, y]: P, r = 9) =>
  `<circle class="q" cx="${x}" cy="${y}" r="${r}"/><circle class="qd" cx="${x}" cy="${y}" r="2"/>`;
/** A dumbbell seen end on, centred on a hand. */
const bell = ([x, y]: P) =>
  `<rect class="q" x="${x - 4}" y="${y - 6}" width="8" height="12" rx="3"/>`;
const bench = (x1: number, x2: number, y: number) =>
  `<path class="q" d="M${x1} ${y}H${x2}M${x1 + 6} ${y}V84M${x2 - 6} ${y}V84"/>`;

const two = (near: [P, P], far: [P, P]): [P, P][] => [near, far];
/** Standing legs, the far one a little behind. */
const standLegs = (hipY = 46): [P, P][] =>
  two(
    [
      [61, hipY + 19],
      [61, 84],
    ],
    [
      [57, hipY + 19],
      [56, 84],
    ],
  );

const POSE_DRAW = {
  squat: () =>
    floor() +
    plate([47, 38], 9) +
    fig({
      head: [66, 28],
      neck: [57, 37],
      hip: [42, 60],
      arms: [
        [
          [46, 47],
          [52, 37],
        ],
      ],
      legs: [
        [
          [64, 62],
          [60, 84],
        ],
      ],
    }),
  bwsquat: () =>
    floor() +
    fig({
      head: [66, 28],
      neck: [57, 37],
      hip: [42, 60],
      arms: [
        [
          [70, 43],
          [84, 40],
        ],
      ],
      legs: [
        [
          [64, 62],
          [60, 84],
        ],
      ],
    }),
  hinge: () =>
    floor() +
    fig({
      head: [75, 35],
      neck: [66, 40],
      hip: [40, 46],
      arms: [
        [
          [66, 54],
          [66, 66],
        ],
      ],
      legs: [
        [
          [46, 65],
          [44, 84],
        ],
      ],
    }) +
    plate([66, 72], 12),
  row: () =>
    floor() +
    fig({
      head: [75, 35],
      neck: [66, 40],
      hip: [40, 46],
      arms: [
        [
          [55, 52],
          [63, 58],
        ],
      ],
      legs: [
        [
          [46, 65],
          [44, 84],
        ],
      ],
    }) +
    plate([63, 62], 10),
  thrust: () =>
    floor() +
    bench(6, 34, 62) +
    fig({
      head: [25, 54],
      neck: [33, 59],
      hip: [58, 55],
      arms: [
        [
          [45, 60],
          [56, 50],
        ],
      ],
      legs: [
        [
          [76, 58],
          [78, 84],
        ],
      ],
    }) +
    plate([57, 45], 9),
  lunge: () =>
    floor() +
    fig({
      head: [58, 14],
      neck: [58, 23],
      hip: [57, 47],
      arms: [
        [
          [58, 36],
          [58, 50],
        ],
      ],
      legs: two(
        [
          [74, 60],
          [74, 84],
        ],
        [
          [46, 70],
          [30, 82],
        ],
      ),
    }) +
    bell([58, 53]),
  bwlunge: () =>
    floor() +
    fig({
      head: [58, 14],
      neck: [58, 23],
      hip: [57, 47],
      arms: [
        [
          [68, 36],
          [59, 46],
        ],
      ],
      legs: two(
        [
          [74, 60],
          [74, 84],
        ],
        [
          [46, 70],
          [30, 82],
        ],
      ),
    }),
  bridge: () =>
    floor() +
    fig({
      head: [21, 76],
      neck: [31, 78],
      hip: [60, 60],
      arms: [
        [
          [43, 81],
          [56, 81],
        ],
      ],
      legs: [
        [
          [82, 56],
          [84, 83],
        ],
      ],
    }),
  superman: () =>
    floor() +
    fig({
      head: [85, 60],
      neck: [76, 69],
      hip: [52, 78],
      arms: [
        [
          [92, 73],
          [108, 66],
        ],
      ],
      legs: [
        [
          [32, 75],
          [12, 67],
        ],
      ],
    }),
  dip: () =>
    floor() +
    `<path class="q" d="M20 26V84M20 56H46M43 56V84"/>` +
    fig({
      head: [60, 27],
      neck: [57, 37],
      hip: [58, 66],
      arms: [
        [
          [41, 40],
          [45, 55],
        ],
      ],
      legs: [
        [
          [82, 62],
          [84, 84],
        ],
      ],
    }),
  wallsit: () =>
    floor() +
    `<path class="q" d="M34 6V84"/>` +
    fig({
      head: [46, 21],
      neck: [43, 32],
      hip: [43, 58],
      arms: [
        [
          [50, 45],
          [62, 52],
        ],
      ],
      legs: [
        [
          [70, 58],
          [70, 84],
        ],
      ],
    }),
  bench: () =>
    floor() +
    bench(14, 78, 62) +
    fig({
      head: [21, 52],
      neck: [30, 57],
      hip: [57, 57],
      arms: [
        [
          [34, 43],
          [34, 29],
        ],
      ],
      legs: [
        [
          [75, 58],
          [79, 84],
        ],
      ],
    }) +
    plate([34, 26], 9),
  pushup: () =>
    floor() +
    fig({
      head: [92, 49],
      neck: [84, 54],
      hip: [58, 63],
      arms: [
        [
          [84, 69],
          [84, 84],
        ],
      ],
      legs: [
        [
          [37, 72],
          [16, 82],
        ],
      ],
    }),
  plank: () =>
    floor() +
    fig({
      head: [92, 62],
      neck: [84, 67],
      hip: [57, 71],
      arms: [
        [
          [84, 82],
          [100, 82],
        ],
      ],
      legs: [
        [
          [36, 77],
          [16, 82],
        ],
      ],
    }),
  ohp: () =>
    floor() +
    fig({
      head: [60, 18],
      neck: [60, 27],
      hip: [60, 52],
      arms: [
        [
          [71, 22],
          [70, 8],
        ],
      ],
      legs: two(
        [
          [61, 68],
          [61, 84],
        ],
        [
          [57, 68],
          [56, 84],
        ],
      ),
    }) +
    bell([70, 7]),
  vpull: () =>
    `<path class="q" d="M36 8H92"/>` +
    fig({
      head: [60, 23],
      neck: [60, 31],
      hip: [60, 55],
      arms: [
        [
          [71, 22],
          [66, 9],
        ],
      ],
      legs: two(
        [
          [63, 71],
          [57, 82],
        ],
        [
          [59, 71],
          [52, 80],
        ],
      ),
    }),
  curl: () =>
    floor() +
    fig({
      head: [60, 12],
      neck: [60, 21],
      hip: [60, 46],
      arms: [
        [
          [60, 36],
          [72, 28],
        ],
      ],
      legs: standLegs(),
    }) +
    bell([73, 27]),
  triceps: () =>
    floor() +
    `<path class="q" d="M86 10L67 50"/><circle class="q" cx="86" cy="8" r="3.5"/>` +
    fig({
      head: [61, 12],
      neck: [60, 21],
      hip: [59, 46],
      arms: [
        [
          [62, 36],
          [67, 50],
        ],
      ],
      legs: standLegs(),
    }),
  raise: () =>
    floor() +
    fig({
      head: [60, 12],
      neck: [60, 21],
      hip: [60, 46],
      arms: [
        [
          [73, 23],
          [86, 24],
        ],
      ],
      legs: standLegs(),
    }) +
    bell([88, 24]),
  core: () =>
    floor() +
    fig({
      head: [34, 64],
      neck: [41, 70],
      hip: [63, 80],
      arms: [
        [
          [46, 61],
          [38, 58],
        ],
      ],
      legs: [
        [
          [75, 62],
          [90, 82],
        ],
      ],
    }),
  calf: () =>
    floor() +
    `<rect class="q" x="46" y="76" width="32" height="8" rx="2"/>` +
    fig({
      head: [60, 9],
      neck: [60, 18],
      hip: [60, 43],
      arms: [
        [
          [60, 32],
          [60, 46],
        ],
      ],
      legs: two(
        [
          [61, 60],
          [63, 75],
        ],
        [
          [57, 60],
          [59, 75],
        ],
      ),
    }) +
    bell([60, 49]),
  cardio: () =>
    floor() +
    fig({
      head: [65, 12],
      neck: [62, 21],
      hip: [56, 45],
      arms: two(
        [
          [66, 34],
          [76, 29],
        ],
        [
          [52, 31],
          [46, 41],
        ],
      ),
      legs: two(
        [
          [72, 53],
          [67, 71],
        ],
        [
          [50, 64],
          [37, 80],
        ],
      ),
    }),
  stand: () =>
    floor() +
    fig({
      head: [60, 12],
      neck: [60, 21],
      hip: [60, 46],
      arms: [
        [
          [60, 35],
          [60, 49],
        ],
      ],
      legs: standLegs(),
    }) +
    bell([60, 52]),
} satisfies Record<string, () => string>;

export type Pose = keyof typeof POSE_DRAW;
export const POSES = Object.keys(POSE_DRAW) as Pose[];

/** First match wins, so the more specific movements come first ("split squat" before "squat"). */
const BY_NAME: [RegExp, Pose][] = [
  [/push[\s-]?ups?|press[\s-]?ups?/, "pushup"],
  [/plank/, "plank"],
  [
    /crunch|sit[\s-]?ups?|leg raise|knee raise|russian twist|hollow|dead ?bug|v[\s-]?ups?|\babs?\b|\bcore\b|ab wheel|rollout/,
    "core",
  ],
  [/calf|calves/, "calf"],
  [/superman/, "superman"],
  [/wall sit/, "wallsit"],
  [/\bdips?\b/, "dip"],
  [/(reverse|body ?weight) lunge/, "bwlunge"],
  [/(body ?weight|air|jump) squat/, "bwsquat"],
  [/lunge|split squat|step[\s-]?ups?|bulgarian/, "lunge"],
  [/carry|farmer|suitcase/, "stand"],
  [
    /treadmill|\brun|jog|walk|bike|cycl|spin|elliptical|stair|rowing machine|\berg\b|skip|jump rope|swim|hiit|cardio|sprint/,
    "cardio",
  ],
  [/hip thrust/, "thrust"],
  [/\bbridge/, "bridge"],
  [
    /deadlift|\brdl\b|good ?morning|swing|hinge|hyperextension|back extension|leg curl|hamstring curl|nordic/,
    "hinge",
  ],
  [/squat|leg press|hack|leg extension|goblet|sissy/, "squat"],
  [
    /tricep|pushdown|push-down|skull|kickback|extension|close grip bench/,
    "triceps",
  ],
  [/upright row/, "raise"],
  [/pull[\s-]?ups?|chin[\s-]?ups?|pull[\s-]?down|\blat\b|lats\b/, "vpull"],
  [/\brow|face pull|rear delt|reverse fl(y|ye)|pull[\s-]?apart/, "row"],
  [
    /overhead|shoulder press|military|arnold|push press|\bohp\b|landmine press/,
    "ohp",
  ],
  [
    /bench|chest|fl(y|ye)s?\b|pec|incline|decline|cross ?over/,
    "bench",
  ],
  [/raise|shrug/, "raise"],
  [/curl|bicep/, "curl"],
];
const BY_MUSCLE: [RegExp, Pose][] = [
  [/chest|pec/, "bench"],
  [/hamstring|lower back/, "hinge"],
  [/lat|back/, "row"],
  [/shoulder|delt/, "ohp"],
  [/thigh|quad|glute|hips|leg|adductor/, "squat"],
  [/tricep/, "triceps"],
  [/bicep|forearm/, "curl"],
  [/core|\babs?\b|oblique/, "core"],
  [/calf|calves/, "calf"],
];

/** The kind of movement an exercise is, from its name and then its muscles; a standing figure when unknown. */
export function movementOf(name: string, muscles: string): Pose {
  const n = name.toLowerCase(),
    m = muscles.toLowerCase();
  return (
    BY_NAME.find(([re]) => re.test(n))?.[1] ??
    BY_MUSCLE.find(([re]) => re.test(m))?.[1] ??
    "stand"
  );
}

/** A pose as a whole SVG. Decorative: the exercise's name is right beside it. */
export const poseArt = (p: Pose) =>
  `<svg class="art" viewBox="0 0 120 90" aria-hidden="true" focusable="false" data-pose="${p}">${POSE_DRAW[p]()}</svg>`;

/** The drawing for an exercise without a demo photo; empty for the built-in ones, which have photos. */
export function exVisual(key: string, name: string, muscles: string) {
  if (key in EX) return "";
  return `<div class="exart">${poseArt(movementOf(name, muscles))}</div>`;
}

/**
 * Where an exercise shows best in its photo, which is 960 by 320 and holds two moments side by side: the left edge, the
 * top and the side of a square around the person. The whole of the first moment, 44 px small, was a man standing for a
 * squat and a man kneeling for a plank.
 */
const FACE: Record<string, [number, number, number]> = {
  bench: [66, 6, 300],
  bss: [95, 0, 320],
  cablerow: [72, 40, 225],
  calf: [622, 64, 215],
  curl: [603, 8, 165],
  deadlift: [112, 30, 225],
  facepull: [528, 8, 215],
  hammer: [640, 12, 165],
  hipthrust: [578, 0, 320],
  incline: [582, 0, 290],
  knee: [528, 14, 260],
  lateral: [622, 38, 178],
  legcurl: [588, 30, 265],
  legpress: [82, 28, 250],
  ohp: [135, 0, 212],
  plank: [530, 0, 320],
  pulldown: [212, 72, 205],
  pullup: [85, 0, 320],
  pushdown: [655, 44, 165],
  rdl: [132, 88, 205],
  row: [622, 12, 250],
  squat: [640, 85, 235],
};
const share = (part: number, of: number) => `${of > 0 ? +((part / of) * 100).toFixed(1) : 0}%`;
function photo(key: string) {
  const [x, y, side] = FACE[key] ?? [0, 0, 320];
  return `background-image:url(demos/${esc(key)}.jpg);background-size:auto ${share(320, side)};background-position:${share(x, 960 - side)} ${share(y, 320 - side)}`;
}

/** A 44 px face for an open workout card: the photo of a built-in exercise, the movement figure for any other, or for all when `drawn`. */
export function exThumb(key: string, name: string, muscles: string, drawn = false) {
  const inner = key in EX && !drawn ? `<i style="${photo(key)}"></i>` : poseArt(movementOf(name, muscles));
  return `<span class="exthumb" aria-hidden="true">${inner}</span>`;
}

// ---------- empty states ----------
const EMPTY_DRAW = {
  // A plate with a spoon and fork beside it, nothing on it yet.
  food: () =>
    `<ellipse class="tr" cx="60" cy="50" rx="34" ry="30"/><ellipse class="ln" cx="60" cy="50" rx="34" ry="30"/><ellipse class="ln" cx="60" cy="50" rx="21" ry="18"/>` +
    `<path class="ln" d="M14 24V42M10 24V34Q10 40 14 40Q18 40 18 34V24M14 42V78"/><path class="ln" d="M106 78V44"/><ellipse class="ln" cx="106" cy="33" rx="5" ry="10"/>`,
  // A dumbbell resting on the floor, waiting.
  workout: () =>
    `<path class="g" d="M8 76H112"/><rect class="tr" x="22" y="34" width="14" height="42" rx="4"/><rect class="ln" x="22" y="34" width="14" height="42" rx="4"/>` +
    `<rect class="tr" x="84" y="34" width="14" height="42" rx="4"/><rect class="ln" x="84" y="34" width="14" height="42" rx="4"/>` +
    `<rect class="ln" x="13" y="42" width="9" height="26" rx="3"/><rect class="ln" x="98" y="42" width="9" height="26" rx="3"/><path class="ln" d="M36 55H84"/>`,
  // A cloth tote bag with a long handle, a tomato and a leek showing over the top.
  bag: () =>
    `<path class="g" d="M8 82H112"/><circle class="tr" cx="42" cy="36" r="8"/><circle class="ln" cx="42" cy="36" r="8"/>` +
    `<path class="ln" d="M70 40L86 12"/><path class="tr" d="M86 12Q93 4 99 9Q94 16 86 12Z"/><path class="ln" d="M86 12Q93 4 99 9Q94 16 86 12Z"/>` +
    `<path class="tr" d="M28 40H92L87 80H33Z"/><path class="ln" d="M28 40H92L87 80H33Z"/><path class="ln" d="M46 40V30Q46 20 60 20Q74 20 74 30V40"/>`,
  // A barbell on a rack, plates at both ends.
  rack: () =>
    `<path class="g" d="M8 82H112"/><path class="ln" d="M30 82V30M90 82V30M22 82H38M82 82H98"/><path class="ln" d="M26 30H34M86 30H94"/>` +
    `<path class="ln" d="M12 26H108"/><rect class="tr" x="14" y="12" width="8" height="28" rx="3"/><rect class="ln" x="14" y="12" width="8" height="28" rx="3"/><rect class="tr" x="98" y="12" width="8" height="28" rx="3"/><rect class="ln" x="98" y="12" width="8" height="28" rx="3"/>`,
  // A magnifying glass over an empty bowl.
  search: () =>
    `<path class="g" d="M8 80H112"/><path class="tr" d="M22 50H74Q74 74 48 74Q22 74 22 50Z"/><path class="ln" d="M22 50H74Q74 74 48 74Q22 74 22 50Z"/><path class="ln" d="M36 80H60"/>` +
    `<circle class="tr" cx="82" cy="34" r="17"/><circle class="ln" cx="82" cy="34" r="17"/><path class="ln" d="M94 46L108 62"/>`,
  // A short trend line: one dot, then a dashed path ahead.
  trend: () =>
    `<path class="g" d="M10 20H110M10 45H110M10 70H110"/><circle class="qd" cx="26" cy="40" r="5"/><path class="ln" d="M34 44L102 62" stroke-dasharray="3 7"/><circle class="q" cx="102" cy="62" r="4"/>`,
  // A bathroom scale with its dial at zero.
  weight: () =>
    `<rect class="tr" x="22" y="14" width="76" height="66" rx="18"/><rect class="ln" x="22" y="14" width="76" height="66" rx="18"/>` +
    `<path class="ln" d="M42 38A18 18 0 0 1 78 38"/><path class="ln" d="M60 38L52 28"/><path class="ln" d="M38 66H52M68 66H82"/>`,
} satisfies Record<string, () => string>;

export type EmptyKind = keyof typeof EMPTY_DRAW;
export const EMPTY_KINDS = Object.keys(EMPTY_DRAW) as EmptyKind[];

export const emptyArt = (k: EmptyKind) =>
  `<svg class="art" viewBox="0 0 120 90" aria-hidden="true" focusable="false">${EMPTY_DRAW[k]()}</svg>`;

/**
 * The drawing on the first welcome step, over "your dal, roti and chai": a plate with a roti and two bowls, a glass of chai,
 * and the dumbbell from the empty workout state, on one floor line. Decorative.
 */
export const welcomeArt = () =>
  `<svg class="art wart" viewBox="0 0 190 90" aria-hidden="true" focusable="false"><path class="g" d="M8 82H182"/>` +
  `<circle class="tr" cx="46" cy="44" r="36"/><circle class="ln" cx="46" cy="44" r="36"/><circle class="ln" cx="36" cy="53" r="15"/><path class="ln" d="M29 49.5h.01M36.5 45.5h.01M43 51h.01M33 57.5h.01M40.5 60h.01"/>` +
  `<circle class="ln" cx="51" cy="24" r="9.5"/><circle class="ln" cx="66" cy="44" r="9.5"/><path class="ln" d="M46.5 24.5q2.2-2 4.5 0t4.5 0M61.5 44.5q2.2-2 4.5 0t4.5 0"/>` +
  `<g transform="translate(92 0)"><path class="tr" d="M0 42h23l-2.8 40H2.8Z"/><path class="ln" d="M0 42h23l-2.8 40H2.8ZM.8 53h21.4M7.5 34c-2.6-3.4 2.6-5.6 0-9.5M15.5 34c-2.6-3.4 2.6-5.6 0-9.5"/></g>` +
  `<g transform="translate(112 30) scale(.68)">${EMPTY_DRAW.workout().replace('<path class="g" d="M8 76H112"/>', '')}</g></svg>`;

/** An empty state: the drawing, then the message (already escaped HTML), then optionally one button for the obvious next step (`main`: the screen's main button). */
export const emptyState = (k: EmptyKind, html: string, action?: { label: string; act: string; k?: string; main?: boolean }) =>
  `<div class="emptyart">${emptyArt(k)}<p class="empty">${html}</p>${action ? `<button class="${action.main ? 'btn' : 'ghost'}" data-act="${esc(action.act)}"${action.k ? ` data-k="${esc(action.k)}"` : ''}>${esc(action.label)}</button>` : ''}</div>`;

/**
 * The drawing at the top of the finish sheet: a figure holding a bar overhead, with a tick badge that pops once.
 * Decorative: the sheet's title says what happened.
 */
export const finishArt = () =>
  `<svg class="art" viewBox="0 0 120 90" aria-hidden="true" focusable="false">${floor()}<path class="q" d="M20 8H100"/>${plate([20, 8], 7)}${plate([100, 8], 7)}` +
  fig({
    head: [60, 24],
    neck: [60, 33],
    hip: [60, 56],
    arms: two(
      [
        [70, 22],
        [66, 8],
      ],
      [
        [50, 22],
        [54, 8],
      ],
    ),
    legs: standLegs(56),
  }) +
  `<g class="fok"><circle cx="98" cy="62" r="13"/><path d="M91 62.5l5 5 10-11"/></g></svg>`;

// ---------- the four meals ----------
/** A glass of chai, a plate with a roti and two bowls, a samosa and a handi with its lid, in the strokes of the tab icons. */
const MEAL_MARK: Record<Slot, string> = {
  b: '<path d="M7 9.5h10l-1.2 10.7H8.2Z"/><path d="M7.4 13.3h9.2"/><path d="M10.2 6.6c-1-1.1.9-1.9 0-3.1M13.8 6.6c-1-1.1.9-1.9 0-3.1"/>',
  l: '<circle cx="12" cy="12" r="9"/><circle cx="9.4" cy="13.6" r="3.7"/><circle cx="14.6" cy="7.9" r="1.8"/><circle cx="17" cy="12.6" r="1.8"/>',
  s: '<path d="M10.6 4.9 3.7 15.4c-.9 1.4 0 3.2 1.6 3.4 4.4.7 9 .7 13.4 0 1.6-.2 2.5-2 1.6-3.4L13.4 4.9a1.7 1.7 0 0 0-2.8 0Z"/><path d="M7.2 19v-2.2M10.4 19.3v-2.4M13.6 19.3v-2.4M16.8 19v-2.2"/>',
  d: '<path d="M3.5 11.5h17M5.2 11.5c-.5 5 2 8.7 6.8 8.7s7.3-3.7 6.8-8.7"/><path d="M6.6 11.5c.4-2.7 2.5-4.3 5.4-4.3s5 1.6 5.4 4.3M12 7.2V4.6"/>',
};
/** The drawing beside a meal's name, on Today and on Meals. The name says what it is, so it is not read out. */
export const mealMark = (s: Slot) => `<span class="mmk"><svg viewBox="0 0 24 24" aria-hidden="true">${MEAL_MARK[s]}</svg></span>`;
