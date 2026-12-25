// Foods someone can leave out of the app's dishes (`S.prefs.out`), because they do not like them. A dish is left out when
// its name or one of its foods has the word. That is all the app knows of a dish, so it is no help with an allergy: a
// gravy can hold curd or nuts that nothing here names, and the screen says so.

export interface LeaveOut { k: string; label: string; has: RegExp }
const food = (k: string, label: string, words: string): LeaveOut => ({ k, label, has: new RegExp(`\\b(?:${words})`, 'i') });
export const OUT: readonly LeaveOut[] = [
  food('tofu', 'Tofu and soya', 'tofu|soya|soybean'),
  food('paneer', 'Paneer', 'paneer'),
  food('curd', 'Curd', 'curd|dahi|kadhi'),
  food('milk', 'Milk', 'toned milk|buttermilk|seviyan|meetha daliya|sweet dalia|oatmeal porridge'),
  food('whey', 'Whey protein', 'whey'),
  food('sprouts', 'Sprouts', 'sprout'),
  food('mushroom', 'Mushroom', 'mushroom'),
  food('peanuts', 'Peanuts', 'peanut'),
  food('nuts', 'Almonds and walnuts', 'almond|walnut'),
  food('bhindi', 'Bhindi', 'bhindi'),
  food('karela', 'Karela', 'karela'),
  food('lauki', 'Lauki, tori and tinde', 'lauki|tori\\b|tinde'),
  food('baingan', 'Baingan', 'baingan'),
  food('capsicum', 'Capsicum', 'capsicum'),
  food('gobhi', 'Gobhi and cabbage', 'gobhi|cauliflower|cabbage'),
  food('petha', 'Petha', 'petha|cooked pumpkin'),
  food('egg', 'Egg', 'eggs?\\b|omelette|anda\\b'),
  food('chicken', 'Chicken', 'chicken'),
  food('fish', 'Fish', 'fish|tuna'),
  food('mutton', 'Mutton', 'mutton|keema matar'),
];
/** The foods of the list among anything a save can hold, each once; undefined for none. */
export function cleanOut(x: unknown): string[] | undefined {
  const ks = Array.isArray(x) ? OUT.filter((o) => x.includes(o.k)).map((o) => o.k) : [];
  return ks.length ? ks : undefined;
}
