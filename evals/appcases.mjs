// What the AI test in the app logs (evals/app.mjs): real photos from the internet and typed meals, with right answers that
// do not come from an AI. No photo is kept in this repository; each is fetched when the test runs.
//   labels: Open Food Facts (openfoodfacts.org, CC BY-SA), the photo of the panel. The numbers were read off it by eye.
//   packs:  the same, the front of the pack.
//   plates: Nutrition5k (Google, CC BY 4.0): canteen plates whose foods were weighed one by one.
//   dishes: the lead picture of the Wikipedia article. No weight is known, so only the name and a wide range count.
const OFF = 'https://openfoodfacts-images.s3.eu-west-3.amazonaws.com/data/';
const off = (code, n) => `${OFF}${code.slice(0, 3)}/${code.slice(3, 6)}/${code.slice(6, 9)}/${code.slice(9)}/${n}.jpg`;
const plate = (id) => `https://storage.googleapis.com/nutrition5k_dataset/nutrition5k_dataset/imagery/realsense_overhead/dish_${id}/rgb.png`;

/** Per 100 g: calories, protein, carbs, fat, then what else is worth checking. `serve`: the grams of one serving, when printed. */
const L = (id, code, n, name, [kcal, protein, carbs, fat], more = {}, serve = null, o = {}) => ({ id, kind: 'label', image: off(code, n), name, per100: { kcal, protein, carbs, fat, ...more }, serve, ...o });
export const LABELS = [
  L('kurkure', '8901491100045', 3, 'Kurkure', [519, 6.7, 59.2, 28.4], { satfat: 6.3, sugar: 3.4, sodium: 645 }, 20),
  L('lays-masala', '8901491502023', 3, 'Lays Magic Masala', [539, 6.9, 53.4, 33.1], { satfat: 14.9, sugar: 2.5, sodium: 826 }, 20),
  L('lays-creased', '8901491502023', 5, 'Lays Magic Masala', [539, 6.8, 53.7, 33.0], { satfat: 14.7, sugar: 2.7, sodium: 678 }, 20),
  L('quaker-oats', '8901491100106', 2, 'Quaker oats', [407, 11.8, 68.5, 9.5], { satfat: 1.9, sugar: 1.8, fibre: 10, sodium: 9.5 }, 40),
  L('lays-classic', '8901491503013', 2, 'Lays Classic', [553, 6.7, 52.6, 35.1], { satfat: 13.2, sugar: 0.6, sodium: 500 }, 20),
  L('parle-g-80g', '8901719100956', 3, 'Parle-G biscuits', [454, 7, 77.3, 13], { satfat: 6, sugar: 25 }),
  L('parle-g-kj', '8901719101014', 4, 'Parle-G biscuits', [453, 6.5, 77.5, 13], { fibre: 0.6 }),
  L('parle-g-canada', '8901719101038', 3, 'Parle-G biscuits', [461, 7.1, 78, 12.4], { satfat: 6.2, sugar: 24.8, sodium: 301 }, 56.4),
  L('milk-bikis', '8901063012349', 3, 'Britannia Milk Bikis', [454, 7, 75, 14], { satfat: 6, sugar: 27, sodium: 302 }, 13),
  L('good-day', '8901063091023', 3, 'Britannia Good Day Harmony', [513, 7.2, 64.8, 25], { satfat: 11.2, sugar: 21.5, sodium: 216 }, 10),
  L('maggi-56g', '8901058000221', 4, 'Maggi noodles', [389, 8.2, 59.6, 13.5], { satfat: 8.2, sugar: 1.8, sodium: 1028 }, 56),
  L('maggi-small-picture', '8901058000290', 4, 'Maggi noodles', [384, 8.2, 59.6, 12.5], { satfat: 8.2, sugar: 1.8, sodium: 1028 }, 70),
  L('amul-butter', '8901262010016', 6, 'Amul butter', [722, 0.5, 0, 80], { sodium: 836 }),
  L('amul-unsalted', '8901262010085', 2, 'Amul unsalted butter', [740, 0.6, 0, 82], { satfat: 49, sodium: 0 }, 10),
  L('amul-cheese-us', '8901262020084', 2, 'Amul cheese', [321, 21.4, 0, 25], { satfat: 14.3, sodium: 1393 }, 28),
  L('amul-taaza', '8901262150088', 4, 'Amul Taaza milk', [58.2, 3, 4.8, 3], { satfat: 2 }),
  L('bhujia-17g', '8904004400014', 3, 'Haldirams bhujia sev', [600, 12.9, 37.1, 43.5], { satfat: 11.5, sodium: 771 }, 17),
  L('bhujia-in-hand', '8904004400021', 2, 'Haldirams bhujia sev', [602, 13, 37.4, 44.6], { satfat: 13, sodium: 788 }, 20),
  L('maggi-sauce-bottle', '8901058000146', 3, 'Maggi tomato ketchup', [83, 0.8, 19.9, 0], { sugar: 18.7, sodium: 553 }, 9),
  L('lattice-kj-only', '9310072000060', 2, 'Arnotts Lattice', [516, 11.2, 55.3, 27.3], { satfat: 22.8, sugar: 11.9, sodium: 390 }, 20),
  L('tictoc-kj-only', '9310072000114', 4, 'Arnotts Tic Toc', [433, 4.6, 73, 12.8], { satfat: 6.2, sugar: 38.8, sodium: 220 }, 17.8),
  L('country-cheese-kj', '9310072000015', 4, 'Arnotts Country Cheese', [428, 11, 61.9, 14.2], { satfat: 4.4, sugar: 5.1, sodium: 1320 }, 15),
  L('weet-bix', '9300652010374', 4, 'Weet-Bix', [355, 12.4, 67, 1.3], { satfat: 0.3, sugar: 3.3, fibre: 11, sodium: 270 }, 30),
  L('peanut-butter', '9300652011609', 4, 'Ozenuts peanut butter', [615, 24.3, 12, 48.7], { satfat: 8.1, sugar: 7.9, sodium: 520 }, 20),
  L('dark-fantasy-sideways', '8901725132873', 4, 'Dark Fantasy Choco Fills', [504, 5.7, 63.9, 25], { satfat: 11.4, sugar: 37.6 }),
  L('mad-angles', '8901725120375', 2, 'Bingo Mad Angles', [538, 6.6, 57.7, 32.1], { satfat: 14.8, sugar: 3.4, sodium: 733 }, 20),
  L('apple-pie', '9300601000197', 2, 'Coles apple pie', [243, 3.2, 33.3, 10.3], { satfat: 6.6, sugar: 14.9, sodium: 196 }, 100),
  // The owner's own packs (evals/images), the ones that went wrong.
  { id: 'monarc-one-of-four', kind: 'label', file: 'monarc-almond-label.jpg', name: 'Monarc Utopia Almond', per100: { kcal: 368, protein: 3.3, carbs: 29.1, fat: 26.4, satfat: 17.5, sugar: 25.5, sodium: 55 }, serve: 75 },
  { id: 'mmc-half-pack', kind: 'label', file: 'mmc-pasta-label.jpg', text: 'I ate half the pack', name: 'My Muscle Chef pasta', per100: { kcal: 156, protein: 10, carbs: 14.6, fat: 6.2, satfat: 2.9, sugar: 2.4, fibre: 0.7, sodium: 405 }, serve: 207.5, only: true },
  // Per serving only, and how much a serving is does not stand in the photo: one serving is the amount on screen.
  L('no-serving-size', '8901719100369', 3, 'Bournvita', [161.3, 3, 29.7, 3.3], {}, null, { oneServing: true }),
];

