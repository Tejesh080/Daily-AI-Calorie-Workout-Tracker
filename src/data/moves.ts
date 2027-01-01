// What each exercise needs and how hard it works you, and the exercises that joined the 29 on 28 December 2026 (owner: "more workout ideas").
// The facts are the app's own judgement: they say who can do an exercise, roughly what it burns (src/burn.ts) and what may stand in for it.
import { hasKey } from '../util';
import type { Exercise } from './workouts';

export type Gear = 'dumbbells' | 'barbell' | 'bench' | 'cable' | 'machine' | 'bar' | 'band' | 'kettlebell' | 'chair';
export const GEAR: readonly Gear[] = ['dumbbells', 'barbell', 'bench', 'cable', 'machine', 'bar', 'band', 'kettlebell', 'chair'];
/** How hard a set is on the whole body. */
export type Effort = 'light' | 'steady' | 'heavy' | 'fast';
/** How much of the body moves, or that nothing does. */
export type Size = 'big' | 'middle' | 'small' | 'hold';
export interface Facts {
  gear: Gear[];
  effort: Effort;
  size: Size;
  /** Done with your own weight, unless some is added. */
  own?: 1;
}

const f = (effort: Effort, size: Size, ...gear: Gear[]): Facts => ({ gear, effort, size }),
  own = (effort: Effort, size: Size, ...gear: Gear[]): Facts => ({ gear, effort, size, own: 1 });
export const FACTS: Record<string, Facts> = {
  bench: f('steady', 'big', 'barbell', 'bench'), row: f('steady', 'big', 'barbell'), ohp: f('steady', 'middle', 'dumbbells', 'bench'), pulldown: f('steady', 'middle', 'cable'), lateral: f('steady', 'small', 'dumbbells'),
  pushdown: f('steady', 'small', 'cable'), curl: f('steady', 'small', 'dumbbells'), squat: f('heavy', 'big', 'barbell'), rdl: f('heavy', 'big', 'barbell'), legpress: f('heavy', 'middle', 'machine'), legcurl: f('steady', 'small', 'machine'),
  calf: own('steady', 'small'), plank: own('light', 'hold'), incline: f('steady', 'big', 'dumbbells', 'bench'), pullup: own('steady', 'big', 'bar', 'band'), cablerow: f('steady', 'middle', 'cable'), facepull: f('steady', 'small', 'cable'),
  hammer: f('steady', 'small', 'dumbbells'), deadlift: f('heavy', 'big', 'barbell'), bss: own('heavy', 'middle', 'chair'), hipthrust: f('heavy', 'middle', 'barbell', 'bench'), knee: own('light', 'small', 'bar'),
  pushup: own('steady', 'middle'), bwsquat: own('steady', 'middle'), revlunge: own('steady', 'middle'), bridge: own('light', 'small'), chairdip: own('steady', 'small', 'chair'), superman: own('light', 'small'), wallsit: own('light', 'hold'),

  goblet: f('heavy', 'big', 'dumbbells'), dbbench: f('steady', 'big', 'dumbbells', 'bench'), dbfloor: f('steady', 'middle', 'dumbbells'), dbrow: f('steady', 'middle', 'dumbbells', 'chair'), dbrdl: f('heavy', 'big', 'dumbbells'),
  dblunge: f('heavy', 'middle', 'dumbbells'), dbfly: f('steady', 'small', 'dumbbells', 'bench'), frontraise: f('steady', 'small', 'dumbbells'), revfly: f('steady', 'small', 'dumbbells'), ohext: f('steady', 'small', 'dumbbells'),
  stepup: own('heavy', 'middle', 'chair'), swing: f('fast', 'middle', 'kettlebell'), frontsquat: f('heavy', 'big', 'barbell'), barpress: f('steady', 'big', 'barbell'), closegrip: f('steady', 'middle', 'barbell', 'bench'),
  barcurl: f('steady', 'small', 'barbell'), sumo: f('heavy', 'big', 'barbell'), chestpress: f('steady', 'middle', 'machine'), pecdeck: f('steady', 'small', 'machine'), cablefly: f('steady', 'small', 'cable'), legext: f('steady', 'small', 'machine'),
  seatedcalf: f('steady', 'small', 'machine'), hacksquat: f('heavy', 'big', 'machine'), abductor: f('light', 'small', 'machine'), straightarm: f('steady', 'small', 'cable'), cablecrunch: f('light', 'small', 'cable'), backext: own('steady', 'small', 'machine'),
  kneepushup: own('light', 'middle'), highpushup: own('light', 'middle', 'chair'), pike: own('steady', 'small'), chinup: own('steady', 'big', 'bar'), fullpullup: own('steady', 'big', 'bar'), deadbug: own('light', 'small'), crunch: own('light', 'small'),
  legraise: own('light', 'small'), sideplank: own('light', 'hold'), birddog: own('light', 'small'), climber: own('fast', 'small'), jack: own('fast', 'small'), onebridge: own('steady', 'small'), burpee: own('fast', 'middle'),
  dand: own('steady', 'middle'), baithak: own('steady', 'middle'), bandrow: f('steady', 'middle', 'band'), bandapart: f('light', 'small', 'band'),
}; // prettier-ignore
/** An exercise of the person's own is taken as an ordinary one that needs nothing. */
export const factsOf = (k: string): Facts => (hasKey(FACTS, k) ? FACTS[k] : { gear: [], effort: 'steady', size: 'middle' });

