import * as THREE from 'three';
import type { Effects } from '../effects.ts';
import { isCalm } from '../motion.ts';
import { around, between, FULL_TURN, middleOf, pick, spread } from './chance.ts';
import { above, CHEST, footOf, QUARTER, SIGHT } from './ground.ts';
import type { Cast, Road, Spell } from './spell.ts';

const SPECTRUM = ['#22f0c4', '#25d9ee', '#4f9cff', '#8c6cff', '#e27cf0', '#ffb0c8'];
const LIGHTS = ['shadow', 'void', 'lightning', 'soul'] as const;
const TRAILS = ['shadow', 'soul', 'void'] as const;
const FLASH = '#5fe9e2';
const SAND = '#d8cba4';

const BOUNCE = 0.08;
const BOLT = 0.24;
const CRACK = 0.42;
const BESIDE = 0.62;
const CLUSTER = [{ lean: 0.2, height: 0.98, width: 0.15, away: 0 }, { lean: 0.95, height: 0.62, width: 0.12, away: 0.2 }, { lean: -0.9, height: 0.55, width: 0.11, away: -0.2 }];

const MOST = 8;
const FEWEST = 3;
const FALL = 0.2;
const FIRST = 0.42;
const LANDINGS = 0.6;
const SLAM = 1.7;
const RIPPLE = 0.18;
const DUSK = 0.3;
const HEIGHTS = [1.6, 1.4, 1.75, 1.45];
const LEAN = 0.62;
const FROM_ENEMY = 1;
const FROM_DRAGON = 1.4;
const FROM_ROAD = 1.12;
const APART = 1.2;
const TURNS = 20;
const AWAYS = [1.15, 1.45, 1.8, 2.2, 2.7];

const LONGEST = 3.7;
const BOLTS = 10;
const BEAT = 0.3;
const FLOOR = 0.2;
const NEIGHBOUR = 1.9;
// cells a common soldier walks in a second
const MARCH = 0.8;

// a gem that leans towards the camera is seen from its tip, as a ball: they lean sideways and a little away
const leaning = (side: number, lean: number, height: number): THREE.Vector3 => new THREE.Vector3(side * lean, 1, -Math.abs(lean) * between(0.15, 0.6)).multiplyScalar(height);

const gap = (a: THREE.Vector3, b: THREE.Vector3): number => Math.hypot(a.x - b.x, a.z - b.z);

interface Bolt {
  width: number;
  span: number;
  hue: number;
  most?: number;
}

/** Straight runs with hard corners, blue on one side and violet on the other like light leaving a prism. */
function bolt(effects: Effects, from: THREE.Vector3, to: THREE.Vector3, { width, span, hue, most = 6 }: Bolt): void {
  const reach = to.clone().sub(from);
  const side = reach.clone().cross(SIGHT).normalize();
  const steps = THREE.MathUtils.clamp(Math.round(reach.length() / 0.5), 2, most);
  let hand = pick([-1, 1]);
  let previous = from;
  for (let step = 1; step <= steps; step++) {
    const next = step === steps ? to : from.clone().addScaledVector(reach, (step + spread(0.36)) / steps).addScaledVector(side, hand * Math.min(0.26, reach.length() * 0.12) * between(0.35, 1.3));
    effects.crystals.link(hue % 2 === 0 ? 'arc' : 'prism', previous, next, width * between(0.55, 1.15), span);
    if (Math.random() < 0.8) hand = -hand;
    previous = next;
  }
}

/** Coloured light thrown on the ground through a gem; each share is one more layer, so that it fades with distance. */
function rainbow(effects: Effects, foot: THREE.Vector3, turn: number, length: number, span: number, shares: readonly number[]): void {
  LIGHTS.forEach((light, i) => {
    const angle = turn + (i - 1.5) * 0.2;
    const start = footOf(foot).add(around(angle, 0.2, FLOOR));
    for (const share of shares) effects.ribbons.beam(light, start, start.clone().add(around(angle, length * share * between(0.85, 1.1), 0)), 0.13 * length, span);
  });
}