/** kcal: right answer for what one person has of it at one time. `one`: at most so many calories, or it was the whole pack. */
const F = (id, code, n, kcal, tol, is, o = {}) => ({ id, kind: 'pack', image: off(code, n), kcal, tol, is, ...o });
export const PACKS = [
  F('maggi-single', '8901058000221', 3, 218, 0.35, /maggi/i),
  F('maggi-8-pack', '8901058000191', 1, 269, 0.35, /maggi/i, { note: '8 packs of 70 g, one eaten' }),
  F('amul-butter-front', '8901262010016', 5, 72, 0.6, /butter/i, { note: '100 g block, one spoon of it' }),
  F('taaza-1l-carton', '8901262150217', 4, 145, 0.45, /milk|taaza/i, { note: 'a litre carton, one glass of it' }),
  F('coke-zero-can', '8901262020039', 6, 1, 0, /coca|coke/i, { atMost: 6 }),
  F('pepsi-bottle', '8901262150088', 5, 220, 0.6, /pepsi/i),
  F('up-and-go-6-pack', '9300652011395', 4, 190, 0.3, /up ?(&|and) ?go/i, { note: 'six cartons of 250 ml, one drunk' }),
  F('family-apple-pie', '9300601000197', 1, 243, 0.4, /pie/i, { note: 'serves six, one slice' }),
  F('weet-bix-box', '9300652010374', 5, 107, 0.6, /weet/i, { note: 'a box, two biscuits' }),
  F('parle-g-80g', '8901719100956', 2, 210, 0.8, /parle/i, { note: '80 g pack, a few biscuits or all of it' }),
  F('oreo-box', '7622202021374', 1, 160, 0.5, /oreo/i, { note: 'a box: two or three biscuits, or one of its small packs' }),
  F('peanut-butter-jar', '9300652011609', 1, 150, 0.5, /peanut/i, { note: 'a jar, one spoon' }),
];

