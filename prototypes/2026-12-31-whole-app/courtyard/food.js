'use strict';
/* global Shape, M4, rgb */
/* eslint-disable @typescript-eslint/no-unused-vars -- plain scripts on one page: the next one uses these names */
// Everything one can eat, as small solid things. Each is a list of [shape, kind]; one unit is about 90 pixels wide.

const at = (x = 0, y = 0, z = 0, s = 1, ry = 0, rz = 0, rx = 0) => M4.mul(M4.move(x, y, z), M4.mul(M4.turnY(ry), M4.mul(M4.turnZ(rz), M4.mul(M4.turnX(rx), Array.isArray(s) ? M4.size(...s) : M4.size(s)))));
const CLAY = '#F3E7D6',
  LEAF = '#3F7D33';
const some = (n, f) => Array.from({ length: n }, (_, i) => f(i, ((i * 0.618034) % 1) * Math.PI * 2, Math.sqrt((i + 0.5) / n)));

const Make = {
  /** A glazed bowl, its content, and pieces that lie in it. */
  bowl(hex, { bits, bit, n = 9, size = 0.055, cube, clay = CLAY } = {}) {
    const bowl = new Shape().turn([[0, 0], [0.15, 0], [0.165, 0.02], [0.15, 0.035], [0.24, 0.1], [0.325, 0.21], [0.355, 0.3], [0.37, 0.305], [0.36, 0.32], [0.335, 0.31], [0.3, 0.22], [0.21, 0.13], [0, 0.1]], rgb(clay), 36),
      inside = new Shape().turn([[0.322, 0.252], [0.24, 0.262], [0, 0.268]], rgb(hex), 28);
    if (bits)
      some(n, (i, a, r) => {
        const piece = cube ? new Shape().box([-1, -1, -1], [1, 1, 1], rgb(bits)) : new Shape().ball(1, rgb(bits), 7);
        inside.with(piece, at(Math.cos(a) * r * 0.24, 0.262 + (i % 3) * 0.008, Math.sin(a) * r * 0.24, size * (0.85 + 0.3 * ((i * 0.37) % 1)), a * 2, cube ? 0.25 : 0));
      });
    const green = new Shape();
    some(5, (i, a, r) => green.with(new Shape().ball(0.016, rgb(bit || LEAF), 4), at(Math.cos(a * 1.7 + 1) * r * 0.2, 0.275, Math.sin(a * 1.7 + 1) * r * 0.2, [1.6, 0.6, 1], a)));
    return [
      [bowl, 2],
      [bit === null ? inside : inside.with(green), 2],
    ];
  },
  glass(hex, h = 0.34, top = hex) {
    return [
      [new Shape().turn([[0, 0.02], [0.112, 0.02], [0.138 + (h - 0.34) * 0.05, h * 0.78], [0, h * 0.78]], [rgb(hex), rgb(hex), rgb(top)], 30), 0],
      [new Shape().turn([[0, 0], [0.12, 0], [0.156, h], [0.146, h], [0.114, 0.02]], rgb('#E8F1F2'), 30), 2, 0.34],
    ];
  },
  plate: (r = 0.42, hex = CLAY) => [[new Shape().turn([[0, 0], [r * 0.55, 0], [r * 0.6, 0.015], [r, 0.05], [r * 1.02, 0.056], [r, 0.066], [r * 0.62, 0.032], [0, 0.028]], rgb(hex), 44), 2]],
  heap(hex, { r = 0.27, h = 0.19, bits, n = 9 } = {}) {
    const line = [];
    for (let i = 0; i <= 9; i++) line.push([Math.cos((i / 9) * Math.PI * 0.5) * r, Math.pow(Math.sin((i / 9) * Math.PI * 0.5), 0.9) * h]);
    const s = new Shape().turn(line, rgb(hex), 30);
    if (bits) some(n, (i, a, q) => s.with(new Shape().ball(0.03, rgb(bits), 5), at(Math.cos(a) * q * r * 0.8, h * Math.sqrt(1 - q * q * 0.62), Math.sin(a) * q * r * 0.8, [1.3, 0.8, 1], a)));
    return [[s, 7]];
  },
  flat(hex, n = 1, { r = 0.34, thick = 0.028, kind = 6 } = {}) {
    const s = new Shape();
    for (let i = 0; i < n; i++) s.with(new Shape().turn([[0, 0], [r * 0.97, 0], [r, thick * 0.5], [r * 0.97, thick], [r * 0.6, thick * 1.25], [0, thick * 1.05]], rgb(hex), 34), at(Math.sin(i * 2.4) * 0.03, i * thick * 1.2, Math.cos(i * 2.4) * 0.03, 1, i * 1.3));
    return [[s, kind]];
  },
  ball(hex, { r = 0.2, tall = 1, wide = 1, stem, n = 1 } = {}) {
    const s = new Shape();
    for (let i = 0; i < n; i++) {
      const [x, z] = n === 1 ? [0, 0] : [Math.cos(i * 2.1 + 0.4) * r * 0.95, Math.sin(i * 2.1 + 0.4) * r * 0.95];
      s.with(new Shape().ball(r, rgb(hex), 20), at(x, r * tall, z, [wide, tall, 1], i));
      if (stem) s.with(new Shape().turn([[0.012, 0], [0.012, 0.07], [0, 0.07]], rgb('#5B3B1E'), 6), at(x, r * tall * 1.9, z, 1, 0, 0.25));
    }
    return [[s, 2]];
  },
  egg(n = 1) {
    const line = Array.from({ length: 17 }, (_, i) => {
        const a = (i / 16) * Math.PI;
        return [Math.sin(a) * 0.135 * (1 + 0.12 * Math.cos(a)), -Math.cos(a) * 0.175];
      }),
      s = new Shape();
    for (let i = 0; i < n; i++) s.with(new Shape().turn(line, rgb('#FBF1E0'), 26), at((i - (n - 1) / 2) * 0.25, 0.13, (i % 2) * 0.09, 1, 0.5 + i * 0.9, 1.35));
    return [[s, 2]];
  },
  banana(n = 1) {
    const s = new Shape(),
      thick = [0.018, 0.026, 0.052, 0.068, 0.074, 0.074, 0.068, 0.05, 0.028, 0.02],
      col = thick.map((_, i) => rgb(i < 1 || i > 8 ? '#5A4320' : i < 2 || i > 7 ? '#C9A62B' : '#F5C62C'));
    for (let k = 0; k < Math.min(3, n); k++) {
      const pts = thick.map((_, i) => {
        const a = -1.05 + (i / 9) * 2.1;
        return [Math.sin(a) * 0.4, 0.075 + k * 0.03, Math.cos(a) * 0.4 - 0.3 + k * 0.13];
      });
      s.tube(pts, thick, col, 12);
    }
    return [[s, 2]];
  },
  roll: () => [[new Shape().tube([[-0.5, 0.1, 0.02], [-0.46, 0.1, 0.02], [-0.2, 0.105, 0], [0.2, 0.105, 0], [0.46, 0.1, 0.02], [0.5, 0.1, 0.02]], [0.06, 0.095, 0.1, 0.1, 0.095, 0.06], rgb('#C9822F'), 18), 6]],
  samosa(n = 1) {
    const s = new Shape();
    for (let i = 0; i < Math.min(3, n); i++) s.with(new Shape().turn([[0, 0], [0.24, 0], [0.235, 0.03], [0.02, 0.33], [0, 0.335]], rgb('#CE8B38'), 3, 0.2), at((i - (Math.min(3, n) - 1) / 2) * 0.32, 0, 0, 1, 0.5 + i));
    return [[s, 6]];
  },
  cubes(hex, n = 6, size = 0.075) {
    const s = new Shape();
    some(n, (i, a, r) => s.with(new Shape().box([-size, 0, -size], [size, size * 1.7, size], rgb(hex)), at(Math.cos(a) * r * 0.2, i > n * 0.66 ? size * 1.6 : 0, Math.sin(a) * r * 0.2, 1, a)));
    return [[s, 6]];
  },
  small(hex, n = 12, long = 1.5, size = 0.045) {
    const s = new Shape();
    some(n, (i, a, r) => s.with(new Shape().ball(size, rgb(hex), 7), at(Math.cos(a) * r * 0.2, size * 0.8 + (1 - r) * 0.07, Math.sin(a) * r * 0.2, [long, 0.8, 1], a * 3)));
    return [[s, 2]];
  },
  slices(n = 1) {
    const s = new Shape();
    for (let i = 0; i < Math.min(4, n); i++) s.with(new Shape().box([-0.23, 0, -0.21], [0.23, 0.062, 0.21], rgb('#A9682E'), 't').quad([-0.23, 0.062, 0.21], [0.23, 0.062, 0.21], [0.23, 0.062, -0.21], [-0.23, 0.062, -0.21], rgb('#F0D3A0')), at(i * 0.03, i * 0.066, 0, 1, 0.35 + i * 0.25));
    return [[s, 0]];
  },
  idli(n = 1) {
    const s = new Shape();
    for (let i = 0; i < Math.min(5, n); i++) {
      const [x, y, z] = n === 1 ? [0, 0, 0] : [[-0.17, 0, 0.05], [0.17, 0, 0.05], [0, 0.07, -0.1], [0.02, 0.0, 0.26], [0, 0.15, 0.06]][i];
      s.with(new Shape().turn([[0, 0], [0.13, 0.008], [0.19, 0.045], [0.13, 0.088], [0, 0.105]], rgb('#FBF7EC'), 26), at(x, y, z));
    }
    return [[s, 0]];
  },
};
const onPlate = (parts, hex, r) => [...Make.plate(r, hex), ...parts.map(([s, k, a]) => [new Shape().with(s, at(0, 0.03, 0)), k, a])];
/** What a food looks like. `n` is how many portions. */
const LOOKS = {
  roti: (n) => Make.flat('#DDB27C', clampInt(n, 1, 6)),
  paratha: (n) => Make.flat('#D59A4E', clampInt(n, 1, 5), { r: 0.33, thick: 0.036 }),
  chilla: (n) => Make.flat('#E0A93E', clampInt(n, 1, 3), { r: 0.37, thick: 0.03 }),
  dal: () => Make.bowl('#E8A01C'),
  sambar: () => Make.bowl('#B4531A', { bits: '#E08A3C', n: 6 }),
  rajma: () => Make.bowl('#7B2A19', { bits: '#96331F', n: 12, size: 0.05 }),
  chole: () => Make.bowl('#A5642A', { bits: '#DBA75C', n: 12, size: 0.05 }),
  curd: () => Make.bowl('#FFFDF6', { bit: null, clay: '#3E6FC4' }),
  paneer: () => Make.bowl('#D66B26', { bits: '#FFF3DC', cube: true, n: 7, size: 0.05 }),
  chicken: () => Make.bowl('#B1451C', { bits: '#CB8A48', n: 6, size: 0.085 }),
  fish: () => Make.bowl('#DB7327', { bits: '#F4DEC0', n: 4, size: 0.1 }),
  khichdi: () => Make.bowl('#EBC04F'),
  green: () => Make.bowl('#5F8F3C', { bits: '#7DAA52', n: 9 }),
  chai: () => Make.glass('#B06A35', 0.32, '#CF9660'),
  milk: () => Make.glass('#FFFFFF', 0.42),
  chaas: () => Make.glass('#F8F4E6', 0.42),
  lassi: () => Make.glass('#FFF6DF', 0.5),
  shake: () => Make.glass('#8D5F41', 0.52, '#B98763'),
  rice: () => onPlate(Make.heap('#FCF7EA')),
  poha: () => onPlate(Make.heap('#F1C63A', { bits: LEAF })),
  biryani: () => onPlate(Make.heap('#E9AC45', { r: 0.31, h: 0.2, bits: '#8E3F1C' })),
  aloo: () => onPlate(Make.cubes('#E5B142', 8, 0.07)),
  omelette: () => onPlate([[new Shape().with(Make.flat('#F4C33C', 1, { r: 0.31, thick: 0.05 })[0][0]), 6]]),
  cubes: () => onPlate(Make.cubes('#E6A45C', 7, 0.07)),
  crumbs: () => onPlate(Make.heap('#EBC078', { r: 0.25, h: 0.14, bits: LEAF, n: 6 })),
  sheets: () => onPlate(Make.cubes('#F2CB45', 6, 0.085)),
  egg: (n) => Make.egg(clampInt(n, 1, 3)),
  banana: (n) => Make.banana(clampInt(n, 1, 3)),
  idli: (n) => Make.idli(clampInt(n, 1, 5)),
  dosa: () => Make.roll(),
  samosa: (n) => Make.samosa(clampInt(n, 1, 3)),
  bread: (n) => Make.slices(clampInt(n, 1, 4)),
  apple: (n) => Make.ball('#C4232B', { r: 0.19, tall: 0.92, stem: true, n: clampInt(n, 1, 3) }),
  orange: (n) => Make.ball('#F07F1A', { r: 0.18, n: clampInt(n, 1, 3) }),
  mango: (n) => Make.ball('#F7A61F', { r: 0.18, wide: 1.35, tall: 0.95, stem: true, n: clampInt(n, 1, 3) }),
  papaya: () => Make.ball('#EF8B36', { r: 0.2, wide: 1.5 }),
  pear: () => Make.ball('#B7BE45', { r: 0.18, tall: 1.2, stem: true }),
  melon: () => Make.ball('#4E8B3E', { r: 0.25, tall: 0.95 }),
  berry: () => Make.ball('#B02338', { r: 0.19, tall: 0.95, stem: true }),
  grapes: () => onPlate(Make.small('#7A3E86', 14, 1, 0.052), CLAY, 0.32),
  almonds: () => onPlate(Make.small('#9A5A2C'), CLAY, 0.3),
  peanuts: () => onPlate(Make.small('#D3A062'), CLAY, 0.3),
};
const clampInt = (v, a, b) => Math.min(b, Math.max(a, Math.ceil(v)));
