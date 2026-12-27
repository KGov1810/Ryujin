import * as THREE from 'three';
import { V } from '../models/parts.ts';
import { CAGE } from './cager.ts';
import { COIL, LAUNCHER } from './harpooner.ts';
import type { Walker } from './kinds.ts';

export type Point = readonly [number, number, number];
type Side = 'left' | 'right';
type Part = 'body' | 'head' | 'cloth' | `${'leg' | 'boot' | 'arm' | 'gear'} ${Side}`;

interface Volume {
  part: Part;
  away: (at: THREE.Vector3) => number;
}

export interface Leg {
  hip: Point;
  knee: Point;
  ankle: Point;
  toe: Point;
  sole: number;
}

export interface Arm {
  shoulder: Point;
  elbow: Point;
  hand: Point;
}

export interface Rig {
  center: Point;
  home: number;
  tread?: number;
  neck: Point;
  waist: readonly [number, number];
  soft: number;
  bowed?: true;
  pieces?: true;
  legs: readonly Leg[];
  arms: Record<Side, Arm>;
  volumes: readonly Volume[];
  skirt?: readonly [number, number];
  cloth?: (at: THREE.Vector3) => number;
  cane?: { side: Side; base: Point };
}

export const CAPTIVE = 0.6;

const { smoothstep, clamp } = THREE.MathUtils;
const at = (point: Point): THREE.Vector3 => new THREE.Vector3(...point);
const between = (value: number, from: number, to: number): number => (from < to ? smoothstep(value, from, to) : 1 - smoothstep(value, to, from));

function rod(part: Part, from: Point, to: Point, radius: number, end = radius): Volume {
  const [start, reach] = [at(from), at(to).sub(at(from))];
  const away = (spot: THREE.Vector3): number => {
    const along = clamp(spot.clone().sub(start).dot(reach) / Math.max(reach.lengthSq(), 1e-9), 0, 1);
    return spot.distanceTo(start.clone().addScaledVector(reach, along)) / (radius + (end - radius) * along);
  };
  return { part, away };
}

function plate(part: Part, center: Point, facing: Point, radius: number, depth: number): Volume {
  const [middle, normal] = [at(center), at(facing).normalize()];
  const away = (spot: THREE.Vector3): number => {
    const offset = spot.clone().sub(middle);
    const height = offset.dot(normal);
    return Math.max(Math.abs(height) / depth, offset.addScaledVector(normal, -height).length() / radius);
  };
  return { part, away };
}

function crate(part: Part, center: Point, half: Point): Volume {
  return { part, away: ({ x, y, z }) => Math.max(...[x, y, z].map((value, i) => Math.abs(value - center[i]!) / half[i]!)) };
}

const mirror = ([x, y, z]: Point): Point => [-x, y, z];
const mirrorLeg = ({ hip, knee, ankle, toe, sole }: Leg): Leg => ({ hip: mirror(hip), knee: mirror(knee), ankle: mirror(ankle), toe: mirror(toe), sole });
const mirrorArm = ({ shoulder, elbow, hand }: Arm): Arm => ({ shoulder: mirror(shoulder), elbow: mirror(elbow), hand: mirror(hand) });
const limb = (part: Part, points: readonly Point[], radius: number): Volume[] => points.slice(1).map((point, i) => rod(part, points[i]!, point, radius));
const legOf = (side: Side, { hip, knee, ankle, toe }: Leg, radius: number): Volume[] => limb(`leg ${side}`, [hip, knee, ankle, toe], radius);
const armOf = (side: Side, { shoulder, elbow, hand }: Arm, radius: number): Volume[] => limb(`arm ${side}`, [shoulder, elbow, hand], radius);

function boot(x: number, height: number, z: number, length: number): Leg {
  return { hip: [x, height + 0.2, z], knee: [x, height + 0.12, z + 0.4], ankle: [x, height + 0.04, z], toe: [x, 0.02, z + length / 2], sole: height + 0.02 };
}

function bootOf(side: Side, { ankle: [x, y, z] }: Leg, radius: number): Volume {
  const middle = (y - 0.04) / 2;
  return plate(`boot ${side}`, [x, middle, z], [0, 1, 0], radius, middle * 1.2);
}

const boots = (leg: Leg, radius: number): Volume[] => [bootOf('left', leg, radius), bootOf('right', mirrorLeg(leg), radius)];

const soldierLegs: Leg[] = [
  { hip: [0.1, 0.46, -0.25], knee: [0.12, 0.26, -0.18], ankle: [0.13, 0.09, -0.22], toe: [0.17, 0.02, -0.1], sole: 0.07 },
  { hip: [-0.12, 0.46, -0.28], knee: [-0.18, 0.26, -0.38], ankle: [-0.23, 0.12, -0.53], toe: [-0.24, 0.02, -0.45], sole: 0.07 },
];
const soldierArms: Record<Side, Arm> = {
  right: { shoulder: [-0.15, 0.81, -0.26], elbow: [-0.34, 0.77, -0.28], hand: [-0.32, 0.62, -0.2] },
  left: { shoulder: [0.18, 0.81, -0.3], elbow: [0.27, 0.6, -0.32], hand: [0.25, 0.57, -0.15] },
};
const soldier: Rig = {
  center: [-0.02, 0.46, -0.26],
  home: 0.07,
  neck: [0.05, 0.84, -0.22],
  waist: [0.46, 0.66],
  soft: 0.04,
  legs: soldierLegs,
  arms: soldierArms,
  skirt: [0.56, 0.38],
  volumes: [
    rod('body', [-0.01, 0.52, -0.26], [0.02, 0.74, -0.26], 0.2),
    rod('head', [0.06, 0.89, -0.2], [0.05, 0.95, -0.21], 0.14),
    plate('head', [0.05, 1.05, -0.21], [0, 1, 0], 0.28, 0.11),
    ...legOf('left', soldierLegs[0]!, 0.09),
    ...legOf('right', soldierLegs[1]!, 0.09),
    ...armOf('right', soldierArms.right, 0.08),
    ...armOf('left', soldierArms.left, 0.08),
    rod('gear right', [-0.54, 0.67, -0.46], [0.4, 0.45, 0.65], 0.055),
    plate('gear left', [0.355, 0.63, -0.13], [0.7, 0.05, 0.7], 0.27, 0.07),
  ],
};