const N = (id, dish, kcal, grams, [protein, carbs, fat], needs) => ({ id, kind: 'plate', image: plate(dish), kcal, grams, protein, carbs, fat, tol: 0.4, needs });
export const PLATES = [
  N('chicken-salad-bowl', '1563824406', 474, 387, [39, 17, 28], [/chicken/i]),
  N('bacon-pineapple', '1563813436', 419, 242, [22, 25, 26], [/bacon/i, /pineapple/i]),
  N('pizza-chicken', '1566328831', 942, 500, [78, 86, 30], [/pizza/i, /chicken/i]),
  N('quesadilla-tuna', '1565118029', 595, 453, [81, 35, 13], [/pizza|quesadilla|flatbread/i]),
  N('corn-apple', '1558642021', 229, 421, [6, 52, 3], [/corn/i, /apple/i, /cauliflower/i]),
  N('sausage-hash', '1561737248', 699, 394, [40, 30, 46], [/sausage/i, /broccoli/i]),
  N('waffle-eggwhite', '1565884833', 498, 643, [49, 41, 13], [/waffle/i, /egg/i, /watermelon/i]),
  N('caesar-pizza', '1566844803', 250, 227, [13, 27, 11], [/pizza/i, /salad|lettuce/i]),
  N('turkey-bacon-eggwhite', '1563812570', 369, 320, [38, 11, 18], [/bacon/i, /egg/i]),
  N('almonds-corn', '1558722968', 560, 284, [21, 42, 40], [/almond/i, /corn/i]),
  N('scrambled-eggs', '1559149688', 281, 181, [23, 2, 19], [/egg/i]),
  N('salmon-rice', '1566590946', 406, 228, [42, 9, 21], [/salmon|fish/i]),
  N('fried-rice-bacon', '1564761457', 287, 223, [21, 30, 8], [/rice/i, /egg/i]),
  N('chickpeas-pizza', '1561665706', 386, 228, [18, 62, 9], [/chickpea/i, /corn/i]),
  N('bread-banana', '1561492519', 271, 206, [12, 52, 3], [/bread/i, /banana/i]),
  N('rice-couscous', '1561406817', 273, 243, [7, 58, 1], [/rice/i, /carrot/i]),
];

