import type { EnemyKind } from '@ryujin/sim';
import * as THREE from 'three';
import { BLADE, PROPELLERS } from './commodore.ts';
import { rigs } from './joints.ts';
import type { Arm, Leg, Point, Rig } from './joints.ts';
import { isFlyer } from './kinds.ts';
import type { Flyer, Walker } from './kinds.ts';
import type { HunterModel } from './models.ts';

type Pair = readonly [number, number];

export interface Gait {
  reach: number;
  duty: number;
  crouch: number;
  lift: number;
  heel: number;
  bob: number;
  sway: number;
  lean: number;
  nod: number;
  twist: number;
  tilt: number;
  poise: Pair;
  swing: Pair;
  heave: Pair;
  fold: Pair;
  grip: Pair;
  steady: Pair;
  lag: number;
  recoil: number;
  upright: number;
  hurl?: number;
}

const calmArms = { poise: [0, 0], swing: [0, 0], heave: [0, 0], fold: [0, 0], grip: [0, 0], steady: [0, 0] } as const satisfies Partial<Gait>;

const plodding: Gait = { reach: 0.165, duty: 0.62, crouch: 0.09, lift: 0.08, heel: 0.5, bob: 0.03, sway: 0.035, lean: 0.05, nod: 0.04, twist: 0.1, tilt: 0.09, ...calmArms, lag: 0.6, recoil: 0.25, upright: 0.5 };
const lordly: Gait = { reach: 0.26, duty: 0.62, crouch: 0, lift: 0.08, heel: 0.15, bob: 0.075, sway: 0.1, lean: 0.03, nod: 0.04, twist: 0.2, tilt: 0.09, ...calmArms, lag: 0.8, recoil: 0.15, upright: 0.2 };

