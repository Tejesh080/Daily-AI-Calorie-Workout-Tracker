'use strict';
/* eslint-disable @typescript-eslint/no-unused-vars -- plain scripts on one page: the next one uses these names */
// The figures that get woven: one for every food, drawn like the wooden blocks that print cloth, and the patterns of
// the damask. Everything is drawn in a box of 40 by 40 and cut with the colour of the ground, which is black here.

class Block {
  constructor(x) {
    this.x = x;
    this.ink = x.fillStyle;
  }
  disc(x, y, r) {
    this.oval(x, y, r, r);
  }
  oval(x, y, a, b, turn = 0) {
    this.x.beginPath();
    this.x.ellipse(x, y, a, b, turn, 0, 7);
    this.x.fill();
  }
  path(d) {
    this.x.fill(new Path2D(d));
  }
  line(d, w = 3) {
    const { x } = this;
    x.strokeStyle = x.fillStyle;
    x.lineWidth = w;
    x.lineCap = x.lineJoin = 'round';
    x.stroke(new Path2D(d));
  }
  cut(f) {
    this.x.fillStyle = '#000';
    f();
    this.x.fillStyle = this.ink;
  }
  /** The bowl that dal, curd and curries come in. */
  bowl(top) {
    top?.();
    this.path('M3 20H37C37 28.5 32 33.5 26 35.200V38H14V35.200C8 33.5 3 28.5 3 20Z');
    this.cut(() => this.line('M7.5 26.300C14 29.2 26 29.2 32.5 26.3', 2.3));
  }
  glass(froth) {
    this.path('M9 9H31L28.5 34.500C28.3 36.8 27 38 25 38H15C13 38 11.7 36.8 11.5 34.500Z');
    this.cut(() => this.line('M10 15.500H30', 2.4));
    froth?.();
  }
}