function glitter(effects: Effects, at: THREE.Vector3, count: number, pace: number, size: number, span = 0.45): void {
  effects.several(count, (share) => effects.sparks.emit({ look: 'shard', at: at.clone().setY(at.y * between(0.3, 1.5)), velocity: around((share + spread(0.1)) * FULL_TURN, pace * between(0.3, 1), between(0.4, 1.8)), color: pick(SPECTRUM), size: size * between(0.6, 1.2), span: span * between(0.8, 1.1), gravity: 5 }));
}

/** The gem flies to pieces along its whole height. */
function shatter(effects: Effects, foot: THREE.Vector3, tip: THREE.Vector3, count: number, size: number, pace: number, span: number): void {
  effects.several(count, (share) => {
    const at = foot.clone().lerp(tip, 0.15 + share * 0.8);
    effects.crystals.toss('gem', at.setY(Math.max(0.1, at.y)), around(share * 2.4 * count, pace * between(0.4, 1), between(0.8, 2.6)), size * between(0.6, 1.3), span * between(0.85, 1.05), 9);
  });
}

function cluster(effects: Effects, at: THREE.Vector3, turn: number): void {
  const foot = footOf(at).add(around(turn, BESIDE, 0));
  const side = pick([-1, 1]);
  const tips = CLUSTER.map(({ lean, height, width, away }) => {
    const root = foot.clone().add(new THREE.Vector3(side * away, -0.12, Math.abs(away) * 0.6));
    const tip = root.clone().add(leaning(side, lean, height));
    effects.crystals.sprout('gem', root, tip, width, CRACK);
    return tip;
  });
  rainbow(effects, foot, turn + 0.5, 1, CRACK + 0.1, [1]);
  effects.sparks.emit({ look: 'sun', at: above(foot, 0.4), color: FLASH, size: 0.4, span: 0.18 });
  effects.later(CRACK, () => {
    shatter(effects, foot, tips[0]!, 3, 0.15, 1.3, 0.32);
    glitter(effects, above(foot, 0.5), 5, 1.3, 0.08, 0.3);
  });
}

function ricochet(effects: Effects, from: THREE.Vector3, to: THREE.Vector3, hop: number): void {
  bolt(effects, from, to, { width: 0.13 - hop * 0.025, span: BOLT, hue: hop });
  cluster(effects, to, Math.atan2(to.z - from.z, to.x - from.x) + (hop % 2 === 0 ? 0.7 : -0.7));
}

const nextOf = (road: Road, cell: Road[number]): Road[number] | undefined => road.find((other) => Math.round(cell.order - other.order) === 1 && gap(cell.at, other.at) < NEIGHBOUR);

/** Where an enemy will be, if it keeps walking along the road. */
function ahead(road: Road, at: THREE.Vector3, seconds: number): THREE.Vector3 {
  const place = at.clone();
  let cell = road.toSorted((a, b) => gap(a.at, at) - gap(b.at, at))[0];
  if (!cell || gap(cell.at, at) > NEIGHBOUR) return place;
  for (let left = MARCH * seconds; left > 0; left--) {
    const next = nextOf(road, cell);
    if (!next) break;
    place.addScaledVector(footOf(next.at).sub(footOf(cell.at)), Math.min(1, left));
    cell = next;
  }
  return place;
}

interface Spear {
  foot: THREE.Vector3;
  tip: THREE.Vector3;
  width: number;
  land: number;
}