export const gaits: Record<Walker, Gait> = {
  berserker: { reach: 0.135, duty: 0.5, crouch: 0.03, lift: 0.14, heel: 0.45, bob: 0.05, sway: 0.03, lean: 0.16, nod: 0.07, twist: 0.26, tilt: 0.08, poise: [0.1, 0.1], swing: [0.6, 0.6], heave: [0.08, 0.08], fold: [0.35, 0.35], grip: [0.2, 0.2], steady: [0.15, 0.15], lag: 0.35, recoil: 0.18, upright: 0.5 },
  diver: { ...plodding, reach: 0.15, lift: 0.11, sway: 0.045, tilt: 0.12, swing: [0.3, 0.1], fold: [0.12, 0.05], steady: [0, 0.6], lag: 0.7 },
  harpooner: { ...lordly, reach: 0.24, bob: 0.07, sway: 0.12, tilt: 0.12, swing: [0.06, 0.2], heave: [0.05, 0.05], fold: [0, 0.08], grip: [0.05, 0.12], steady: [0.3, 0], hurl: 0.5 },
  plated: { reach: 0.17, duty: 0.64, crouch: 0.05, lift: 0.09, heel: 0.35, bob: 0.045, sway: 0.05, lean: 0.06, nod: 0.05, twist: 0.12, tilt: 0.12, poise: [0, 0], swing: [0.28, 0.14], heave: [0.05, 0.1], fold: [0.12, 0.06], grip: [0, 0.08], steady: [0, 0.4], lag: 0.7, recoil: 0.14, upright: 0.4 },
  smith: { reach: 0.23, duty: 0.66, crouch: 0.02, lift: 0.1, heel: 0.2, bob: 0.08, sway: 0.12, lean: 0.05, nod: 0.06, twist: 0.16, tilt: 0.12, poise: [0, 0], swing: [0.1, 0.12], heave: [0.05, 0.04], fold: [0.04, 0.08], grip: [0.04, 0], steady: [0, 0], lag: 0.9, recoil: 0.2, upright: 0.3, hurl: 2.5 },
  soldier: { reach: 0.2, duty: 0.56, crouch: 0.065, lift: 0.1, heel: 0.7, bob: 0.024, sway: 0.02, lean: 0.03, nod: 0.03, twist: 0.2, tilt: 0.06, poise: [0, 0], swing: [0.32, 0.24], heave: [0.05, 0.12], fold: [0.15, 0.1], grip: [-0.1, -0.12], steady: [0.45, 0.4], lag: 0.5, recoil: 0.4, upright: 0.5 },
  runner: { reach: 0.3, duty: 0.38, crouch: 0, lift: 0.19, heel: 1, bob: -0.035, sway: 0.012, lean: 0.02, nod: 0.05, twist: 0.26, tilt: 0.05, poise: [0.75, -0.55], swing: [0.75, 0.75], heave: [0, 0], fold: [0.35, 0.35], grip: [0.2, 0.2], steady: [0.2, 0.2], lag: 0.2, recoil: 0.45, upright: 0.5 },
  swarm: { reach: 0.2, duty: 0.36, crouch: 0.02, lift: 0.1, heel: 0, bob: 0.05, sway: 0, lean: 0, nod: 0.14, twist: 0, tilt: 0, ...calmArms, lag: 0.6, recoil: 0.3, upright: 0.5 },
  bearer: { reach: 0.165, duty: 0.62, crouch: 0.09, lift: 0.08, heel: 0.5, bob: 0.03, sway: 0.035, lean: 0.05, nod: 0.04, twist: 0.1, tilt: 0.09, poise: [0, 0], swing: [0.3, 0.05], heave: [0.05, 0.26], fold: [0.1, 0], grip: [0, 0.05], steady: [0, 0.9], lag: 0.6, recoil: 0.25, upright: 0.5 },
  healer: { reach: 0.16, duty: 0.6, crouch: 0.03, lift: 0.045, heel: 0.3, bob: 0.018, sway: 0.015, lean: 0.04, nod: 0.02, twist: 0.12, tilt: 0.03, poise: [0, 0], swing: [0.18, 0.4], heave: [0, 0.03], fold: [0, 0.25], grip: [0, 0], steady: [0, 0], lag: 0.3, recoil: 0.35, upright: 0 },
  colossus: { reach: 0.26, duty: 0.64, crouch: 0.07, lift: 0.15, heel: 0.45, bob: 0.055, sway: 0.11, lean: 0.05, nod: 0.05, twist: 0.16, tilt: 0.13, poise: [0, 0], swing: [0.2, 0.32], heave: [0.05, 0.05], fold: [0.12, 0.2], grip: [0.12, 0], steady: [0.2, 0], lag: 0.9, recoil: 0.16, upright: 0.6 },
  huntsman: { reach: 0.26, duty: 0.62, crouch: 0, lift: 0.08, heel: 0.15, bob: 0.075, sway: 0.1, lean: 0.03, nod: 0.04, twist: 0.2, tilt: 0.09, poise: [0, 0], swing: [0.28, 0.16], heave: [0.03, 0], fold: [0.05, 0.05], grip: [0.35, 0], steady: [0, 0], lag: 0.8, recoil: 0.15, upright: 0.2 },
  cager: { reach: 0.15, duty: 0.66, crouch: 0.04, lift: 0.06, heel: 0.35, bob: 0.04, sway: 0.06, lean: 0.05, nod: 0.05, twist: 0.1, tilt: 0.12, poise: [0, 0], swing: [0.16, 0.12], heave: [0.05, 0.03], fold: [0.12, 0.08], grip: [0, 0], steady: [0, 0], lag: 0.7, recoil: 0.2, upright: 0.4 },
  apothecary: { reach: 0.21, duty: 0.66, crouch: 0, lift: 0.07, heel: 0.15, bob: 0.055, sway: 0.07, lean: 0.05, nod: 0.06, twist: 0.13, tilt: 0.07, poise: [0, 0], swing: [0.14, 0.14], heave: [0.06, 0], fold: [0.12, 0.05], grip: [0.15, 0], steady: [0.3, 0], lag: 0.6, recoil: 0.14, upright: 0.2, hurl: 2.5 },
};

export const spanOf = (kind: Walker): number => (2 * gaits[kind].reach) / gaits[kind].duty;

const real = (value: number): string => value.toFixed(5);
const vec = (values: readonly number[]): string => `vec${values.length}(${values.map(real).join(', ')})`;
const one = (name: string, value: number | readonly number[]): string => (typeof value === 'number' ? `const float ${name} = ${real(value)};` : `const vec${value.length} ${name} = ${vec(value)};`);