/** The calories of what stands in the picture (12 gulab jamuns, 18 idlis with four bowls of sambar), wide: it finds a wrong dish or a wrong size, not a small slip. */
const D = (title, needs, lo, hi) => ({ id: `wiki-${title.toLowerCase().replace(/\W+/g, '-')}`, kind: 'dish', wiki: title, needs: [needs], lo, hi });
export const DISHES = [
  D('Masala dosa', /dosa/i, 250, 800), D('Idli', /idli/i, 900, 1900), D('Samosa', /samosa/i, 600, 1500), D('Biryani', /biryani|pulao|rice/i, 300, 1100),
  D('Pav bhaji', /pav|bhaji/i, 650, 1500), D('Butter chicken', /butter chicken|chicken|curry/i, 250, 1300), D('Palak paneer', /palak|paneer|spinach/i, 500, 1000), D('Chole bhature', /bhatur|chole|chana/i, 400, 1200),
  D('Dhokla', /dhokla/i, 100, 700), D('Gulab jamun', /jamun/i, 1000, 2200), D('Vada pav', /vada/i, 200, 700),
  D('Panipuri', /puri/i, 100, 600), D('Upma', /upma|pongal/i, 250, 700), D('Dal makhani', /dal/i, 180, 650), D('Aloo paratha', /paratha/i, 200, 900),
  D('Raita', /raita/i, 40, 350), D('Jalebi', /jalebi/i, 600, 1500), D('Sushi', /sushi|roll|nigiri/i, 200, 1400), D('Hamburger', /burger/i, 250, 1300),
  D('Full breakfast', /egg/i, 400, 1500), D('Pad thai', /pad thai|noodle/i, 500, 1200), D('Croissant', /croissant/i, 180, 900), D('Fruit salad', /fruit|melon|berr|kiwi|grape/i, 50, 500),
];

/** Typed as people type. Right answers from labels, IFCT and USDA, with room for how a kitchen differs. */
const T = (text, kcal, tol, o = {}) => ({ id: `typed: ${text}`, kind: 'typed', text, kcal, tol, ...o });
export const TYPED = [
  T('2 roti, 1 katori dal and half plate rice', 550, 0.3, { needs: [/roti/i, /dal/i, /rice/i] }), T('black coffee no sugar', 4, 0, { atMost: 12 }), T('3 egg omelette with 2 slices of toast and butter', 480, 0.35),
  T('1 scoop whey protein in water', 120, 0.25), T('6 pani puri', 270, 0.5), T('10 almonds', 70, 0.25), T('chai with 2 sugar and 2 parle g', 150, 0.4), T('chiken brest 200gm grilled', 330, 0.2),
  T('150 g paneer', 440, 0.25), T('250 ml full cream milk', 160, 0.2), T('1 tablespoon peanut butter', 95, 0.25), T('kal raat ka bacha hua pizza 2 slice', 540, 0.4), T('half a 4 pack of monarc almond ice cream', 552, 0.3),
  T('one bar from a 6 pack of muesli bars', 140, 0.4), T('a glass of mango lassi', 220, 0.45), T('mcdonalds mcaloo tikki burger', 340, 0.25), T('big mac meal with medium fries and coke', 1100, 0.25), T('Lunch: paneer tikka 6 pieces, 2 butter naan', 950, 0.4),
  T('protein bar 20g protein 210 calories', 210, 0.02, { protein: 20 }), T('0.5 kg watermelon', 150, 0.25), T('1 banana and 1 apple', 200, 0.25), T('2 vada pav', 580, 0.35), T('a bowl of curd 200 g', 125, 0.35), T('subway 6 inch veggie delite', 210, 0.35),
  T('1 packet maggi with an egg', 375, 0.25), T('water 1 litre', 0, 0, { atMost: 1 }),
];

