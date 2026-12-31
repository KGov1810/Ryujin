import type { Rarity } from '@ryujin/sim';
import { isCalm } from '../scene/motion.ts';
import { pieces, shell } from './hatch-pieces.ts';
import type { PieceName, Point } from './hatch-pieces.ts';
import { clamp, CORE, dragonAt, easeOut, EYE, flights, girthOf, hatchAt, JOINTS, luckOf, MEDAL, mix, shardAt, smooth, waits } from './hatch-shots.ts';
import type { Hatch } from './hatch-shots.ts';
import { lightsOf } from './summon-texts.ts';

type Colour = readonly [number, number, number];
type Sheet = HTMLCanvasElement;
type Picture = HTMLImageElement | Sheet;

interface Halo {
  sheet: Sheet;
  margin: number;
}

interface Dye {
  tone: Colour;
  room: Sheet | null;
  cracks: { core: Sheet; halo: Halo }[];
  open: { core: Sheet; halo: Halo } | null;
  ball: Sheet;
  pale: Sheet;
}

interface Spot {
  x: number;
  y: number;
  scale: number;
  depth: number;
}

export interface Origin {
  x: number;
  y: number;
  height: number;
}

interface Link {
  joint: number;
  from: Spot;
  dx: number;
  dy: number;
  length: number;
  lean: number;
  width: number;
}

const WIDTH = 1000;
const HEIGHT = 1704;
const MEDAL_LEVEL = 0.335;
const PIVOT = [500, 613] as const;
const EGG = { x: 500, y: 640, height: 567 } as const;
const EGG_FOOT = 960;
const NIGHT = '#0a0712';
const EDGE = 130;
const RIM = 0.7;
const SHARPEST = 2;
const LIGHTEST = 1.3;
const SLOW = 22;
const WATCHED = 30;
const PAUSE = 250;
const STILL = 2600;
const ARRIVAL = 1000;
const MELT = 420;
const LEAP = 120;
const VIEW = 160;
const VIEWS = 8;
const SEAL_ROW = 10;
const BEAM_DEFINITION = 1 / 6;
const GLOW_DEFINITION = 1 / 8;
const SMOKE_TIPS: readonly Point[] = [[-1.36, -1.02, -0.8], [1.36, -1.02, -0.8]];
const CRACKS = ['crack-1', 'crack-2', 'crack-3', 'crack-4', 'crack-5'] as const;

const tones: Readonly<Record<Rarity, Colour>> = { common: [195, 204, 218], uncommon: [111, 214, 124], rare: [95, 176, 255], epic: [182, 121, 255], legendary: [255, 201, 58] };

const css = ([red, green, blue]: Colour, alpha = 1): string => `rgba(${Math.round(red)},${Math.round(green)},${Math.round(blue)},${alpha})`;
const each = (colour: Colour, change: (value: number, index: number) => number): Colour => [change(colour[0], 0), change(colour[1], 1), change(colour[2], 2)];
const whiten = (colour: Colour, share: number): Colour => each(colour, (value) => mix(value, 255, share));

function createSheet(width: number, height: number): Sheet {
  return Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(width)), height: Math.max(1, Math.round(height)) });
}

const penOf = (sheet: Sheet): CanvasRenderingContext2D => sheet.getContext('2d')!;

function dye(picture: Picture, tone: Colour): Sheet {
  const sheet = createSheet(picture.width, picture.height);
  const pen = penOf(sheet);
  pen.drawImage(picture, 0, 0);
  pen.globalCompositeOperation = 'multiply';
  pen.fillStyle = css(tone);
  pen.fillRect(0, 0, sheet.width, sheet.height);
  pen.globalCompositeOperation = 'destination-in';
  pen.drawImage(picture, 0, 0);
  return sheet;
}