function many(name: string, values: readonly (number | readonly number[])[]): string {
  const type = typeof values[0] === 'number' ? 'float' : `vec${(values[0] as readonly number[]).length}`;
  return `const ${type} ${name}[${values.length}] = ${type}[${values.length}](${values.map((value) => (typeof value === 'number' ? real(value) : vec(value))).join(', ')});`;
}

const angle = (from: Point, to: Point): number => Math.atan2(to[2] - from[2], from[1] - to[1]);
const reach = (from: Point, to: Point): number => Math.hypot(to[1] - from[1], to[2] - from[2]);

function legConstants(legs: readonly Leg[]): string[] {
  const footed = ({ ankle, toe, sole }: Leg): boolean => sole > 0 && reach(ankle, toe) > 0;
  return [
    many('HIP', legs.map(({ hip }) => hip)),
    many('KNEE', legs.map(({ knee }) => knee)),
    many('ANKLE', legs.map(({ ankle }) => ankle)),
    many('TOE', legs.map(({ toe }) => toe)),
    many('RESTING', legs.map((leg) => [angle(leg.hip, leg.knee), angle(leg.knee, leg.ankle), footed(leg) ? angle(leg.ankle, leg.toe) : 0])),
    many('SPAN', legs.map((leg) => [reach(leg.hip, leg.knee), reach(leg.knee, leg.ankle), footed(leg) ? reach(leg.ankle, leg.toe) : 0])),
    many('FLAT', legs.map((leg) => (footed(leg) ? Math.acos(Math.min(1, leg.sole / reach(leg.ankle, leg.toe))) : 0))),
    many('BEND', legs.map((_, i) => (i > 1 ? -1 : 1))),
  ];
}

function armConstants({ right, left }: Record<'right' | 'left', Arm>): string[] {
  return [many('SHOULDER', [right.shoulder, left.shoulder]), many('ELBOW', [right.elbow, left.elbow]), many('HAND', [right.hand, left.hand])];
}

function constants(rig: Rig, gait: Gait): string {
  const pairs = (['poise', 'swing', 'heave', 'fold', 'grip', 'steady'] as const).map((name) => many(name.toUpperCase(), gait[name]));
  const single = (['reach', 'duty', 'lift', 'heel', 'bob', 'sway', 'lean', 'nod', 'twist', 'tilt', 'lag', 'recoil', 'upright'] as const).map((name) => one(name.toUpperCase(), gait[name]));
  return [...single, ...pairs, one('HURL', gait.hurl ?? 0), one('CENTER', rig.center), one('HOME', rig.home), one('TREAD', rig.tread ?? 0.02), one('NECK', rig.neck), one('WAIST', rig.waist[0]), one('HEIGHT', rig.center[1] - gait.crouch), ...(rig.legs.length > 0 ? legConstants(rig.legs) : []), ...armConstants(rig.arms), one('BASE', rig.cane?.base ?? [0, 0, 0])].join('\n');
}