/** Finds each crystal a free spot beside its enemy, clear of the road, the dragons and the other crystals. */
function plant({ points, place, center, dragons, road }: Cast): Spear[] {
  const aims = points.length > 0 ? points.slice(0, MOST) : [place];
  const count = Math.max(FEWEST, aims.length);
  const walked = aims.map((aim) => ahead(road, aim, SLAM / 2));
  const lane = road.flatMap((cell) => {
    const next = nextOf(road, cell);
    return next ? [0, 0.25, 0.5, 0.75].map((share) => cell.at.clone().lerp(next.at, share)) : [cell.at];
  });
  const isClear = (at: THREE.Vector3, others: readonly THREE.Vector3[], room: number): boolean => others.every((other) => gap(at, other) > room);
  const spears: Spear[] = [];
  for (let i = 0; i < count; i++) {
    const aim = footOf(walked[i % walked.length]!);
    const height = HEIGHTS[i % HEIGHTS.length]!;
    const spots = AWAYS.flatMap((away) => Array.from({ length: TURNS }, (_, turn) => {
      const angle = (turn / TURNS) * FULL_TURN;
      const foot = aim.clone().add(around(angle, away, 0));
      return { foot, tip: foot.clone().add(leaning(Math.sign(Math.cos(angle) + spread(0.5)), LEAN * between(0.6, 1.2), height)), cost: away + between(0, 0.7) };
    }));
    const isFree = ({ foot, tip }: { foot: THREE.Vector3; tip: THREE.Vector3 }): boolean => isClear(foot, [...points, ...walked], FROM_ENEMY) && isClear(foot, [center, ...dragons], FROM_DRAGON) && isClear(tip, [center, ...dragons], FROM_DRAGON) && isClear(foot, lane, FROM_ROAD) && isClear(foot, spears.map((spear) => spear.foot), APART) && isClear(tip, spears.map((spear) => spear.tip), APART * 0.8);
    const spot = spots.toSorted((a, b) => a.cost - b.cost).find(isFree);
    if (spot) spears.push({ foot: spot.foot, tip: spot.tip, width: height * 0.145, land: 0 });
  }
  const order = spears.map((_, i) => i).toSorted((a, b) => ((a * 5) % MOST) - ((b * 5) % MOST));
  order.forEach((spear, turn) => (spears[spear]!.land = FIRST + LANDINGS * (turn / Math.max(1, order.length - 1)) ** 0.85));
  return spears;
}

/** The shortest threads that hold the crystals together; those too far apart stay alone. */
function webOf(spears: readonly Spear[]): [Spear, Spear][] {
  const groups = new Map(spears.map((spear, i) => [spear, i]));
  const pairs = spears.flatMap((a, i) => spears.slice(i + 1).map((b): [Spear, Spear] => [a, b])).filter(([a, b]) => gap(a.foot, b.foot) < LONGEST);
  return pairs.toSorted((one, other) => gap(one[0].foot, one[1].foot) - gap(other[0].foot, other[1].foot)).filter(([a, b]) => {
    const [mine, theirs] = [groups.get(a)!, groups.get(b)!];
    if (mine === theirs) return false;
    for (const [spear, group] of groups) if (group === theirs) groups.set(spear, mine);
    return true;
  });
}

function fall(effects: Effects, { foot, tip, width, land }: Spear, breaks: number, turn: number): void {
  const axis = tip.clone().sub(foot).normalize();
  const root = foot.clone().addScaledVector(axis, -0.3);
  const drop = isCalm() ? 0 : FALL;
  effects.later(land - drop, () => effects.crystals.sprout('gem', root, tip, width, breaks - land + drop, drop));
  if (drop > 0) effects.later(land - drop * 0.4, () => TRAILS.forEach((light, i) => {
    const start = tip.clone().add(new THREE.Vector3((i - 1) * 0.11, 0, 0));
    effects.ribbons.beam(light, start, start.clone().addScaledVector(axis, 5), 0.08, 0.36);
  }));
  effects.later(land, () => {
    const back = Math.atan2(foot.z - tip.z, foot.x - tip.x);
    rainbow(effects, foot, back + (turn % 2 === 0 ? 0.5 : -0.4), 1.5, breaks - land, [0.55, 1]);
    effects.dust(foot, 0.6, 3, SAND);
    effects.sparks.emit({ look: 'sun', at: above(foot, 0.4), color: FLASH, size: 0.6, span: 0.24 });
    for (const [twist, height] of [[QUARTER, 0.5], [-QUARTER * 0.8, 0.38]] as const) {
      const shoot = foot.clone().add(around(back + twist, 0.24, -0.08));
      effects.crystals.sprout('gem', shoot, shoot.clone().add(around(back + twist, height * 0.7, height)), 0.075, breaks - land);
    }
    glitter(effects, above(foot, 0.4), 4, 1.4, 0.08);
  });
  effects.later(breaks, () => {
    shatter(effects, foot, tip, 7, 0.25, 2.8, 0.48);
    glitter(effects, foot.clone().lerp(tip, 0.6), 10, 2.4, 0.1);
    effects.sparks.emit({ look: 'sun', at: foot.clone().lerp(tip, 0.5), color: FLASH, size: 0.6, span: 0.16 });
  });
}