const runnerLegs: Leg[] = [
  { hip: [0.15, 0.48, -0.02], knee: [0.16, 0.3, -0.27], ankle: [0.16, 0.16, -0.46], toe: [0.16, 0.02, -0.425], sole: 0.06 },
  { hip: [0.05, 0.5, 0.02], knee: [0.05, 0.43, 0.24], ankle: [0.04, 0.24, 0], toe: [0.04, 0.14, 0.07], sole: 0.06 },
];
const runnerArms: Record<Side, Arm> = {
  right: { shoulder: [-0.04, 0.75, 0], elbow: [-0.17, 0.7, -0.12], hand: [-0.21, 0.61, -0.17] },
  left: { shoulder: [0.26, 0.74, 0.08], elbow: [0.37, 0.62, 0.12], hand: [0.37, 0.54, 0.24] },
};
const runner: Rig = {
  center: [0.1, 0.49, 0],
  home: 0.04,
  neck: [0.09, 0.78, 0.12],
  waist: [0.42, 0.62],
  soft: 0.045,
  legs: runnerLegs,
  arms: runnerArms,
  skirt: [0.6, 0.44],
  cloth: ({ z }) => between(z, -0.06, -0.42),
  volumes: [
    rod('body', [0.09, 0.52, -0.02], [0.09, 0.72, 0.06], 0.15),
    rod('body', [0.02, 0.52, -0.16], [0.16, 0.5, -0.19], 0.08),
    rod('body', [0.16, 0.5, 0.1], [0.16, 0.44, 0.12], 0.06),
    rod('head', [0.09, 0.84, 0.18], [0.09, 0.94, 0.18], 0.16),
    rod('cloth', [0.1, 0.8, -0.1], [0.1, 0.75, -0.4], 0.12, 0.2),
    ...legOf('left', runnerLegs[0]!, 0.08),
    ...legOf('right', runnerLegs[1]!, 0.08),
    ...armOf('right', runnerArms.right, 0.07),
    ...armOf('left', runnerArms.left, 0.07),
    rod('gear right', [-0.24, 0.59, -0.18], [-0.42, 0.43, -0.21], 0.05),
    rod('gear left', [0.36, 0.52, 0.27], [0.27, 0.38, 0.5], 0.05),
  ],
};

const paw = (hip: Point, knee: Point, toe: Point): Leg => ({ hip, knee, ankle: toe, toe, sole: 0 });
const houndLegs: Leg[] = [
  paw([0.1, 0.34, 0.17], [0.1, 0.13, 0.32], [0.1, 0.02, 0.48]),
  paw([-0.1, 0.34, 0.15], [-0.11, 0.17, 0.25], [-0.1, 0.09, 0.4]),
  paw([0.09, 0.4, -0.15], [0.1, 0.26, -0.39], [0.1, 0.1, -0.47]),
  paw([-0.09, 0.4, -0.15], [-0.1, 0.26, -0.39], [-0.1, 0.1, -0.47]),
];
const idle: Arm = { shoulder: [0, 0, 0], elbow: [0, 0, 0], hand: [0, 0, 0] };
const swarm: Rig = {
  center: [0, 0.4, 0],
  home: 0.04,
  tread: 0.04,
  neck: [0, 0.44, 0.25],
  waist: [0, 0],
  soft: 0.04,
  legs: houndLegs,
  arms: { left: idle, right: idle },
  cloth: ({ z }) => between(z, -0.2, -0.55),
  volumes: [
    rod('body', [0, 0.38, 0.2], [0, 0.4, -0.16], 0.15, 0.12),
    rod('head', [0, 0.45, 0.36], [0, 0.42, 0.6], 0.13, 0.08),
    rod('cloth', [0, 0.46, -0.28], [0, 0.41, -0.62], 0.065, 0.09),
    ...houndLegs.flatMap((leg, i) => legOf(i % 2 === 0 ? 'left' : 'right', leg, 0.075)),
    ...[0.11, -0.11].flatMap((x) => {
      const part = x > 0 ? 'leg left' : 'leg right';
      return [rod(part, [x, 0.3, 0.15], [x, 0.16, 0.17], 0.07), rod(part, [x, 0.35, -0.15], [x, 0.24, -0.2], 0.07)];
    }),
  ],
};

const bearerLegs: Leg[] = [
  { hip: [0.1, 0.46, -0.09], knee: [0.2, 0.25, 0.01], ankle: [0.22, 0.09, -0.04], toe: [0.27, 0.02, 0.05], sole: 0.07 },
  { hip: [-0.13, 0.46, -0.11], knee: [-0.3, 0.25, -0.09], ankle: [-0.33, 0.09, -0.2], toe: [-0.38, 0.02, -0.11], sole: 0.07 },
];
const bearerArms: Record<Side, Arm> = {
  right: { shoulder: [-0.2, 0.83, -0.11], elbow: [-0.33, 0.66, -0.08], hand: [-0.12, 0.6, 0.1] },
  left: { shoulder: [0.17, 0.83, -0.13], elbow: [0.27, 0.66, -0.1], hand: [0.16, 0.6, 0.06] },
};
const bearer: Rig = {
  center: [-0.02, 0.46, -0.1],
  home: 0.075,
  neck: [-0.02, 0.9, -0.08],
  waist: [0.48, 0.64],
  soft: 0.04,
  legs: bearerLegs,
  arms: bearerArms,
  skirt: [0.52, 0.34],
  cloth: ({ y }) => between(y, 1.08, 1.19),
  volumes: [
    rod('body', [-0.02, 0.5, -0.11], [-0.02, 0.78, -0.11], 0.18),
    rod('head', [-0.02, 0.98, -0.06], [-0.02, 1.02, -0.06], 0.14),
    rod('head', [-0.02, 0.95, 0.03], [-0.02, 0.98, 0.05], 0.1),
    rod('cloth', [-0.12, 1.08, -0.15], [0.05, 1.15, 0.04], 0.09),
    ...legOf('left', bearerLegs[0]!, 0.09),
    ...legOf('right', bearerLegs[1]!, 0.09),
    ...armOf('right', bearerArms.right, 0.08),
    ...armOf('left', bearerArms.left, 0.08),
    plate('gear left', [0.17, 0.58, 0.17], [0.5, 0.4, 0.77], 0.42, 0.08),
  ],
};