const turns = `
attribute vec2 stride;
attribute vec4 jolt;
attribute vec4 legs;
attribute vec4 arms;
attribute vec4 body;
const float TAU = 6.28318531;

void nod(inout vec3 p, inout vec3 n, vec3 pivot, float angle) {
  float c = cos(angle);
  float s = sin(angle);
  vec2 q = p.yz - pivot.yz;
  p.yz = pivot.yz + vec2(q.x * c + q.y * s, q.y * c - q.x * s);
  n.yz = vec2(n.y * c + n.z * s, n.z * c - n.y * s);
}

void spin(inout vec3 p, inout vec3 n, vec3 pivot, float angle) {
  float c = cos(angle);
  float s = sin(angle);
  vec2 q = p.xz - pivot.xz;
  p.xz = pivot.xz + vec2(q.x * c + q.y * s, q.y * c - q.x * s);
  n.xz = vec2(n.x * c + n.z * s, n.z * c - n.x * s);
}

void roll(inout vec3 p, inout vec3 n, vec3 pivot, float angle) {
  float c = cos(angle);
  float s = sin(angle);
  vec2 q = p.xy - pivot.xy;
  p.xy = pivot.xy + vec2(q.x * c - q.y * s, q.x * s + q.y * c);
  n.xy = vec2(n.x * c - n.y * s, n.x * s + n.y * c);
}

vec3 up;
vec3 ahead;
vec3 aside;
vec3 stand;
vec3 ground;

void survey() {
  up = normalize(vec3(instanceMatrix[0].y, instanceMatrix[1].y, instanceMatrix[2].y));
  vec3 z = instanceMatrix[2].xyz;
  ahead = normalize(vec3(z.x, 0.0, (z.z < 0.0 ? -1.0 : 1.0) * length(z.yz)) * mat3(instanceMatrix));
  aside = cross(up, ahead);
  vec3 axis = normalize(mix(vec3(0.0, 1.0, 0.0), up, UPRIGHT));
  stand = CENTER + up * (HEIGHT - dot(CENTER, up));
  ground = stand - axis * (HEIGHT / dot(axis, up));
}

float airOf(float phase) {
  return max(0.0, (phase - DUTY) / (1.0 - DUTY));
}

float travelOf(float phase) {
  float s = airOf(phase);
  float slope = max(-1.8, -2.0 * (1.0 - DUTY) / DUTY);
  float swing = s * s * (6.0 - 4.0 * s) - 1.0 + slope * s * (1.0 - s) * (1.0 - 2.0 * s);
  return stride.y * REACH * (phase < DUTY ? 1.0 - 2.0 * phase / DUTY : swing);
}

float liftOf(float phase) {
  return sin(3.14159265 * pow(airOf(phase), 0.8)) * (1.0 - jolt.z);
}
`;

const treading = `
void tread(inout vec3 p, inout vec3 n, int i, float phase, vec3 hip, float parent, vec3 weight) {
  float s = airOf(phase);
  float pitch = -HEEL * (phase < DUTY ? smoothstep(0.5, 1.0, phase / DUTY) : 1.0 - smoothstep(0.0, 0.65, s)) + 0.3 * HEEL * sin(3.14159265 * s) * s;
  float foot = FLAT[i] + pitch + atan(ahead.y, ahead.z);
  vec3 toe = ground + aside * (TOE[i].x - CENTER.x) + ahead * (HOME + HOLD(i) + travelOf(phase)) + up * (TREAD + LIFT * liftOf(phase) + SPAN[i].z * 0.45 * max(0.0, -sin(pitch)));
  vec2 gap = toe.yz + SPAN[i].z * vec2(cos(foot), -sin(foot)) - hip.yz;
  vec2 bone = SPAN[i].xy;
  float d = clamp(length(gap), abs(bone.x - bone.y) + 0.01, (bone.x + bone.y) * 0.998);
  float base = atan(gap.y, -gap.x);
  float thigh = base + BEND[i] * acos(clamp((bone.x * bone.x + d * d - bone.y * bone.y) / (2.0 * bone.x * d), -1.0, 1.0)) - RESTING[i].x;
  float shin = base - BEND[i] * acos(clamp((bone.y * bone.y + d * d - bone.x * bone.x) / (2.0 * bone.y * d), -1.0, 1.0)) - RESTING[i].y;
  vec3 level = up * (p.x - TOE[i].x) * up.x * weight.z;
  float along = max(weight.z, weight.x * clamp((HIP[i].y - p.y) / (HIP[i].y - TOE[i].y), 0.0, 1.0));
  if (SPAN[i].z > 0.0) nod(p, n, ANKLE[i], (foot - RESTING[i].z - shin) * weight.z);
  nod(p, n, KNEE[i], (shin - thigh) * weight.y);
  nod(p, n, HIP[i], (thigh - parent) * weight.x);
  p.x += (toe.x - TOE[i].x - hip.x + HIP[i].x) * along;
  p -= level;
}
`;

const robes = `
  float hem = body.z * step(legs.x + legs.y, 0.7);
  p.z += hem * (cos(beat - 0.3) * clamp((at.x - CENTER.x) * 6.0, -1.0, 1.0) * REACH * 0.45 - 0.02);
  p.xz += hem * 0.016 * vec2(sin(jolt.w * 3.0 + at.z * 14.0), cos(jolt.w * 4.0 + at.x * 16.0));
`;

