'use strict';
/* global $, $$, ATHLETE, BOWLS, boxOf, Clock, DISCS, everyFrame, GL, Glass, lerp, LIMBS, MIRROR, onDraw, RED, rgb, ROOM, ROOM_SEEN, seen, Sharpness, SHOW, Spring, still, tween */
/* eslint-disable @typescript-eslint/no-unused-vars -- plain scripts on one page: the next one uses these names */
// The background: one quiet room in the sun. Its colour, the sun and the place of the eye glide once when another screen comes, and then
// they rest. No finger, no glass and no scrolling ever moves it. What stands in it is real enough to throw a shadow: the athlete of the
// app, and every picture on the page that has data-cast.

const RAD = Math.PI / 180;
const times = (a, m) => a.map((v) => v * m);
const byEach = (a, b, m = 1) => a.map((v, i) => v * b[i] * m);
const plus = (...l) => l.reduce((a, b) => a.map((v, i) => v + b[i]));

/**
 * What a screen looks like, as lists of numbers that can glide into those of the next one.
 * sun: where it stands [degrees to the right, degrees up]; 0 is behind the eye, 180 straight ahead. win: the window it comes through.
 * top: how bright the ground under white words may be; band: from, to and how bright between them, where no small words stand.
 */
function look({ wall, floor = wall, beam = '#fff0d8', sky = '#cfd8ff', much = 3.4, air = 0.62, at, pitch = 7, away = 110, sun = [-30, 24], aim = [0.5, 0, 10], win = [6, 8.6, 0.3, 0.02], cove = [9.5, 5], far = 30, thrown = 1, top = 0.19, band = [0, 0.001, 0], key = 0.85 }) {
  return { at, pitch: [pitch], away: [away], sun, aim, win, cove, set: [far, thrown], top: [top], band, key: [key], beam: times(rgb(beam), much), sky: times(rgb(sky), air), wall: rgb(wall), floor: rgb(floor) };
}
const between = (a, b, t) => Object.fromEntries(Object.keys(b).map((k) => [k, b[k].map((v, i) => lerp(a[k][i], v, t))]));

class Room {
  constructor(stage) {
    this.stage = stage;
    this.gl = new GL($('#back'), { alpha: false });
    this.glass = new Glass(stage, $('#glass'), (gl) => {
      const small = gl.program(ROOM_SEEN);
      return () => small.use(this.values);
    });
    this.ok = !!this.gl.g && this.glass.ok;
    Object.assign(this, { now: null, w: 0, h: 0, old: [], figures: [], casting: () => null, flood: -9, speed: 0, wave: 0.055, flow: 0.36 });
    // the athlete
    this.canvas = $('#body');
    this.on = new Spring(0, 1.5, 1);
    this.there = new Spring(0, 5, 1); // for a change of exercise
    this.there.jump(1);
    this.yaw = new Spring(0, 2.2, 1);
    this.grow = new Spring(1, 2.4, 1);
    this.ms = 0;
    if (this.ok) {
      this.room = this.gl.program(ROOM);
      this.show = this.gl.program(SHOW);
      this.mirror = this.glass.gl.program(MIRROR);
      const start = devicePixelRatio >= 2.5 ? 2 : devicePixelRatio >= 1.5 ? 2 : 1;
      this.sharp = new Sharpness([[0.34, 1, 1.25, 1.25], [0.42, 1.1, 1.6, 1.6], [0.5, 1.35, 2, 2], [0.55, 1.5, 2.5, 2.5], [0.6, 1.75, 3, 3]], start, () => this.size());
      for (const c of [this.gl.canvas, this.glass.gl.canvas]) c.addEventListener('webglcontextlost', () => stage.classList.add('flat'));
    } else stage.classList.add('flat');
    new ResizeObserver(() => this.size()).observe(stage);
    this.size();
    everyFrame((t, dt) => this.step(dt));
    onDraw((t) => this.draw(t));
  }
  size() {
    const w = this.stage.clientWidth,
      h = this.stage.clientHeight;
    if (!w || !h) return;
    Object.assign(this, { w, h });
    if (this.ok) {
      const [small, back, , front] = this.sharp?.scale ?? [0.5, 1.35, 2, 2],
        c = this.gl.canvas,
        d = Math.min(back, Math.max(1, devicePixelRatio)),
        [W, H] = [Math.round(w * d), Math.round(h * d)];
      if (c.width !== W || c.height !== H) Object.assign(c, { width: W, height: H });
      this.small = [Math.round(w * small), Math.round(h * small)];
      this.old = [];
      // while the mirror covers everything it is drawn coarser: there is no text in it
      this.glass.scale = this.flood > -3.2 ? Math.min(front, 1.25) : front;
      this.glass.size();
      this.frame();
    }
    this.onSize?.();
  }

