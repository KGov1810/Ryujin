import * as THREE from 'three';
import { V, curvedCone, flame, glow, leaf, loft, mesh, plate, sampleKeys, seeded, solid } from './parts.ts';
import type { Key } from './parts.ts';
import { buildHead, leg, mix, onSpine, placeHead, wing } from './anatomy.ts';
import type { Palette } from './anatomy.ts';
import { body, group, horn, legs4 } from './roster.ts';

export const SIDES = [1, -1] as const;

export const tube = (points: [number, number, number][], thickness: number, material: THREE.Material): THREE.Mesh => mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((at) => V(...at))), points.length * 5, thickness, 5), material);

export function ball(at: THREE.Vector3, size: number, material: THREE.Material, stretch = V(1, 1, 1)): THREE.Mesh {
  const shape = mesh(new THREE.IcosahedronGeometry(size, 2), material);
  shape.position.copy(at);
  shape.scale.copy(stretch);
  return shape;
}

export const youngModels = {
  tsubame() {
    const p: Palette = { back: '#1f2f5c', side: '#2b4180', belly: '#fff6ea', bellyDark: '#e9ddd0', horn: '#ffb35c', wing: '#22356b', wingEdge: '#5f7fc4', feather: '#16224a', eye: '#1a1420', bone: '#1f2f5c', mouth: '#a5402e', claw: '#d98a3a' };
    const k: Key[] = [
      [0, 0.95, -1.5, 0.04, 0.04],
      [0, 0.98, -1.1, 0.12, 0.11],
      [0, 1.02, -0.6, 0.26, 0.24],
      [0, 1.1, -0.1, 0.35, 0.34],
      [0, 1.24, 0.32, 0.32, 0.33],
      [0, 1.44, 0.62, 0.23, 0.24],
      [0, 1.6, 0.8, 0.2, 0.2],
    ];
    const head = placeHead(buildHead(p, { eye: 0.13, round: true, brow: 0.12, snout: 0.62, teeth: false, jaw: 0.1, horns: [horn([0.2, 0.26, -0.18], [0.25, 0.35, -1], [0, 0.35, 0], 0.5, 0.06, { color: '#1f2f5c', tip: '#ffb35c' })] }), k, { scale: 1.05, pitch: 0.1, forward: 0.12, lift: 0.06 });
    head.add(leaf(V(0, 0.33, 0.2), V(0, 0.55, -1), V(0, 1, 0), 0.5, 0.26, '#d9542e', '#ff9a5c'));
    const wings = SIDES.map((s) => {
      const one = wing(p, { style: 'feather', scale: 1.05, lift: 1.05, count: 15, tips: [[2.05, 2.25, -0.75], [1.75, 1.35, -0.95], [1.3, 0.75, -0.95], [0.85, 0.35, -0.85]] });
      one.rotation.y = 0.1;
      const holder = group(one);
      holder.scale.x = s;
      holder.position.set(s * 0.2, 1.26, 0.18);
      return holder;
    });
    const streamers = SIDES.flatMap((s) => [
      loft([[s * 0.06, 0.95, -1.4, 0.12, 0.03], [s * 0.34, 1.08, -1.95, 0.17, 0.035], [s * 0.66, 1.3, -2.55, 0.12, 0.03], [s * 0.95, 1.78, -3, 0.02, 0.012]], { rings: 16, segs: 6, color: (u) => mix('#1f2f5c', '#7f9ee0', u) }),
      leaf(V(s * 0.05, 0.98, -1.35), V(s * 0.4, 0.08, -1), V(0, 1, 0), 0.75, 0.26, '#22356b', '#fff6ea'),
    ]);
    const feet = SIDES.map((s) => {
      const foot = leg(p, { hip: [s * 0.16, 0.5, -0.35], foot: [s * 0.18, 0, -0.62], r: 0.1, claw: 0.08 });
      foot.position.y = 0.5;
      foot.scale.setScalar(0.82);
      return foot;
    });
    return group(body(k, p, { belly: -0.25 }), ball(V(0, 1.36, 0.84), 0.27, solid('#d9542e'), V(1, 1.05, 0.75)), head, wings, streamers, feet);
  },
  sabi() {
    const p: Palette = { back: '#8a4a26', side: '#a8602f', belly: '#d9b48a', bellyDark: '#b48a5e', horn: '#4c6f64', eye: '#c9ffe9', mouth: '#4a2018', claw: '#3f3a38', metal: { metalness: 0.25, roughness: 0.75 } };
    const k: Key[] = [
      [0.75, 0.42, -2.2, 0.05, 0.05],
      [0.6, 0.24, -1.9, 0.12, 0.1],
      [0.22, 0.32, -1.5, 0.24, 0.2],
      [0.02, 0.66, -0.95, 0.44, 0.4],
      [0, 0.92, -0.35, 0.6, 0.56],
      [0, 0.9, 0.25, 0.55, 0.5],
      [0, 0.84, 0.72, 0.36, 0.34],
      [0, 0.86, 1.02, 0.25, 0.25],
    ];
    const rust = ['#9c5228', '#b8692f', '#7d3f20', '#c57c3a'];
    const verdigris = ['#5f9a86', '#7ab8a0'];
    const chance = seeded(8);
    const toneOf = (): string => {
      const tones = chance() > 0.72 ? verdigris : rust;
      return tones[Math.trunc(chance() * tones.length)]!;
    };
    const plates = Array.from({ length: 12 }, (_, i) => (i % 2 ? [-1.3, -0.78, -0.26, 0.26, 0.78, 1.3] : [-1.05, -0.52, 0, 0.52, 1.05]).map((angle) => {
      const o = onSpine(k, 0.12 + i * 0.066, angle);
      const size = (o.rx + o.ry) * 0.56;
      const lift = o.t.clone().multiplyScalar(-1).addScaledVector(o.dir, 0.4 + chance() * 0.18);
      return plate(o.p.clone().addScaledVector(o.dir, 0.02).addScaledVector(o.t, 0.12), lift, o.dir.clone().cross(o.t), size * (0.85 + chance() * 0.25), size * 0.86, 0.045, solid(toneOf(), { metalness: 0.35, roughness: 0.7 }));
    }));
    const head = placeHead(buildHead(p, { eye: 0.09, eyeGlow: true, noPupil: true, brow: 0.55, snout: 1.35, width: 0.8, jaw: 0.3, horns: [horn([0.3, 0.12, -0.16], [1, 0.15, -0.7], [0, 0.5, 0.2], 0.4, 0.085, { color: '#5f9a86', tip: '#b8e6d2' })] }), k, { scale: 1.05, pitch: 0.22, forward: 0.18 });
    head.add(plate(V(0, 0.32, 0.1), V(0, 0.15, -1), V(1, 0, 0), 0.5, 0.42, 0.05, solid('#7ab8a0', { metalness: 0.35, roughness: 0.7 })));
    const chain = Array.from({ length: 5 }, (_, i) => {
      const link = mesh(new THREE.TorusGeometry(0.095, 0.03, 5, 10), solid(i > 2 ? '#b8692f' : '#5b524e', { metalness: 0.5, roughness: 0.55 }));
      link.scale.set(0.72, 1.15, 1);
      link.position.set(0.26 + i * 0.035, 0.62 - i * 0.118, 1.62);
      link.rotation.set(0, i % 2 ? Math.PI / 2 : 0, 0.12);
      return link;
    });
    return group(body(k, p), plates, head, chain, legs4(p, { x: 0.48, y: 0.6, zb: -0.55, zf: 0.42, r: 0.22, paw: 1.25, claw: 0.2 }));
  },
  hotaru() {
    const p: Palette = { back: '#3a2540', side: '#51345a', belly: '#e9f58a', bellyDark: '#b9d84a', horn: '#ffcf5c', eye: '#f7ffb0', mouth: '#7a2f55', claw: '#ffcf5c' };
    const k: Key[] = [
      [0, 0.72, -1.42, 0.1, 0.1],
      [0, 0.74, -1.2, 0.3, 0.3],
      [0, 0.82, -0.82, 0.42, 0.42],
      [0, 0.88, -0.4, 0.4, 0.4],
      [0, 0.94, 0.02, 0.36, 0.36],
      [0, 1.1, 0.34, 0.28, 0.28],
      [0, 1.32, 0.5, 0.2, 0.2],
    ];
    const lamp = (): THREE.Material => glow('#d8ff4a', 1.05);
    const bands = [0.12, 0.26, 0.4].map((share, i) => {
      const [x, y, z, wide] = sampleKeys(k, share);
      const band = mesh(new THREE.TorusGeometry(wide, 0.085 - i * 0.012, 6, 18), lamp());
      band.position.set(x, y, z);
      return band;
    });
    const head = placeHead(buildHead(p, { eye: 0.17, round: true, brow: 0, snout: 0.45, width: 1.15, teeth: false, jaw: 0.1 }), k, { scale: 1.3, pitch: 0.06, forward: 0.12, lift: 0.1 });
    for (const s of SIDES) {
      head.add(
        tube([[s * 0.12, 0.3, 0], [s * 0.2, 0.5, 0.04], [s * 0.34, 0.66, 0.14], [s * 0.44, 0.64, 0.25]], 0.022, solid('#3a2540')),
        ball(V(s * 0.455, 0.625, 0.27), 0.07, lamp()),
        leaf(V(s * 0.3, 0.02, -0.14), V(s, 0.45, -0.5), V(0, 0, 1), 0.36, 0.17, '#51345a', '#e9a35c'),
      );
    }
    const wings = SIDES.flatMap((s) => [
      leaf(V(s * 0.16, 1.18, -0.05), V(s * 0.95, 0.95, -0.35), V(0, 0.25, 1), 1.55, 0.62, '#eafaff', '#b8e6f5'),
      leaf(V(s * 0.16, 1.18, -0.05), V(s, 0.28, -0.7), V(0, 0.25, 1), 1.25, 0.5, '#eafaff', '#b8e6f5'),
      leaf(V(s * 0.12, 1.24, 0.1), V(s * 0.55, 0.35, -1), V(s * 0.4, 1, 0), 0.95, 0.5, '#51345a', '#e9a35c'),
    ]);
    return group(body(k, p, { belly: -0.75 }), bands, ball(V(0, 0.72, -1.4), 0.33, lamp(), V(1, 1, 1.15)), wings, head, legs4(p, { x: 0.24, y: 0.62, zb: -0.35, zf: 0.22, r: 0.12, spread: 1.35, claw: 0.07 }));
  },
  kitsunebi() {
    const p: Palette = { back: '#f4ead9', side: '#fff7ea', belly: '#ffffff', bellyDark: '#efe2cf', horn: '#c8402f', eye: '#ff9a2e', mouth: '#8c2b3a', claw: '#3a2a36' };
    const k: Key[] = [
      [0, 0.62, -0.95, 0.16, 0.16],
      [0, 0.78, -0.7, 0.28, 0.28],
      [0, 0.86, -0.25, 0.33, 0.34],
      [0, 0.92, 0.2, 0.33, 0.36],
      [0, 1.14, 0.52, 0.26, 0.28],
      [0, 1.46, 0.7, 0.19, 0.2],
      [0, 1.66, 0.82, 0.17, 0.17],
    ];
    const red = (): THREE.Material => solid('#c8402f');
    const head = placeHead(buildHead(p, { eye: 0.095, brow: 0.7, width: 0.92, teeth: false, jaw: 0.12 }), k, { scale: 1.05, pitch: 0.16, forward: 0.14, lift: 0.04 });
    for (const s of SIDES) {
      const [up, facing] = [V(s * 0.42, 1, -0.12), V(1, 0, s * 0.35)];
      head.add(
        plate(V(s * 0.22, 0.24, -0.1), up, facing, 0.72, 0.36, 0.05, solid('#fff7ea')),
        plate(V(s * 0.235, 0.27, -0.06), up, facing, 0.54, 0.22, 0.05, red()),
        leaf(V(s * 0.33, -0.02, -0.02), V(s, -0.35, -0.5), V(0, 0.3, 1), 0.44, 0.22, '#fff7ea', '#f0dcc2'),
        leaf(V(s * 0.31, 0.1, -0.12), V(s, 0.1, -0.7), V(0, 0.3, 1), 0.4, 0.2, '#fff7ea', '#f0dcc2'),
        ...[0, 1].map((i) => tube([[s * 0.24, -i * 0.07, 0.42], [s * 0.3, -i * 0.075, 0.3], [s * 0.36, 0.03 - i * 0.07, 0.16]], 0.019, red())),
      );
    }
    head.add(leaf(V(0, 0.3, 0.38), V(0, 0.35, -1), V(0, 1, 0), 0.42, 0.13, '#c8402f', '#ff7a5c'));
    const tails = [[0, 1, -0.65], [0.95, 0.72, -0.5], [-0.95, 0.72, -0.5]].map(([x = 0, y = 0, z = 0]) => {
      const at = (t: number): THREE.Vector3 => V(x * t * 1.35 + Math.sign(x) * Math.sin(t * 3) * 0.12, 0.66 + y * t * 1.75, -0.85 + z * Math.sin(t * 2.2));
      const keys = ([[0, 0.1], [0.22, 0.2], [0.45, 0.29], [0.68, 0.29], [0.86, 0.18], [1, 0.05]] as const).map(([t, wide]): Key => [...at(t).toArray(), wide, wide]);
      return group(loft(keys, { rings: 18, segs: 9, color: (u, _up, i) => mix(u > 0.72 ? '#c8402f' : '#fff7ea', '#e8d6bd', i % 2 ? 0.25 : 0) }), flame(at(0.9).setY(at(0.9).y + 0.12), 0.52, '#2f8cff', '#c9f4ff', V(x * 0.35, 1, -0.1)));
    });
    const collar = Array.from({ length: 11 }, (_, i) => {
      const o = onSpine(k, 0.72, (i / 11) * Math.PI * 2);
      return leaf(o.p, o.dir.clone().addScaledVector(o.t, -0.8), o.t, 0.36, 0.24, '#fff7ea', '#e8d0b0');
    });
    return group(body(k, p), collar, head, tails, ball(V(0, 1.02, 0.86), 0.09, glow('#3fb4ff', 1)), curvedCone(V(0, 1.02, 0.86), V(0, -1, 0.3), V(0, 0, 0), 0.2, 0.04, '#c8402f'), legs4(p, { x: 0.25, y: 0.72, zb: -0.55, zf: 0.38, r: 0.14, spread: 1.05, claw: 0.09 }));
  },
};
