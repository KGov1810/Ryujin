import * as THREE from 'three';
import { V, curvedCone, glow, leaf, loft, mesh, orient, rock, seeded, solid } from './parts.ts';
import type { Key } from './parts.ts';
import { buildHead, leg, onSpine, placeHead, ridge, wingPair } from './anatomy.ts';
import type { Palette } from './anatomy.ts';
import { hoop } from './fabled.ts';
import { bead, rod, rolled, rollOf, turns } from './props.ts';
import type { Point } from './props.ts';
import { body, group, horn, legs4 } from './roster.ts';
import { ball, SIDES, tube } from './young.ts';

interface MushroomOptions {
  spots?: number;
  sides?: number;
  seed?: number;
}

function mushroom(at: THREE.Vector3, up: THREE.Vector3, size: number, cap: string, { spots = 3, sides = 9, seed = 1 }: MushroomOptions = {}): THREE.Group {
  const chance = seeded(seed);
  const stem = mesh(new THREE.CylinderGeometry(0.2, 0.28, 0.6, 6, 1, true), solid('#fff3dc'));
  stem.position.y = 0.3;
  const top = mesh(new THREE.SphereGeometry(0.72, sides, Math.ceil(sides / 3), 0, Math.PI * 2, 0, Math.PI / 2), solid(cap));
  top.position.y = 0.52;
  top.scale.y = 0.78;
  const under = mesh(new THREE.ConeGeometry(0.7, 0.16, sides, 1, true), solid('#f2dcbb'));
  under.position.y = 0.48;
  under.rotation.x = Math.PI;
  const dots = Array.from({ length: spots }, (_, i) => {
    const tilt = i === 0 ? 0.12 : 0.62 + chance() * 0.5;
    const turn = i * 2.4 + chance() * 0.4;
    const out = V(Math.sin(tilt) * Math.cos(turn), Math.cos(tilt), Math.sin(tilt) * Math.sin(turn));
    const wide = 0.11 + chance() * 0.06;
    return orient(mesh(new THREE.CylinderGeometry(wide, wide + 0.02, 0.07, 6), solid('#fff8ea')), V(out.x * 0.72, 0.52 + out.y * 0.56, out.z * 0.72), V(out.x, out.y * 1.28, out.z));
  });
  const whole = group(stem, top, under, dots);
  whole.scale.setScalar(size);
  return orient(whole, at, up);
}

function comma(turn: number): THREE.Group {
  const ink = solid('#1d1a22');
  const at = (angle: number, reach: number): THREE.Vector2 => new THREE.Vector2(Math.cos(angle) * reach, Math.sin(angle) * reach);
  const steps = Array.from({ length: 7 }, (_, i) => i / 6);
  const outer = steps.map((share) => at(turn + share * 2.1, 0.43 + share * 0.05));
  const inner = steps.map((share) => at(turn + share * 2.1, 0.23 + share * 0.23)).reverse();
  const round = turns(8, (angle) => at(turn, 0.28).add(at(angle, 0.16)));
  return group([[...outer, ...inner], round].map((outline) => mesh(new THREE.ShapeGeometry(new THREE.Shape(outline)), ink)));
}

