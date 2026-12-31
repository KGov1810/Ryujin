import * as THREE from 'three';
import { V, curvedCone, glow, leaf, loft, mesh, orient, plate, seeded, solid } from './parts.ts';
import type { Key } from './parts.ts';
import { buildHead, mix, onSpine, placeHead, ridge } from './anatomy.ts';
import type { Palette } from './anatomy.ts';
import { body, group, horn, legs4, tailEnd } from './roster.ts';
import { ball, SIDES, tube } from './young.ts';

type Point = [x: number, y: number, z: number];

const SCARLET = '#d61f3a';
const ROSE = '#ff4a5c';

function bar(size: Point, at: THREE.Vector3, color: string, lean = 0): THREE.Mesh {
  const shape = mesh(new THREE.BoxGeometry(...size), solid(color));
  shape.position.copy(at);
  shape.rotation.z = lean;
  return shape;
}

export function hoop(at: THREE.Vector3, facing: THREE.Vector3, radius: number, thickness: number, color: string, arc = Math.PI * 2, segments = 18): THREE.Mesh {
  const shape = mesh(new THREE.TorusGeometry(radius, thickness, 5, segments, arc), solid(color));
  shape.position.copy(at);
  shape.quaternion.setFromUnitVectors(V(0, 0, 1), facing.clone().normalize());
  return shape;
}

function ribbon(points: Point[], width: number, color: string): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(points.map((at) => V(...at)));
  const steps = 32;
  const positions: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const share = i / steps;
    const at = curve.getPoint(share);
    const side = V(Math.sin(share * 5) * 0.6, 1, Math.cos(share * 5) * 0.6).cross(curve.getTangent(share)).normalize();
    side.multiplyScalar(width * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, share * 1.15 + 0.06))));
    positions.push(...at.clone().add(side).toArray(), ...at.clone().sub(side).toArray());
    if (i < steps) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  return mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(positions, 3)).setIndex(index), solid(color));
}