const healerLegs: Leg[] = [
  { hip: [0.14, 0.5, -0.03], knee: [0.15, 0.28, 0.13], ankle: [0.16, 0.07, -0.05], toe: [0.17, 0.02, 0.04], sole: 0.05 },
  { hip: [-0.02, 0.5, -0.03], knee: [-0.02, 0.28, 0.13], ankle: [-0.03, 0.07, -0.05], toe: [-0.07, 0.02, 0.07], sole: 0.05 },
];
const healerArms: Record<Side, Arm> = {
  right: { shoulder: [-0.07, 0.93, -0.03], elbow: [-0.21, 0.74, -0.05], hand: [-0.24, 0.77, 0.11] },
  left: { shoulder: [0.2, 0.93, 0], elbow: [0.26, 0.72, 0.01], hand: [0.26, 0.62, 0.02] },
};
const healer: Rig = {
  center: [0.06, 0.5, -0.03],
  home: 0.03,
  neck: [0.06, 1, -0.02],
  waist: [0.5, 0.75],
  soft: 0.03,
  legs: healerLegs,
  arms: healerArms,
  cane: { side: 'right', base: [-0.21, 0, 0.1] },
  cloth: ({ y }) => between(y, 0.68, 0.06),
  volumes: [
    rod('body', [0.06, 0.3, -0.02], [0.06, 0.9, -0.02], 0.24, 0.13),
    rod('head', [0.06, 1.1, -0.02], [0.06, 1.25, -0.05], 0.12, 0.08),
    plate('boot left', [0.17, 0, 0.02], [0, 1, 0], 0.18, 0.045),
    plate('boot right', [-0.05, 0, 0], [0, 1, 0], 0.18, 0.045),
    ...armOf('right', healerArms.right, 0.07),
    ...armOf('left', healerArms.left, 0.07),
    rod('arm left', [0.26, 0.62, 0.02], [0.27, 0.5, 0.05], 0.085),
    rod('gear right', [-0.21, 0, 0.1], [-0.24, 0.6, 0.12], 0.038),
    rod('gear right', [-0.24, 0.6, 0.12], [-0.26, 1.05, 0.13], 0.04),
    rod('gear right', [-0.25, 0.77, 0.11], [-0.25, 0.77, 0.14], 0.055),
    rod('gear right', [-0.26, 1.15, 0.13], [-0.26, 1.2, 0.13], 0.09),
  ],
};

const colossusLeg: Leg = { hip: [0.4, 0.64, -0.3], knee: [0.43, 0.34, -0.14], ankle: [0.44, 0.13, -0.36], toe: [0.46, 0.04, -0.1], sole: 0.09 };
const colossusArm: Arm = { shoulder: [0.62, 1.6, -0.3], elbow: [0.95, 1.08, -0.28], hand: [0.88, 0.6, 0.04] };
const colossus: Rig = {
  center: [0, 0.64, -0.3],
  home: 0.17,
  tread: 0.045,
  neck: [0, 1.7, 0],
  waist: [0.6, 1.1],
  soft: 0.09,
  legs: [colossusLeg, mirrorLeg(colossusLeg)],
  arms: { right: mirrorArm(colossusArm), left: colossusArm },
  volumes: [
    rod('body', [0, 0.8, -0.24], [0, 1.45, -0.3], 0.5),
    plate('body', [0, 0.85, -0.25], [0, 1, 0], 0.75, 0.21),
    rod('head', [0, 1.75, 0.15], [0, 2, 0.1], 0.3),
    rod('head', [0.3, 1.95, 0.2], [0.48, 2.2, 0.32], 0.12),
    rod('head', [-0.3, 1.95, 0.2], [-0.48, 2.2, 0.32], 0.12),
    ...legOf('left', colossusLeg, 0.2),
    ...legOf('right', mirrorLeg(colossusLeg), 0.2),
    ...armOf('left', colossusArm, 0.3),
    ...armOf('right', mirrorArm(colossusArm), 0.3),
    rod('gear right', [-1.04, 0.4, -0.2], [-0.2, 1.36, 0.68], 0.1, 0.25),
  ],
};

const builtSoldierBoot = boot(0.09, 0.2, 0, 0.12);
const builtSoldier: Rig = {
  center: [0, 0.4, 0],
  home: 0.04,
  neck: [0, 0.66, 0],
  waist: [0.2, 0.6],
  soft: 0.02,
  legs: [builtSoldierBoot, mirrorLeg(builtSoldierBoot)],
  arms: {
    left: { shoulder: [0.18, 0.6, 0], elbow: [0.24, 0.5, 0], hand: [0.24, 0.5, 0.08] },
    right: { shoulder: [-0.16, 0.6, 0], elbow: [-0.18, 0.5, 0.02], hand: [-0.16, 0.46, 0.14] },
  },
  volumes: [
    rod('body', [0, 0.45, 0], [0, 0.55, 0], 0.18, 0.13),
    plate('body', [0, 0.18, 0], [0, 1, 0], 0.3, 0.01),
    rod('head', [0, 0.76, 0], [0, 1, 0], 0.15),
    ...boots(builtSoldierBoot, 0.09),
    rod('gear left', [0.24, 0.02, 0.08], [0.24, 1.35, 0.08], 0.03),
    rod('gear left', [0.24, 1.15, 0.08], [0.24, 1.35, 0.08], 0.08),
    plate('gear right', [-0.16, 0.44, 0.2], [0, 0, 1], 0.18, 0.04),
  ],
};

const builtRunnerLegs: Leg[] = [boot(0.09, 0.22, 0.12, 0.11), boot(-0.09, 0.22, -0.08, 0.11)];
const builtRunner: Rig = {
  center: [0, 0.42, 0.02],
  home: 0.04,
  neck: [0, 0.66, 0.12],
  waist: [0.15, 0.5],
  soft: 0.02,
  legs: builtRunnerLegs,
  arms: {
    left: { shoulder: [0.16, 0.62, 0.08], elbow: [0.2, 0.52, 0.06], hand: [0.2, 0.5, 0.12] },
    right: { shoulder: [-0.16, 0.62, 0.08], elbow: [-0.2, 0.52, 0.06], hand: [-0.2, 0.5, 0.12] },
  },
  volumes: [
    rod('body', [0, 0.45, 0], [0, 0.6, 0.02], 0.2, 0.08),
    plate('body', [0, 0.178, -0.103], [0, 0.94, 0.343], 0.28, 0.01),
    rod('head', [0, 0.76, 0.14], [0, 0.95, 0.06], 0.14),
    bootOf('left', builtRunnerLegs[0]!, 0.085),
    bootOf('right', builtRunnerLegs[1]!, 0.085),
    rod('gear left', [0.2, 0.5, 0.1], [0.2, 0.5, 0.42], 0.04),
    rod('gear right', [-0.2, 0.5, 0.1], [-0.2, 0.5, 0.42], 0.04),
  ],
};

const builtPaw = (x: number, z: number): Leg => paw([x, 0.32, z], [x, 0.25, z + (z > 0 ? 0.22 : -0.22)], [x, 0, z]);
const builtSwarm: Rig = {
  center: [0, 0.3, 0],
  home: 0,
  tread: 0,
  neck: [0, 0.4, 0.2],
  waist: [0, 0],
  soft: 0.01,
  legs: [builtPaw(0.06, 0.16), builtPaw(-0.06, 0.16), builtPaw(0.06, -0.16), builtPaw(-0.06, -0.16)],
  arms: { left: idle, right: idle },
  cloth: ({ z }) => between(z, -0.2, -0.45),
  volumes: [
    rod('body', [0, 0.32, 0.2], [0, 0.32, -0.2], 0.1),
    plate('body', [0, 0.2, 0], [0, 1, 0], 0.3, 0.005),
    rod('head', [0, 0.44, 0.3], [0, 0.55, 0.26], 0.1),
    rod('head', [0, 0.41, 0.4], [0, 0.4, 0.48], 0.07),
    rod('cloth', [0, 0.38, -0.24], [0, 0.56, -0.42], 0.05),
    ...[0.06, -0.06].flatMap((x) => [0.16, -0.16].map((z) => plate(x > 0 ? 'boot left' : 'boot right', [x, 0.11, z], [0, 1, 0], 0.052, 0.13))),
  ],
};