export const wildModels = {
  kinoko() {
    const p: Palette = { back: '#e9cfa4', side: '#f6e4c3', belly: '#fffaf0', bellyDark: '#ecd9b8', horn: '#c93a2b', eye: '#2a1a20', mouth: '#a5493f', claw: '#8c6a4a' };
    const k: Key[] = [
      [0.75, 0.55, -1.2, 0.04, 0.04],
      [0.52, 0.3, -1.08, 0.11, 0.11],
      [0.14, 0.42, -0.84, 0.25, 0.24],
      [0, 0.68, -0.4, 0.5, 0.46],
      [0, 0.76, 0.05, 0.54, 0.5],
      [0, 1.02, 0.36, 0.36, 0.36],
      [0, 1.26, 0.46, 0.24, 0.24],
    ];
    const head = placeHead(buildHead(p, { eye: 0.15, round: true, brow: 0, snout: 0.45, width: 1.18, teeth: false, jaw: 0.1 }), k, { scale: 1.3, pitch: 0.08, forward: 0.14, lift: 0.08 });
    head.add(mushroom(V(0, -0.12, -0.16), V(0, 1, -0.42), 0.98, '#d23b2a', { spots: 9, sides: 16, seed: 3 }));
    const roll = rollOf(k);
    const grown = ([[0.46, -0.75, 0.38, '#d23b2a'], [0.42, 0.8, 0.34, '#e8742f'], [0.56, 0.95, 0.26, '#d23b2a'], [0.32, 0.05, 0.36, '#e8742f']] as const).map(([share, angle, size, cap], i) => {
      const o = onSpine(k, share, roll + angle);
      return mushroom(o.p.clone().addScaledVector(o.dir, -0.04), o.dir, size, cap, { seed: i + 5 });
    });
    const sprouts = ([[0.86, 0.62, 0.3, '#e8742f'], [-0.9, 0.4, 0.24, '#d23b2a']] as const).map(([x, z, size, cap], i) => mushroom(V(x, -0.02, z), V(x * 0.12, 1, 0.05), size, cap, { seed: i + 11 }));
    const spores = ([[-0.95, 1.1, 0.75], [0.9, 1.35, 0.55], [-0.8, 0.65, -0.6], [0.75, 1.7, -0.7], [-0.55, 1.75, -0.85]] as Point[]).map((at, i) => bead(V(...at), 0.045 + (i % 3) * 0.012, glow('#ffd98a'), 0));
    return group(body(k, p, { color: rolled(p, () => roll, { belly: -0.3 }) }), head, grown, sprouts, spores, legs4(p, { x: 0.36, y: 0.5, zb: -0.42, zf: 0.36, r: 0.18, claw: 0.08 }));
  },
  kiba() {
    const p: Palette = { back: '#4a2531', side: '#6d3542', belly: '#d9b9a6', bellyDark: '#b08d7c', horn: '#f6ead2', eye: '#ffcf3a', mouth: '#c02a35', claw: '#f6ead2', tooth: '#fffaf0' };
    const k: Key[] = [
      [0.8, 0.9, -1.95, 0.03, 0.03],
      [0.66, 0.52, -1.75, 0.09, 0.09],
      [0.26, 0.5, -1.4, 0.16, 0.16],
      [0.03, 0.78, -1, 0.29, 0.3],
      [0, 0.98, -0.5, 0.4, 0.42],
      [0, 1, 0, 0.46, 0.5],
      [0, 1.12, 0.38, 0.42, 0.46],
      [0, 1.36, 0.64, 0.3, 0.32],
      [0, 1.52, 0.8, 0.27, 0.28],
    ];
    const ivory = '#fffaf0';
    const head = placeHead(buildHead(p, { eye: 0.095, brow: 0.95, snout: 1.2, width: 1.18, jaw: 0.72, horns: [horn([0.22, 0.2, -0.2], [0.35, 0.2, -1], [0, 0.35, 0], 0.62, 0.085)] }), k, { scale: 1.34, pitch: -0.02, forward: 0.2, lift: 0.04 });
    for (const s of SIDES) {
      head.add(
        curvedCone(V(s * 0.17, -0.04, 0.62), V(s * 0.14, -1, 0.12), V(0, 0, -0.35), 0.62, 0.08, ivory),
        curvedCone(V(s * 0.23, -0.04, 0.42), V(s * 0.12, -1, 0.05), V(0, 0, -0.15), 0.26, 0.05, ivory),
        curvedCone(V(s * 0.22, -0.38, 0.48), V(s * 0.28, 1, 0.22), V(s * 0.1, 0, -0.25), 0.44, 0.06, ivory),
        ...[0, 1, 2, 3].map((i) => leaf(V(s * 0.34, 0.12 - i * 0.11, -0.12), V(s * 0.9, 0.35 - i * 0.28, -1), V(0, 0.3, 1), 0.5 - i * 0.05, 0.16, '#2e151d', '#8a4453')),
      );
    }
    const roll = rollOf(k);
    const chance = seeded(9);
    const mane = Array.from({ length: 34 }, () => {
      const o = onSpine(k, 0.62 + chance() * 0.32, roll + (chance() - 0.5) * 3.3);
      return leaf(o.p, o.dir.clone().addScaledVector(o.t, -1.1), o.side, 0.42 + chance() * 0.24, 0.17, '#2e151d', '#8a4453');
    });
    const ribs = [0.42, 0.5, 0.58].flatMap((share) => SIDES.map((s) => {
      const o = onSpine(k, share, roll + s * 1.25);
      return curvedCone(o.p.clone().addScaledVector(o.dir, 0.02), V(0, -1, 0).addScaledVector(o.dir, 0.55), o.dir.clone().multiplyScalar(-0.5), 0.46, 0.05, '#f6ead2', { rings: 4, segs: 5 });
    }));
    const collar = Array.from({ length: 9 }, (_, i) => {
      const o = onSpine(k, 0.86, roll + Math.PI + (i - 4) * 0.47);
      return curvedCone(o.p, o.dir.clone().addScaledVector(o.t, 0.5), V(0, 0, 0), i % 2 ? 0.24 : 0.34, 0.045, ivory, { rings: 2, segs: 5 });
    });
    return group(body(k, p, { color: rolled(p, () => roll, { stripes: 0.14 }) }), head, mane, ribs, collar, ridge(k, { from: 0.06, to: 0.45, count: 8, size: 0.24, style: 'leaf', color: '#2e151d', tip: '#8a4453', lean: 0.8, angle: roll }), legs4(p, { x: 0.36, y: 0.88, zb: -0.68, zf: 0.38, r: 0.2, paw: 1.2, claw: 0.22 }));
  },
  kumo() {
    const p: Palette = { back: '#33294f', side: '#4d3f75', belly: '#b9a6e0', bellyDark: '#8f7bc0', horn: '#e8443f', eye: '#ff5a4a', mouth: '#7a1f3b', claw: '#e8443f' };
    const k: Key[] = [
      [0, 0.95, -0.2, 0.12, 0.12],
      [0, 0.94, 0.02, 0.3, 0.28],
      [0, 0.98, 0.32, 0.36, 0.34],
      [0, 1.1, 0.62, 0.28, 0.27],
      [0, 1.24, 0.8, 0.2, 0.2],
    ];
    const sac = ball(V(0, 1.28, -0.88), 0.68, solid('#392e5a'), V(0.98, 0.94, 1.15));
    sac.rotation.x = -0.35;
    const marks = [0, 1, 2].flatMap((i) => SIDES.map((s) => leaf(V(0, 1.3 + Math.cos(0.15 + i * 0.5) * 0.66, -0.86 - Math.sin(i * 0.5 - 0.1) * 0.78), V(s, 0.12, i * 0.12), V(0, 1, -i * 0.5), 0.38 - i * 0.06, 0.26, '#e8443f', '#ffa07a')));
    const head = placeHead(buildHead(p, { eye: 0.12, eyeGlow: true, noPupil: true, brow: 0, snout: 0.7, width: 1.08, jaw: 0.24, teeth: false, horns: [horn([0.16, 0.27, -0.16], [0.35, 0.75, -0.7], [0, 0.4, 0.2], 0.42, 0.055)] }), k, { scale: 1.2, pitch: 0.12, forward: 0.12, lift: 0.04 });
    const spare = glow('#ff5a4a');
    for (const s of SIDES) {
      head.add(
        ...([[0.15, 0.3, 0.2, 0.062], [0.34, 0.25, 0.02, 0.05], [0.075, 0.25, 0.32, 0.042]] as const).map(([x, y, z, size]) => bead(V(s * x, y, z), size, spare)),
        curvedCone(V(s * 0.12, -0.12, 0.6), V(s * 0.25, -0.8, 0.5), V(-s * 0.6, -0.1, 0), 0.32, 0.055, '#e8443f'),
      );
    }
    const limbs = SIDES.flatMap((s) => ([[0.8, 0.96], [0.3, 1.24], [-0.3, 1.24], [-0.88, 1]] as const).map(([z, reach], i) => {
      const knee = V(s * reach * 0.62, 1.84 - Math.abs(i - 1.5) * 0.14, 0.18 + z * 0.62);
      const keys: Key[] = [
        [s * 0.22, 1, 0.36 - i * 0.12, 0.09, 0.09],
        [s * reach * 0.4, 1.56, 0.27 + z * 0.32, 0.085, 0.085],
        [knee.x, knee.y, knee.z, 0.08, 0.08],
        [s * reach * 0.88, 0.95, 0.18 + z * 0.92, 0.062, 0.062],
        [s * reach, 0, 0.18 + z * 1.08, 0.014, 0.014],
      ];
      return group(loft(keys, { rings: 9, segs: 5, side: V(0, 0, 1), color: (share) => (share > 0.78 ? '#e8443f' : '#392e5a') }), bead(knee, 0.115, solid('#e8443f')));
    }));
    const silk = glow('#efe8ff');
    const hub = V(-0.45, 2.45, -1.1);
    const spokes = turns(8, (angle) => V(Math.cos(angle) * 0.66, Math.sin(angle) * 0.5, Math.sin(angle) * -0.4).add(hub));
    const web = [
      spokes.map((end) => rod(hub, end, 0.013, silk)),
      [0.36, 0.66, 0.94].flatMap((share) => spokes.map((end, i) => rod(hub.clone().lerp(end, share), hub.clone().lerp(spokes[(i + 1) % spokes.length]!, share), 0.011, silk))),
      rod(V(0, 1.2, -1.6), hub, 0.014, silk),
    ];
    return group(body(k, p, { belly: -0.4 }), sac, marks, head, limbs, web);
  },
  renge() {
    const p: Palette = { back: '#f3b6cb', side: '#fbd8e3', belly: '#fffafc', bellyDark: '#f6dbe4', horn: '#58a07a', wing: '#ff9fc0', wingEdge: '#fff0f5', eye: '#2f7a5c', mouth: '#b04a6c', claw: '#58a07a' };
    const k: Key[] = [
      [0.9, 0.98, 0.6, 0.03, 0.03],
      [0.92, 0.72, 0.3, 0.08, 0.08],
      [0.76, 0.62, -0.2, 0.15, 0.15],
      [0.2, 0.68, -0.58, 0.22, 0.22],
      [-0.46, 0.74, -0.34, 0.27, 0.27],
      [-0.46, 0.84, 0.3, 0.29, 0.29],
      [0.02, 1.12, 0.45, 0.27, 0.28],
      [0.12, 1.55, 0.3, 0.22, 0.23],
      [0.02, 1.95, 0.32, 0.17, 0.18],
      [0, 2.18, 0.44, 0.16, 0.16],
    ];
    const green = solid('#58a07a');
    const head = placeHead(buildHead(p, { eye: 0.125, round: true, brow: 0.12, snout: 0.85, width: 0.96, teeth: false, jaw: 0.08, horns: [horn([0.16, 0.26, -0.14], [0.4, 0.85, -0.6], [0, 0.3, 0.1], 0.5, 0.05, { color: '#58a07a', tip: '#c8f0d4' })] }), k, { scale: 1.16, pitch: 0.14, forward: 0.14, lift: 0.04 });
    head.add(...[-2, -1, 0, 1, 2].map((i) => leaf(V(i * 0.09, 0.33, 0.06), V(i * 0.35, 1, -0.25 + Math.abs(i) * 0.05), V(0, 0.2, 1), 0.4 - Math.abs(i) * 0.05, 0.2, '#ff7fae', '#fff0f5')));
    for (const s of SIDES) {
      head.add(
        leaf(V(s * 0.32, 0.02, -0.08), V(s, 0.35, -0.6), V(0, 0.4, 1), 0.44, 0.22, '#7cc79c', '#e2ffe8'),
        tube([[s * 0.16, -0.02, 0.6], [s * 0.45, -0.1, 0.72], [s * 0.7, 0.08, 0.6], [s * 0.88, -0.06, 0.4]], 0.018, green),
      );
    }
    const petals = ([[12, 0.67, 0.05, 0.95, 0.42, '#ff8fb8'], [10, 0.53, 0.12, 0.98, 0.9, '#ffb1cd'], [8, 0.38, 0.18, 0.86, 2.8, '#ffd3e2']] as const).flatMap(([count, reach, height, length, rise, color], row) => turns(count, (angle) => {
      const out = V(Math.cos(angle + row * 0.3), 0, Math.sin(angle + row * 0.3));
      const facing = row === 2 ? V(out.x, 0.3, out.z) : V(-out.x, 0.6, -out.z);
      return leaf(out.clone().multiplyScalar(reach).setY(height), out.clone().setY(rise), facing, length, 0.58 - row * 0.05, color, '#fff4f8');
    }));
    const pad = mesh(new THREE.CylinderGeometry(1.75, 1.68, 0.09, 22, 1, false, 0.25, Math.PI * 2 - 0.5), solid('#4f9a6e'));
    const veins = Array.from({ length: 9 }, (_, i) => rod(V(0, 0.045, 0), V(Math.sin(0.65 + i * 0.62) * 1.6, 0.045, Math.cos(0.65 + i * 0.62) * 1.6), 0.024, solid('#8fd0a4')));
    const heart = mesh(new THREE.CylinderGeometry(0.42, 0.3, 0.3, 12), solid('#f3d35c'));
    heart.position.y = 0.3;
    const lotus = group(pad, veins, heart, petals);
    lotus.scale.set(0.7, 0.85, 0.7);
    const rollAt = (share: number): number => Math.PI + THREE.MathUtils.smoothstep(share, 0.45, 0.7) * 1.05;
    const spines = [[0.14, 0.44, 6], [0.62, 0.92, 7]].map(([from = 0, to = 1, count]) => ridge(k, { from, to, count, size: 0.26, style: 'leaf', color: '#7cc79c', tip: '#e2ffe8', lean: 0.7, angle: rollAt(to) }));
    const drops = ([[0.95, 1.6, 0.6], [-0.95, 1.45, -0.35], [-0.8, 2.35, -0.3]] as Point[]).map((at, i) => bead(V(...at), 0.05 + i * 0.015, glow('#ffd1e4'), 0));
    return group(lotus, body(k, p, { color: rolled(p, rollAt, { belly: -0.4 }) }), head, spines, drops, wingPair(p, { style: 'leaf', scale: 0.62, yaw: 0.35 }, [0.18, 1.38, 0.28]));
  },
  mogura() {
    const p: Palette = { back: '#6b4a38', side: '#8a6148', belly: '#c9a27c', bellyDark: '#a07c5b', horn: '#e9dcc0', eye: '#120c10', mouth: '#a2505a', claw: '#f2e6cb' };
    const k: Key[] = [
      [0, 0.08, -1.2, 0.05, 0.05],
      [0, 0.22, -1.02, 0.24, 0.2],
      [0, 0.44, -0.7, 0.5, 0.44],
      [0, 0.66, -0.25, 0.64, 0.58],
      [0, 0.86, 0.2, 0.6, 0.57],
      [0, 1.1, 0.52, 0.45, 0.43],
      [0, 1.3, 0.74, 0.35, 0.33],
    ];
    const pink = solid('#ff8fa0');
    const head = placeHead(buildHead(p, { eye: 0.075, brow: 0, snout: 1, width: 1.12, jaw: 0.16, horns: [horn([0.3, 0.16, -0.16], [0.8, 0.45, -0.8], [0, 0.35, 0.1], 0.36, 0.08)] }), k, { scale: 1.2, pitch: -0.08, forward: 0.14 });
    head.add(bead(V(0, 0, 0.84), 0.12, pink), ...turns(9, (angle) => curvedCone(V(Math.cos(angle) * 0.08, Math.sin(angle) * 0.08, 0.84), V(Math.cos(angle), Math.sin(angle), 0.45), V(0, 0, 0.2), 0.23, 0.045, '#ff8fa0', { segs: 5, rings: 3, material: pink })));
    for (const s of SIDES) head.add(...[0, 1, 2].map((i) => tube([[s * 0.16, -0.02 - i * 0.03, 0.6], [s * 0.42, 0.06 - i * 0.1, 0.72], [s * 0.66, 0.02 - i * 0.16, 0.64]], 0.012, solid('#f2e6cb'))));
    const arms = SIDES.map((s) => {
      const palm = loft([[0, 0, 0, 0.18, 0.18], [s * 0.2, -0.02, 0.2, 0.24, 0.2], [s * 0.3, -0.06, 0.48, 0.34, 0.14], [s * 0.32, -0.08, 0.66, 0.3, 0.09]], { rings: 8, segs: 9, color: (_share, up) => (up < 0 ? '#ffb7a8' : '#8a6148') });
      const claws = [-2, -1, 0, 1, 2].map((i) => curvedCone(V(s * 0.32 + i * 0.13, -0.07, 0.66 - Math.abs(i) * 0.04), V(i * 0.16 + s * 0.06, 0.18, 1), V(0, -0.55, 0), 0.54 - Math.abs(i) * 0.06, 0.075, '#f2e6cb', { rings: 5, segs: 5 }));
      const arm = group(palm, claws);
      arm.position.set(s * 0.52, 0.66, 0.42);
      arm.rotation.set(-0.7, s * 0.3, s * 0.2);
      return arm;
    });
    const chance = seeded(17);
    const soils = ['#5b4032', '#7a5641', '#3f2c24'] as const;
    const mound = turns(15, (angle, i) => {
      const reach = 0.84 + chance() * 0.18;
      const size = (0.2 + chance() * 0.15) * (1 - Math.max(0, Math.sin(angle)) * 0.35);
      return rock(V(Math.cos(angle) * reach, size * 0.75, Math.sin(angle) * reach), size, solid(soils[i % 3]!), i + 2);
    });
    const heap = mesh(new THREE.SphereGeometry(1.1, 16, 4, 0, Math.PI * 2, 0, Math.PI / 2), solid('#4a3429'));
    heap.scale.y = 0.42;
    const clods = ([[-0.95, 1.65, 0.6], [0.9, 1.85, 0.5], [1, 1.35, 0.75]] as Point[]).map((at, i) => rock(V(...at), 0.08 + i * 0.02, solid(soils[i]!), i + 40));
    return group(heap, mound, clods, body(k, p, { stripes: 0.05, belly: -0.55, segs: 12 }), head, arms, ridge(k, { from: 0.2, to: 0.85, count: 9, size: 0.2, style: 'leaf', color: '#2f211b', tip: '#8a6650', lean: 0.8 }));
  },
  taiko() {
    const p: Palette = { back: '#1f3f73', side: '#2f5c9e', belly: '#fff3dc', bellyDark: '#ecd6ae', horn: '#f3b63c', eye: '#ffb52e', mouth: '#b0382c', claw: '#f3b63c' };
    const k: Key[] = [
      [0.95, 1.5, -1.35, 0.03, 0.03],
      [0.82, 1.02, -1.3, 0.09, 0.09],
      [0.45, 0.6, -1.12, 0.18, 0.18],
      [0.06, 0.62, -0.75, 0.36, 0.34],
      [0, 0.95, -0.42, 0.46, 0.44],
      [0, 1.4, -0.25, 0.42, 0.42],
      [0, 1.82, -0.02, 0.3, 0.31],
      [0, 2.1, 0.18, 0.22, 0.23],
    ];
    const cloth = '#ffffff';
    const roll = rollOf(k);
    const head = placeHead(buildHead(p, { eye: 0.12, brow: 0.6, snout: 0.85, width: 1.12, jaw: 0.5, horns: [horn([0.18, 0.25, -0.16], [0.45, 0.8, -0.65], [0, 0.35, 0.15], 0.58, 0.075)] }), k, { scale: 1.26, pitch: 0.02, forward: 0.16, lift: 0.04 });
    const band = hoop(V(0, 0.19, 0.02), V(0, 1, -0.22), 0.385, 0.06, cloth, Math.PI * 2, 16);
    band.scale.set(1.06, 0.98, 1.2);
    head.add(band, bead(V(0, 0.29, 0.4), 0.085, solid('#d8342a')), leaf(V(-0.36, 0.2, -0.2), V(-0.8, 0.15, -0.8), V(0, 1, 0.2), 0.5, 0.12, cloth, '#e6e2da'), leaf(V(-0.36, 0.18, -0.2), V(-0.6, -0.35, -0.8), V(0, 1, 0.2), 0.44, 0.12, cloth, '#e6e2da'));
    const barrel = mesh(new THREE.SphereGeometry(0.86, 20, 5, 0, Math.PI * 2, 0.98, Math.PI - 1.96), solid('#c62d22'));
    const hide = mesh(new THREE.CylinderGeometry(0.7, 0.72, 0.07, 20), solid('#fff1d2'));
    hide.position.y = 0.48;
    const crest = group([0, 1, 2].map((i) => comma((i / 3) * Math.PI * 2)));
    crest.position.y = 0.535;
    crest.rotation.x = -Math.PI / 2;
    const drum = group(barrel, hide, crest, turns(16, (angle) => bead(V(Math.cos(angle) * 0.75, 0.42, Math.sin(angle) * 0.75), 0.05, solid('#f3c65c'), 0)));
    drum.position.set(0, 0.84, 0.5);
    drum.rotation.x = Math.PI / 2 - 0.3;
    const rope = SIDES.map((s) => tube([[s * 0.55, 1.35, 0.25], [s * 0.42, 1.68, 0.05], [s * 0.16, 1.75, -0.32]], 0.05, solid('#f3e3bd')));
    const sticks = SIDES.map((s) => {
      const hand = V(s * 0.95, 1.76 - s * 0.17, 0.66);
      const arm = tube([[s * 0.36, 1.55, -0.1], [s * 0.86, 1.42, 0.16], [hand.x, hand.y, hand.z]], 0.105, solid('#2f5c9e'));
      const stick = mesh(new THREE.CylinderGeometry(0.05, 0.065, 0.9, 6), solid('#e9c88d'));
      return group(arm, bead(hand, 0.15, solid('#24497f')), orient(stick, hand.clone().add(V(-s * 0.18, 0.12, 0.22)), V(-s * 0.7, s < 0 ? 0.35 : -0.05, 0.75)));
    });
    const hind = SIDES.map((s) => leg(p, { hip: [s * 0.4, 0.62, -0.35], foot: [s * 0.78, 0, 0.22], r: 0.22, claw: 0.12, paw: 1.2 }));
    return group(body(k, p, { color: rolled(p, () => roll, { belly: -0.35 }) }), head, drum, rope, sticks, hind, ridge(k, { from: 0.3, to: 0.95, count: 9, size: 0.24, style: 'leaf', color: '#f3b63c', tip: '#fff0b8', lean: 0.7, angle: roll }));
  },
};