  /* ---------- another light ---------- */
  /** The room turns into another one: once, softly, and then it rests. */
  to(next, dur = 1.15) {
    const a = this.now,
      css = this.stage.parentElement.style, // the wide window around the phone takes them too
      dark = times(next.wall, 0.16).map((v) => Math.round(255 * Math.pow(v, 1 / 2.2))),
      mid = next.wall.map((v) => Math.round(255 * Math.pow(v * 0.8, 1 / 2.2)));
    css.setProperty('--deep', `rgb(${dark})`);
    css.setProperty('--mid', `rgb(${mid})`);
    this.end = next;
    if (!a || still.matches || !dur) {
      this.now = next;
      return this.frame();
    }
    this.frame(a, next);
    tween('room', dur, (x) => (this.now = between(a, next, x)), { curve: (x) => x * x * x * (x * (6 * x - 15) + 10), end: () => this.frame() });
  }
  /** How far something at this place of the stage stands on the floor or the table, and how many pixels a decimetre has there. */
  onFloor(x, y) {
    const { at, pitch, away } = this.now,
      [s, c] = [Math.sin(pitch[0] * RAD), Math.cos(pitch[0] * RAD)],
      [u, v] = [(x - at[0]) / at[2], (at[1] - y) / at[2]],
      A = away[0],
      t = (s * A) / Math.max(1e-3, s * A - v * c),
      Y = -c * A + (v * s + c * A) * t;
    return [u * t, Y, (at[2] * A) / (A + Y * c)];
  }

  /* ---------- the athlete ---------- */
  /** Whose body it is. It is read once, beside the page. */
  async who(sex) {
    if (!this.ok || this.sex === sex) return;
    this.sex = sex;
    try {
      this.body ??= new ATHLETE.Athlete(this.canvas, Clock.manual);
      const skin = await ATHLETE.readPerson(sex === 'f' ? 'woman.json' : 'man.json', $('#reader')?.textContent);
      if (this.sex !== sex) return;
      this.body.wear(sex, skin);
      if (this.does) this.act(...this.does);
      const to = this.on.to;
      this.on.jump(0);
      this.on.to = to;
    } catch {
      this.sex = null; // without a body the room is still a room
    }
  }
  get alive() {
    return !!(this.body?.ok && this.body.who && this.body.act);
  }
  /** What the athlete does, which muscles shine, and from which side one sees it. */
  act(name, lit = [], yaw) {
    const same = this.does?.[0] === name;
    this.does = [name, lit, yaw];
    if (!this.body?.who) return;
    const change = () => {
      this.body.show(name, lit);
      this.home = yaw ?? this.body.yaw;
      this.yaw.jump(this.home);
      this.ms = 0;
      this.frame();
      this.there.to = 1;
    };
    if (same || this.on.v < 0.05 || still.matches) return change();
    this.there.to = 0;
    tween('act', 0, () => {}, { delay: 0.16, end: change });
  }
  /** The part of the stage the athlete needs, now and on the way: the canvas is never larger than that. */
  frame(...looks) {
    if (!this.alive || !this.now) return;
    const all = looks.length ? looks : [this.now],
      g = this.body.grow;
    this.body.grow = Math.max(g, this.most || 0);
    const box = [1e9, 1e9, -1e9, -1e9];
    for (const v of all)
      for (const yaw of this.turns ? [0, 45, 90, 135, 180, 225, 270, 315] : [this.home]) {
        const [l, r, d, u] = this.body.reach(v.pitch[0], v.away[0], yaw),
          [x, y, s] = v.at;
        box[0] = Math.min(box[0], x + l * s - 16);
        box[1] = Math.min(box[1], y - u * s - 16);
        box[2] = Math.max(box[2], x + r * s + 16);
        box[3] = Math.max(box[3], y - d * s + 16);
      }
    this.body.grow = g;
    const [l, t, r, b] = [Math.max(0, box[0]), Math.max(0, box[1]), Math.min(this.w, box[2]), Math.min(this.h, box[3])].map(Math.round);
    if (r - l < 8 || b - t < 8) return void (this.box = null);
    this.box = [l, t, r - l, b - t];
    this.px = Math.min(this.sharp?.scale[2] ?? 2, Math.max(1.5, devicePixelRatio));
    const c = this.canvas,
      [W, H] = [Math.round((r - l) * this.px), Math.round((b - t) * this.px)];
    if (c.width !== W || c.height !== H) Object.assign(c, { width: W, height: H });
    c.style.cssText = `left:${l}px;top:${t}px;width:${r - l}px;height:${b - t}px;opacity:${this.shown || 0}`;
    this.drawn = null;
  }

