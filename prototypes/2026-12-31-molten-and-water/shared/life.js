'use strict';
/* global me, target, DISHES, clamp */
/* eslint-disable @typescript-eslint/no-unused-vars -- plain scripts on one page: the next one uses these names */
// What the three prototypes know: foods, today, six weeks of weigh-ins and a workout. Nothing here draws anything.

/* ---------- foods ----------
 * One portion of each. The numbers come from the app's own database, some of them rounded; they are for showing the
 * design, not for logging. The last text holds other words people type. */
const FOODS = [
  ['roti', 'Roti', 'roti', 73, 2.1, 12.8, 1.3, 'rotis chapati chapatis chapathi phulka', 'jain'],
  ['dal', 'Dal', 'dal', 126, 6.7, 16.5, 3.6, 'daal dhal dals', 'jain'],
  ['chai', 'Chai', 'chai', 55, 1.5, 7, 2.3, 'tea chais', 'jain'],
  ['rice', 'Rice', 'rice', 176, 3.9, 38.6, 0.3, 'chawal', 'jain'],
  ['curd', 'Curd', 'curd', 92, 5.2, 7, 4.9, 'dahi yogurt yoghurt', 'jain'],
  ['egg', 'Egg', 'eggs', 72, 6.2, 0.5, 5, 'eggs anda', 'egg'],
  ['banana', 'Banana', 'bananas', 122, 0.9, 28.6, 0.4, 'bananas kela', 'jain'],
  ['paneer', 'Paneer sabzi', 'paneer sabzi', 216, 8.6, 14.6, 13.6, 'paneer', 'jain'],
  ['chicken', 'Chicken curry', 'chicken curry', 320, 29.3, 8.4, 18.8, 'chicken', 'nonveg'],
  ['poha', 'Poha', 'poha', 338, 7.8, 48.2, 13, '', 'veg'],
  ['idli', 'Idli', 'idli', 49, 2.4, 9.5, 0.1, 'idlis idly', 'jain'],
  ['dosa', 'Masala dosa', 'masala dosa', 347, 6.9, 41.2, 16.4, 'dosa dosas', 'veg'],
  ['sambar', 'Sambar', 'sambar', 172, 8.6, 23.6, 5.4, 'sambhar', 'veg'],
  ['paratha', 'Paratha', 'paratha', 167, 2.9, 17.2, 9.5, 'parathas parantha', 'jain'],
  ['rajma', 'Rajma', 'rajma', 247, 12.3, 38, 6, '', 'veg'],
  ['chole', 'Chole', 'chole', 260, 11.5, 35, 9.3, 'chana chhole', 'veg'],
  ['aloo', 'Aloo sabzi', 'aloo sabzi', 188, 2.4, 23.6, 9.6, 'aloo potato', 'veg'],
  ['khichdi', 'Khichdi', 'khichdi', 343, 13.8, 57.3, 6.8, '', 'jain'],
  ['fish', 'Fish curry', 'fish curry', 282, 22.4, 9.7, 17, 'fish machli', 'nonveg'],
  ['biryani', 'Chicken biryani', 'chicken biryani', 312, 21.6, 40.8, 7.2, 'biryani', 'nonveg'],
  ['omelette', 'Omelette', 'omelette', 143, 6.8, 0.3, 12.9, 'omelet', 'egg'],
  ['samosa', 'Samosa', 'samosas', 310, 5.1, 33.2, 17.5, 'samosas', 'veg'],
  ['lassi', 'Lassi', 'lassi', 267, 9.2, 33.5, 10.5, '', 'jain'],
  ['chaas', 'Buttermilk', 'buttermilk', 105, 8.5, 11.7, 2.7, 'chaas', 'jain'],
  ['milk', 'Milk', 'milk', 150, 8, 12, 8, 'doodh', 'jain'],
  ['shake', 'Protein shake', 'protein shakes', 120, 24, 3, 1.5, 'whey protein shake', 'jain'],
  ['apple', 'Apple', 'apples', 122, 0.4, 29.6, 0.2, 'apples', 'jain'],
  ['papaya', 'Papaya', 'papaya', 65, 0.8, 16.2, 0.5, '', 'jain'],
  ['mango', 'Mango', 'mangoes', 126, 1.7, 31.5, 0.8, 'mangoes mangos aam', 'jain'],
  ['orange', 'Orange', 'oranges', 77, 1.4, 18.2, 0.2, 'oranges', 'jain'],
  ['almonds', 'Almonds', 'almonds', 70, 2.5, 2.6, 6, 'almond badam', 'jain'],
  ['peanuts', 'Peanuts', 'peanuts', 180, 8.4, 4.6, 15.8, 'peanut moongfali', 'jain'],
  ['bread', 'Bread', 'bread', 91, 4.4, 15.5, 1.3, 'toast slice slices', 'jain'],
].map(([id, name, many, kcal, p, c, f, also, from]) => ({ id, name, many, kcal, p, c, f, from, words: `${name.toLowerCase()} ${many} ${also}`.split(' ') }));
const food = (id) => FOODS.find((f) => f.id === id);
const EATS = { jain: ['jain'], veg: ['jain', 'veg'], egg: ['jain', 'veg', 'egg'], nonveg: ['jain', 'veg', 'egg', 'nonveg'] };
const theirs = (f) => EATS[me.diet || 'nonveg'].includes(f.from);
/** The foods somebody like this eats most, for tapping. */
const usual = (n = 9) => FOODS.filter(theirs).slice(0, n);
const HALF = '½';
/** “Roti”, “2 roti”, “½ mango”. */
const count = (f, n) => (n === 1 ? f.name : `${n === 0.5 ? HALF : n % 1 ? `${Math.floor(n)}${HALF}` : n} ${n > 1 ? f.many : f.name.toLowerCase()}`);