const cloths: Partial<Record<Walker, string>> = {
  runner: `
    p.y += body.z * (sin(jolt.w * 11.0 + at.z * 9.0) * 0.045 + cos(2.0 * beat - 2.2) * 0.04);
    p.x += body.z * sin(jolt.w * 7.0 + at.z * 7.0) * 0.03;
  `,
  bearer: `
    p.z += body.z * (cos(2.0 * beat - 1.8) * 0.03 + sin(jolt.w * 13.0 + at.z * 8.0) * 0.008);
    p.x += body.z * sin(beat - 1.2) * 0.02;
  `,
  healer: robes,
  huntsman: `
    p.z += body.z * (sin(jolt.w * 2.0 + at.x * 3.0) * 0.07 + cos(2.0 * beat - 1.4) * 0.04 - 0.05);
    p.x += body.z * (sin(jolt.w * 1.6 + at.y * 3.0) * 0.05 - sin(beat - 1.2) * 0.05);
  `,
  harpooner: `
    p.z += body.z * (sin(jolt.w * 2.0 + at.x * 3.0) * 0.06 + cos(2.0 * beat - 1.4) * 0.04 - 0.05);
    p.x += body.z * (sin(jolt.w * 1.6 + at.y * 3.0) * 0.04 - sin(beat - 1.2) * 0.05);
  `,
  berserker: `
    float ember = legs.w * step(1.0, color.r);
    p.y += ember * at.y * (0.25 + 0.45 * sin(jolt.w * 9.0 + at.x * 23.0 + at.z * 17.0)) * (1.0 - jolt.z);
    p.y += body.z * (sin(jolt.w * 8.0 + at.x * 9.0) * 0.02 + cos(2.0 * beat - 2.0) * 0.05);
    p.x += body.z * sin(jolt.w * 6.0 + at.y * 7.0) * 0.025;
  `,
  cager: `
    vec3 strap = vec3(0.0, 0.74, -0.12);
    float caged = step(0.3, body.z);
    float walked = 1.0 - 0.8 * jolt.z;
    p.y += caged * step(body.z, 0.8) * abs(sin(jolt.w * 5.0 + floor(at.x * 3.0) * 2.1 + floor(at.z * 3.0) * 1.3)) * 0.045;
    nod(p, n, strap, caged * (0.05 * cos(2.0 * beat - 1.5) * walked + 0.02 * sin(jolt.w * 1.7)));
    roll(p, n, strap, caged * (0.1 * sin(beat - 1.1) * walked + 0.02 * sin(jolt.w * 2.3)));
  `,
  apothecary: `
    float shelved = step(1.1, at.y);
    p.z += (1.0 - shelved) * body.z * (sin(jolt.w * 2.0 + at.x * 3.0) * 0.06 + cos(2.0 * beat - 1.4) * 0.04 - 0.04);
    p.x += (1.0 - shelved) * body.z * (sin(jolt.w * 1.6 + at.y * 3.0) * 0.04 - sin(beat - 1.2) * 0.04);
    roll(p, n, vec3(0.0, 1.1, -0.5), shelved * body.z * 0.05 * sin(beat - 1.3) * (1.0 - 0.8 * jolt.z));
  `,
};

const longCoat = `
  p += up * smoothstep(1.0, 0.1, at.y) * step(legs.x + legs.y + arms.x + arms.y, 0.5) * (at.y - dot(p, up));
  p.xz = mix(p.xz, stand.xz, (legs.x + legs.y) * smoothstep(0.15, 0.5, at.y) * 0.6);
`;

const hems: Partial<Record<Walker, string>> = {
  healer: 'p += up * body.z * step(legs.x + legs.y, 0.7) * (at.y - dot(p, up));',
  huntsman: longCoat,
  apothecary: longCoat,
  harpooner: longCoat,
};