  /* ---------- one moment ---------- */
  step(dt) {
    this.speed += dt * 3.4;
    this.on.step(dt);
    this.there.step(dt);
    this.grow.step(dt);
    this.yaw.step(dt);
    if (this.on.v > 0.01 && !this.stopped) this.ms += dt * 1000;
  }
  /** The same light for whoever stands in the room. */
  light({ wall, floor, beam, sky, key }, sun) {
    const grey = (a) => a.map((c) => lerp(c, (a[0] + a[1] + a[2]) / 3, 0.3)); // skin and steel are not painted by the room, only tinted
    return {
      sun,
      beam: times(beam, key[0]),
      wall: grey(plus(byEach(wall, sky, 0.75), byEach(wall, beam, 0.12), times(sky, 0.05))),
      floor: grey(plus(byEach(floor, sky, 0.6), byEach(floor, beam, 0.14))),
      patch: grey(byEach(wall, beam, Math.max(0.25, sun[2] * 0.5 + 0.3) * 0.8)),
    };
  }
  /** Pictures on the page that stand on the table: where their shadow falls from. */
  shadows() {
    const A = [],
      B = [],
      box = this.casting(),
      { pitch, away } = this.now,
      [s, c] = [Math.sin(pitch[0] * RAD), Math.cos(pitch[0] * RAD)];
    this.slab = [0, 0, 0, 0];
    this.slabB = [1, 1, 0, 0];
    if (!box || s < 0.2) return [A, B];
    for (const el of [...$$('[data-cast]', box), $('#scale')]) {
      const v = seen(el);
      if (v < 0.02 || !el.offsetParent) continue;
      const [x, y, a, b] = boxOf(el),
        up = el._up || 0,
        [fx, fy, r, tall] = (el.dataset.cast || '').split(' ').map(Number);
      if (y - b > this.h || y + b < 0) continue;
      if (el.dataset.cast.startsWith('slab')) {
        // the scale: flat, with round corners
        const [px, py, k] = this.onFloor(x, y + b * 0.06),
          lay = (this.w && s) || 1;
        this.slab = [px, py, 0, 0.42 * ((a * 2) / k / 9.6)];
        this.slabB = [a * 0.92 / k, (b * 0.9) / k / lay, (a * 0.24) / k, v];
        continue;
      }
      // a dish seen from above: its rim is as wide as the picture, and what the picture is taller than that is how deep it is
      const R = tall ? r * a * 2 : a,
        deep = tall ? tall * a * 2 : Math.max(a * 0.16, (b * 2 - a * 2 * s) / c),
        X = tall ? x - a + fx * a * 2 : x,
        Y = (tall ? y - b + fy * b * 2 : y - b + a * s + deep * c * 0.94) + up,
        [px, py, k] = this.onFloor(X, Y),
        z = up / Math.max(0.2, c) / k,
        flat = deep < a * 0.3;
      if (A.length >= BOWLS) break;
      A.push([px, py, z + (deep / k) * 0.52, R / k]);
      B.push([(deep / k) * 0.6, 1, v * Math.max(0.25, 1 - z * 0.12), tall ? 0.86 : flat ? 0.78 : 0.56]);
    }
    return [A, B];
  }
  draw(t) {
    if (!this.ok || this.gl.lost || !this.w || !this.now) return;
    const v = this.now,
      moment = Math.floor(t * 15) / 15, // the sun creeps, fifteen small steps a second
      creep = still.matches ? 0 : 1,
      az = (v.sun[0] + creep * 2 * Math.sin(moment * 0.125)) * RAD,
      el = (v.sun[1] + creep * 0.7 * Math.sin(moment * 0.093 + 1)) * RAD,
      sun = [Math.sin(az) * Math.cos(el), -Math.cos(az) * Math.cos(el), Math.sin(el)],
      p = v.pitch[0] * RAD,
      up = [0, Math.sin(p), Math.cos(p)],
      strength = Math.max(0, Math.min(1, this.on.v)) * Math.max(0, Math.min(1, this.there.v)),
      body = this.alive && strength > 0.01,
      cam = { x: v.at[0], y: v.at[1], s: v.at[2], away: v.away[0], pitch: v.pitch[0] };
    let limbs = [],
      discs = [];
    if (body) {
      this.body.grow = this.grow.v;
      this.body.yaw = this.yaw.v;
      const shade = this.body.shade(this.ms);
      limbs = shade.limbs.map((l) => [...l.slice(0, 7), strength]);
      discs = shade.discs;
    }
    for (const f of this.figures) {
      const o = seen(f.el);
      if (o > 0.02 && f.el.offsetParent) limbs.push(...f.limbs.map((l) => [...l.slice(0, 7), o]));
    }
    const [A, B] = this.shadows(),
      list = (rows, from, to, n) => {
        const f = new Float32Array(n * 4);
        rows.slice(0, n).forEach((r, i) => f.set(r.slice(from, to), i * 4));
        return { list: 4, data: f };
      };
    this.values = {
      uRes: [this.w, this.h], uPitch: [Math.sin(p), Math.cos(p)], uAt: [...v.at, v.away[0]], uSun: sun, uBeam: v.beam, uSky: v.sky, uWall: v.wall, uFloor: v.floor, uAim: v.aim, uWin: v.win, uCove: v.cove, uSet: v.set, uTop: v.top[0], uBand: v.band,
      uLA: list(limbs, 0, 4, LIMBS), uLB: list(limbs, 4, 8, LIMBS), uBA: list(A, 0, 4, BOWLS), uBB: list(B, 0, 4, BOWLS),
      uDA: list(discs, 0, 4, DISCS), uDB: list(discs.map((d) => [0, 0, 0, 0, d[4] * strength, d[5] * strength, d[6] * strength, d[7]]), 4, 8, DISCS), uSlab: this.slab, uSlabB: this.slabB,
    }; // prettier-ignore
    const now = Object.values(this.values).flatMap((x) => (typeof x === 'number' ? [x] : x.list ? [...x.data] : x)),
      changed = now.length !== this.old.length || now.some((x, i) => Math.abs(x - this.old[i]) > 1e-4);
    if (changed) {
      this.old = now;
      const { gl } = this,
        g = gl.g,
        [w, h] = this.small;
      if (this.pic?.w !== w || this.pic?.h !== h) {
        this.pic?.free();
        this.pic = gl.target(w, h, g.RGBA16F);
      }
      gl.into(this.pic);
      this.room.use(this.values);
      gl.quad();
      gl.into(null);
      this.show.use({ uPic: { tex: this.pic.tex, unit: 0 }, uSize: [w, h], uGrain: 0.007 });
      gl.quad();
      // the same light for everything made of glass
      const dir = [-sun[0], Math.max(0.3, sun[1] * up[1] + sun[2] * up[2])],
        len = Math.hypot(...dir),
        most = Math.max(...v.wall, 0.02);
      this.glass.sun = [dir[0] / len, dir[1] / len];
      this.glass.glow = v.wall.map((c, i) => lerp(c / most, 1, 0.45) * lerp(1, rgb('#fff0d8')[i], 0.6));
      this.glass.pane = v.wall.map((c) => lerp(c / most, 1, 0.2)); // clear glass in the colour of the room, not a grey fog
      this.glass.wall = plus(byEach(v.wall, v.sky, 0.7), byEach(v.wall, v.beam, 0.12));
    }
    const o = body && this.box ? strength.toFixed(3) : '0';
    if (o !== this.shown) this.canvas.style.opacity = this.shown = o;
    if (body && this.box) {
      const key = `${this.ms} ${this.yaw.v} ${this.grow.v} ${changed}`;
      if (changed || key !== this.drawn) {
        this.body.draw(this.ms, cam, this.light(v, sun), this.box[0], this.box[1], this.px);
        this.drawn = key;
      }
    }
    this.glass.draw(t, changed);
  }

  /* ---------- the loading page ---------- */
  open(on) {
    if (!this.ok) return;
    this.flood = on ? 2.7 : -9;
    this.glass.over = on
      ? () => {
          const c = this.glass.gl.canvas;
          this.mirror.use({ uRes: [c.width, c.height], uSpeed: this.speed, uWave: this.wave, uFlow: this.flow, uFlood: this.flood, uP: { list: 3, data: new Float32Array(RED.flat()) } });
          this.glass.gl.quad();
        }
      : null;
    this.size();
  }
}