/** Exercises that move in much the same way, each family on a line: what stands in best for one is another of its own. */
const KIN = `bench dbbench dbfloor incline chestpress pushup kneepushup highpushup dand closegrip
dbfly pecdeck cablefly
ohp barpress pike
lateral frontraise
facepull revfly bandapart
pulldown pullup chinup fullpullup straightarm
row cablerow dbrow bandrow
curl hammer barcurl
pushdown ohext chairdip closegrip
squat goblet frontsquat hacksquat legpress bwsquat baithak wallsit
bss revlunge dblunge stepup
deadlift rdl dbrdl sumo swing backext superman
hipthrust bridge onebridge
calf seatedcalf
plank sideplank
deadbug crunch legraise cablecrunch knee birddog climber`.split('\n').map((x) => x.split(' '));
export const sameKind = (a: string, b: string): boolean => KIN.some((x) => x.includes(a) && x.includes(b));

/** No video yet: one is added only after it was watched, and plays in India and Australia. */
export const MORE_EX: Record<string, Exercise> = {
  goblet: { n: 'Goblet squat', m: 'Thighs, hips, core', v: '', c: ['Hold one dumbbell upright against your chest, feet as wide as your shoulders', 'Sit down between your knees, chest up and heels on the floor', 'Go as low as you can with a flat back, then stand up'] },
  dbbench: { n: 'Dumbbell bench press', m: 'Chest, triceps, shoulders', v: '', c: ['Lie back with the dumbbells over your shoulders, feet flat on the floor', 'Lower them to the sides of your chest, elbows about 45 degrees from your body', 'Press up until your arms are straight, without banging the dumbbells together'] },
  dbfloor: { n: 'Dumbbell floor press', m: 'Chest, triceps', v: '', c: ['Lie on the floor, knees bent, dumbbells over your shoulders', 'Lower until the backs of your arms touch the floor softly', 'Pause for a moment, then press up'] },
  dbrow: { n: 'One arm dumbbell row', m: 'Back, biceps', v: '', c: ['One hand on a chair or bench, back flat, the dumbbell hanging under your shoulder', 'Pull it to your hip, elbow close to your body', 'Lower it slowly until your arm is straight, and do the same on the other side'] },
  dbrdl: { n: 'Dumbbell Romanian deadlift', m: 'Hamstrings, hips, lower back', v: '', c: ['Stand with the dumbbells in front of your thighs, knees slightly bent', 'Push your hips straight back and keep the dumbbells close to your legs, back flat', 'Stop when the back of your thighs feels stretched, then stand up'] },
  dblunge: { n: 'Dumbbell lunge', m: 'Thighs, hips', v: '', c: ['A dumbbell in each hand, arms straight down', 'Take a big step back and lower the back knee towards the floor', 'Push through the front heel to stand up, then change legs'] },
  dbfly: { n: 'Dumbbell chest fly', m: 'Chest', v: '', c: ['Lie on a bench, dumbbells over your chest, palms facing each other', 'Open your arms wide with your elbows a little bent, until your chest feels stretched', 'Bring them together again, as if you hug a tree'] },
  frontraise: { n: 'Dumbbell front raise', m: 'Shoulders', v: '', c: ['Stand tall with the dumbbells in front of your thighs', 'Raise them to the front, up to shoulder height, elbows a little bent', 'Lower slowly, without leaning back'] },
  revfly: { n: 'Bent over reverse fly', m: 'Shoulders, back', v: '', c: ['Bend at the hips until your chest almost faces the floor, back flat', 'Raise your arms out to the sides, elbows a little bent', 'Squeeze your shoulder blades together, then lower slowly'] },
  ohext: { n: 'Overhead triceps extension', m: 'Triceps', v: '', c: ['Hold one dumbbell over your head with both hands', 'Lower it behind your head by bending only your elbows', 'Straighten your arms again, elbows close to your head'] },
  stepup: { n: 'Step-up', m: 'Thighs, hips', v: '', c: ['Your whole foot on a steady chair, box or step', 'Lean forward a little and push through that heel to stand up on it', 'Step down slowly with the same leg doing the work, then change legs'] },
  swing: { n: 'Kettlebell swing', m: 'Hips, hamstrings', v: '', c: ['Push your hips back and swing the kettlebell between your thighs, back flat', 'Snap your hips forward so that it floats up to chest height', 'Let it fall by itself, and bend at the hips only when it is near your thighs'] },
  frontsquat: { n: 'Front squat', m: 'Thighs, hips, core', v: '', c: ['Bar across the front of your shoulders, elbows high', 'Sit straight down with your chest up and heels on the floor', 'Stand up and keep your elbows high the whole way'] },
  barpress: { n: 'Standing barbell press', m: 'Shoulders, triceps', v: '', c: ['Bar at the top of your chest, hands just outside your shoulders, bottom tight', 'Press it straight up and move your head back to let it pass', 'Finish with the bar over the middle of your feet, then lower it to your chest'] },
  closegrip: { n: 'Close grip bench press', m: 'Triceps, chest', v: '', c: ['Lie with your eyes straight under the bar, hands about as wide as your shoulders', 'Lift the bar off the hooks and bring it over your shoulders', 'Lower it to your lower chest, elbows close to your body', 'Press up until your arms are straight'] },
  barcurl: { n: 'Barbell curl', m: 'Biceps', v: '', c: ['Stand tall, hands as wide as your shoulders, palms facing forward', 'Lift the bar to your chest and keep your elbows at your sides', 'Lower it slowly until your arms are straight, without swinging'] },
  sumo: { n: 'Sumo deadlift', m: 'Hips, thighs, back', v: '', c: ['Feet wide and toes turned out, shins close to the bar', 'Grip the bar between your knees, chest up, back flat', 'Push the floor apart with your feet and stand tall, the bar close to your legs'] },
  chestpress: { n: 'Machine chest press', m: 'Chest, triceps', v: '', c: ['Set the seat so that the handles are level with the middle of your chest', 'Back against the pad, push the handles forward until your arms are almost straight', 'Come back slowly until your chest feels stretched'] },
  pecdeck: { n: 'Machine chest fly', m: 'Chest', v: '', c: ['Set the seat so that your hands are level with your chest, back against the pad', 'Bring your hands together in front of you, elbows a little bent', 'Open slowly, only as far as it feels good in your shoulders'] },
  cablefly: { n: 'Cable chest fly', m: 'Chest', v: '', c: ['Stand between the cables with one foot in front, a handle in each hand', 'Bring your hands together in front of your chest, elbows a little bent', 'Open your arms slowly until your chest feels stretched'] },
  legext: { n: 'Leg extension', m: 'Thighs', v: '', c: ['Knees at the edge of the seat, the pad on your shins just above your feet', 'Straighten your legs and squeeze your thighs for 1 second', 'Lower slowly, without letting the weight drop'] },
  seatedcalf: { n: 'Seated calf raise', m: 'Calves', v: '', c: ['Front of your feet on the step, the pad just above your knees', 'Let your heels drop as low as they go', 'Rise as high as you can, pause for 1 second and lower slowly'] },
  hacksquat: { n: 'Hack squat', m: 'Thighs, hips', v: '', c: ['Back and shoulders against the pads, feet in the middle of the platform', 'Go down until your thighs are level with the platform, back flat on the pad', 'Push with your whole foot, and never lock your knees with a snap'] },
  abductor: { n: 'Hip abduction machine', m: 'Hips', v: '', c: ['Sit tall with the pads on the outside of your knees', 'Push your knees apart as far as you can', 'Come back slowly, without letting the weight drop'] },
  straightarm: { n: 'Straight arm pulldown', m: 'Back', v: '', c: ['Stand a step away from the cable, hands on the bar at eye height, elbows a little bent', 'Pull the bar down to your thighs with straight arms', 'Let it go up slowly until you feel a stretch at your sides'] },
  cablecrunch: { n: 'Cable crunch', m: 'Core', v: '', c: ['Kneel in front of the cable and hold the rope beside your head', 'Curl your chest towards your thighs, hips still', 'Come up slowly until your back is straight'] },
  backext: { n: 'Back extension', m: 'Lower back, hips, hamstrings', v: '', c: ['Set the pad just below your hips, so that you can bend freely', 'Lower your upper body with a flat back until the back of your thighs feels stretched', 'Come up until your body is in one straight line, no further'] },
  kneepushup: { n: 'Knee push-up', m: 'Chest, triceps, shoulders', v: '', c: ['Hands a little wider than your shoulders, knees on something soft', 'Keep a straight line from your knees to your head', 'Lower your chest until it is a fist away from the floor, then press up'] },
  highpushup: { n: 'Push-up with hands on a chair', m: 'Chest, triceps, shoulders', v: '', c: ['Hands on the edge of a steady chair or bed that can’t slide', 'Keep a straight line from your heels to your head', 'Lower your chest to the edge, then press up. The higher your hands, the easier it is'] },
  pike: { n: 'Pike push-up', m: 'Shoulders, triceps', v: '', c: ['From a push-up, walk your feet in until your hips are high', 'Bend your elbows and lower the top of your head towards the floor in front of your hands', 'Press back up and keep your hips high'] },
  chinup: { n: 'Chin-up', m: 'Back, biceps', v: '', c: ['Hang with your palms towards you, hands as wide as your shoulders', 'Pull up until your chin is over the bar, elbows going down to your sides', 'Lower slowly until your arms are straight'] },
  fullpullup: { n: 'Pull-up', m: 'Back, biceps', v: '', c: ['Hang with straight arms, hands wider than your shoulders, palms away from you', 'Pull your elbows down until your chin is over the bar', 'Lower slowly until your arms are straight, without swinging'] },
  deadbug: { n: 'Dead bug', m: 'Core', v: '', c: ['Lie on your back, arms up, knees over your hips', 'Press your lower back into the floor, then lower one arm and the opposite leg', 'Come back slowly and change sides'] },
  crunch: { n: 'Crunch', m: 'Core', v: '', c: ['Lie on your back, knees bent, feet flat, hands beside your head', 'Curl up until your shoulder blades leave the floor, without pulling at your neck', 'Lower slowly'] },
  legraise: { n: 'Lying leg raise', m: 'Core', v: '', c: ['Lie on your back, hands under your bottom, legs straight', 'Raise your legs until they point up', 'Lower them slowly, and stop before your lower back leaves the floor'] },
  sideplank: { n: 'Side plank', m: 'Core', v: '', c: ['Lie on your side with your elbow under your shoulder', 'Lift your hips until your body is in one straight line', 'Keep breathing, then do the same on the other side'] },
  birddog: { n: 'Bird dog', m: 'Core, lower back', v: '', c: ['On your hands and knees, hands under your shoulders, knees under your hips', 'Reach one arm forward and the opposite leg back, until both are level with your body', 'Hold for 2 seconds without tipping to one side, then change sides'] },
  climber: { n: 'Mountain climber', m: 'Core, shoulders', v: '', c: ['Start at the top of a push-up, hands under your shoulders', 'Bring one knee towards your chest, then change legs quickly', 'Keep your hips low and your back flat'] },
  jack: { n: 'Jumping jack', m: 'Calves, shoulders', v: '', c: ['Stand with your feet together, arms at your sides', 'Jump your feet apart and swing your arms over your head', 'Jump back, and land softly on the front of your feet'] },
  onebridge: { n: 'One leg hip bridge', m: 'Hips, hamstrings', v: '', c: ['Lie on your back, one foot flat on the floor, the other leg straight', 'Push through your heel and lift your hips until your body is straight', 'Keep your hips level, lower slowly, then change legs'] },
  burpee: { n: 'Burpee', m: 'Thighs, chest, core', v: '', c: ['Squat down and put your hands on the floor', 'Jump or step your feet back, lower your chest and press up', 'Bring your feet back to your hands and jump up with your arms over your head'] },
  dand: { n: 'Dand (Hindu push-up)', m: 'Chest, shoulders, triceps', v: '', c: ['Start with your hips high, hands and feet on the floor, arms and legs straight', 'Bend your elbows and swing your chest down and forward, close to the floor', 'Straighten your arms with your chest up, then push your hips back up'] },
  baithak: { n: 'Baithak (Hindu squat)', m: 'Thighs, calves', v: '', c: ['Stand with your feet as wide as your shoulders, arms in front of you', 'Squat all the way down, heels lifting, and swing your arms back', 'Swing your arms forward and stand up in one smooth movement'] },
  bandrow: { n: 'Band row', m: 'Back, biceps', v: '', c: ['Sit with your legs out in front and the band around your feet', 'Sit tall and pull your hands to your lower ribs, elbows close to your body', 'Squeeze your shoulder blades together, then let your arms go forward slowly'] },
  bandapart: { n: 'Band pull-apart', m: 'Shoulders, back', v: '', c: ['Hold the band in front of you at shoulder height, arms straight', 'Pull your hands apart until the band touches your chest', 'Come back slowly, and keep your shoulders down'] },
}; // prettier-ignore
