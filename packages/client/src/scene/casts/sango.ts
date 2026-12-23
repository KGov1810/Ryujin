import * as THREE from 'three';
import type { Effects } from '../effects.ts';
import { isCalm } from '../motion.ts';
import { courseOf, placeOn } from '../wave.ts';
import type { Course } from '../wave.ts';
import { around, between, FULL_TURN, pick, spread } from './chance.ts';
import { footOf, roadPath, sideOf } from './ground.ts';
import type { Cast, Spell } from './spell.ts';

const GROUND = -0.1;
const CORALS = ['#ff8a5c', '#ffa07c', '#ff6f78'];
const STARS = ['#ffb04a', '#ff5a3c'];
const DROPS = ['#f6fbf4', '#74d8c8', '#c9f5ee', '#14999f'];
const FOAM = '#f6fbf4';

const JET_SIZE = 0.85;
const JET_DROPS = 14;
const SPLASHED = 4;
const REEF_END = 1.15;
// along the jet, then to its side
const REEF = [[0.16, -1], [0.24, 1], [0.34, -1], [0.42, 1], [0.52, -1], [0.6, 1], [0.69, -1], [0.77, 1], [0.86, -1], [0.93, 1]] as const;

// the tsunami reaches everyone, so the game gives it no radius of its own
const REACH = 7.8;
const START = 0.08;
const TIDE = 2.36;
const WAVE_SPAN = 1.72;
const WAVE_SIZE = 0.58;
const LENGTH = 7;
const SAND = 2.7;
const STEP = 0.5;
const AFLOAT = 0.28;
const SLOPE = 0.14;
const TURN_COST = 1.3;
const BEHIND_COST = 0.8;
// how the sand shows and leaves, as in the shader of the streams
const SHOWN = 0.75;
const LEAVING = 0.8;
const TREASURES = 18;
const CLEARANCE = 0.55;
const PUDDLES = 14;
const REACHED = 1.7;

const gap = (a: THREE.Vector3, b: THREE.Vector3): number => Math.hypot(a.x - b.x, a.z - b.z);
const timeOf = (tide: number): number => TIDE * (0.5 - Math.sin(Math.asin(1 - 2 * THREE.MathUtils.clamp(tide, 0, 1)) / 3));
const passing = (share: number): number => timeOf(share * SHOWN);
const drying = (share: number): number => timeOf(LEAVING + (1 - LEAVING) * share * 0.75);

function drop(effects: Effects, at: THREE.Vector3, velocity: THREE.Vector3, size: number, span: number): void {
  effects.sparks.emit({ look: 'drop', at, velocity, color: pick(DROPS), size, span, gravity: 9 });
}

function reef(effects: Effects, from: THREE.Vector3, to: THREE.Vector3): void {
  const side = sideOf(from, to);
  REEF.forEach(([share, hand], i) => effects.later(0.07 + share * 0.24, () => {
    const at = from.clone().lerp(to, share).addScaledVector(side, hand * between(0.42, 0.6)).setY(GROUND);
    const span = REEF_END - share * 0.24 - 0.07 + (i % 3) * 0.05;
    effects.pieces.show('coral', at, { size: between(0.55, 0.85), span, turn: spread(0.7), tint: CORALS[i % CORALS.length]!, rise: 0.16 / span, fall: 0.16 / span });
    effects.later(span - 0.12, () => effects.several(2, () => effects.crystals.toss('coral', at.clone().setY(0.25), around(between(0, FULL_TURN), 0.7, 1), 0.035, 0.35)));
  }));
}

/** The straightest stretch of road near the dragon, from the sanctuary up the road. */
function stretchOf({ center, road }: Cast): Course {
  let best = courseOf([new THREE.Vector3(LENGTH / 2, 0, 1.4).add(center), new THREE.Vector3(-LENGTH / 2, 0, 1.4).add(center)]);
  let least = Infinity;
  for (const run of roadPath(road, center, REACH)) {
    const path = run.reverse();
    const lengths = path.map((at, i) => (i > 0 ? gap(at, path[i - 1]!) : 0));
    const total = lengths.reduce((sum, length) => sum + length, 0);
    const walk = (distance: number): THREE.Vector3 => {
      let left = distance;
      let i = 1;
      while (i < path.length - 1 && left > lengths[i]!) left -= lengths[i++]!;
      return path[i - 1]!.clone().lerp(path[i]!, left / lengths[i]!);
    };
    if (total === 0) continue;
    for (let start = Math.min(0, (total - LENGTH) / 2); start <= Math.max(0, total - LENGTH); start += STEP) {
      const course = courseOf(Array.from({ length: 9 }, (_, i) => walk(start + (i / 8) * LENGTH)));
      const places = [0, 0.25, 0.5, 0.75, 1].map((share) => placeOn(course, share));
      const turning = places.slice(1).reduce((sum, { ahead }, i) => sum + ahead.angleTo(places[i]!.ahead), 0);
      const middle = places[2]!.at;
      const cost = gap(middle, center) + turning * TURN_COST + (middle.z < center.z ? BEHIND_COST : 0);
      if (cost >= least) continue;
      least = cost;
      best = course;
    }
  }
  return best;
}

