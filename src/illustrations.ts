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

/**
 * What a person can call an exercise of their own, and the one of the app that moves in much the same way: the page says so in words, so '' where
 * none does. The first match wins, so the more exact names come first ("split squat" before "squat"). Until 28 December 2026 a name led to a rough
 * kind of movement and that to one exercise, and shrugs were shown as a lateral raise.
 */
const MOVES_LIKE: [RegExp, string][] = [
  [/stretch|yoga|warm[\s-]?up|mobility/, ''],
  // on the hands
  [/(knee|kneeling) (push|press)[\s-]?ups?\b/, 'kneepushup'],
  [/handstand/, ''],
  [/\bpike\b/, 'pike'],
  [/hindu (push|press)[\s-]?ups?\b|\bdands?\b/, 'dand'],
  [/(incline|wall|chair|bench|sofa|table|hands? (raised|up)) (push|press)[\s-]?ups?\b|(push|press)[\s-]?ups? .*(chair|bench|sofa|table|wall|hands (raised|up))/, 'highpushup'],
  [/(push|press)[\s-]?ups?\b/, 'pushup'],
  [/burpee/, 'burpee'],
  [/mountain[\s-]?climb/, 'climber'],
  [/side plank/, 'sideplank'],
  [/plank/, 'plank'],
  [/(chair|bench|sofa|tricep|triceps) dips?\b/, 'chairdip'],
  [/\bdips?\b/, ''],
  // the belly
  [/dead ?bug/, 'deadbug'],
  [/bird ?dog/, 'birddog'],
  [/hanging (leg|knee)|captain/, 'knee'],
  [/(side|back|rear|standing|donkey|glute).*leg (raise|lift)/, ''],
  [/leg (raise|lift)/, 'legraise'],
  [/(cable|rope|kneeling) crunch/, 'cablecrunch'],
  [/(reverse|bicycle|side|oblique|standing) crunch/, ''],
  [/crunch|sit[\s-]?ups?\b/, 'crunch'],
  [/superman/, 'superman'],
  // calves
  [/calf press|donkey calf/, ''],
  [/seated (calf|calves|heel)/, 'seatedcalf'],
  [/(calf|calves|heel) raise|^(calf|calves)$/, 'calf'],
  // legs and hips
  [/wall (sit|squat)/, 'wallsit'],
  [/bulgarian|split squat/, 'bss'],
  [/step[\s-]?ups?\b/, 'stepup'],
  [/(side|lateral|curtsy|jump|jumping|cossack) (lunge|squat)/, ''],
  [/(dumb ?bell|\bdb\b|weighted|kettlebell).*lunge/, 'dblunge'],
  [/lunge/, 'revlunge'],
  [/carry|farmer|suitcase/, ''],
  [/jumping jack|star jump/, 'jack'],
  [/treadmill|\brun|jog|walk|bike|cycl|spin|elliptical|stair|\browing\b|\berg\b|skip|jump rope|swim|hiit|cardio|sprint/, ''],
  [/hip thrust/, 'hipthrust'],
  [/(one|single)[\s-]?leg(ged)?.*bridge/, 'onebridge'],
  [/(hip|glute|floor) bridge|^bridges?$/, 'bridge'],
  [/nordic|reverse hyper/, ''],
  [/(leg|hamstring) curl/, 'legcurl'],
  [/(leg|knee|quad) extension/, 'legext'],
  [/(back|hyper) ?extension|roman chair/, 'backext'],
  [/(standing|side|lying|band|banded|cable).*abduct/, ''],
  [/abduct/, 'abductor'],
  [/(one|single)[\s-]?leg(ged)? (deadlift|rdl|romanian)/, ''],
  [/(dumb ?bell|\bdb\b).*(romanian|\brdl\b|stiff|straight[\s-]?leg)|(romanian|\brdl\b|stiff|straight[\s-]?leg).*(dumb ?bell|\bdb\b)/, 'dbrdl'],
  [/romanian|\brdl\b|stiff[\s-]?leg|straight[\s-]?leg(ged)? dead|good ?morning/, 'rdl'],
  [/sumo dead/, 'sumo'],
  [/dead ?lift/, 'deadlift'],
  [/(kettle ?bell|\bkb\b|dumb ?bell|\bdb\b|russian) swing/, 'swing'],
  [/baithak|hindu squat/, 'baithak'],
  [/(pistol|sissy|overhead|one[\s-]?leg(ged)?|single[\s-]?leg(ged)?) squat/, ''],
  [/front squat/, 'frontsquat'],
  [/hack/, 'hacksquat'],
  [/goblet|(dumb ?bell|\bdb\b|kettle ?bell|sumo) squat/, 'goblet'],
  [/(body ?weight|air|free) squat/, 'bwsquat'],
  [/squat/, 'squat'],
  [/leg press/, 'legpress'],
  // pulling
  [/kickback|shrug|upright row|(renegade|inverted|australian|body ?weight) row|pull[\s-]?over/, ''],
  [/(assisted|band|banded) (pull|chin)[\s-]?ups?\b/, 'pullup'],
  [/chin[\s-]?ups?\b/, 'chinup'],
  [/pull[\s-]?ups?\b/, 'fullpullup'],
  [/straight[\s-]?arm/, 'straightarm'],
  [/pull[\s-]?downs?\b|lat pull/, 'pulldown'],
  [/face[\s-]?pull/, 'facepull'],
  [/pull[\s-]?apart/, 'bandapart'],
  [/reverse pec|(rear|reverse).*(machine|cable)|(machine|cable).*(rear|reverse)/, ''],
  [/reverse fl(y|ye|yes|ies)\b|rear delt|rear.*raise/, 'revfly'],
  [/band(ed)? row/, 'bandrow'],
  [/(seated|cable|low|machine) row/, 'cablerow'],
  [/(one|single)[\s-]?arm.*row|(dumb ?bell|\bdb\b) row/, 'dbrow'],
  [/\brows?\b/, 'row'],
  // shoulders
  [/(landmine|push) press/, ''],
  [/arnold|shoulder press|(seated|dumb ?bell|\bdb\b) (overhead|military) press/, 'ohp'],
  [/overhead press|military press|\bohp\b/, 'barpress'],
  [/front raise/, 'frontraise'],
  [/(lateral|side|lat) raise/, 'lateral'],
  // chest
  [/close[\s-]?grip.*(bench|press)/, 'closegrip'],
  [/floor press/, 'dbfloor'],
  [/pec[\s-]?deck|machine.*fl(y|ye|yes|ies)\b/, 'pecdeck'],
  [/cable.*fl(y|ye|yes|ies)\b|cross[\s-]?overs?\b/, 'cablefly'],
  [/\bfl(y|ye|yes|ies)\b/, 'dbfly'],
  [/incline(?!.*curl).*(bench|press)/, 'incline'],
  [/(dumb ?bell|\bdb\b).*(bench|chest) press/, 'dbbench'],
  [/chest press/, 'chestpress'],
  [/bench press|^(flat |decline )?bench$/, 'bench'],
  // arms
  [/overhead.*tricep|(tricep|triceps).*overhead|french press/, 'ohext'],
  [/push[\s-]?downs?\b|press[\s-]?downs?\b/, 'pushdown'],
  [/(wrist|reverse) curl/, ''],
  [/hammer/, 'hammer'],
  [/(barbell|\bez\b|\bbar\b).*curl/, 'barcurl'],
  [/curl/, 'curl'],
]; // prettier-ignore

/** The exercise the 3D man shows for this one: itself, for one of the person's own the one that moves like it by its name, or '' when none does. */
export const showsAs = (key: string, name: string): string => (hasKey(LIB, key) ? key : (MOVES_LIKE.find(([re]) => re.test(name.toLowerCase()))?.[1] ?? ''));

/** A 44 px picture beside an exercise's name, for the eye only: the 3D man in the middle of the movement, or standing when it could be anything. */
export const exThumb = (key: string, name: string) =>
  `<span class="exthumb" aria-hidden="true"><img src="${esc(picOf(showsAs(key, name) || 'stand'))}" alt="" loading="lazy" decoding="async"></span>`;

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