function spreadLight(picture: Sheet, shrink: number): Halo {
  const margin = shrink * 3;
  const sheet = createSheet((picture.width + 2 * margin) / shrink, (picture.height + 2 * margin) / shrink);
  const pen = penOf(sheet);
  let source = picture;
  while (source.width > (picture.width / shrink) * 2) {
    const half = createSheet(source.width / 2, source.height / 2);
    penOf(half).drawImage(source, 0, 0, half.width, half.height);
    source = half;
  }
  pen.globalAlpha = 0.25;
  for (const [x, y] of [[-0.7, 0], [0.7, 0], [0, -0.7], [0, 0.7]] as const) pen.drawImage(source, 3 + x, 3 + y, picture.width / shrink, picture.height / shrink);
  return { sheet, margin };
}

function createBall(tone: Colour): Sheet {
  const sheet = createSheet(64, 64);
  const pen = penOf(sheet);
  const light = pen.createRadialGradient(32, 32, 0, 32, 32, 32);
  light.addColorStop(0, css(tone));
  light.addColorStop(0.35, css(tone, 0.45));
  light.addColorStop(1, css(tone, 0));
  pen.fillStyle = light;
  pen.fillRect(0, 0, 64, 64);
  return sheet;
}

function createSpirit(picture: Picture, tone: Colour): Sheet {
  const sheet = createSheet(picture.width / 2, picture.height / 2);
  const pen = penOf(sheet);
  pen.drawImage(picture, 0, 0, sheet.width, sheet.height);
  const image = pen.getImageData(0, 0, sheet.width, sheet.height);
  const deep = each(tone, (value, index) => value * [0.62, 0.46, 0.42][index]!);
  const hot = whiten(tone, 0.88);
  for (let at = 0; at < image.data.length; at += 4) {
    const light = image.data[at]! / 255;
    for (const channel of [0, 1, 2] as const) image.data[at + channel] = light < 0.62 ? mix(deep[channel], tone[channel], clamp((light - 0.3) / 0.28)) : mix(tone[channel], hot[channel], (light - 0.62) / 0.38);
  }
  pen.putImageData(image, 0, 0);
  return sheet;
}

const SLOPE = Math.hypot(EYE[1], 0.22 - EYE[2]);
const AHEAD = [-EYE[1] / SLOPE, (0.22 - EYE[2]) / SLOPE] as const;
const LENS = HEIGHT / 2 / Math.tan((19 * Math.PI) / 180);

function project([x, y, z]: Point): Spot {
  const [away, above] = [y - EYE[1], z - EYE[2]];
  const depth = Math.max(0.35, away * AHEAD[0] + above * AHEAD[1]);
  const scale = LENS / depth;
  return { x: WIDTH / 2 + (x - EYE[0]) * scale, y: HEIGHT / 2 - (above * AHEAD[0] - away * AHEAD[1]) * scale, scale, depth };
}

const HEART = project(CORE);
const HOME = project(MEDAL);