function spray(effects: Effects, course: Course): void {
  effects.several(40, (share) => effects.later(passing(share) + 0.08, () => {
    const { at, ahead, side } = placeOn(course, share);
    const across = spread(1);
    const lip = at.clone().addScaledVector(ahead, 0.5 + across * 0.8).addScaledVector(side, 0.7 - across).setY(1.1 * (1 - across * across));
    drop(effects, lip, ahead.clone().multiplyScalar(between(1.5, 3)).addScaledVector(side, between(0.6, 1.8)).setY(between(0.6, 2.2)), between(0.06, 0.13), 0.5);
  }));
  effects.several(16, (share) => effects.later(passing(share) + 0.1, () => {
    const { at, ahead, side } = placeOn(course, share);
    const across = spread(1);
    const foot = at.clone().addScaledVector(ahead, 0.6 + across * 0.8).addScaledVector(side, 0.8 - across).setY(0.15);
    effects.sparks.emit({ look: 'smoke', at: foot, velocity: ahead.clone().multiplyScalar(1.6).setY(0.3), color: FOAM, size: between(0.35, 0.55), span: 0.5 });
  }));
  effects.several(12, (share) => effects.later(passing(1) + share * 0.2, () => {
    const { at, ahead, side } = placeOn(course, 1);
    effects.sparks.emit({ look: 'smoke', at: at.addScaledVector(ahead, between(-0.6, 1)).addScaledVector(side, spread(1.3)).setY(0.15), velocity: ahead.clone().multiplyScalar(0.6).setY(0.2), color: FOAM, size: between(0.45, 0.7), span: 0.58 });
  }));
}

/** What the sea leaves on the sand. */
function treasures(effects: Effects, course: Course, enemies: readonly THREE.Vector3[]): void {
  const bed = SAND / 2;
  for (let i = 0; i < TREASURES; i++) {
    const share = (i + 0.5) / TREASURES;
    const isCoral = i % 3 === 0;
    const { at, side } = placeOn(course, share);
    const aside = isCoral ? between(0.6, 0.8) : between(0.15, 0.75);
    at.addScaledVector(side, (i % 2 ? -1 : 1) * bed * aside).setY(isCoral ? GROUND : AFLOAT - aside * SLOPE);
    if (enemies.some((enemy) => gap(enemy, at) < CLEARANCE)) continue;
    const born = START + passing(share) + 0.3;
    const span = START + drying(share) - born;
    const style = isCoral ? { size: between(0.6, 0.9), tint: CORALS[i % CORALS.length]! } : { size: between(0.32, 0.46), tint: STARS[i % STARS.length]! };
    effects.later(born, () => effects.pieces.show(isCoral ? 'coral' : 'starfish', at, { ...style, span, turn: isCoral ? spread(0.7) : between(0, FULL_TURN), rise: 0.2 / span, fall: 0.2 / span }));
  }
}

export const sango: Spell = {
  attack: (effects, { from, points, radius }) => {
    const end = footOf(points[0]).sub(footOf(from)).normalize().multiplyScalar(radius).add(from).setY(0.35);
    const [start, stop] = [footOf(from), footOf(end)];
    effects.waves.jet(from, end, JET_SIZE);
    effects.streams.run('sand', [0.1, 0.4, 0.7, 1].map((share) => start.clone().lerp(stop, share)), { width: 1.05, span: 1.1, grow: 0.25, fade: 0.3, ragged: 0.5 });
    reef(effects, start, stop);
    effects.several(JET_DROPS, (share) => effects.later(share * 0.3, () => {
      const at = from.clone().lerp(end, share).add(new THREE.Vector3(spread(0.3), 0.2, spread(0.3)));
      drop(effects, at, new THREE.Vector3(spread(1.2), between(0.8, 2.2), spread(1.2)), between(0.06, 0.11), 0.45);
    }));
    for (const hit of points.slice(0, SPLASHED)) {
      effects.later(0.05 + (gap(hit, from) / radius) * 0.12, () => {
        effects.several(5, (share) => drop(effects, hit, around(share * FULL_TURN, 1.6, between(1.6, 3)), between(0.08, 0.13), 0.45));
        effects.sparks.emit({ look: 'smoke', at: hit, color: FOAM, size: 0.42, span: 0.35 });
      });
    }
  },
  power: (effects, cast) => {
    const course = stretchOf(cast);
    effects.quake(cast.center, REACH, 0.5);
    effects.later(START, () => {
      effects.waves.roll(course, { size: WAVE_SIZE, span: WAVE_SPAN, tide: TIDE });
      effects.streams.run('sand', Array.from({ length: 6 }, (_, i) => footOf(placeOn(course, i / 5).at)), { width: SAND, span: TIDE, grow: 0.01, fade: isCalm() ? 0.4 : 0.02, ragged: 0.5 * course.lean });
      spray(effects, course);
    });
    treasures(effects, course, cast.points);
    const track = Array.from({ length: 15 }, (_, i) => placeOn(course, i / 14).at);
    const dry = cast.points.map(footOf).filter((at) => track.every((place) => gap(place, at) > REACHED));
    dry.slice(0, PUDDLES).forEach((at, i) => effects.later(0.4 + i * 0.03, () => {
      const reach = around(between(0, FULL_TURN), 0.3, 0);
      effects.streams.run('sand', [at.clone().sub(reach), at.clone().add(reach)], { width: 0.75, span: 1.5, grow: 0.15, fade: 0.4, ragged: 0.6 });
      effects.several(3, (share) => drop(effects, at.clone().setY(0.3), around(share * FULL_TURN, 1, between(1.4, 2.4)), 0.09, 0.45));
    }));
  },
};
