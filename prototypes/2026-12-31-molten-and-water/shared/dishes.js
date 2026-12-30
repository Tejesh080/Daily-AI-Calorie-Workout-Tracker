'use strict';
/* eslint-disable @typescript-eslint/no-unused-vars -- plain scripts on one page: the next one uses this */
// Dishes of the app (src/data/plan.json), for each kind of eater: breakfast, lunch, snack, dinner.
// [name, [calories, protein, carbs, fat], [food, grams]…]
const DISHES = {
  veg: [
    [
      ['Paneer chilla with pomegranate', [510, 25, 61, 19], [['paneer chilla', 200], ['pomegranate', 120]]],
      ['Besan chilla with low-fat hung curd and pear', [645, 42, 97, 12], [['besan chilla', 280], ['low-fat hung curd', 200], ['pear', 200]]],
      ['Khakhra with low-fat hung curd and apple', [365, 24, 49, 8], [['khakhra', 75], ['low-fat hung curd', 200], ['apple', 140]]],
      ['Paneer chilla with stir-fried moong sprouts', [485, 29, 54, 18], [['paneer chilla', 200], ['stir-fried moong sprouts', 150]]],
      ['Rava idli with roasted soya and toned milk', [711, 42, 85, 23], [['rava idli', 180], ['roasted soya', 35], ['toned milk', 300]]],
      ['Methi thepla with roasted soya and guava', [667, 30, 83, 27], [['methi thepla', 108], ['roasted soya', 35], ['guava', 200]]],
    ],
    [
      ['Tofu bhurji with roti', [433, 39, 31, 20], [['firm tofu', 200], ['roti', 72]]],
      ['Soya chunk curry with boiled rice', [370, 30, 58, 2], [['dry soya chunks', 50], ['boiled rice', 160]]],
      ['Boiled white beans with roti', [410, 23, 73, 3], [['boiled white beans', 190], ['roti', 72]]],
      ['Quinoa khichdi with bathua bhujia', [392, 16, 41, 17], [['quinoa khichdi', 400], ['bathua bhujia', 150]]],
      ['Matar paneer with jeera pulao', [540, 20, 59, 24], [['matar paneer', 250], ['jeera pulao', 150]]],
      ['Chana dal pulao', [328, 10, 55, 6], [['chana dal pulao', 280]]],
    ],
    [
      ['Protein shake in toned milk with walnuts', [355, 36, 13, 17], [['whey protein', 35], ['toned milk', 200], ['walnuts', 15]]],
      ['Protein shake in toned milk with almonds', [488, 43, 22, 26], [['whey protein', 35], ['toned milk', 300], ['almonds', 30]]],
      ['Boiled soybeans, toned milk and muskmelon', [437, 35, 34, 20], [['boiled soybeans', 150], ['toned milk', 200], ['muskmelon', 150]]],
      ['Boiled soybeans, toned milk and guava', [509, 40, 41, 24], [['boiled soybeans', 150], ['toned milk', 300], ['guava', 100]]],
    ],
    [
      ['Tofu tikka with boiled rice', [393, 37, 29, 18], [['firm tofu', 200], ['boiled rice', 90]]],
      ['Paneer bhurji with paushtik roti', [590, 33, 43, 32], [['paneer', 120], ['paushtik roti', 150]]],
      ['Chana dal with boiled rice', [440, 16, 61, 14], [['chana dal', 300], ['boiled rice', 120]]],
      ['Boiled urad with roti and cooked bhindi', [514, 28, 91, 6], [['boiled urad', 250], ['roti', 108], ['cooked bhindi', 150]]],
      ['Boiled matki with roti and gajar methi', [518, 26, 84, 9], [['boiled matki', 250], ['roti', 72], ['gajar methi', 130]]],
    ],
  ],
  egg: [
    [
      ['Paneer chilla with toned milk', [380, 21, 33, 18], [['paneer chilla', 120], ['toned milk', 220]]],
      ['Paneer chilla with pear', [431, 20, 54, 15], [['paneer chilla', 170], ['pear', 140]]],
      ['Handvo with low-fat hung curd and boiled egg', [544, 45, 35, 24], [['handvo', 80], ['low-fat hung curd', 200], ['boiled egg', 150]]],
      ['Besan chilla with roasted soya and papaya', [581, 37, 80, 16], [['besan chilla', 280], ['roasted soya', 35], ['papaya', 100]]],
      ['Rava idli with boiled egg and papaya', [554, 32, 58, 21], [['rava idli', 135], ['boiled egg', 150], ['papaya', 100]]],
    ],
    [
      ['Soya chunk bhurji with roti', [401, 32, 55, 6], [['dry soya chunks', 50], ['roti', 108]]],
      ['Egg bhurji with boiled rice', [507, 24, 49, 24], [['egg bhurji', 190], ['boiled rice', 180]]],
      ['Anda bhujia with roti', [424, 19, 46, 18], [['anda bhujia', 200], ['roti', 108]]],
      ['Chana dal with boiled rice', [545, 18, 84, 14], [['chana dal', 300], ['boiled rice', 210]]],
      ['Tofu tikka with roti and cooked lauki', [456, 40, 37, 20], [['firm tofu', 200], ['roti', 72], ['cooked lauki', 150]]],
      ['Boiled val with roti and cooked cauliflower', [545, 29, 96, 6], [['boiled val', 250], ['roti', 108], ['cooked cauliflower', 150]]],
    ],
    [
      ['Boiled egg, toned milk and grapes', [480, 29, 34, 25], [['boiled egg', 150], ['toned milk', 270], ['grapes', 100]]],
      ['Egg white, grapes and almonds', [375, 22, 38, 16], [['egg white', 132], ['grapes', 150], ['almonds', 30]]],
      ['Protein shake in toned milk with walnuts', [355, 36, 13, 17], [['whey protein', 35], ['toned milk', 200], ['walnuts', 15]]],
      ['Protein shake in toned milk with almonds', [482, 43, 22, 26], [['whey protein', 35], ['toned milk', 290], ['almonds', 30]]],
      ['Boiled soybeans, toned milk and watermelon', [458, 36, 40, 21], [['boiled soybeans', 150], ['toned milk', 210], ['watermelon', 240]]],
      ['Boiled matki, roasted peanuts and orange', [492, 25, 55, 22], [['boiled matki', 160], ['roasted peanuts', 40], ['orange', 130]]],
    ],
    [
      ['Boiled eggs with boiled rice', [450, 28, 33, 21], [['boiled egg', 200], ['boiled rice', 120]]],
      ['Tawa paneer with boiled rice', [471, 25, 26, 30], [['paneer', 120], ['boiled rice', 90]]],
      ['Tofu curry with roti and cooked chaulai', [392, 40, 25, 19], [['firm tofu', 200], ['roti', 36], ['cooked chaulai', 150]]],
      ['Soya chunk bhurji with roti and cooked lauki', [413, 32, 58, 6], [['dry soya chunks', 50], ['roti', 108], ['cooked lauki', 80]]],
      ['Boiled lobia with roti and baingan bharta', [563, 28, 93, 9], [['boiled lobia', 250], ['roti', 108], ['baingan bharta', 80]]],
      ['Boiled val with boiled rice and tomato', [535, 26, 105, 2], [['boiled val', 250], ['boiled rice', 190], ['tomato', 100]]],
    ],
  ],
  nonveg: [
    [
      ['Paneer chilla with pomegranate', [308, 14, 40, 11], [['paneer chilla', 110], ['pomegranate', 100]]],
      ['Paneer chilla with banana', [343, 14, 46, 11], [['paneer chilla', 120], ['banana', 100]]],
      ['Khaman dhokla with egg white and papaya', [218, 18, 29, 4], [['khaman dhokla', 140], ['egg white', 132], ['papaya', 170]]],
      ['Handvo with low-fat hung curd and boiled egg', [606, 48, 45, 25], [['handvo', 110], ['low-fat hung curd', 200], ['boiled egg', 150]]],
      ['Vegetable upma with banana and guava', [549, 14, 99, 12], [['vegetable upma', 150], ['banana', 200], ['guava', 200]]],
    ],
    [
      ['Basa fish with roti', [313, 34, 26, 7], [['basa fish', 160], ['roti', 72]]],
      ['Tuna with roti and green peas', [497, 52, 59, 6], [['tuna', 200], ['roti', 108], ['green peas', 140]]],
      ['Roast chicken with roti', [545, 45, 26, 29], [['roast chicken', 200], ['roti', 72]]],
      ['Palak mutton with roti and aloo gobhi', [382, 20, 27, 21], [['palak mutton', 280], ['roti', 36], ['aloo gobhi', 80]]],
      ['Palak paneer with roti and cooked tori', [411, 15, 58, 13], [['palak paneer', 190], ['roti', 108], ['cooked tori', 80]]],
    ],
    [
      ['Protein shake in toned milk with walnuts', [355, 37, 15, 16], [['whey protein', 35], ['toned milk', 260], ['walnuts', 10]]],
      ['Protein shake in toned milk with almonds', [421, 40, 17, 23], [['whey protein', 35], ['toned milk', 190], ['almonds', 30]]],
      ['Boiled chickpeas, toned milk and guava', [581, 29, 86, 16], [['boiled chickpeas', 160], ['toned milk', 300], ['guava', 200]]],
    ],
    [
      ['Mutton yakhni with boiled rice', [396, 26, 25, 22], [['mutton yakhni', 280], ['boiled rice', 90]]],
      ['Keema matar with boiled rice', [451, 24, 39, 21], [['keema matar', 260], ['boiled rice', 90]]],
      ['Tandoori chicken with boiled rice and tomato', [524, 38, 56, 16], [['tandoori chicken', 200], ['boiled rice', 190], ['tomato', 60]]],
      ['Fish curry with roti and bathua bhujia', [445, 28, 26, 25], [['fish curry', 270], ['roti', 36], ['bathua bhujia', 80]]],
      ['Kadhai paneer with roti and cooked spinach', [342, 15, 42, 13], [['kadhai paneer', 150], ['roti', 72], ['cooked spinach', 150]]],
    ],
  ],
  jain: [
    [
      ['Rava idli with paneer and pear', [703, 36, 64, 35], [['rava idli', 135], ['paneer', 120], ['pear', 100]]],
      ['Rava daliya with paneer and papaya', [682, 33, 47, 41], [['rava daliya', 270], ['paneer', 120], ['papaya', 100]]],
      ['Sweet dalia with paneer and apple', [663, 31, 59, 34], [['sweet dalia', 150], ['paneer', 120], ['apple', 140]]],
      ['Khaman dhokla with paneer and pomegranate', [504, 27, 25, 34], [['khaman dhokla', 130], ['paneer', 120], ['pomegranate', 80]]],
      ['Poha with curd, roasted soya and guava', [588, 30, 81, 18], [['poha with curd', 210], ['roasted soya', 35], ['guava', 100]]],
    ],
    [
      ['Soya chunk masala with boiled rice', [288, 28, 40, 2], [['dry soya chunks', 50], ['boiled rice', 90]]],
      ['Tofu masala with roti and tomato', [520, 42, 47, 22], [['firm tofu', 200], ['roti', 108], ['tomato', 70]]],
      ['Plain dal with boiled rice', [395, 25, 73, 1], [['plain dal', 250], ['boiled rice', 90]]],
      ['Boiled matki with roti and tomato', [344, 20, 62, 3], [['boiled matki', 220], ['roti', 36], ['tomato', 70]]],
      ['Boiled val with boiled rice', [410, 23, 77, 2], [['boiled val', 250], ['boiled rice', 100]]],
      ['Plain rajma with roti', [409, 19, 73, 5], [['plain rajma', 150], ['roti', 108]]],
    ],
    [
      ['Boiled soybeans, toned milk and mango', [410, 33, 34, 19], [['boiled soybeans', 150], ['toned milk', 150], ['mango', 100]]],
      ['Boiled soybeans, toned milk and orange', [445, 35, 37, 20], [['boiled soybeans', 150], ['toned milk', 200], ['orange', 130]]],
      ['Low-fat hung curd, pumpkin seeds and grapes', [410, 30, 34, 19], [['low-fat hung curd', 200], ['pumpkin seeds', 30], ['grapes', 110]]],
      ['Boiled chickpeas, toned milk and grapes', [390, 17, 61, 9], [['boiled chickpeas', 120], ['toned milk', 180], ['grapes', 100]]],
    ],
    [
      ['Tawa paneer with boiled rice', [495, 26, 31, 30], [['paneer', 120], ['boiled rice', 110]]],
      ['Dalia khichdi', [418, 19, 56, 14], [['dalia khichdi', 250]]],
      ['Tofu curry with jowar dosa and cooked tori', [465, 39, 35, 22], [['firm tofu', 200], ['jowar dosa', 45], ['cooked tori', 80]]],
      ['Soya keema with boiled rice and green peas', [452, 37, 71, 2], [['dry soya chunks', 50], ['boiled rice', 130], ['green peas', 150]]],
    ],
  ],
};