const cane = (side: number): string => `
  float planting = fract(stride.x + ${side === 0 ? '0.0' : '0.5'});
  vec3 hand = HAND[${side}];
  vec3 unused = vec3(0.0, 1.0, 0.0);
  wield(hand, unused, ${side}, vec3(1.0, 1.0, 0.0), beat);
  bow(hand, unused, 1.0, beat);
  hand += shift;
  vec3 base = ground + aside * (BASE.x - CENTER.x) + ahead * (BASE.z - CENTER.z + travelOf(planting)) + up * (BASE.y + LIFT * liftOf(planting));
  vec3 from = normalize(HAND[${side}] - BASE);
  vec3 to = normalize(hand - base);
  vec3 axis = cross(from, to);
  float near = 1.0 / (1.0 + dot(from, to));
  vec3 rod = at - BASE;
  float held = arms.w * arms.${side === 0 ? 'x' : 'y'};
  p = mix(p, base + rod + cross(axis, rod) + cross(axis, cross(axis, rod)) * near, held);
  n = mix(n, normal + cross(axis, normal) + cross(axis, cross(axis, normal)) * near, held);
`;

const walking = (kind: Walker, rig: Rig): string => `
void wield(inout vec3 p, inout vec3 n, int i, vec3 weight, float beat) {
  float side = i == 0 ? 1.0 : -1.0;
  float awake = 1.0 - 0.6 * jolt.y;
  float swing = side * cos(beat - LAG) * awake;
  float fold = FOLD[i] * (0.5 + swing * 0.5);
  float raise = POISE[i] + SWING[i] * swing + HEAVE[i] * cos(2.0 * beat - LAG - 0.6) + (i == 0 ? HURL * max(0.0, -jolt.x) : 0.0);
  float wrist = -STEADY[i] * (raise - POISE[i] + fold) + GRIP[i] * side * cos(beat - LAG - 0.9) * awake + jolt.x * RECOIL * (0.7 - 1.6 * STEADY[i]) + jolt.y * 0.12 * sin(jolt.w * 5.0 - 1.4 + side);
  nod(p, n, HAND[i], wrist * weight.z);
  nod(p, n, ELBOW[i], (fold + jolt.x * RECOIL * 0.3) * weight.y);
  nod(p, n, SHOULDER[i], (raise + jolt.x * RECOIL * 0.3) * weight.x);
}

void bow(inout vec3 p, inout vec3 n, float weight, float beat) {
  vec3 waist = vec3(CENTER.x, WAIST, CENTER.z);
  float still = 1.0 - 0.5 * jolt.z;
  nod(p, n, waist, (-LEAN * (1.0 - jolt.z) + NOD * still * cos(2.0 * beat - 0.7) + RECOIL * abs(jolt.x) + 0.15 * jolt.y * sin(jolt.w * 5.0) + 0.02 * jolt.z * sin(jolt.w * 2.0)) * weight);
  spin(p, n, waist, (TWIST * still * cos(beat - 0.25) + 0.12 * jolt.y * sin(jolt.w * 3.0)) * weight);
  roll(p, n, waist, (0.17 * jolt.y * cos(jolt.w * 5.0) - TILT * still * sin(beat - 0.3)) * weight);
}

vec3 pose(vec3 at, inout vec3 n) {
  survey();
  vec3 p = at;
  float beat = stride.x * TAU;
  vec3 shift = stand - CENTER - up * BOB * cos(2.0 * beat - 0.35) * (1.0 - 0.6 * jolt.z) + aside * (SWAY * sin(beat - 0.1) + 0.03 * jolt.y * sin(jolt.w * 5.0 + 0.6));
  ${cloths[kind] ?? ''}
  ${rig.legs.length > 0 ? `
  if (legs.x + legs.y > 0.0) {
    int i = legs.x > legs.y ? 0 : 1;
    tread(p, n, i, fract(stride.x + (i == 0 ? 0.0 : 0.5)), HIP[i] + shift, 0.0, vec3(max(legs.x, legs.y), legs.zw));
  }` : ''}
  if (arms.x + arms.y > 0.0) wield(p, n, arms.x > arms.y ? 0 : 1, vec3(max(arms.x, arms.y), arms.zw), beat);
  if (body.y > 0.0) {
    nod(p, n, NECK, (-NOD * 0.7 * cos(2.0 * beat - 0.7) - RECOIL * 0.5 * abs(jolt.x) + 0.2 * jolt.y * sin(jolt.w * 5.0 - 1.1)) * body.y);
    spin(p, n, NECK, -0.85 * TWIST * cos(beat - 0.25) * body.y);
    roll(p, n, NECK, (0.7 * TILT * sin(beat - 0.3) + 0.2 * jolt.y * cos(jolt.w * 5.0 - 1.1)) * body.y);
  }
  bow(p, n, body.x, beat);
  p += shift;
  ${hems[kind] ?? ''}
  ${rig.cane ? cane(rig.cane.side === 'right' ? 0 : 1) : ''}
  return p;
}
`;