const builtBearerBoot = boot(0.1, 0.2, 0, 0.13);
const builtBearer: Rig = {
  center: [0, 0.4, 0],
  home: 0.04,
  neck: [0, 0.7, 0],
  waist: [0.2, 0.6],
  soft: 0.02,
  legs: [builtBearerBoot, mirrorLeg(builtBearerBoot)],
  arms: {
    left: { shoulder: [0.16, 0.64, 0], elbow: [0.2, 0.52, 0.08], hand: [0.08, 0.56, 0.36] },
    right: { shoulder: [-0.16, 0.64, 0], elbow: [-0.2, 0.52, 0.08], hand: [-0.08, 0.56, 0.36] },
  },
  cloth: ({ y }) => between(y, 1.05, 1.19),
  volumes: [
    rod('body', [0, 0.45, 0], [0, 0.62, 0], 0.2, 0.14),
    plate('body', [0, 0.17, 0], [0, 1, 0], 0.34, 0.01),
    rod('head', [0, 0.82, 0], [0, 1, 0], 0.14),
    rod('cloth', [0, 1.12, -0.14], [0, 1.12, 0.14], 0.07),
    ...boots(builtBearerBoot, 0.1),
    plate('gear left', [0, 0.56, 0.36], [0, 0, 1], 0.55, 0.12),
    ...[0.11, 0.21, 0.93, 1.02].map((y) => rod('gear left', [0, y, 0], [0, y, 0], 0.02)),
  ],
};

const builtHealer: Rig = {
  center: [0, 0.45, 0],
  home: 0,
  neck: [0, 0.76, 0],
  waist: [0.2, 0.6],
  soft: 0.02,
  legs: [],
  arms: {
    left: { shoulder: [0.12, 0.66, 0], elbow: [0.24, 0.6, 0.02], hand: [0.3, 0.66, 0.1] },
    right: { shoulder: [-0.12, 0.66, 0], elbow: [-0.24, 0.6, 0.02], hand: [-0.3, 0.66, 0.1] },
  },
  cane: { side: 'left', base: [0.3, 0.02, 0.1] },
  cloth: ({ y }) => between(y, 0.6, 0.02),
  volumes: [
    rod('body', [0, 0.02, 0], [0, 0.7, 0], 0.27, 0.05),
    rod('head', [0, 0.88, 0], [0, 1.1, -0.02], 0.15),
    rod('gear left', [0.3, 0.02, 0.1], [0.3, 1.3, 0.1], 0.03, 0.12),
  ],
};

const builtColossusLeg = boot(0.25, 0.52, 0, 0.3);
const builtColossusArm: Arm = { shoulder: [0.62, 1.56, 0], elbow: [0.7, 1.2, 0.06], hand: [0.72, 0.84, 0.2] };
const builtColossus: Rig = {
  center: [0, 0.72, 0],
  home: 0.08,
  neck: [0, 1.62, 0.04],
  waist: [0.5, 1.1],
  soft: 0.06,
  legs: [builtColossusLeg, mirrorLeg(builtColossusLeg)],
  arms: { left: builtColossusArm, right: mirrorArm(builtColossusArm) },
  volumes: [
    rod('body', [0, 0.95, 0], [0, 1.45, 0], 0.5),
    rod('head', [0, 1.8, 0.1], [0, 2.02, 0.08], 0.24),
    rod('head', [0.2, 2.02, 0.08], [0.5, 2.3, 0.08], 0.1),
    rod('head', [-0.2, 2.02, 0.08], [-0.5, 2.3, 0.08], 0.1),
    ...boots(builtColossusLeg, 0.23),
    ...armOf('left', builtColossusArm, 0.24),
    ...armOf('right', mirrorArm(builtColossusArm), 0.24),
    rod('body', [-0.3, 0.52, 0], [0.3, 0.52, 0], 0.07),
    rod('gear left', [0.78, 0.73, 0.03], [0.78, 1.47, 0.97], 0.09, 0.21),
  ],
};

const huntsmanLeg = boot(0.24, 0.5, 0.08, 0.36);
const huntsmanArm: Arm = { shoulder: [0.62, 1.6, 0.02], elbow: [0.7, 1.32, 0.12], hand: [0.76, 0.97, 0.3] };
const huntsman: Rig = {
  center: [0, 0.7, 0.04],
  home: 0.07,
  neck: [0, 1.82, 0.04],
  waist: [0.7, 1.3],
  soft: 0.07,
  legs: [huntsmanLeg, mirrorLeg(huntsmanLeg)],
  arms: { left: huntsmanArm, right: mirrorArm(huntsmanArm) },
  cane: { side: 'left', base: [0.8, -0.04, 0.21] },
  cloth: ({ y, z }) => between(y, 1.5, 0.1) * between(z, 0.7, -0.5),
  volumes: [
    rod('body', [0, 0.95, 0], [0, 1.6, 0], 0.45),
    plate('body', [0, 0.53, 0.06], [0, 1, 0], 0.7, 0.02),
    ...Array.from({ length: 9 }, (_, i) => {
      const [x, z] = [Math.sin((i * Math.PI * 2) / 9), Math.cos((i * Math.PI * 2) / 9)];
      return rod('body', [x * 0.6, 0.76, z * 0.6 + 0.06], [x * 0.58, 0.88, z * 0.58 + 0.06], 0.02);
    }),
    plate('body', [0, 0.11, -0.12], [0, 1, 0], 0.9, 0.03),
    rod('head', [0, 1.98, 0.08], [0, 2.2, 0.04], 0.26),
    ...[1, -1].map((side) => rod('head', [side * 0.2, 2.35, 0.02], [side * 0.62, 3.95, 0], 0.4)),
    ...[1, -1].map((side) => plate(side > 0 ? 'boot left' : 'boot right', [side * 0.24, 0.25, 0.08], [0, 1, 0], 0.24, 0.3)),
    ...armOf('left', huntsmanArm, 0.17),
    ...armOf('right', mirrorArm(huntsmanArm), 0.17),
    rod('gear left', [0.8, -0.05, 0.21], [0.8, 2.88, 0.55], 0.06),
    rod('gear left', [0.8, 2.4, 0.5], [0.8, 2.88, 0.55], 0.16),
    rod('gear right', [-0.8, 0.86, 0.42], [-0.8, 0.87, 0.42], 0.3),
  ],
};

