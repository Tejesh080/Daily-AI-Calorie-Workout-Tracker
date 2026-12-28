// Two kinds of pictures. The small one beside an exercise is the owner's 3D man (src/moves/pics.ts), for an exercise of the
// person's own the one that moves like it. The empty states (no food, no workouts and no weigh-ins yet) and the finish sheet
// are original line drawings in the app's style, drawn here as SVG so they work offline, follow light and dark mode (colours
// come from classes in styles.css) and cost no download.

import { LIB } from "./data/workouts";
import { picOf } from "./moves/pics";
import { esc, hasKey } from "./util";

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

/** The kinds of movement a name can stand for. For 'cardio' and 'stand' no exercise of the app would be a fair picture. */
export type Pose = 'squat' | 'bwsquat' | 'hinge' | 'bench' | 'row' | 'vpull' | 'ohp' | 'curl' | 'triceps' | 'raise' | 'calf' | 'core' | 'plank' | 'lunge' | 'bwlunge' | 'bridge' | 'thrust' | 'superman' | 'wallsit' | 'dip' | 'pushup' | 'cardio' | 'stand';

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

/** The exercise of the app that moves like it. */
export const LIKE: Record<Exclude<Pose, 'cardio' | 'stand'>, string> = {
  squat: 'squat', bwsquat: 'bwsquat', hinge: 'rdl', bench: 'bench', row: 'row', vpull: 'pulldown', ohp: 'barpress', curl: 'curl', triceps: 'pushdown', raise: 'lateral', calf: 'calf',
  core: 'crunch', plank: 'plank', lunge: 'dblunge', bwlunge: 'revlunge', bridge: 'bridge', thrust: 'hipthrust', superman: 'superman', wallsit: 'wallsit', dip: 'chairdip', pushup: 'pushup',
}; // prettier-ignore
/** The exercise the 3D man shows for this one: itself, for one of the person's own the nearest by its name, or '' when none is near. */
export const showsAs = (key: string, name: string, muscles: string): string => (hasKey(LIB, key) ? key : ((LIKE as Record<string, string>)[movementOf(name, muscles)] ?? ''));

/** A 44 px picture beside an exercise's name, for the eye only: the 3D man in the middle of the movement, or standing when it could be anything. */
export const exThumb = (key: string, name: string, muscles: string) =>
  `<span class="exthumb" aria-hidden="true"><img src="${esc(picOf(showsAs(key, name, muscles) || 'stand'))}" alt="" loading="lazy" decoding="async"></span>`;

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