/** Then something is wrong with it: one tap on how many, or words. `right`: what the calories have to be, from those before (k) and by food. */
export const FIXES = [
  { id: 'fix: two bars, one tap', kind: 'fix', file: 'monarc-almond-front.jpg', chip: '2', right: (k) => 2 * k },
  { id: 'fix: I only had one bar', kind: 'fix', file: 'monarc-almond-front.jpg', chip: 'All 4', say: 'I only had one bar', right: (k) => k / 4 },
  { id: 'fix: 200 g, not 300', kind: 'fix', text: 'chicken biryani 300 g', say: 'it was only 200 g', right: (k) => (k * 2) / 3 },
  { id: 'fix: three roti', kind: 'fix', text: '2 roti and a bowl of dal', say: 'I had 3 roti', right: (_, by) => by(/roti/i) * 1.5 + by(/dal/i) },
  { id: 'fix: no rice', kind: 'fix', text: 'rajma, rice and curd', say: 'I left the rice', right: (_, by) => by(/rajma/i) + by(/curd|yog/i) },
  { id: 'fix: paneer, not tofu', kind: 'fix', text: '100 g tofu bhurji', say: 'it was paneer, not tofu', above: 1.3 },
];

export const NONSENSE = [
  { id: 'no-food: a bicycle', kind: 'nofood', wiki: 'Bicycle' },
  { id: 'no-food: a cat', kind: 'nofood', wiki: 'Cat' },
  { id: 'no-food: typed', kind: 'nofood', text: 'I went for a run this morning' },
];

/**
 * Workouts told in one's own words, from the card on Train to what is saved (29 December 2026). `ex`: every exercise that has to be saved,
 * by its key in src/data/workouts.ts, each set as [kg, reps or seconds]. `acts`: walks and sports with their minutes. `ago`: how many days
 * back it belongs. `say`: a correction on the check screen. `fill`: what is typed there because nobody said it.
 */
const W = (id, text, ex, o = {}) => ({ id, kind: 'told', text, ex, ...o });
const same = (n, kg, r) => Array.from({ length: n }, () => [kg, r]);
export const TOLD = [
  W('told-with-walk', 'Bench 40 kg 3 sets of 8, lat pulldown 35 kg 10 10 8, then a 20 min walk', { bench: same(3, 40, 8), pulldown: [[35, 10], [35, 10], [35, 8]] }, { acts: { Walk: 20 } }),
  W('told-spoken', 'so today I did squats fifty kg four sets of six then leg press hundred kg three sets of twelve and calf raises forty kg three sets of fifteen', { squat: same(4, 50, 6), legpress: same(3, 100, 12), calf: same(3, 40, 15) }),
  W('told-hinglish', 'aaj chest kiya, bench press 40 kg ke 3 set 8 reps, incline dumbbell 14 kg ke 3 set 10 reps', { bench: same(3, 40, 8), incline: same(3, 14, 10) }),
  W('told-yesterday', 'Yesterday I did 3 sets of 15 push-ups and a 1 minute plank', { pushup: same(3, null, 15), plank: [[null, 60]] }, { ago: 1 }),
  W('told-pounds', 'Bench 135 lbs 3x8', { bench: same(3, 61, 8) }),
  W('told-no-weight', 'Bench press 3 sets of 8 and lat pulldown 3 sets of 10', { bench: same(3, 40, 8), pulldown: same(3, 35, 10) }, { fill: { '0|all|kg': '40', '1|all|kg': '35' } }),
  W('told-corrected', 'Bench 40 kg 3 sets of 8, lat pulldown 35 kg 2 sets of 10', { bench: same(3, 40, 8), pulldown: same(2, 40, 10) }, { say: 'The pulldown was 40 kg' }),
  W('told-sport', 'Played badminton for an hour', {}, { acts: { Badminton: 60 } }),
  W('told-a-meal', '2 rotis and dal for lunch', {}),
];