const diverLeg = boot(0.15, 0.2, 0.03, 0.28);
const diverArm: Arm = { shoulder: [0.27, 0.74, 0.02], elbow: [0.39, 0.54, 0.16], hand: [0.41, 0.5, 0.34] };
const diver: Rig = {
  center: [0, 0.4, 0],
  home: 0.05,
  neck: [0, 0.9, 0.02],
  waist: [0.2, 0.55],
  soft: 0.02,
  legs: [diverLeg, mirrorLeg(diverLeg)],
  arms: { left: diverArm, right: mirrorArm(diverArm) },
  volumes: [
    rod('body', [0, 0.3, 0], [0, 0.78, 0], 0.3),
    rod('body', [0, 0.5, -0.36], [0, 0.85, -0.36], 0.18),
    plate('body', [0, 0.2, 0], [0, 1, 0], 0.32, 0.015),
    rod('head', [0, 1.08, 0.02], [0, 1.38, 0.02], 0.29, 0.1),
    ...boots(diverLeg, 0.17),
    ...armOf('left', diverArm, 0.1),
    ...armOf('right', mirrorArm(diverArm), 0.1),
    rod('gear left', [0.42, 0, 0.36], [0.42, 0.9, 0.36], 0.04),
    crate('gear left', [0.42, 1.11, 0.36], [0.17, 0.2, 0.05]),
  ],
};

const harpoonerLeg = boot(0.25, 0.44, 0.1, 0.4);
const harpoonerArm: Arm = { shoulder: [0.62, 1.6, 0.06], elbow: [0.74, 1.3, 0.16], hand: [0.8, 1.05, 0.3] };
const harpooner: Rig = {
  center: [0, 0.66, 0.04],
  home: 0.07,
  neck: [0, 1.82, 0.12],
  waist: [0.62, 1.05],
  soft: 0.07,
  legs: [harpoonerLeg, mirrorLeg(harpoonerLeg)],
  arms: { left: harpoonerArm, right: mirrorArm(harpoonerArm) },
  cloth: ({ y, z }) => between(y, 1.1, 0.1) * between(z, 0.7, -0.5),
  volumes: [
    rod('body', [0, 0.95, 0], [0, 1.6, 0.04], 0.5),
    plate('body', [0, 0.12, -0.04], [0, 1, 0], 0.95, 0.03),
    plate('body', [0, 0.84, -0.02], [0, 1, 0], 0.8, 0.12),
    plate('body', [0, 1.5, 0.04], [0, 1, 0], 0.78, 0.12),
    plate('body', [0, 1.36, -0.5], [0, 0.15, 1], 0.45, 0.2),
    ...[1, -1].map((side) => rod('body', [side * 0.4, 1.68, 0.06], [side * 0.8, 1.9, 0], 0.22)),
    rod('head', [0, 1.98, 0.16], [0, 1.2, 0.7], 0.28, 0.16),
    plate('head', [0, 2.4, 0.1], [0, 1, 0], 0.95, 0.3),
    rod('head', [0, 2.6, 0.1], [0, 3.1, 0.1], 0.7),
    ...[1, -1].map((side) => plate(side > 0 ? 'boot left' : 'boot right', [side * 0.25, 0.22, 0.1], [0, 1, 0], 0.26, 0.27)),
    ...armOf('left', harpoonerArm, 0.17),
    ...armOf('right', mirrorArm(harpoonerArm), 0.17),
    rod('gear right', LAUNCHER.back, LAUNCHER.front, 0.27),
    rod('gear right', [-0.84, 1.02, 0.36], [-0.84, 1.2, 0.36], 0.26),
    rod('gear left', COIL, COIL, 0.36),
  ],
};

const isInside = ({ x, y, z }: THREE.Vector3, center: Point, half: Point, share: number): boolean => [x, y, z].every((value, i) => Math.abs(value - center[i]!) < half[i]! * share);

const cagerLeg = boot(0.15, 0.24, 0.02, 0.22);
const cagerArm: Arm = { shoulder: [0.3, 0.72, 0.14], elbow: [0.38, 0.5, 0.28], hand: [0.37, 0.54, 0.46] };
const cager: Rig = {
  center: [0, 0.44, 0.02],
  home: 0.06,
  neck: [0, 0.78, 0.3],
  waist: [0.22, 0.6],
  soft: 0.02,
  bowed: true,
  legs: [cagerLeg, mirrorLeg(cagerLeg)],
  arms: { left: cagerArm, right: mirrorArm(cagerArm) },
  cane: { side: 'left', base: [0.38, 0, 0.5] },
  cloth: (spot) => (isInside(spot, CAGE.center, CAGE.half, 0.92) ? CAPTIVE : isInside(spot, CAGE.center, CAGE.half, 1.25) ? 1 : 0),
  volumes: [
    rod('body', [0, 0.36, 0.02], [0, 0.62, 0.13], 0.3),
    plate('body', [0, 0.2, -0.02], [0, 1, 0], 0.4, 0.015),
    ...[1, -1].map((side) => rod('body', [side * 0.15, 0.46, 0.44], [side * 0.18, 0.78, 0.34], 0.07)),
    crate('body', CAGE.center, CAGE.half),
    rod('head', [0, 0.86, 0.38], [0, 0.55, 0.49], 0.15, 0.03),
    plate('head', [0, 0.97, 0.36], [0, 1, 0], 0.44, 0.13),
    ...boots(cagerLeg, 0.15),
    ...armOf('left', cagerArm, 0.09),
    ...armOf('right', mirrorArm(cagerArm), 0.09),
    rod('gear left', [0.38, 0, 0.5], [0.37, 1.18, 0.48], 0.05),
  ],
};

const platedLeg = boot(0.12, 0.22, 0.01, 0.2);
const platedArm: Arm = { shoulder: [0.22, 0.68, 0], elbow: [0.31, 0.54, 0.08], hand: [0.33, 0.45, 0.21] };
const plated: Rig = {
  center: [0, 0.42, 0],
  home: 0.05,
  neck: [0, 0.77, 0.02],
  waist: [0.22, 0.6],
  soft: 0.02,
  legs: [platedLeg, mirrorLeg(platedLeg)],
  arms: { left: platedArm, right: mirrorArm(platedArm) },
  volumes: [
    rod('body', [0, 0.42, 0], [0, 0.7, 0], 0.24, 0.2),
    plate('body', [0, 0.24, 0], [0, 1, 0], 0.32, 0.03),
    rod('head', [0, 0.86, 0.03], [0, 1.02, 0.03], 0.2),
    ...[1, -1].map((side) => rod('head', [side * 0.04, 1, 0.18], [side * 0.3, 1.5, 0.2], 0.08)),
    ...boots(platedLeg, 0.13),
    ...armOf('left', platedArm, 0.09),
    ...armOf('right', mirrorArm(platedArm), 0.09),
    rod('gear left', [0.29, 0.28, 0.13], [0.5, 1.22, 0.43], 0.05, 0.12),
  ],
};