const AMOUNTS = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, half: 0.5, ek: 1, do: 2, teen: 3 };
/**
 * Reads “2 roti, dal and half a mango”. Gives the foods it knows with their amounts, and the word that is still being
 * typed, so that a screen can offer what begins like it.
 */
function read(text) {
  const words = text.toLowerCase().replace(/½/g, ' half ').replace(/(\d)([a-z])/g, '$1 $2').split(/[^a-z0-9.]+/).filter(Boolean),
    found = [];
  let n = null,
    rest = '';
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (/^\d+(\.\d+)?$/.test(w)) n = clamp(+w, 0.5, 12);
    else if (w in AMOUNTS) n = n === 0.5 ? n : AMOUNTS[w];
    else {
      const two = `${w} ${words[i + 1] || ''}`,
        f = FOODS.find((x) => x.name.toLowerCase() === two || x.many === two) || FOODS.find((x) => x.words.includes(w));
      if (!f) {
        if (!['and', 'with', 'of', 'bowl', 'bowls', 'cup', 'cups', 'glass', 'plate', 'aur', 'some', 'the'].includes(w)) rest = w;
        continue;
      }
      if (f.name.toLowerCase() === two || f.many === two) i++;
      const same = found.find((x) => x.food === f);
      if (same) same.n += n ?? 0;
      else found.push({ food: f, n: n ?? 1 });
      n = null;
      rest = '';
    }
  }
  return { found, rest };
}
/** Foods that begin like a word being typed. */
const like = (word) => (word ? FOODS.filter((f) => f.words.some((w) => w.startsWith(word))).slice(0, 6) : []);

/* ---------- today ---------- */
const MEALS = ['Breakfast', 'Lunch', 'Snack', 'Dinner'];
let serial = 0;
const day = { items: [], gone: null };
const portion = (f, n, meal) => ({ key: ++serial, food: f, n, meal, name: count(f, n), kcal: Math.round(f.kcal * n), p: f.p * n, c: f.c * n, f: f.f * n });
const fromDish = ([name, [kcal, p, c, f], parts], meal) => {
  const one = { id: `dish:${name}`, name, many: name.toLowerCase(), kcal, p, c, f, parts, dish: true };
  return { ...portion(one, 1, meal), name };
};
const sum = (k, list = day.items) => list.reduce((a, x) => a + x[k], 0);
const eaten = () => sum('kcal');
const plan = () => target();
const left = () => plan().kcal - eaten();
const proteinLeft = () => Math.max(0, Math.round(plan().protein - sum('p')));
const add = (items) => day.items.push(...items);
/** Another amount of something that was eaten. */
function change(item, n) {
  const i = day.items.indexOf(item);
  if (i < 0) return;
  day.items[i] = { ...portion(item.food, n, item.meal), key: item.key, name: item.food.dish ? (n === 1 ? item.food.name : `${n} × ${item.food.name}`) : count(item.food, n) };
  return day.items[i];
}
function remove(item) {
  const i = day.items.indexOf(item);
  day.gone = { item, i };
  day.items.splice(i, 1);
}
function putBack() {
  if (day.gone) day.items.splice(day.gone.i, 0, day.gone.item);
  day.gone = null;
}
/** The meal somebody would log or look for next. */
const nextMeal = () => (day.items.some((x) => x.meal === 3) ? 2 : day.items.some((x) => x.meal === 1) ? 3 : day.items.some((x) => x.meal === 0) ? 1 : 0);
/** Dishes for a meal, those that fit into what is left first, most protein for their calories first. */
const dishesFor = (meal) => {
  const room = left();
  return [...DISHES[me.diet || 'nonveg'][meal]].sort((a, b) => (a[1][0] > room) - (b[1][0] > room) || b[1][1] / b[1][0] - a[1][1] / a[1][0]);
};
/** “Tofu tikka” and “with boiled rice”. */
const twoLines = (name) => {
  const m = name.match(/^(.*?)( with |, )(.*)$/);
  return m ? [m[1], m[2] === ', ' ? `with ${m[3]}` : `with ${m[3]}`] : [name, ''];
};