const MOTIFS = {
  roti(d) {
    d.disc(20, 20, 17.5);
    d.cut(() => [[13, 13, 3.6, 2.6, 0.4], [26.5, 12.5, 2.6, 2.1, -0.3], [25.5, 26, 3.8, 2.8, 0.2], [13, 27, 2.6, 2.1, 0], [20, 19.5, 1.8, 1.5, 0]].forEach((o) => d.oval(...o)));
  },
  paratha(d) {
    d.disc(20, 20, 17.5);
    d.cut(() => d.line('M20 9.500A10.5 10.5 0 1 1 9.5 20C9.5 14.8 14 14.8 14.8 20A5.2 5.2 0 1 0 20 14.8', 2.5));
  },
  chilla(d) {
    d.path('M2 26A18 18 0 0 1 38 26C38 31 2 31 2 26Z');
    d.cut(() => (d.line('M6 26.500C14 28.3 26 28.3 34 26.5', 2), [[13, 19, 2], [20, 14.5, 2.2], [27, 19.5, 2], [20, 22, 1.7]].forEach((o) => d.disc(...o))));
  },
  omelette(d) {
    MOTIFS.chilla(d);
  },
  dosa(d) {
    d.path('M4 32C1 28 3 24 7 22L30 7C34 5 38 8 37 13C36.5 15 35 17 33 18L10 34C8 35.3 5.5 34.5 4 32Z');
    d.cut(() => (d.line('M10 27.500L28 15.3', 2.4), d.line('M31 11.500C32.5 11.5 33 12.5 32.5 14', 2.2)));
  },
  idli(d) {
    d.path('M1.5 24C1.5 16 6 11 12.5 11C19 11 22.5 16 22.5 24C22.5 27.5 1.5 27.5 1.5 24Z');
    d.cut(() => d.path('M15.5 31C15.5 21.5 20 16 27.5 16C35 16 40 21.5 40 31C40 36 15.5 36 15.5 31Z'));
    d.path('M17.5 31C17.5 23 21.5 18 27.7 18C34 18 38.5 23 38.5 31C38.5 34.5 17.5 34.5 17.5 31Z');
  },
  bread(d) {
    d.path('M8 35.500V19.500C2 17 3 5 13 5H27C37 5 38 17 32 19.500V35.500Z');
    d.cut(() => d.line('M13 30.500V16.500C8.5 15 10 10 14 10H26C30 10 31.5 15 27 16.500V30.500Z', 2.2));
  },
  samosa(d) {
    d.path('M20 4C21.5 4 23 5.5 24 7L37.5 30C39 33 37 35 34 35.300C25 36.5 15 36.5 6 35.300C3 35 1 33 2.5 30L16 7C17 5.5 18.5 4 20 4Z');
    d.cut(() => (d.line('M20 12L10.5 29', 2.4), d.line('M27 23C27.5 25 27.5 27 27 29', 2.4)));
  },
  egg(d) {
    d.path('M20 3C27.5 3 33.5 14 33.5 23A13.5 14 0 0 1 6.5 23C6.5 14 12.5 3 20 3Z');
    d.cut(() => d.disc(20, 23.5, 7.2));
    d.disc(20, 23.5, 4);
  },
  banana(d) {
    d.path('M7 5L11.5 4C12.5 15 20 23.5 34.5 24.500L37.5 28C30 36 14 35.5 7.5 24C4 17.5 4.5 10.5 7 5Z');
    d.cut(() => d.line('M9.5 13C11.5 21 18.5 27.8 29 28.8', 2.3));
  },
  apple(d) {
    d.path('M20 13C24 9.5 35 10 35 21C35 30 28 37.5 23.5 37.500C22 37.5 21 36.5 20 36.500S18 37.5 16.5 37.500C12 37.5 5 30 5 21C5 10 16 9.5 20 13Z');
    d.path('M20.5 10.500C20.5 5 24.5 2 30 2.500C30 7.5 26 11 20.5 10.500Z');
    d.cut(() => d.line('M11 19C11 16.5 12.5 15 14.5 15', 2.5));
  },
  pear(d) {
    d.path('M20 9C25 9 26 13.5 27 17.500C28 21.5 34 23 34 29C34 35 28 38 20 38S6 35 6 29C6 23 12 21.5 13 17.500C14 13.5 15 9 20 9Z');
    d.line('M20 9C20 6 21 4 23.5 3', 2.8);
    d.cut(() => d.line('M12 29C12 26.5 13.5 25 15.5 24', 2.5));
  },
  // the mango of the weavers
  mango(d) {
    d.path('M31 6C34.5 13 35 18 35 23C35 32 28.5 38 20 38S5 32 5 24C5 14.5 13 10 19.5 10C25 10 28.5 8.5 31 6Z');
    d.cut(() => d.path('M27.5 14C29 17 29.5 20.5 29.5 23C29.5 28.8 25.5 32.5 20 32.500S10.5 28.5 10.5 24C10.5 18.5 15 15.3 20 15.300C23.5 15.3 26 15 27.5 14Z'));
    d.oval(20, 24, 5.5, 4.6, -0.5);
    d.cut(() => d.disc(20, 24, 1.7));
  },
  orange(d) {
    d.disc(20, 20, 17.5);
    d.cut(() => [0, 1, 2, 3].forEach((k) => ((a) => d.line(`M${20 - 12 * Math.cos(a)} ${20 - 12 * Math.sin(a)}L${20 + 12 * Math.cos(a)} ${20 + 12 * Math.sin(a)}`, 2.2))((k * Math.PI) / 4 + 0.39)));
    d.disc(20, 20, 2.5);
  },
  papaya(d) {
    d.path('M20 2C29 2 34 13 34 23C34 32 28 38 20 38S6 32 6 23C6 13 11 2 20 2Z');
    d.cut(() => d.path('M20 9.500C24.5 9.5 27.5 17 27.5 23.500C27.5 28.5 24.5 32 20 32S12.5 28.5 12.5 23.500C12.5 17 15.5 9.5 20 9.500Z'));
    [[20, 16], [17.3, 21.5], [22.7, 21.5], [17.5, 27], [22.5, 27]].forEach(([x, y]) => d.disc(x, y, 1.9));
  },
  melon(d) {
    d.path('M2 13H38C38 26 30 35 20 35S2 26 2 13Z');
    d.cut(() => (d.line('M6.5 17.500C8 26 13 30.3 20 30.300S32 26 33.5 17.5', 2.1), [[14, 18.5], [20, 23.5], [26, 18.5]].forEach(([x, y]) => d.oval(x, y, 1.5, 2.3))));
  },
  berry(d) {
    d.disc(20, 24, 14);
    d.path('M12.5 13L12 3.500L17 8L20 2.500L23 8L28 3.500L27.5 13Z');
    d.cut(() => [[20, 24], [14, 22], [26, 22], [16.5, 29.5], [23.5, 29.5], [20, 17.5]].forEach(([x, y]) => d.disc(x, y, 2)));
  },
  grapes(d) {
    [[10, 15], [20, 15], [30, 15], [15, 23.5], [25, 23.5], [20, 32]].forEach(([x, y]) => d.disc(x, y, 5.2));
    d.line('M20 9V4C20 3 22 2.5 25 3', 2.8);
  },
  almonds(d) {
    for (const [x, y, a] of [[12, 13, -0.6], [28, 15, 0.7], [19, 28.5, 1.5]]) {
      d.x.save();
      d.x.translate(x, y);
      d.x.rotate(a);
      d.path('M0 -11C7 -6 8 3 0 11C-8 3 -7 -6 0 -11Z');
      d.cut(() => d.line('M0 -5V6', 1.9));
      d.x.restore();
    }
  },
  peanuts(d) {
    d.path('M5 24C1.5 31 7 38 14.5 37C20 36.3 20.5 31 24 27.500C27.5 24 34 23.5 36.5 17C39.5 9 32 2 24.5 4.500C18 6.7 18.5 12 15 15.500C11.5 19 7.5 19 5 24Z');
    d.cut(() => (d.line('M10 27C13 26 16 28 16.5 31', 2.2), d.line('M22 12C25 11 28.5 13 29 16.5', 2.2), d.line('M17 20.500L21 24', 2.2)));
  },
  dal(d) {
    d.bowl(() => d.path('M6 17.500C8 12.5 13 10.5 20 10.500S32 12.5 34 17.500Z'));
    d.cut(() => (d.line('M15 15C17 13.5 18.5 13.5 20 15', 2), d.line('M23.5 15.300L26.5 14.3', 2)));
  },
  sambar(d) {
    d.bowl(() => (d.path('M6 17.500C8 14 13 12.5 20 12.500S32 14 34 17.500Z'), d.line('M14 14L18 5', 4.6), d.line('M23.5 14L28.5 6.5', 4.6)));
  },
  curd(d) {
    d.bowl(() => d.path('M6 17.500C6 11 12 12 15 8.500C17.5 5.5 23 5 24 9C24.7 12 34 11 34 17.500Z'));
    d.cut(() => d.line('M14 14.500C18 14.5 20 13 20.5 10.5', 2));
  },
  rajma(d) {
    d.bowl(() => [[9.5, 14.5, 0.5], [20, 13, -0.4], [30.5, 14.5, 0.5], [14.5, 7.5, -0.5], [25.5, 7, 0.5]].forEach(([x, y, a]) => d.oval(x, y, 4.6, 3, a)));
  },
  chole(d) {
    d.bowl(() => [[9, 14], [20, 14], [31, 14], [14.5, 6.5], [25.5, 6.5]].forEach(([x, y]) => d.disc(x, y, 4)));
  },
  paneer(d) {
    d.bowl(() => (d.path('M7 9L14.5 7L16.5 14.500L9 16.500Z'), d.path('M19 5.500L27 4L28.5 12L20.5 13.500Z'), d.path('M28.5 14L31 8.500L36 11L34 17H27Z')));
  },
  aloo(d) {
    d.bowl(() => [[10.5, 13, 5, 4], [21, 11, 5.5, 5], [31, 14, 4.5, 3.6]].forEach((o) => d.oval(...o, 0.2)));
  },
  green(d) {
    d.bowl(() => (d.path('M7 17C3 9 9 5 13 5C17 9 17 14 14 17.500Z'), d.path('M16 17C15 9 18 4 22 2C27 6 27 12 24 17Z'), d.path('M26 17.500C25 13 28 8 34 7.500C37 11 36 15 33 17.500Z')));
  },
  rice(d) {
    d.path('M3 25.500C4 13 11 6.5 20 6.500S36 13 37 25.500Z');
    d.path('M1 28.500H39C37.5 32.5 33 35 27 35H13C7 35 2.5 32.5 1 28.500Z');
    d.cut(() => ['M12 20L14.5 17', 'M19.5 12.500L22.5 14', 'M26 20.500L28 17.5', 'M19 21.500H22'].forEach((l) => d.line(l, 2)));
  },
  biryani(d) {
    MOTIFS.rice(d);
    d.path('M14 8C14 3 19 0 24 1C25 6 20 9.5 14 8Z');
  },
  poha(d) {
    d.path('M3 25.500C4 13 11 6.5 20 6.500S36 13 37 25.500Z');
    d.path('M1 28.500H39C37.5 32.5 33 35 27 35H13C7 35 2.5 32.5 1 28.500Z');
    d.cut(() => [[12.5, 19], [20, 12.5], [27, 18.5], [19.5, 21]].forEach(([x, y]) => d.disc(x, y, 1.9)));
  },
  khichdi(d) {
    d.bowl(() => d.path('M6 17.500C7 9.5 13 5 20 5S33 9.5 34 17.500Z'));
    d.cut(() => (d.line('M20 14.500V9.5', 2), d.disc(14, 13.5, 1.6), d.disc(26, 13.5, 1.6)));
  },
  crumbs(d) {
    [[10, 19, 5], [20, 14, 6], [30, 19, 5], [15, 24, 4.5], [25, 24, 4.5]].forEach((o) => d.disc(...o));
    d.path('M1 28.500H39C37.5 32.5 33 35 27 35H13C7 35 2.5 32.5 1 28.500Z');
  },
  cubes(d) {
    d.line('M3 37L37 3', 2.4);
    for (const [x, y] of [[11.5, 28.5], [20, 20], [28.5, 11.5]]) {
      d.cut(() => d.path(`M${x - 7.5} ${y}L${x} ${y - 7.5}L${x + 7.5} ${y}L${x} ${y + 7.5}Z`));
      d.path(`M${x - 6.3} ${y - 2.5}L${x - 2.5} ${y - 6.3}L${x + 6.3} ${y + 2.5}L${x + 2.5} ${y + 6.3}Z`);
    }
  },
  sheets(d) {
    for (const [x, y] of [[20, 10], [9.5, 20], [30.5, 20], [20, 30]]) {
      d.path(`M${x - 9} ${y}L${x} ${y - 8.5}L${x + 9} ${y}L${x} ${y + 8.5}Z`);
      d.cut(() => d.disc(x, y, 1.8));
    }
  },
  chicken(d) {
    d.path('M22 3C32 1 39 9 36.5 18C34.5 25 27 28 20.5 27L13 33C13.5 36.5 10.5 38.5 8 37C7 36.5 6.5 35.5 6.3 34C4.7 33.7 3.5 33 3 32C1.5 29.5 3.5 26.5 7 27L13 19.500C12 12 15 4.5 22 3Z');
    d.cut(() => d.line('M20 9.500C22.5 7.5 26 7.5 28.5 9', 2.5));
  },
  fish(d) {
    d.path('M1.5 20C8 9 21 8 28 17L37.5 9C36 16 36 24 37.5 31L28 23C21 32 8 31 1.5 20Z');
    d.cut(() => (d.disc(9.5, 18, 2), d.line('M15.5 13C17.5 17 17.5 23 15.5 27', 2.2), d.line('M22 16.500C23 19 23 21 22 23.5', 2)));
  },
  chai(d) {
    d.path('M8 15H30L27.5 34C27.2 36.5 25.5 38 23 38H15C12.5 38 10.8 36.5 10.5 34Z');
    d.line('M30 19C36.5 18.5 36.5 28.5 28.7 28', 3.2);
    d.cut(() => d.line('M9.5 21H28.5', 2.2));
    d.line('M14.5 11C12 8 17 6 14.5 2.5', 2.6);
    d.line('M23 11C20.5 8 25.5 6 23 2.5', 2.6);
  },
  milk(d) {
    d.glass();
  },
  chaas(d) {
    d.glass(() => d.path('M12 7C12 2 18 1 22 3C22 7 17 9 12 7Z'));
  },
  lassi(d) {
    d.glass(() => d.path('M7 11C6 5 13 4 14.5 6C16 1.5 24 1.5 25.5 6C28 4 34 5 33 11Z'));
  },
  shake(d) {
    d.path('M10 13H30L28 35C27.8 37 26.5 38 25 38H15C13.5 38 12.2 37 12 35Z');
    d.path('M8 6H32V11H8Z');
    d.line('M20 6V2.5', 4.5);
    d.cut(() => (d.line('M12 20.500H19', 2.2), d.line('M12.5 26.500H19', 2.2)));
  },
};
Object.assign(MOTIFS, {
  // the sets of an exercise
  done(d) {
    d.path('M20 2L38 20L20 38L2 20Z');
  },
  now(d) {
    d.path('M20 2L38 20L20 38L2 20Z');
    d.cut(() => d.path('M20 9.5L30.5 20L20 30.5L9.5 20Z'));
    d.path('M20 14.5L25.5 20L20 25.5L14.5 20Z');
  },
  next(d) {
    d.path('M20 2L38 20L20 38L2 20Z');
    d.cut(() => d.path('M20 9.5L30.5 20L20 30.5L9.5 20Z'));
  },
});
/** Draws one figure around a place. */
function motif(x, name, cx, cy, size) {
  x.save();
  x.translate(cx - size / 2, cy - size / 2);
  x.scale(size / 40, size / 40);
  (MOTIFS[name] || MOTIFS.green)(new Block(x));
  x.restore();
}