const smithLeg = boot(0.29, 0.46, 0.08, 0.42);
const smithArm: Arm = { shoulder: [0.72, 1.68, 0.04], elbow: [0.88, 1.26, 0.14], hand: [0.9, 1.02, 0.4] };
const smith: Rig = {
  center: [0, 0.7, 0.02],
  home: 0.06,
  neck: [0, 1.9, 0.2],
  waist: [0.66, 1.12],
  soft: 0.06,
  bowed: true,
  legs: [smithLeg, mirrorLeg(smithLeg)],
  arms: { left: smithArm, right: mirrorArm(smithArm) },
  cloth: ({ y, z }) => between(y, 1, 0.15) * between(z, 0, 0.5),
  volumes: [
    rod('body', [0, 0.95, 0], [0, 1.75, 0.02], 0.62, 0.46),
    plate('body', [0, 0.4, 0], [0, 1, 0], 0.82, 0.24),
    rod('body', [0, 1.2, -0.62], [0, 2.3, -0.62], 0.5, 0.3),
    rod('body', [0.32, 2.2, -0.7], [0.42, 3, -0.7], 0.2),
    rod('head', [0, 2, 0.26], [0, 2.4, 0.18], 0.3, 0.14),
    rod('head', [0, 1.95, 0.46], [0, 1.1, 0.72], 0.24, 0.08),
    ...[1, -1].map((side) => rod('head', [side * 0.05, 2.18, -0.04], [side * 0.4, 2.1, -0.24], 0.08)),
    ...[1, -1].map((side) => rod('head', [side * 0.05, 1.95, 0.52], [side * 0.42, 1.95, 0.6], 0.1)),
    ...[1, -1].map((side) => plate(side > 0 ? 'boot left' : 'boot right', [side * 0.29, 0.23, 0.1], [0, 1, 0], 0.27, 0.27)),
    ...armOf('left', smithArm, 0.22),
    ...armOf('right', mirrorArm(smithArm), 0.22),
    rod('gear right', [-0.9, 1.02, -0.2], [-0.9, 1.18, 1.1], 0.09),
    rod('gear right', [-0.9, 0.72, 1.3], [-0.9, 1.68, 1.42], 0.46),
    rod('gear left', [0.92, 0.98, 0.3], [0.92, 1.28, 1.1], 0.14),
  ],
};

const apothecaryLeg = boot(0.22, 0.42, 0.1, 0.36);
const apothecaryArm: Arm = { shoulder: [0.56, 1.64, 0.08], elbow: [0.7, 1.32, 0.24], hand: [0.78, 1.12, 0.42] };
const RACK = { center: [0, 1.88, -0.54], half: [0.78, 0.9, 0.24] } as const;
const apothecary: Rig = {
  center: [0, 0.62, 0.06],
  home: 0.06,
  neck: [0, 1.8, 0.24],
  waist: [0.6, 1.02],
  soft: 0.06,
  bowed: true,
  legs: [apothecaryLeg, mirrorLeg(apothecaryLeg)],
  arms: { left: apothecaryArm, right: mirrorArm(apothecaryArm) },
  cane: { side: 'left', base: [0.82, -0.04, 0.42] },
  cloth: ({ x, y, z }) => (y > 1.1 ? (isInside(V(x, y, z), RACK.center, RACK.half, 1.2) ? 1 : 0) : between(y, 1.1, 0.1) * between(z, 0.6, -0.5)),
  volumes: [
    rod('body', [0, 0.9, 0], [0, 1.6, 0.08], 0.42),
    plate('body', [0, 0.12, -0.04], [0, 1, 0], 0.9, 0.03),
    plate('body', [0, 1.5, 0.12], [0, 1, 0], 0.72, 0.12),
    crate('body', RACK.center, RACK.half),
    rod('head', [0, 1.95, 0.3], [0, 1.6, 1.05], 0.25, 0.12),
    plate('head', [0, 2.2, 0.26], [0, 1, -0.2], 0.62, 0.14),
    rod('head', [0, 2.3, 0.2], [0.18, 3, -0.4], 0.34, 0.14),
    ...[1, -1].map((side) => plate(side > 0 ? 'boot left' : 'boot right', [side * 0.22, 0.21, 0.1], [0, 1, 0], 0.23, 0.26)),
    ...armOf('left', apothecaryArm, 0.17),
    ...armOf('right', mirrorArm(apothecaryArm), 0.17),
    rod('gear left', [0.82, -0.04, 0.42], [0.82, 2.68, 0.42], 0.07),
    rod('gear left', [0.82, 2.7, 0.42], [1.22, 2.7, 0.42], 0.14),
    rod('gear left', [1.22, 2.1, 0.42], [1.22, 2.6, 0.42], 0.22),
    rod('gear right', [-0.76, 1.3, 0.5], [-0.76, 1.6, 0.5], 0.17),
  ],
};

const berserkerLeg = boot(0.15, 0.2, 0, 0.3);
const berserkerArm: Arm = { shoulder: [0.26, 0.86, 0.12], elbow: [0.4, 0.65, 0.12], hand: [0.4, 0.5, 0.33] };
const berserker: Rig = {
  center: [0, 0.4, 0],
  home: 0.05,
  neck: [0, 0.92, 0.16],
  waist: [0.34, 0.6],
  soft: 0.03,
  bowed: true,
  legs: [berserkerLeg, mirrorLeg(berserkerLeg)],
  arms: { left: berserkerArm, right: mirrorArm(berserkerArm) },
  cloth: ({ z }) => between(z, 0.02, -0.34),
  volumes: [
    rod('body', [0, 0.45, 0], [0, 0.74, 0.1], 0.24, 0.33),
    plate('body', [0, 0.86, 0.13], [0, 1, 0], 0.32, 0.05),
    plate('body', [0, 0.36, -0.01], [0, 1, 0], 0.34, 0.09),
    rod('head', [0, 0.84, 0.32], [0, 1.1, 0.2], 0.12, 0.2),
    rod('head', [0, 1.1, 0.1], [0, 1.12, -0.3], 0.3),
    ...[1, -1].map((side) => rod('head', [side * 0.1, 1.13, 0.26], [side * 0.2, 1.44, 0.34], 0.08)),
    ...boots(berserkerLeg, 0.2),
    ...armOf('left', berserkerArm, 0.1),
    ...armOf('right', mirrorArm(berserkerArm), 0.1),
    ...(['left', 'right'] as const).flatMap((side) => {
      const x = side === 'left' ? 1 : -1;
      return [
        rod(`gear ${side}`, [x * 0.4, 0.5, 0.33], [x * 0.4, 0.5, 0.33], 0.11),
        rod(`gear ${side}`, [x * 0.36, 0.28, 0.28], [x * 0.51, 1.11, 0.46], 0.05),
        rod(`gear ${side}`, [x * 0.37, 1, 0.37], [x * 0.66, 0.91, 0.53], 0.2, 0.25),
        rod(`gear ${side}`, [x * 0.45, 0.45, 0.25], [x * 0.51, 0.29, 0.23], 0.08),
      ];
    }),
  ],
};