/* ---------- the weeks before ---------- */
const DAYS = 43; // six weeks and today
const past = { kg: [], trend: [], kcal: [], lift: [], from: new Date() };
const dateOf = (i) => new Date(Date.now() - (DAYS - 1 - i) * 864e5);
const sayDate = (d, opt = { day: 'numeric', month: 'long' }) => d.toLocaleDateString('en-GB', opt);
/** The same six weeks every time: a steady loss with the ups and downs that every scale shows. */
function live() {
  const t = plan(),
    goal = Math.min(me.goalKg, me.kg),
    lost = Math.min(me.kg - goal, (t.pace * (DAYS - 1)) / 7),
    noise = (i) => Math.sin(i * 1.7) * 0.32 + Math.sin(i * 0.61 + 1) * 0.28 + Math.sin(i * 2.9 + 2) * 0.16;
  past.kg = Array.from({ length: DAYS }, (_, i) => Math.round((me.kg - lost * Math.pow(i / (DAYS - 1), 0.92) + noise(i)) * 10) / 10);
  let e = past.kg[0];
  past.trend = past.kg.map((v) => (e += (v - e) * 0.22));
  past.kcal = Array.from({ length: DAYS }, (_, i) => Math.round((t.kcal * (1 + noise(i + 5) * 0.16 + (i % 7 === 5 ? 0.13 : 0))) / 10) * 10);
  past.lift = Array.from({ length: 12 }, (_, i) => lifts()[0].kg - (11 - i) * 2.5 + (i % 4 === 3 ? 0 : 0));
  past.kcal[DAYS - 1] = eaten();
}
const now = () => past.trend[DAYS - 1];
const lostSoFar = () => Math.round((past.trend[0] - now()) * 10) / 10;
const perWeek = () => Math.round(((past.trend[DAYS - 15] - now()) / 2) * 10) / 10;
/** When the goal comes at this pace, as a date, or null. */
function arrival(kg = now(), pace = plan().pace) {
  if (pace < 0.05 || kg <= me.goalKg) return null;
  return new Date(Date.now() + ((kg - me.goalKg) / pace) * 7 * 864e5);
}
const one = (v) => (Math.round(v * 10) / 10).toFixed(1);

/* ---------- the workout ---------- */
const WORKOUT = 'Lower body A';
const lifts = () => {
  const m = me.sex !== 'f';
  return [
    { name: 'Barbell squat', sets: 4, reps: 8, kg: m ? 60 : 35, rest: 120, how: 'Sit down between your heels, knees in line with your toes.' },
    { name: 'Romanian deadlift', sets: 3, reps: 10, kg: m ? 50 : 30, rest: 90, how: 'Push your hips back. The bar slides down your thighs.' },
    { name: 'Leg press', sets: 3, reps: 12, kg: m ? 100 : 60, rest: 90, how: 'Lower until your hips start to lift, no further.' },
    { name: 'Calf raise', sets: 3, reps: 15, kg: m ? 40 : 25, rest: 60, how: 'Heels as low as they go, then as high as you can.' },
  ];
};
const gym = { moves: [], at: 0, set: 0, done: 0, resting: 0, over: false, began: 0 };
function startWorkout() {
  Object.assign(gym, { moves: lifts(), at: 0, set: 0, done: 0, resting: 0, over: false });
}
const move = () => gym.moves[gym.at];
const allSets = () => gym.moves.reduce((a, m) => a + m.sets, 0);
/** One set is done. Says what comes now: the same exercise, the next one, or the end. */
function setDone() {
  gym.done++;
  if (++gym.set < move().sets) return 'set';
  if (gym.at + 1 < gym.moves.length) {
    gym.at++;
    gym.set = 0;
    return 'move';
  }
  gym.over = true;
  return 'end';
}
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.ceil(s) % 60).padStart(2, '0')}`;

/** Fills in a person and a day, for somebody who jumps straight into the middle. */
function pretend() {
  me.sex ??= 'm';
  me.activity ??= 1.55;
  me.diet ??= 'veg';
  if (!day.items.length) {
    const d = DISHES[me.diet];
    add([fromDish(d[0].find((x) => x[1][0] < 560) || d[0][0], 0), portion(food('roti'), 2, 1), portion(food('dal'), 1, 1), portion(food('curd'), 1, 1), portion(food('chai'), 1, 2)]);
  }
  if (!past.kg.length) live();
  if (!gym.moves.length) startWorkout();
}