export const fabledModels = {
  tatsuko() {
    const p: Palette = { back: '#2f9c78', side: '#58c79c', belly: '#fdf3cf', bellyDark: '#e8d79a', horn: '#f0b83c', wing: '#f0b83c', wingEdge: '#fff0b8', eye: '#2a1a20', mouth: '#a04a5c', claw: '#f0b83c' };
    const curl = Array.from({ length: 8 }, (_, i): Key => {
      const angle = -0.95 * Math.PI * 2 * (1 - i / 7) - 0.6;
      const reach = 0.1 + 0.27 * (i / 7);
      const wide = 0.033 + 0.017 * i;
      return [0, 0.42 + Math.sin(angle) * reach, -0.12 + Math.cos(angle) * reach, wide, wide];
    });
    const k: Key[] = [...curl, [0, 0.62, 0.12, 0.22, 0.22], [0, 0.98, -0.12, 0.31, 0.33], [0, 1.36, -0.1, 0.29, 0.31], [0, 1.72, 0.08, 0.18, 0.19], [0, 1.9, 0.2, 0.155, 0.155]];
    const head = placeHead(buildHead(p, { eye: 0.12, brow: 0.45, snout: 1.05, width: 0.95, jaw: 0.24, horns: [horn([0.17, 0.26, -0.14], [0.35, 0.8, -0.8], [0, 0.35, 0.1], 0.72, 0.072)] }), k, { scale: 1.1, pitch: 0.16, forward: 0.12, lift: 0.08 });
    for (const s of SIDES) head.add(...[0, 1, 2].map((i) => leaf(V(s * 0.28, 0.02 - i * 0.12, -0.12), V(s, 0.5 - i * 0.45, -0.5), V(0, 0, 1), 0.52, 0.18, '#f0b83c', '#fff0b8')));
    const scales = [0.68, 0.74, 0.8, 0.86].map((share) => {
      const o = onSpine(k, share, Math.PI);
      return plate(o.p.clone().addScaledVector(o.dir, -0.05), o.t.clone().multiplyScalar(-1).addScaledVector(o.dir, 0.15), o.side, o.rx * 0.75, o.rx * 1.25, 0.05, solid('#fdf3cf'));
    });
    const fins = SIDES.flatMap((s) => Array.from({ length: 4 }, (_, i) => leaf(V(s * 0.22, 1.2, -0.15), V(s, 0.75 - i * 0.42, -0.55), V(0, 0.2, 1), 1.2 * (1 - i * 0.09), 0.32, '#f0b83c', '#fff6cf')));
    const whiskers = SIDES.map((s) => tube([[s * 0.15, 1.8, 0.98], [s * 0.38, 1.7, 1.12], [s * 0.64, 1.52, 1], [s * 0.86, 1.38, 0.66], [s * 0.98, 1.36, 0.22]], 0.024, glow('#ffe08a', 0.5)));
    const skin = (share: number, up: number, ring: number): THREE.Color => (up > 0.45 && share > 0.5 ? new THREE.Color('#fdf3cf') : mix('#58c79c', '#2f9c78', Math.max(0, -up)).multiplyScalar(ring % 2 ? 1 : 0.9));
    return group(body(k, p, { rings: 44, color: skin }), scales, head, ridge(k, { from: 0.5, to: 0.95, count: 11, size: 0.46, style: 'leaf', color: '#f0b83c', tip: '#fff0b8', lean: 0.8, profile: () => 1 }), fins, whiskers);
  },
  ibuki() {
    const p: Palette = { back: '#e8e2da', side: '#f6f1ea', belly: '#fffdf8', bellyDark: '#ded4c6', horn: '#c8402f', eye: '#ffb52e', mouth: '#b03a30', claw: '#c8402f' };
    const k: Key[] = [
      [0.1, 1.35, -1.45, 0.1, 0.1],
      [0.08, 0.98, -1.4, 0.13, 0.13],
      [0.02, 0.8, -1.05, 0.25, 0.25],
      [0, 0.9, -0.55, 0.42, 0.42],
      [0, 0.96, 0, 0.46, 0.46],
      [0, 1.12, 0.45, 0.46, 0.5],
      [0, 1.45, 0.72, 0.33, 0.35],
      [0, 1.72, 0.86, 0.26, 0.26],
    ];
    const manes = ['#3f8f86', '#69b8a8'];
    const head = placeHead(buildHead(p, { eye: 0.105, brow: 0.7, snout: 0.62, width: 1.3, jaw: 0.42 }), k, { scale: 1.16, pitch: 0.1, forward: 0.16, lift: 0.04 });
    const torii = group(
      SIDES.map((s) => bar([0.075, 0.62, 0.075], V(s * 0.26, 0.52, 0), '#c8402f', s * 0.07)),
      bar([0.78, 0.06, 0.07], V(0, 0.66, 0), '#c8402f'),
      bar([0.95, 0.085, 0.12], V(0, 0.84, 0), '#c8402f'),
      bar([1.06, 0.045, 0.16], V(0, 0.905, 0), '#2a2430'),
      SIDES.map((s) => curvedCone(V(s * 0.5, 0.905, 0), V(s, 0.3, 0), V(0, 0.4, 0), 0.2, 0.045, '#2a2430')),
    );
    torii.position.z = -0.1;
    torii.rotation.x = -0.12;
    const chance = seeded(4);
    const curls = Array.from({ length: 44 }, () => {
      const o = onSpine(k, 0.7 + chance() * 0.27, (chance() - 0.5) * 4.6);
      const radius = 0.12 + chance() * 0.06;
      return hoop(o.p.clone().addScaledVector(o.dir, 0.09), o.dir, radius, radius * 0.46, manes[Math.trunc(chance() * 2)]!, 5.2, 10);
    });
    head.add(torii, ...SIDES.flatMap((s) => [hoop(V(s * 0.42, 0.12, -0.08), V(s, 0.2, 0.5), 0.12, 0.055, manes[0]!, 5.2, 10), hoop(V(s * 0.44, -0.12, -0.04), V(s, 0, 0.5), 0.11, 0.05, manes[1]!, 5.2, 10)]));
    const tail = tailEnd(k);
    const plume = [[0, 1, 0, 0.62], [0.5, 0.9, 0.1, 0.5], [-0.5, 0.9, 0.1, 0.5], [0.95, 0.45, 0, 0.4], [-0.95, 0.45, 0, 0.4]].map(([x = 0, y = 0, z = 0, length = 0], i) => curvedCone(tail.p.clone(), V(x, y, z), V(-x * 0.5, 0.35, -0.2), length * 1.35, 0.13, manes[(i + 1) % 2]!));
    const neck = onSpine(k, 0.7, 0);
    const girth = Math.max(neck.rx, neck.ry) * 1.16;
    const facing = neck.t.clone().add(V(0, -0.25, 0));
    const rope = [hoop(neck.c, facing, girth, 0.085, '#fff3d6'), hoop(neck.c.clone().add(V(0, -0.06, 0.05)), facing, girth * 1.02, 0.07, '#dcc083')];
    const paper = [-0.32, 0, 0.32].flatMap((x) => [0, 1, 2].map((i) => bar([0.16, 0.18, 0.016], V(x + (i % 2 ? 0.05 : -0.04), neck.c.y - girth * 0.8 - i * 0.14, neck.c.z + girth * 0.95), '#ffffff', i % 2 ? -0.22 : 0.22)));
    return group(body(k, p), curls, head, plume, rope, paper, legs4(p, { x: 0.4, y: 0.78, zb: -0.6, zf: 0.5, r: 0.22, paw: 1.3, claw: 0.12 }));
  },
  kagami() {
    const p: Palette = { back: '#f2f4f8', side: '#ffffff', belly: '#ffffff', bellyDark: '#dfe6f0', horn: '#e2b13c', wing: '#cfe3ff', wingEdge: '#ffffff', eye: '#3f7bff', bone: '#e2b13c', mouth: '#4a6ea8', claw: '#e2b13c' };
    const k: Key[] = [
      [-1, 0.95, -1.95, 0.03, 0.03],
      [-0.85, 0.5, -1.7, 0.08, 0.08],
      [-0.35, 0.45, -1.35, 0.15, 0.15],
      [-0.02, 0.8, -0.85, 0.26, 0.26],
      [0, 1.02, -0.35, 0.36, 0.37],
      [0, 1.06, 0.15, 0.38, 0.4],
      [0, 1.24, 0.58, 0.34, 0.38],
      [0, 1.66, 0.82, 0.22, 0.24],
      [0, 2.1, 0.9, 0.17, 0.18],
      [0, 2.42, 1.02, 0.16, 0.17],
    ];
    const blues = ['#7fb8ff', '#a9d2ff', '#5f8ff0', '#c9e6ff', '#b9a8ff'];
    const glass = (i: number): THREE.Material => solid(blues[i % blues.length]!, { metalness: 0.25, roughness: 0.1 });
    const gold = (): THREE.Material => solid('#e2b13c', { metalness: 0.5, roughness: 0.35 });
    const chance = seeded(21);
    const shards = Array.from({ length: 46 }, () => {
      const o = onSpine(k, 0.2 + chance() * 0.68, Math.PI + (chance() - 0.5) * 3.4);
      const size = 0.17 + chance() * 0.16;
      return plate(o.p.clone().addScaledVector(o.dir, Math.min(o.rx, o.ry) * 0.12), o.t.clone().multiplyScalar(-1).addScaledVector(o.dir, 0.22), o.dir.clone().cross(o.t), size, size * 0.8, 0.02, glass(Math.trunc(chance() * blues.length)));
    });
    const seams = [0, 1, 2, 3].map((i) => tube(Array.from({ length: 7 }, (_, j): Point => {
      const o = onSpine(k, 0.36 + i * 0.025 + j * 0.07, Math.PI - 1.2 + i * 0.75 + (chance() - 0.5) * 0.8);
      const at = o.p.clone().addScaledVector(o.dir, Math.min(o.rx, o.ry) * 0.13);
      return [at.x, at.y, at.z];
    }), 0.018, gold()));
    const head = placeHead(buildHead(p, { eye: 0.1, brow: 0.5, snout: 1.05, width: 0.92, jaw: 0.14, teeth: false, horns: [horn([0.16, 0.26, -0.16], [0.35, 0.7, -0.9], [0, 0.45, 0], 0.75, 0.06), horn([0.28, 0.08, -0.2], [0.9, 0.2, -0.8], [0, 0.35, 0], 0.42, 0.045)] }), k, { scale: 1.02, pitch: 0.2, forward: 0.14 });
    head.add(plate(V(0, 0.33, 0.24), V(0, 0.3, -1), V(1, 0, 0), 0.34, 0.2, 0.03, glass(0)));
    const mirror = group(
      mesh(new THREE.CylinderGeometry(0.86, 0.86, 0.09, 28), gold()),
      mesh(new THREE.CylinderGeometry(0.74, 0.74, 0.12, 28), solid('#9cc8ff')),
      mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.135, 20, 1, false, 0.5, 2.2), solid('#e6f4ff')),
      Array.from({ length: 8 }, (_, i) => {
        const out = V(Math.cos((i / 4) * Math.PI) * 0.93, 0, Math.sin((i / 4) * Math.PI) * 0.93);
        return orient(mesh(new THREE.ConeGeometry(0.1, 0.26, 4), gold()), out, out);
      }),
    );
    mirror.position.set(0, 2.55, 0.2);
    mirror.rotation.x = 1.42;
    const wings = SIDES.flatMap((s) => [0, 1, 2, 3, 4].map((i) => plate(V(s * (0.28 + i * 0.04), 1.5 - i * 0.05, 0.12 - i * 0.12), V(s * (1 - i * 0.02), 1.05 - i * 0.36, -0.35 - i * 0.08), V(0.2 * s, 0.2, 1), 1.45 - i * 0.16, 0.34, 0.025, glass(i + (s > 0 ? 0 : 2)))));
    return group(body(k, p, { stripes: 0.03 }), shards, seams, head, mirror, wings, legs4(p, { x: 0.32, y: 0.86, zb: -0.45, zf: 0.5, r: 0.17, claw: 0.12 }));
  },
  enishi() {
    const p: Palette = { back: '#fbf3ec', side: '#ffffff', belly: '#ffe3dc', bellyDark: '#f4c4ba', horn: '#d9a93c', eye: '#e0223f', mouth: '#a01f38', claw: '#d9a93c' };
    const k: Key[] = [
      [1.75, 1.35, -0.55, 0.03, 0.03],
      [1.62, 0.75, -0.2, 0.1, 0.1],
      [1, 0.42, 0.45, 0.18, 0.18],
      [0, 0.42, 0.75, 0.25, 0.25],
      [-1.02, 0.6, 0.35, 0.29, 0.29],
      [-1.25, 1.05, -0.5, 0.31, 0.31],
      [-0.35, 1.45, -1, 0.32, 0.32],
      [0.75, 1.75, -0.65, 0.31, 0.32],
      [0.95, 2.25, 0.05, 0.28, 0.3],
      [0.3, 2.7, 0.3, 0.24, 0.26],
      [-0.1, 3.05, 0.5, 0.2, 0.21],
      [-0.12, 3.3, 0.72, 0.18, 0.19],
    ];
    const head = placeHead(buildHead(p, { eye: 0.1, brow: 0.45, snout: 1.15, width: 0.94, jaw: 0.28 }), k, { scale: 1.14, pitch: 0.12, forward: 0.16, yaw: 0.1 });
    for (const s of SIDES) {
      head.add(
        curvedCone(V(s * 0.15, 0.27, -0.12), V(s * 0.45, 0.85, -0.85), V(s * 0.05, 0.4, 0), 0.95, 0.065, '#d9a93c'),
        curvedCone(V(s * 0.32, 0.62, -0.4), V(s * 0.9, 0.8, 0), V(0, 0.2, -0.1), 0.4, 0.042, '#d9a93c'),
        tube([[s * 0.18, -0.02, 0.62], [s * 0.55, -0.05, 0.92], [s * 0.95, 0.15, 0.82], [s * 1.25, -0.12, 0.55], [s * 1.45, -0.5, 0.5]], 0.024, glow('#ff2f4a', 0.75)),
        ...Array.from({ length: 7 }, (_, i) => leaf(V(s * (0.1 + i * 0.045), 0.26 - i * 0.08, -0.18), V(s * (0.2 + i * 0.16), 0.5 - i * 0.25, -1), V(s, 0.4, 0), 0.85 - i * 0.05, 0.22, '#3a1f2e', '#8c2b45')),
      );
    }
    const chance = seeded(12);
    const mane = Array.from({ length: 32 }, () => {
      const o = onSpine(k, 0.8 + chance() * 0.19, (chance() - 0.5) * 2.2);
      return leaf(o.p, o.dir.clone().addScaledVector(o.t, -1.15), o.side, 0.4 + chance() * 0.22, 0.17, '#3a1f2e', '#a8324e');
    });
    const wraps = [0.2, 0.29, 0.38, 0.47, 0.56, 0.65].map((share, i) => {
      const o = onSpine(k, share, 0);
      return hoop(o.c, o.t.clone().addScaledVector(o.side, i % 2 ? 0.55 : -0.55), Math.max(o.rx, o.ry) * 1.05, 0.05, i % 2 ? ROSE : SCARLET);
    });
    const ribbons = [
      ribbon([[-1.75, 2.75, -0.5], [-1.95, 1.95, 0.2], [-1.35, 1.65, 0.75], [-0.55, 1.75, 0.55], [0.15, 1.5, 0.35], [0.95, 1.15, 0.75], [1.75, 1.45, 0.75], [2.05, 2.2, 0.35]], 0.2, SCARLET),
      ribbon([[2, 3.1, -0.4], [1.75, 2.55, 0.25], [1.2, 3.05, 0.3], [0.65, 3.6, -0.2], [-0.35, 3.75, -0.5], [-1.2, 3.3, -0.4], [-1.75, 3.55, -0.2]], 0.17, ROSE),
    ];
    const knotAt = (at: THREE.Vector3, size: number): THREE.Group => {
      const knot = group(SIDES.flatMap((s) => [leaf(V(0, 0, 0), V(s, 0.55, 0.15), V(0, 0.2, 1), 0.46, 0.28, SCARLET, '#ff6a78'), leaf(V(0, 0, 0), V(s * 0.55, -1, 0.1), V(0, 0.2, 1), 0.5, 0.16, SCARLET, '#ff6a78')]), ball(V(0, 0, 0.05), 0.085, solid('#ffce5c')));
      knot.scale.setScalar(size);
      knot.position.copy(at);
      return knot;
    };
    const feet = ([[0.3, 1], [0.36, -1], [0.68, 1], [0.7, -1]] as const).map(([share, s]) => {
      const o = onSpine(k, share, s * 2.1);
      const foot = group(loft([[0, 0, 0, 0.12, 0.12], [0, 0.22, 0.05, 0.09, 0.09], [0, 0.4, 0.18, 0.08, 0.08]], { rings: 4, segs: 6, color: '#ffffff' }), [-0.5, 0, 0.5].map((x) => curvedCone(V(x * 0.1, 0.38, 0.18), V(x, 0.7, 0.8), V(0, -0.3, 0.3), 0.24, 0.035, '#d9a93c', { segs: 5, rings: 3 })));
      return orient(foot, o.p, o.dir.clone().add(V(0, -0.35, 0.25)));
    });
    const tail = tailEnd(k);
    const tassel = [0.5, 0.15, -0.2, -0.55].map((x) => leaf(tail.p, tail.dir.clone().add(V(x, 0.45, x)), V(0, 0, 1), 0.6, 0.18, '#3a1f2e', '#a8324e'));
    return group(body(k, p, { rings: 56, stripes: 0.05 }), head, mane, wraps, ribbons, knotAt(onSpine(k, 0.31, 0.2).p.clone().add(V(0, 0.08, 0.1)), 1.15), knotAt(onSpine(k, 0.86, 2.7).p.clone().add(V(0, 0, 0.12)), 0.9), feet, tassel);
  },
};