const galloping = `
vec3 pose(vec3 at, inout vec3 n) {
  survey();
  vec3 p = at;
  float beat = stride.x * TAU;
  float live = 1.0 - jolt.z;
  float flex = 0.34 * cos(beat - 0.5) * live;
  float pitch = NOD * sin(beat + 0.4) * live + RECOIL * jolt.x + 0.1 * jolt.y * sin(jolt.w * 5.0);
  vec3 spine = vec3(0.0, CENTER.y + 0.05, 0.02);
  vec3 shift = stand - CENTER + up * (BOB * cos(2.0 * beat + 2.4) * live - 0.02 * jolt.y);
  float free = 1.0;
  if (legs.x + legs.y > 0.0) {
    int i = (legs.x > legs.y ? 0 : 1) + (body.w > 0.5 ? 2 : 0);
    vec3 hip = HIP[i];
    vec3 unused = n;
    float rump = body.w > 0.5 ? flex : 0.0;
    nod(hip, unused, spine, rump);
    nod(hip, unused, CENTER, pitch);
    float phase = fract(stride.x + (i == 0 ? 0.52 : i == 1 ? 0.42 : i == 2 ? 0.0 : 0.9));
    free = 1.0 - clamp((HIP[i].y - at.y) / (HIP[i].y - TOE[i].y), 0.0, 1.0);
    tread(p, n, i, phase, hip + shift, rump + pitch, vec3(max(legs.x, legs.y), legs.zw));
  }
  nod(p, n, vec3(0.0, CENTER.y + 0.06, -0.24), (0.45 * sin(beat - 1.2) * live + 0.12 * sin(jolt.w * 6.0) - 0.4 * jolt.y) * body.z);
  p.x += body.z * (0.06 * sin(jolt.w * 8.0 + at.z * 5.0) + 0.05 * sin(beat));
  nod(p, n, NECK, (-0.8 * pitch - 0.16 * cos(beat - 0.6) * live - 0.35 * jolt.y + 0.2 * jolt.y * sin(jolt.w * 5.0 - 1.0)) * body.y);
  spin(p, n, NECK, 0.25 * jolt.y * sin(jolt.w * 3.0) * body.y);
  nod(p, n, spine, flex * body.x);
  nod(p, n, CENTER, pitch);
  roll(p, n, vec3(0.0), 0.2 * jolt.y * cos(jolt.w * 5.0) * free);
  return p + shift;
}
`;

const gliding = `
attribute vec2 stride;
attribute vec4 jolt;
vec3 pose(vec3 at, inout vec3 n) {
  float wing = smoothstep(0.2, 1.0, abs(at.x));
  at.y += wing * sin(jolt.w * 2.6 + stride.x * 6.28318531) * 0.09 + sin(jolt.w * 9.0 + at.x * 6.0) * 0.012 * step(0.8, at.y);
  return at;
}
`;

interface Flight {
  heart: Point;
  yaw: Pair;
  roll: Pair;
  pitch: Pair;
  hubs: readonly Point[];
  blade: number;
}

const flights: Record<Exclude<Flyer, 'glider'>, Flight> = {
  balloon: { heart: [0, 1.4, 0], yaw: [0.4, 0.5], roll: [0.09, 1.3], pitch: [0.05, 1.1], hubs: [], blade: 0 },
  commodore: { heart: [0, 1.2, 0], yaw: [0.05, 0.4], roll: [0.045, 0.8], pitch: [0.035, 0.6], hubs: PROPELLERS, blade: BLADE },
};

const WHIRL = 12;