/** Three patterns that repeat without a seam: mangoes and flowers in red, small flowers in green, a trellis in blue. */
function damask(n) {
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const x = c.getContext('2d');
  x.fillStyle = '#000';
  x.fillRect(0, 0, n, n);
  x.globalCompositeOperation = 'lighter';
  const u = n / 192,
    every = (f) => {
      for (const dx of [-192, 0, 192])
        for (const dy of [-192, 0, 192]) {
          x.save();
          x.scale(u, u);
          x.translate(dx, dy);
          f();
          x.restore();
        }
    },
    put = (d, px, py, turn, size, w) => {
      x.save();
      x.translate(px, py);
      x.rotate(turn);
      x.scale(size, Math.abs(size));
      const p = new Path2D(d);
      if (w) {
        x.lineWidth = w;
        x.stroke(p);
      } else x.fill(p, 'evenodd');
      x.restore();
    },
    flower = (px, py, r, petals = 5) => {
      for (let i = 0; i < petals; i++) {
        const a = (i / petals) * 2 * Math.PI - Math.PI / 2;
        x.beginPath();
        x.ellipse(px + Math.cos(a) * r * 0.62, py + Math.sin(a) * r * 0.62, r * 0.42, r * 0.27, a, 0, 7);
        x.fill();
      }
    };
  const KERI = 'M14 -40C24 -18 26 -4 26 6C26 24 14 34 0 34S-26 23 -26 7C-26 -12 -10 -22 2 -23C9 -23.5 13 -30 14 -40ZM8 -14C2 -14 -17 -9 -17 8C-17 19 -9 25 0 25S17 18 17 6C17 -2 15 -9 13 -16C11.5 -14.5 10 -14 8 -14Z';
  x.fillStyle = x.strokeStyle = '#f00';
  every(() => {
    for (const [px, py, way] of [[48, 52, 1], [144, 148, -1]]) {
      put(KERI, px, py, 0, way);
      flower(px, py + 7, 14, 6);
      x.beginPath();
      x.arc(px, py + 7, 3.2, 0, 7);
      x.fill();
    }
    for (const [px, py] of [[144, 48], [48, 148]]) {
      flower(px, py, 19, 6);
      put('M0 24C4 34 14 38 20 34C18 26 8 22 0 24ZM0 24C-4 34 -14 38 -20 34C-18 26 -8 22 0 24Z', px, py, 0, 1);
    }
    for (const [px, py] of [[96, 0], [0, 96], [96, 96], [0, 0]]) for (const [a, b] of [[0, 0], [9, 0], [-9, 0], [0, 9], [0, -9]]) {
      x.beginPath();
      x.arc(px + a, py + b, 2.6, 0, 7);
      x.fill();
    }
  });
  x.fillStyle = x.strokeStyle = '#0f0';
  every(() => {
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 4; j++) {
        const px = i * 48 + (j % 2 ? 24 : 0) + 12,
          py = j * 48 + 24;
        flower(px, py, 12.5, 4);
        x.beginPath();
        x.arc(px + 24, py, 2.4, 0, 7);
        x.fill();
      }
  });
  x.fillStyle = x.strokeStyle = '#00f';
  every(() => {
    for (const px of [0, 96])
      for (const way of [1, -1]) {
        x.beginPath();
        for (let y = -8; y <= 200; y += 4) x.lineTo(px + 48 + way * 46 * Math.sin((y / 192) * 2 * Math.PI * 1), y);
        x.lineWidth = 4.2;
        x.stroke();
      }
    for (const [px, py] of [[48, 0], [144, 96], [48, 96], [144, 0]]) {
      flower(px, py, 17, 6);
      put('M0 20C5 28 5 34 0 42C-5 34 -5 28 0 20Z', px, py, 0, 0.9);
      put('M0 20C5 28 5 34 0 42C-5 34 -5 28 0 20Z', px, py, Math.PI, 0.9);
    }
  });
  return c;
}