const bootsOf = (leg: Leg): Volume[] => [1, -1].map((side) => crate(side > 0 ? 'boot left' : 'boot right', [side * leg.toe[0], 0.12, 0.26], [0.2, 0.16, 0.38]));

const carvedHuntsman: Rig = {
  ...huntsman,
  bowed: true,
  pieces: true,
  volumes: [
    rod('body', [0, 0.95, 0], [0, 1.45, 0], 0.45),
    plate('body', [0, 1.64, 0], [0, 1, 0], 0.95, 0.26),
    plate('body', [0, 0.12, -0.04], [0, 1, 0], 0.95, 0.05),
    plate('body', [0, 0.88, 0.04], [0, 1, 0], 0.7, 0.08),
    rod('body', [0.3, 1, -0.45], [0.46, 2.45, -0.54], 0.2),
    rod('head', [0, 1.95, 0.14], [0, 2.3, 0.1], 0.3),
    rod('head', [0, 2.2, 0.3], [0, 2.1, 0.8], 0.18),
    crate('head', [0, 1.66, 0.46], [0.36, 0.34, 0.2]),
    ...[1, -1].flatMap((side) => [rod('head', [side * 0.2, 2.4, 0.04], [side * 0.9, 2.95, -0.36], 0.2), rod('head', [side * 0.86, 2.92, -0.36], [side * 0.86, 3.4, -0.5], 0.2)]),
    ...bootsOf(huntsmanLeg),
    ...armOf('left', huntsmanArm, 0.17),
    ...armOf('right', mirrorArm(huntsmanArm), 0.17),
    rod('gear left', [0.8, -0.05, 0.21], [0.8, 2.36, 0.49], 0.05),
    rod('gear left', [0.8, 1.94, 0.46], [0.8, 3.24, 0.59], 0.25),
    rod('gear right', [-0.8, 0.76, 0.42], [-0.8, 0.76, 0.42], 0.28),
  ],
};

const carvedApothecary: Rig = {
  ...apothecary,
  pieces: true,
  volumes: [
    rod('body', [0, 0.9, 0], [0, 1.5, 0.08], 0.45),
    plate('body', [0, 1.57, 0.08], [0, 1, 0], 0.9, 0.25),
    crate('body', [0, 0.5, 0.7], [0.42, 0.42, 0.16]),
    plate('body', [0, 0.12, -0.04], [0, 1, 0], 0.95, 0.05),
    crate('body', [0, 1.95, -0.54], [0.8, 0.95, 0.2]),
    rod('head', [0, 1.97, 0.22], [0, 2.3, 0.1], 0.3),
    rod('head', [0, 2, 0.4], [0, 1.66, 1.13], 0.2, 0.1),
    plate('head', [0, 2.25, 0.04], [0, 1, 0.5], 0.62, 0.14),
    rod('head', [0, 2.3, 0.04], [0.3, 2.85, -0.4], 0.34, 0.16),
    ...bootsOf(apothecaryLeg),
    ...armOf('left', apothecaryArm, 0.2),
    ...armOf('right', mirrorArm(apothecaryArm), 0.2),
    rod('gear left', [0.82, -0.04, 0.42], [0.82, 2.68, 0.42], 0.07),
    rod('gear left', [0.82, 2.8, 0.42], [1.24, 2.7, 0.42], 0.14),
    rod('gear left', [1.24, 2.15, 0.42], [1.24, 2.6, 0.42], 0.23),
    rod('gear right', [-0.78, 1.38, 0.56], [-0.78, 1.65, 0.57], 0.2, 0.1),
    rod('gear right', [-0.78, 1.17, 0.47], [-0.78, 1.17, 0.47], 0.12),
  ],
};

const carvedHarpooner: Rig = {
  ...harpooner,
  bowed: true,
  pieces: true,
  volumes: [
    rod('body', [0, 0.95, 0], [0, 1.6, 0.02], 0.44),
    plate('body', [0, 0.12, -0.04], [0, 1, 0], 0.98, 0.05),
    plate('body', [0, 0.7, -0.05], [0, 1, 0], 0.76, 0.34),
    plate('body', [0, 1.42, -0.57], [0, 0.3, 1], 0.42, 0.18),
    ...[1, -1].map((side) => rod('body', [side * 0.42, 1.78, 0.06], [side * 0.86, 1.68, 0.02], 0.2, 0.32)),
    rod('head', [0, 1.98, 0.2], [0, 2.3, 0.1], 0.32),
    crate('head', [0, 1.68, 0.52], [0.45, 0.35, 0.26]),
    plate('head', [0, 2.3, 0], [0, 1, 0], 0.75, 0.4),
    rod('head', [0, 2.6, 0.1], [0, 3, 0.4], 0.5),
    ...bootsOf(harpoonerLeg),
    ...armOf('left', harpoonerArm, 0.24),
    ...armOf('right', mirrorArm(harpoonerArm), 0.24),
    rod('gear right', [-0.84, 1.34, -0.36], [-0.84, 1.36, 1.82], 0.25),
    rod('gear right', [-0.84, 0.92, 0.36], [-0.84, 1.2, 0.36], 0.24),
    plate('gear left', [0.83, 0.93, 0.4], [0, -0.25, 1], 0.29, 0.2),
  ],
};

const carvedSmith: Rig = {
  ...smith,
  pieces: true,
  volumes: [
    rod('body', [0, 0.95, 0], [0, 1.75, 0.02], 0.62, 0.5),
    plate('body', [0, 0.5, 0], [0, 1, 0], 0.95, 0.24),
    crate('body', [0, 0.2, 0.72], [0.7, 0.1, 0.12]),
    rod('body', [0, 1.3, -0.66], [0, 2.1, -0.66], 0.56, 0.4),
    rod('body', [0.3, 2.1, -0.76], [0.33, 2.92, -0.76], 0.22),
    rod('head', [0, 2.16, 0.24], [0, 2.7, 0.16], 0.34, 0.3),
    crate('head', [0, 1.7, 0.7], [0.54, 0.42, 0.2]),
    ...bootsOf(smithLeg),
    ...armOf('left', smithArm, 0.24),
    ...armOf('right', mirrorArm(smithArm), 0.24),
    rod('gear right', [-0.9, 1, -0.5], [-0.9, 1.2, 1.1], 0.1),
    rod('gear right', [-0.9, 0.72, 1.4], [-0.9, 1.7, 1.3], 0.46),
    rod('gear left', [0.92, 1, 0.3], [0.92, 1.38, 1.2], 0.12),
  ],
};