function strike(effects: Effects, spear: Spear, target: THREE.Vector3, hue: number): void {
  const heart = spear.foot.clone().lerp(spear.tip, 0.35);
  if (heart.distanceTo(target) < LONGEST) bolt(effects, heart, target, { width: 0.09, span: 0.2, hue, most: 3 });
}

function weave(effects: Effects, web: readonly [Spear, Spear][]): void {
  const hold = ({ foot }: Spear): THREE.Vector3 => foot.clone().add(around(between(0, FULL_TURN), 0.1, FLOOR));
  web.forEach(([a, b], i) => {
    const thread = (width: number, span: number): void => bolt(effects, hold(a), hold(b), { width, span, hue: i });
    const born = Math.max(a.land, b.land) + 0.04;
    const last = SLAM - 0.12;
    if (isCalm()) return effects.later(born, () => thread(0.06, SLAM - born));
    for (let at = born; at < last - 0.07; at += BEAT) effects.later(at, () => thread(0.06, Math.min(BEAT, last - at) - 0.04));
    effects.later(last, () => thread(0.09, 0.3));
  });
}

export const hibana: Spell = {
  attack: (effects, { from, points }) => points.forEach((to, i) => {
    const start = i === 0 ? from : points[i - 1]!;
    if (i === 0) ricochet(effects, start, to, i);
    else effects.later(i * BOUNCE, () => ricochet(effects, start, to, i));
  }),
  power: (effects, cast) => {
    const { center, points, road } = cast;
    const spears = plant(cast);
    const web = webOf(spears);
    const middle = middleOf(spears.length > 0 ? spears.map(({ foot }) => foot) : [center]);
    effects.dim(DUSK, SLAM + 0.5);
    effects.several(10, (share) => effects.later(share * 0.2, () => effects.sparks.emit({ look: 'shard', at: center.clone().add(around(share * FULL_TURN, 0.8, 1.4)), velocity: around(share * FULL_TURN, 0.8, between(6, 9)), color: pick(SPECTRUM), size: 0.13, span: 0.4 })));
    const wave = Math.max(1, ...spears.map(({ foot }) => gap(foot, middle)));
    spears.forEach((spear, i) => fall(effects, spear, SLAM + (RIPPLE * gap(spear.foot, middle)) / wave, i));
    weave(effects, web);
    spears.forEach((spear, i) => {
      const hit = (at: number, height: number): void => effects.later(at, () => {
        const enemy = points.map((point) => ahead(road, point, at)).toSorted((a, b) => gap(a, spear.foot) - gap(b, spear.foot))[0];
        if (enemy) strike(effects, spear, above(enemy, height), i);
      });
      hit(spear.land, CHEST);
      // a fast enemy may be gone by then, so the last bolts go to the ground
      if (!isCalm() && i < BOLTS - web.length) hit(SLAM - 0.12, FLOOR);
    });
    effects.later(SLAM, () => effects.quake(middle, wave + 1.5, 0.3));
  },
};
