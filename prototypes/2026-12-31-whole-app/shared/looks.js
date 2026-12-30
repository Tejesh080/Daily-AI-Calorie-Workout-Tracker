'use strict';
/* eslint-disable @typescript-eslint/no-unused-vars -- plain scripts on one page: the next one uses this */
// What a food of the app looks like, found by the words in its name.
const WORDS = [
  [/hung curd|\bcurd|raita/, 'curd'], [/shake/, 'shake'], [/milk/, 'milk'], [/lassi/, 'lassi'],
  [/idli/, 'idli'], [/dhokla|handvo/, 'sheets'], [/chilla|cheela|jowar dosa/, 'chilla'], [/dosa/, 'dosa'], [/roti|thepla|khakhra|paratha/, 'roti'],
  [/pulao|biryani/, 'biryani'], [/khichdi|dal(iy|i)a|upma/, 'khichdi'], [/rice/, 'rice'], [/poha/, 'poha'],
  [/bhurji|egg white|bhujia/, 'crumbs'], [/egg/, 'egg'], [/tikka|tandoori|roast|tawa/, 'cubes'], [/paneer|tofu/, 'paneer'], [/fish/, 'fish'], [/chicken|mutton|keema|tuna|prawn/, 'chicken'],
  [/rajma|matki|lobia|val\b/, 'rajma'], [/chickpeas|chole|beans|soy|sprouts/, 'chole'], [/dal|urad/, 'dal'],
  [/banana/, 'banana'], [/apple/, 'apple'], [/pear|guava/, 'pear'], [/papaya/, 'papaya'], [/mango/, 'mango'], [/orange/, 'orange'], [/melon/, 'melon'], [/pomegranate|tomato/, 'berry'], [/grape/, 'grapes'], [/walnut|almond|seed/, 'almonds'], [/peanut/, 'peanuts'],
];
const lookOf = (name) => WORDS.find(([w]) => w.test(name.toLowerCase()))?.[1] || 'green';