export const rigs: Record<Walker, { built: Rig; sculpted?: Rig }> = {
  soldier: { built: builtSoldier, sculpted: soldier },
  runner: { built: builtRunner, sculpted: runner },
  swarm: { built: builtSwarm, sculpted: swarm },
  bearer: { built: builtBearer, sculpted: bearer },
  healer: { built: builtHealer, sculpted: healer },
  colossus: { built: builtColossus, sculpted: colossus },
  huntsman: { built: huntsman, sculpted: carvedHuntsman },
  cager: { built: cager },
  apothecary: { built: apothecary, sculpted: carvedApothecary },
  berserker: { built: berserker },
  diver: { built: diver },
  harpooner: { built: harpooner, sculpted: carvedHarpooner },
  plated: { built: plated },
  smith: { built: smith, sculpted: carvedSmith },
};

function past(spot: THREE.Vector3, joint: Point, before: Point, after: Point, soft: number): number {
  const [middle, start, end] = [at(joint), at(before), at(after)];
  const along = middle.clone().sub(start).normalize().add(end.sub(middle).normalize()).normalize();
  return smoothstep(spot.clone().sub(middle).dot(along), -soft, soft);
}

const closest = <T,>(items: readonly T[], away: (item: T) => number): T => items.reduce((best, item) => (away(item) < away(best) ? item : best));

const partAt = (spot: THREE.Vector3, { volumes }: Rig): Part => closest(volumes, ({ away }) => away(spot)).part;

function piecesOf(position: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, index: THREE.BufferAttribute): number[][] {
  const above = Array.from({ length: position.count }, (_, i) => i);
  const top = (i: number): number => {
    while (above[i] !== i) i = above[i] = above[above[i]!]!;
    return i;
  };
  const known = new Map<string, number>();
  for (let i = 0; i < position.count; i++) {
    const key = [position.getX(i), position.getY(i), position.getZ(i)].map((value) => Math.round(value * 2000)).join();
    above[i] = known.get(key) ?? i;
    known.set(key, above[i]!);
  }
  for (let i = 0; i < index.count; i += 3) for (const next of [1, 2]) above[top(index.getX(i + next))] = top(index.getX(i));
  const pieces = new Map<number, number[]>();
  for (let i = 0; i < position.count; i++) pieces.set(top(i), [...(pieces.get(top(i)) ?? []), i]);
  return [...pieces.values()];
}

function shared(parts: Part[], pieces: number[][]): Part[] {
  const whole = [...parts];
  for (const piece of pieces) {
    const votes = new Map<Part, number>();
    for (const i of piece) votes.set(parts[i]!, (votes.get(parts[i]!) ?? 0) + 1);
    const [part, most] = [...votes].reduce((best, vote) => (vote[1] > best[1] ? vote : best));
    if (most * 2 > piece.length) for (const i of piece) whole[i] = part;
  }
  return whole;
}

export function weigh(spot: THREE.Vector3, rig: Rig, part = partAt(spot, rig)): number[] {
  const [kind, side] = part.split(' ') as [string, Side | undefined];
  const quadruped = rig.legs.length > 2;
  const [legs, arms, body] = [[0, 0, 0, 0], [0, 0, 0, 0], [quadruped ? between(spot.z, 0.12, -0.14) : between(spot.y, ...rig.waist), 0, 0, 0]];
  const { soft } = rig;
  if (kind === 'leg' || kind === 'boot') {
    const own = rig.legs.filter((_, i) => (i % 2 === 0) === (side === 'left'));
    const leg = closest(own, ({ hip, toe }) => rod('body', hip, toe, 1).away(spot));
    const hind = rig.legs.indexOf(leg) > 1 ? 1 : 0;
    const whole = kind === 'boot';
    legs[3] = whole ? 1 : leg.sole > 0 ? past(spot, leg.ankle, leg.knee, leg.toe, soft) : 0;
    legs[2] = whole ? 1 : Math.max(legs[3], past(spot, leg.knee, leg.hip, leg.ankle, soft));
    legs[side === 'left' ? 0 : 1] = Math.max(legs[2], past(spot, leg.hip, leg.hip, leg.knee, soft * 2.2));
    if (quadruped) body[0] = hind;
    body[3] = hind;
  }
  if (kind === 'arm' || kind === 'gear') {
    const { shoulder, elbow, hand } = rig.arms[side!];
    const held = kind === 'gear';
    arms[3] = held ? 1 : past(spot, hand, elbow, hand, soft);
    arms[2] = Math.max(arms[3], past(spot, elbow, shoulder, hand, soft));
    arms[side === 'right' ? 0 : 1] = Math.max(arms[2], past(spot, shoulder, shoulder, elbow, soft * 2));
    body[0] = 1;
  }
  if (kind === 'head') {
    body[1] = rig.bowed ? 1 : quadruped ? between(spot.z, rig.neck[2] - soft, rig.neck[2] + soft * 2) : between(spot.y, rig.neck[1] - soft, rig.neck[1] + soft);
  }
  if (kind === 'cloth' && !quadruped && spot.y > rig.neck[1] + soft) body[1] = 1;
  if (kind === 'cloth' || kind === 'body' || kind === 'head') body[2] = rig.cloth?.(spot) ?? 0;
  if (kind === 'body' && rig.skirt) {
    const [pull, across] = [between(spot.y, ...rig.skirt) * 0.65, spot.x - rig.center[0]];
    legs[0] = pull * smoothstep(across, 0, 0.08);
    legs[1] = pull * smoothstep(-across, 0, 0.08);
  }
  return [...legs, ...arms, ...body];
}

function unglued(index: THREE.BufferAttribute, legs: Uint8Array, arms: Uint8Array): THREE.BufferAttribute {
  const kept: number[] = [];
  for (let i = 0; i < index.count; i += 3) {
    const corners = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    const torn = [0, 1].some((side) => corners.some((a) => arms[a * 4 + 3] === 255 && arms[a * 4 + side] === 255) && corners.some((a) => arms[a * 4 + side] === 0));
    const barefoot = corners.some((a) => legs[a * 4 + 3] === 255) && corners.some((a) => legs[a * 4] === 0 && legs[a * 4 + 1] === 0);
    if (!torn && !barefoot) kept.push(...corners);
  }
  return new THREE.BufferAttribute(new Uint16Array(kept), 1);
}

export function joint(geometry: THREE.BufferGeometry, rig: Rig): void {
  const position = geometry.getAttribute('position');
  const index = geometry.getIndex();
  const spots = Array.from({ length: position.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(position, i));
  const own = spots.map((spot) => partAt(spot, rig));
  const parts = rig.pieces && index ? shared(own, piecesOf(position, index)) : own;
  const weights = ['legs', 'arms', 'body'].map((name) => ({ name, values: new Uint8Array(position.count * 4) }));
  for (let i = 0; i < position.count; i++) {
    const all = weigh(spots[i]!, rig, parts[i]);
    weights.forEach(({ values }, group) => values.set(all.slice(group * 4, group * 4 + 4).map((weight) => Math.round(weight * 255)), i * 4));
  }
  for (const { name, values } of weights) geometry.setAttribute(name, new THREE.BufferAttribute(values, 4, true));
  if (index) geometry.setIndex(unglued(index, weights[0]!.values, weights[1]!.values));
}