export class HatchScene {
  private readonly canvas: Sheet;
  private readonly pen: CanvasRenderingContext2D;
  private readonly pictures = new Map<PieceName, HTMLImageElement>();
  private readonly dyes = new Map<Rarity, Dye>();
  private readonly spirits = new Map<Rarity, Sheet>();
  private readonly smoke = createBall([168, 176, 214]);
  private readonly white = createBall([255, 255, 255]);
  private readonly beams = createSheet(1, 1);
  private readonly body = createSheet(1, 1);
  private readonly aura = createSheet(1, 1);
  private distant: Sheet | null = null;
  private rarity: Rarity = 'common';
  private pace = 1;
  private start = 0;
  private frame = 0;
  private last = 0;
  private waited: number[] = [];
  private definition = SHARPEST;
  private base = new DOMMatrix();
  private view = new DOMMatrix();
  private isStill = false;
  private origin: Origin | null = null;
  private past: { sheet: Sheet; since: number } | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.pen = canvas.getContext('2d', { alpha: false })!;
    new ResizeObserver(() => {
      this.resize();
      if (this.frame > 0) this.draw(this.time);
    }).observe(canvas);
  }

  async load(rarities: readonly Rarity[]): Promise<void> {
    const missing = (Object.keys(pieces) as PieceName[]).filter((name) => !this.pictures.has(name));
    await Promise.all(missing.map(async (name) => {
      const picture = new Image();
      picture.src = `./souls/hatch/${name}.webp`;
      await picture.decode().then(() => this.pictures.set(name, picture), () => undefined);
    }));
    if (missing.length > 0) for (const made of [this.dyes, this.spirits]) made.clear();
    const shards = this.pictures.get('shards');
    if (shards && !this.distant) {
      this.distant = createSheet(shards.width / 4, shards.height / 4);
      penOf(this.distant).drawImage(shards, 0, 0, this.distant.width, this.distant.height);
    }
    for (const colour of new Set(rarities.flatMap(lightsOf))) if (!this.dyes.has(colour)) this.dyes.set(colour, this.prepare(colour));
    const dragon = this.pictures.get('dragon');
    for (const rarity of rarities) if (dragon && !this.spirits.has(rarity)) this.spirits.set(rarity, createSpirit(dragon, tones[rarity]));
    if (this.isStill) this.draw(this.finish);
  }

  play(rarity: Rarity, pace: number, origin: Origin | null = null): void {
    this.run(rarity, pace, 0);
    this.origin = origin;
  }

  land(rarity: Rarity): void {
    if (!isCalm()) return this.run(rarity, 1, waits[rarity] + flights[rarity]);
    this.halt();
    this.rarity = rarity;
    this.isStill = true;
    this.resize();
  }

  rest(): void {
    this.halt();
    this.forgetPast();
  }

  stop(): void {
    this.rest();
    this.canvas.width = 1;
  }

  private halt(): void {
    window.cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.isStill = false;
    this.origin = null;
  }

  private keepPast(): void {
    this.forgetPast();
    const sheet = createSheet(this.canvas.width, this.canvas.height);
    penOf(sheet).drawImage(this.canvas, 0, 0);
    this.past = { sheet, since: performance.now() };
  }

  private forgetPast(): void {
    if (this.past) this.past.sheet.width = 1;
    this.past = null;
  }

  private get time(): number {
    return (performance.now() - this.start) / this.pace;
  }

  private get finish(): number {
    return waits[this.rarity] + flights[this.rarity] + STILL;
  }

  private run(rarity: Rarity, pace: number, from: number): void {
    if (this.frame > 0 && (rarity !== this.rarity || Math.abs(this.time - from) > LEAP)) this.keepPast();
    this.halt();
    this.rarity = rarity;
    this.pace = pace;
    this.start = performance.now() - from * pace;
    this.last = 0;
    this.waited = [];
    this.resize();
    const step = (): void => {
      this.frame = window.requestAnimationFrame(step);
      const now = performance.now();
      this.watch(now - this.last);
      this.last = now;
      this.draw(this.time);
    };
    step();
  }

  private watch(wait: number): void {
    if (wait > PAUSE || this.definition === LIGHTEST) return;
    this.waited.push(wait);
    if (this.waited.length < WATCHED) return;
    const average = this.waited.reduce((sum, value) => sum + value, 0) / WATCHED;
    this.waited = [];
    if (average <= SLOW) return;
    this.definition = LIGHTEST;
    this.resize();
  }

  private resize(): void {
    const { clientWidth: width, clientHeight: height } = this.canvas;
    if (width === 0 || height === 0) return;
    const sharpness = Math.min(this.definition, window.devicePixelRatio || 1);
    const style = getComputedStyle(this.canvas);
    const middle = Number.parseFloat(style.objectPosition.split(' ')[0] ?? '') / 100;
    const level = Number.parseFloat(style.objectPosition.split(' ')[1] ?? '') / 100;
    const tall = Math.max((height * level) / MEDAL_LEVEL, (height * (1 - level)) / (1 - MEDAL_LEVEL));
    const scale = (tall / HEIGHT) * sharpness;
    const wide = [Math.round(width * sharpness), Math.round(height * sharpness)] as const;
    if (this.canvas.width !== wide[0] || this.canvas.height !== wide[1]) [this.canvas.width, this.canvas.height] = wide;
    this.fit(this.body, 1);
    this.fit(this.aura, GLOW_DEFINITION);
    this.fit(this.beams, BEAM_DEFINITION);
    this.base = new DOMMatrix([scale, 0, 0, scale, wide[0] * middle - (WIDTH / 2) * scale, wide[1] * level - HEIGHT * MEDAL_LEVEL * scale]);
    if (this.isStill) this.draw(this.finish);
  }

  private fit(sheet: Sheet, definition: number): void {
    const [width, height] = [Math.max(1, Math.round(this.canvas.width * definition)), Math.max(1, Math.round(this.canvas.height * definition))];
    if (sheet.width !== width || sheet.height !== height) [sheet.width, sheet.height] = [width, height];
  }

  private prepare(colour: Rarity): Dye {
    const tone = tones[colour];
    const hot = whiten(tone, 0.62);
    const room = this.pictures.get('room-light');
    const open = this.pictures.get('egg-open-light');
    const cracks = CRACKS.flatMap((name) => {
      const picture = this.pictures.get(name);
      return picture ? [{ core: dye(picture, hot), halo: spreadLight(dye(picture, tone), 8) }] : [];
    });
    return {
      tone,
      room: room ? dye(room, tone) : null,
      cracks: cracks.length === CRACKS.length ? cracks : [],
      open: open ? { core: dye(open, hot), halo: spreadLight(dye(open, hot), 16) } : null,
      ball: createBall(tone),
      pale: createBall(whiten(tone, 0.5)),
    };
  }

  private draw(time: number): void {
    this.paint(time);
    this.melt();
  }

  private melt(): void {
    if (!this.past) return;
    const share = smooth(0, MELT, performance.now() - this.past.since);
    if (share >= 1) return this.forgetPast();
    this.pen.setTransform();
    this.lay(this.past.sheet, 1 - share);
  }

  private approach(share: number): DOMMatrix {
    const { origin, base, canvas } = this;
    if (!origin || share >= 1) return base;
    const sharpness = canvas.width / (canvas.clientWidth || canvas.width);
    const home = base.transformPoint(EGG);
    const scale = mix((origin.height * sharpness) / (EGG.height * base.a), 1, share);
    return new DOMMatrix().translate(mix(origin.x * sharpness, home.x, share), mix(origin.y * sharpness, home.y, share)).scale(scale).translate(-home.x, -home.y).multiply(base);
  }

  private paint(time: number): void {
    const { pen, canvas } = this;
    const state = hatchAt(time, this.rarity);
    const near = this.isStill ? 1 : state.near;
    const arrived = this.origin ? smooth(0, ARRIVAL, time) : 1;
    this.view = this.approach(arrived).translate(PIVOT[0] * (1 - near), PIVOT[1] * (1 - near)).scale(near);
    pen.setTransform();
    pen.globalAlpha = 1;
    pen.globalCompositeOperation = 'source-over';
    pen.fillStyle = NIGHT;
    pen.fillRect(0, 0, canvas.width, canvas.height);
    pen.setTransform(this.view);
    const lights = this.lightsAt(state);
    this.drawRoom(state, lights, arrived);
    this.drawGlow(time, state, lights);
    this.drawSmoke(time, state);
    if (state.burst < 0) this.drawEgg(state, lights);
    this.put('petals', undefined, smooth(0.2, 1, arrived));
    if (state.seal > 0) this.drawSeal(state.seal);
    if (state.burst < 0) return;
    this.drawShards(state.burst, false);
    this.drawDragon(time, state);
    this.drawShards(state.burst, true);
    this.drawSparks(state.burst);
    if (this.rarity === 'legendary' && !this.isStill) this.drawRain(time, state.burst);
  }

  private lightsAt({ colour, before, blend }: Hatch): [Dye, number][] {
    const [now, then] = [colour, before].map((rarity) => (rarity ? this.dyes.get(rarity) : undefined));
    const lights: [Dye, number][] = [];
    if (now) lights.push([now, before ? blend : 1]);
    if (then && blend < 1) lights.push([then, 1 - blend]);
    return lights;
  }

  private put(name: PieceName, picture: Picture | undefined = this.pictures.get(name), alpha = 1, margin = 0): void {
    if (!picture || alpha <= 0) return;
    const [x, y, width, height] = pieces[name];
    this.pen.globalAlpha = Math.min(1, alpha);
    this.pen.drawImage(picture, x - margin, y - margin, width + 2 * margin, height + 2 * margin);
    this.pen.globalAlpha = 1;
  }

  private shine(ball: Sheet, x: number, y: number, radius: number, alpha: number): void {
    if (radius <= 0 || alpha <= 0.004) return;
    this.pen.globalAlpha = Math.min(1, alpha);
    this.pen.drawImage(ball, x - radius, y - radius, 2 * radius, 2 * radius);
    this.pen.globalAlpha = 1;
  }

  private drawRoom({ lanterns, glow }: Hatch, lights: [Dye, number][], arrived: number): void {
    const { pen } = this;
    this.put('room');
    pen.fillStyle = `rgba(8,6,20,${0.62 * (1 - lanterns)})`;
    pen.fillRect(0, 0, WIDTH, HEIGHT);
    pen.globalCompositeOperation = 'lighter';
    for (const [{ room }, share] of lights) if (room) this.put('room-light', room, clamp(glow * 0.7) * share);
    pen.globalCompositeOperation = 'source-over';
    for (const [edge, inside] of [[0, EDGE], [WIDTH, WIDTH - EDGE]] as const) {
      const fade = pen.createLinearGradient(edge, 0, inside, 0);
      fade.addColorStop(0, NIGHT);
      fade.addColorStop(1, 'rgba(10,7,18,0)');
      pen.fillStyle = fade;
      pen.fillRect(Math.min(edge, inside) - (edge === 0 ? 2 : 0), 0, EDGE + 2, HEIGHT);
    }
    if (arrived >= 1) return;
    const rim = pen.createLinearGradient(0, HEIGHT, 0, HEIGHT * RIM);
    rim.addColorStop(0, NIGHT);
    rim.addColorStop(1, 'rgba(10,7,18,0)');
    pen.fillStyle = rim;
    pen.fillRect(-2, HEIGHT * RIM, WIDTH + 4, HEIGHT * (1 - RIM) + 2);
    pen.fillStyle = NIGHT;
    pen.globalAlpha = 1 - smooth(0.2, 1, arrived);
    pen.fillRect(-2, -2, WIDTH + 4, HEIGHT + 4);
    pen.globalAlpha = 1;
  }

  private drawGlow(time: number, { burst, glow, strain, hush }: Hatch, lights: [Dye, number][]): void {
    const { pen } = this;
    const { x, y, scale } = HEART;
    pen.globalCompositeOperation = 'lighter';
    if (burst < 0) {
      for (const [{ ball }, share] of lights) this.shine(ball, x, y, scale * (1.5 + glow * 1.1), clamp(glow * 0.42) * share);
      const force = strain * (1 - hush);
      this.drawBeams(x, y, scale * 3.4 * force, 0.34 * force, 9, time / 2600);
      return;
    }
    const flight = flights[this.rarity];
    const [light] = lights;
    const tone = tones[this.rarity];
    const share = smooth(0, flight, burst);
    const [atX, atY] = [mix(x, HOME.x, share), mix(y, HOME.y, share)];
    if (light) this.shine(light[0].ball, atX, atY, scale * (2.4 + 2.2 * Math.exp(-burst / 400)), 0.42 + 0.5 * Math.exp(-burst / 300));
    this.drawBeams(atX, atY, scale * 5.2, Math.max(0.62 * smooth(flight - 500, flight + 200, burst), 0.6 * Math.exp(-burst / 420)), 14, time / 4200);
    const pillar = smooth(40, 260, burst) * (1 - smooth(1500, 2300, burst)) * 0.75;
    if (this.rarity === 'legendary' && pillar > 0) {
      const half = scale * 0.62;
      const column = pen.createLinearGradient(x - half, 0, x + half, 0);
      column.addColorStop(0, css(tone, 0));
      column.addColorStop(0.5, css(whiten(tone, 0.55), pillar));
      column.addColorStop(1, css(tone, 0));
      pen.fillStyle = column;
      pen.fillRect(x - half, -HEIGHT, 2 * half, HEIGHT + y + scale * 0.7);
    }
    const age = burst / 620;
    if (age >= 1) return;
    for (const [delay, thickness] of [[0, 0.16], [0.16, 0.06]] as const) {
      const reach = easeOut(age - delay);
      pen.strokeStyle = css(whiten(tone, 0.5), (1 - age) * 0.8);
      pen.lineWidth = scale * thickness * (1 - age);
      pen.beginPath();
      pen.ellipse(x, y + scale * 0.5, scale * 3.2 * reach, scale * 0.95 * reach, 0, 0, 2 * Math.PI);
      pen.stroke();
    }
  }

  private drawBeams(x: number, y: number, reach: number, alpha: number, count: number, turn: number): void {
    if (alpha <= 0.01) return;
    const pen = penOf(this.beams);
    const tone = tones[this.rarity];
    pen.setTransform();
    pen.clearRect(0, 0, this.beams.width, this.beams.height);
    pen.setTransform(new DOMMatrix().scale(BEAM_DEFINITION).multiply(this.view));
    const light = pen.createRadialGradient(x, y, reach * 0.05, x, y, reach * 0.9);
    light.addColorStop(0, css(whiten(tone, 0.4), 0.8));
    light.addColorStop(1, css(tone, 0));
    pen.fillStyle = light;
    for (let beam = 0; beam < count; beam++) {
      const half = 0.07 + 0.09 * luckOf(beam + 3);
      const angle = turn * (beam % 2 ? 1 : -0.7) + (beam / count) * 2 * Math.PI + luckOf(beam);
      for (const [spread, strength] of [[1.35, 0.35], [1, 0.4], [0.6, 0.4]] as const) {
        pen.globalAlpha = strength;
        pen.beginPath();
        pen.moveTo(x, y);
        pen.arc(x, y, reach, angle - half * spread, angle + half * spread);
        pen.fill();
      }
    }
    pen.globalAlpha = 1;
    this.lay(this.beams, alpha);
  }

  private lay(sheet: Sheet, alpha: number): void {
    const { pen, canvas } = this;
    pen.setTransform();
    pen.globalAlpha = Math.min(1, alpha);
    pen.drawImage(sheet, 0, 0, canvas.width, canvas.height);
    pen.globalAlpha = 1;
    pen.setTransform(this.view);
  }

  private drawSmoke(time: number, { burst }: Hatch): void {
    const blown = burst > 0 ? easeOut(burst / 700) : 0;
    SMOKE_TIPS.forEach(([x, y, z], tip) => {
      for (let puff = 0; puff < 16; puff++) {
        const age = ((time + 4000 + puff * 225 + tip * 777) % 3600) / 3600;
        const drift = Math.sin(age * 7 + time / 900 + tip) * 0.16 * age + Math.sign(x) * blown * 1.4;
        const spot = project([x + drift, y, z + age * 1.9]);
        this.shine(this.smoke, spot.x, spot.y, spot.scale * (0.05 + 0.24 * age), 0.15 * Math.sin(Math.PI * Math.min(1, age * 1.15)) * (1 - blown * 0.7));
      }
    });
    this.pen.globalCompositeOperation = 'source-over';
  }

  private drawEgg({ tilt, swell, strain, hush, cracks, seal }: Hatch, lights: [Dye, number][]): void {
    const { pen } = this;
    const light = 1 - 0.55 * hush;
    const gap = strain * (1 - 0.55 * hush);
    const opened = this.pictures.has('egg-open') ? smooth(0.05, 0.4, gap) : 0;
    pen.save();
    pen.translate(WIDTH / 2, EGG_FOOT);
    pen.rotate((tilt * Math.PI) / 180);
    pen.scale(swell, swell);
    pen.translate(-WIDTH / 2, -EGG_FOOT);
    if (opened < 1) this.put('egg');
    this.put('egg-open', undefined, opened);
    const newest = cracks.findLastIndex((crack) => crack > 0);
    for (const step of [newest - 1, newest]) {
      if (step < 0 || (step < newest && cracks[newest]! >= 1)) continue;
      const strength = (step === newest ? cracks[newest]! : 1) * light;
      for (const [dyed, share] of lights) {
        const crack = dyed.cracks[step];
        if (crack) this.glaze(CRACKS[step]!, crack, strength * share);
      }
    }
    const [now] = lights;
    if (now?.[0].open) this.glaze('egg-open-light', now[0].open, smooth(0.2, 0.7, gap) * light);
    this.put('band');
    if (seal < 0) this.put('seal');
    pen.restore();
  }

  private glaze(name: PieceName, { core, halo }: { core: Sheet; halo: Halo }, alpha: number): void {
    this.pen.globalCompositeOperation = 'lighter';
    this.put(name, halo.sheet, alpha, halo.margin);
    this.pen.globalCompositeOperation = 'source-over';
    this.put(name, core, alpha);
  }

  private drawSeal(time: number): void {
    if (time >= 900) return;
    const seconds = time / 1000;
    for (const [half, side] of [-1, 1].entries()) {
      const spot = project([side * (0.2 + 1.5 * seconds), -1.1 - 0.7 * seconds, 1.04 + 1.5 * seconds - 4.6 * seconds * seconds]);
      this.drawChip(this.pictures.get('shards'), VIEW, Math.floor(seconds * 13) % VIEWS, SEAL_ROW + half, spot, spot.scale * 1.2, side * seconds * 2, 1 - smooth(650, 900, time));
    }
  }

  private drawChip(sheet: Picture | null | undefined, view: number, column: number, row: number, { x, y }: Spot, size: number, turn: number, alpha: number): void {
    if (!sheet) return;
    const { pen } = this;
    pen.save();
    pen.globalAlpha = alpha;
    pen.translate(x, y);
    pen.rotate(turn);
    pen.drawImage(sheet, column * view, row * view, view, view, -size / 2, -size / 2, size, size);
    pen.restore();
  }

  private drawShards(burst: number, isFront: boolean): void {
    if (burst >= 1300) return;
    const flying = shell.map(({ at, row }, index) => {
      const shard = shardAt(at, index, burst, this.rarity);
      return { ...shard, row, spot: project(shard.at) };
    });
    for (const { turn, fade, row, spot } of flying.sort((a, b) => b.spot.depth - a.spot.depth)) {
      const size = spot.scale * 1.5;
      if (fade <= 0 || size > WIDTH * 1.2 || spot.depth < 9.5 !== isFront) continue;
      const isBlurred = spot.depth < 4.4;
      const column = ((Math.floor((turn / (2 * Math.PI)) * VIEWS) % VIEWS) + VIEWS) % VIEWS;
      this.drawChip(isBlurred ? this.distant : this.pictures.get('shards'), isBlurred ? VIEW / 4 : VIEW, column, row, spot, size, turn * 0.35, fade);
    }
  }

  private drawDragon(time: number, { burst, head }: Hatch): void {
    const flight = flights[this.rarity];
    const spirit = this.spirits.get(this.rarity);
    if (!spirit || head <= 0 || burst > flight + 200) return;
    const pen = penOf(this.body);
    const slice = spirit.width / JOINTS;
    const half = girthOf(this.rarity);
    pen.setTransform();
    pen.clearRect(0, 0, this.body.width, this.body.height);
    for (const { joint, from, dx, dy, length, width } of this.linksAt(time, head)) {
      const [across, down] = [(-dy / length) * half * from.scale * width, (dx / length) * half * from.scale * width];
      pen.setTransform(this.view);
      pen.transform(dx / slice, dy / slice, (-2 * across) / spirit.height, (-2 * down) / spirit.height, from.x + across, from.y + down);
      const overlap = Math.min((slice * 1.6) / Math.max(length, 0.5) + 2, 8);
      const cut = Math.min(slice + overlap, spirit.width - joint * slice);
      pen.drawImage(spirit, joint * slice, 0, cut, spirit.height, 0, 0, cut, spirit.height);
    }
    const aura = penOf(this.aura);
    aura.clearRect(0, 0, this.aura.width, this.aura.height);
    aura.drawImage(this.body, 0, 0, this.aura.width, this.aura.height);
    const alpha = 1 - smooth(flight - 120, flight + 160, burst);
    this.pen.globalCompositeOperation = 'lighter';
    this.lay(this.aura, alpha * 0.6);
    this.pen.globalCompositeOperation = 'source-over';
    this.lay(this.body, alpha);
  }

  private linksAt(time: number, head: number): Link[] {
    const joints = dragonAt(time, head, this.rarity).map(({ at, up, isOut }) => {
      const spot = project(at);
      const above = project([at[0] + up[0] * 0.05, at[1] + up[1] * 0.05, at[2] + up[2] * 0.05]);
      const rise = Math.hypot(above.x - spot.x, above.y - spot.y) || 1;
      return { spot, isOut, up: [(above.x - spot.x) / rise, (above.y - spot.y) / rise] as const };
    });
    const links = joints.slice(0, -1).flatMap(({ spot: from, up, isOut }, joint): Link[] => {
      if (!isOut) return [];
      const { spot: to } = joints[joint + 1]!;
      const [dx, dy] = [to.x - from.x, to.y - from.y];
      const length = Math.hypot(dx, dy) || 1e-6;
      return [{ joint, from, dx, dy, length, lean: (-dy * up[0] + dx * up[1]) / length, width: 1 }];
    });
    for (const [index, link] of links.entries()) {
      const around = links.slice(Math.max(0, index - 2), index + 3);
      const lean = around.reduce((sum, near) => sum + near.lean, 0) / around.length;
      link.width = Math.sign(lean || 1) * Math.max(0.55, Math.min(1, Math.abs(lean) * 2.2));
    }
    return links.sort((a, b) => b.from.depth - a.from.depth || a.joint - b.joint);
  }

  private drawSparks(burst: number): void {
    const light = this.dyes.get(this.rarity);
    if (!light) return;
    const seconds = burst / 1000;
    this.pen.globalCompositeOperation = 'lighter';
    for (let spark = 0; spark < 130; spark++) {
      const life = 0.7 + 1.5 * luckOf(spark + 7);
      if (seconds > life) continue;
      const angle = luckOf(spark) * 2 * Math.PI;
      const rise = luckOf(spark + 50) * 2 - 0.7;
      const speed = 1.6 + 4 * luckOf(spark + 99);
      const gone = (1 - Math.exp(-seconds * 2)) / 2;
      const spot = project([Math.cos(angle) * speed * gone, Math.sin(angle) * speed * gone * 0.8 - 0.3, CORE[2] + (rise * speed * 0.7 + 1.2) * gone - 0.8 * seconds * seconds]);
      this.shine(light.pale, spot.x, spot.y, spot.scale * (0.045 + 0.05 * luckOf(spark + 5)), 1 - seconds / life);
    }
    if (burst < 420) {
      const flash = Math.exp(-burst / 95);
      this.shine(light.pale, HEART.x, HEART.y, HEART.scale * 5.5, flash);
      this.shine(this.white, HEART.x, HEART.y, HEART.scale * 2.4, flash);
    }
    this.pen.globalCompositeOperation = 'source-over';
  }

  private drawRain(time: number, burst: number): void {
    const { pen } = this;
    const tone = tones[this.rarity];
    const [bright, dark] = [whiten(tone, 0.6), each(tone, (value) => value * 0.8)];
    for (let flake = 0; flake < 46; flake++) {
      const fall = 2600 + 1800 * luckOf(flake + 1);
      const fallen = (burst - 700 + luckOf(flake + 2) * fall * 0.25) / fall - luckOf(flake + 3) * 0.75;
      if (fallen < 0) continue;
      const age = fallen % 1;
      const { x, y, scale } = project([(luckOf(flake + 4) - 0.5) * 4 + Math.sin(age * 9 + flake) * 0.12, -1 - 2 * luckOf(flake + 6), 4.4 - 5.6 * age]);
      const size = scale * (0.03 + 0.03 * luckOf(flake + 8));
      const flip = Math.abs(Math.cos(time / 160 + flake * 2));
      pen.fillStyle = css(flip > 0.6 ? bright : dark, 0.95 * smooth(0, 0.1, age) * (1 - smooth(0.8, 1, age)));
      pen.beginPath();
      for (let corner = 0; corner < 6; corner++) pen.lineTo(x + Math.sin((corner * Math.PI) / 3) * size * Math.max(0.15, flip), y + Math.cos((corner * Math.PI) / 3) * size);
      pen.fill();
    }
  }
}