const floating = ({ heart, yaw, roll, pitch, hubs, blade }: Flight): string => `
attribute vec2 stride;
attribute vec4 jolt;

void turnBy(inout vec2 p, inout vec2 n, float angle) {
  mat2 turn = mat2(cos(angle), sin(angle), -sin(angle), cos(angle));
  p = turn * p;
  n = turn * n;
}

void whirl(inout vec3 p, inout vec3 n, vec3 hub, float angle) {
  vec3 q = p - hub;
  if (abs(q.z) > 0.05 || length(q.xy) > ${real(blade)}) return;
  turnBy(q.xy, n.xy, angle);
  p = q + hub;
}

vec3 pose(vec3 at, inout vec3 n) {
  float beat = jolt.w;
  ${hubs.map((hub, i) => `whirl(at, n, ${vec(hub)}, ${i % 2 ? '-' : ''}${WHIRL}.0 * beat);`).join('\n  ')}
  vec3 p = at - ${vec(heart)};
  turnBy(p.xy, n.xy, ${real(roll[0])} * sin(beat * ${real(roll[1])}) + 0.04 * jolt.x);
  turnBy(p.yz, n.yz, ${real(pitch[0])} * sin(beat * ${real(pitch[1])} + 1.0));
  turnBy(p.xz, n.xz, ${real(yaw[0])} * sin(beat * ${real(yaw[1])}));
  return p + ${vec(heart)};
}
`;

function motion(kind: EnemyKind, sculpted: boolean): string {
  if (isFlyer(kind)) return kind === 'glider' ? gliding : floating(flights[kind]);
  const rig = (sculpted && rigs[kind].sculpted) || rigs[kind].built;
  const quadruped = rig.legs.length > 2;
  const footing = quadruped ? '#define HOLD(i) (HIP[i].z - CENTER.z)' : '#define HOLD(i) 0.0';
  return [constants(rig, gaits[kind]), footing, turns, rig.legs.length > 0 ? treading : '', quadruped ? galloping : walking(kind, rig)].join('\n');
}

const parted = `
  vec3 cutWay = vec3(cleft.x, sqrt(max(0.0, 1.0 - dot(cleft.xy, cleft.xy))), cleft.y);
  float cutSide = dot(posed, cutWay) - cleft.z * cutWay.y;
  float cutGap = cutSide < 0.0 ? -cleft.w : cleft.w;
  transformed = posed + cutWay * cutGap;
  vCleft = vec2(cutSide + cutGap, cleft.w);
`;

const tinted = `
  float edge = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 2.0);
  outgoingLight += diffuseColor.rgb * uLift;
  if (vTint.b < 0.0) {
    vec3 own = abs(outgoingLight);
    float tone = dot(own, vec3(0.5, 0.9, 0.6));
    vec3 brass = mix(mix(vec3(0.105, 0.05, 0.014), vec3(0.527, 0.309, 0.078), smoothstep(0.0, 0.26, tone)), vec3(0.791, 0.658, 0.371), smoothstep(0.35, 0.8, tone));
    vec3 enamel = mix(vec3(0.006, 0.01, 0.055), vec3(0.051, 0.102, 0.332), smoothstep(0.05, 0.55, tone));
    outgoingLight = mix(enamel, brass, smoothstep(0.0, 0.04, own.r - own.b));
  }
  outgoingLight += max(vTint - 1.0, 0.0) * (0.22 + edge * 0.5);
  outgoingLight += vec3(1.0, 0.92, 0.78) * edge * 0.12;
  float cut = vCleft.y - abs(vCleft.x);
  if (cut > 0.0) outgoingLight = mix(vec3(1.0), vec3(0.02, 0.03, 0.06), smoothstep(0.02, 0.035, cut));
  #include <opaque_fragment>
`;

export function hunterMaterial(kind: EnemyKind, model: HunterModel | null, flatShading = false): THREE.MeshLambertMaterial {
  const material = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, flatShading, ...(model ? { map: model.map } : { vertexColors: true }) });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uLift: { value: model ? 0.75 : 0.15 } });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec4 cleft;\nvarying vec2 vCleft;\nvarying vec3 vTint;\n${motion(kind, model !== null)}`)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvec3 posed = pose(position, objectNormal);')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${parted}\nvTint = vec3(1.0);\n#ifdef USE_INSTANCING_COLOR\nvTint = instanceColor.rgb;\n#endif`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uLift;\nvarying vec2 vCleft;\nvarying vec3 vTint;')
      .replace('#include <opaque_fragment>', tinted);
  };
  material.customProgramCacheKey = () => `hunter-${kind}-${model ? 'sculpted' : 'built'}`;
  return material;
}
