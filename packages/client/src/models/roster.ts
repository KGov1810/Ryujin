import * as THREE from 'three';
import { V, crystal, curvedCone, flame, glow, leaf, loft, matte, mesh, orient, plate, rock, sampleKeys, seeded, solid } from './parts.ts';
import type { Key, Paint } from './parts.ts';
import { buildHead, leg, onSpine, placeHead, ridge, skin, wingPair } from './anatomy.ts';
import type { Horn, LegOptions, Palette, SkinOptions } from './anatomy.ts';

type Part = THREE.Object3D | Part[];

export const group = (...items: Part[]): THREE.Group => {
  const g = new THREE.Group();
  g.add(...(items.flat(3) as THREE.Object3D[]));
  return g;
};

interface BodyOptions extends SkinOptions {
  rings?: number;
  segs?: number;
  color?: Paint;
}

export const body = (keys: Key[], p: Palette, opts: BodyOptions = {}): THREE.Mesh => loft(keys, { rings: opts.rings || 30, segs: opts.segs || 10, color: opts.color || skin(p, opts), material: matte({ ...(p.metal || {}) }) });

export const tailEnd = (keys: Key[]) => {
  const a = sampleKeys(keys, 0);
  const b = sampleKeys(keys, 0.05);
  const p = V(a[0], a[1], a[2]);
  return { p, dir: p.clone().sub(V(b[0], b[1], b[2])).normalize() };
};

interface StanceOptions extends Omit<LegOptions, 'hip' | 'foot'> {
  x?: number;
  y?: number;
  z?: number;
  zb?: number;
  zf?: number;
  spread?: number;
}

export const legs4 = (p: Palette, { x = 0.36, y = 0.8, zb = -0.5, zf = 0.5, r = 0.2, spread = 1.15, ...rest }: StanceOptions): THREE.Group[] =>
  [1, -1].flatMap((s) => [
    leg(p, { hip: [s * x, y, zb], foot: [s * x * spread, 0, zb + 0.02], r: r * 1.12, ...rest }),
    leg(p, { hip: [s * x, y, zf], foot: [s * x * spread, 0, zf + 0.12], r, front: true, ...rest }),
  ]);

const legs2 = (p: Palette, { x = 0.32, y = 0.85, z = -0.1, r = 0.2, ...rest }: StanceOptions): THREE.Group[] =>
  [1, -1].map((s) => leg(p, { hip: [s * x, y, z], foot: [s * x * 1.2, 0, z + 0.15], r, ...rest }));

export const horn = (at: Horn['at'], dir: Horn['dir'], bend: Horn['bend'], len: number, r: number, extra: Partial<Horn> = {}): Horn => ({ at, dir, bend, len, r, ...extra });

const babySpine: Key[] = [
  [0.75, 0.62, -1.25, 0.03, 0.03],
  [0.5, 0.3, -1.12, 0.09, 0.09],
  [0.14, 0.4, -0.85, 0.2, 0.19],
  [0, 0.66, -0.4, 0.42, 0.4],
  [0, 0.74, 0.05, 0.47, 0.45],
  [0, 0.98, 0.36, 0.33, 0.33],
  [0, 1.26, 0.48, 0.22, 0.22],
];

const quadSpine = (k = 1): Key[] => [
  [0.95, 0.75, -2.15, 0.03, 0.03],
  [0.75, 0.38, -1.85, 0.08, 0.08],
  [0.3, 0.42, -1.45, 0.15, 0.15],
  [0.04, 0.78, -0.95, 0.27 * k, 0.27 * k],
  [0, 1.02, -0.4, 0.4 * k, 0.42 * k],
  [0, 1.04, 0.12, 0.42 * k, 0.43 * k],
  [0, 1.18, 0.6, 0.4 * k, 0.44 * k],
  [0, 1.58, 0.9, 0.26 * k, 0.29 * k],
  [0, 2.02, 1.0, 0.2 * k, 0.22 * k],
  [0, 2.35, 1.12, 0.19 * k, 0.2 * k],
];

const wyvernSpine = (k = 1): Key[] => [
  [-0.95, 0.8, -1.9, 0.02, 0.02],
  [-0.75, 0.42, -1.65, 0.06, 0.06],
  [-0.3, 0.42, -1.3, 0.11, 0.11],
  [0, 0.7, -0.8, 0.2 * k, 0.2 * k],
  [0, 1.05, -0.3, 0.33 * k, 0.33 * k],
  [0, 1.35, 0.15, 0.36 * k, 0.4 * k],
  [0, 1.72, 0.45, 0.24 * k, 0.27 * k],
  [0, 2.08, 0.52, 0.17 * k, 0.18 * k],
  [0, 2.38, 0.64, 0.16 * k, 0.16 * k],
];

export const dragonModels = {
  okibi() {
    const p: Palette = { back: '#b3202e', side: '#cf3038', belly: '#f6cfa0', bellyDark: '#d99a6a', horn: '#3a2428', wing: '#7a1626', wingEdge: '#ff8a3a', eye: '#ffd24a', bone: '#8f1a28', mouth: '#5a1020', claw: '#3a2428' };
    const k = babySpine;
    const t = tailEnd(k);
    const head = placeHead(buildHead(p, { eye: 0.15, round: true, brow: 0.12, snout: 0.62, width: 1.12, teeth: false, horns: [horn([0.27, 0.2, -0.14], [1, 0.45, -0.35], [-0.3, 0.45, 0.1], 0.4, 0.09)] }), k, { scale: 1.32, pitch: 0.05, forward: 0.1, lift: 0.1 });
    ([[0.3, 0.12, 0.34], [0.32, -0.06, 0.46], [0.24, -0.24, 0.4]] as [number, number, number][]).forEach(([y, z, s]) => head.add(flame(V(0, y, z), s, '#ff6a1a', '#ffd34a', V(0, 1, -0.55))));
    return group(
      body(k, p),
      head,
      wingPair(p, { scale: 0.46, yaw: 0.35 }, [0.26, 1.02, -0.05]),
      legs4(p, { x: 0.32, y: 0.46, zb: -0.36, zf: 0.26, r: 0.17, claw: 0.09 }),
      ridge(k, { from: 0.16, to: 0.84, count: 7, size: 0.26, style: 'flame', color: '#ff6a1a', tip: '#ffb52e' }),
      plate(t.p, t.dir, V(0.6, 0, 1), 0.34, 0.36, 0.05, solid('#3a2428'))
    );
  },
  ishigaki() {
    const p: Palette = { back: '#8c8279', side: '#a0958a', belly: '#d9ccb6', bellyDark: '#b5a78f', horn: '#5e574f', eye: '#ffc94d', mouth: '#5b2a2a' };
    const k: Key[] = [
      [0.55, 0.3, -1.35, 0.06, 0.06],
      [0.35, 0.3, -1.12, 0.13, 0.12],
      [0.06, 0.45, -0.8, 0.28, 0.24],
      [0, 0.66, -0.35, 0.56, 0.42],
      [0, 0.7, 0.15, 0.58, 0.44],
      [0, 0.78, 0.55, 0.38, 0.33],
      [0, 0.86, 0.82, 0.27, 0.25],
    ];
    const stone = solid('#6f6a68');
    const moss = solid('#7f9a55');
    return group(
      body(k, p),
      placeHead(buildHead(p, { eye: 0.105, brow: 0.35, snout: 0.6, width: 1.3, jaw: 0.12, horns: [horn([0.3, 0.12, -0.12], [1, 0.35, -0.2], [0, 0.3, 0.1], 0.3, 0.1)] }), k, { scale: 1.12, pitch: 0.1, forward: 0.2, lift: 0.06 }),
      legs4(p, { x: 0.46, y: 0.46, zb: -0.42, zf: 0.42, r: 0.22, paw: 1.25, claw: 0.1 }),
      rock(V(0, 1.08, -0.18), 0.52, stone, 4),
      rock(V(0.3, 1.02, 0.22), 0.3, solid('#7d7774'), 7),
      rock(V(-0.34, 1.0, 0.18), 0.27, solid('#645f5e'), 9),
      rock(V(0.26, 0.98, -0.62), 0.26, solid('#827b76'), 12),
      rock(V(-0.24, 0.98, -0.66), 0.24, stone, 15),
      rock(V(0.55, 0.3, -1.4), 0.24, stone, 18),
      rock(V(-0.05, 1.47, -0.16), 0.2, moss, 21),
      rock(V(0.32, 1.28, 0.2), 0.12, moss, 22),
      rock(V(0, 1.2, 0.93), 0.15, solid('#7d7774'), 25)
    );
  },
  shizuku() {
    const p: Palette = { back: '#3aa7c9', side: '#5cc3d8', belly: '#eafaf4', bellyDark: '#b5e3e2', horn: '#f7a6b6', wing: '#ff9fb2', wingEdge: '#ffd0d6', eye: '#20304a', claw: '#eafaf4', mouth: '#a24a63' };
    const k: Key[] = [
      [-0.75, 0.55, -1.75, 0.04, 0.1],
      [-0.6, 0.35, -1.5, 0.07, 0.15],
      [-0.2, 0.3, -1.15, 0.13, 0.16],
      [0, 0.46, -0.7, 0.24, 0.22],
      [0, 0.6, -0.2, 0.34, 0.3],
      [0, 0.7, 0.22, 0.32, 0.31],
      [0, 0.98, 0.5, 0.21, 0.22],
      [0, 1.24, 0.6, 0.18, 0.18],
    ];
    const t = tailEnd(k);
    const head = placeHead(buildHead(p, { eye: 0.15, round: true, brow: 0, snout: 0.45, width: 1.2, teeth: false, jaw: 0.12 }), k, { scale: 1.18, pitch: 0.05, forward: 0.12, lift: 0.1 });
    [-1, 1].forEach((s) => {
      ([[0.75, 0.62], [1, 0.1], [0.85, -0.38]] as [number, number][]).forEach(([x, y], i) => head.add(leaf(V(s * 0.3, 0.05 - i * 0.07, -0.14), V(s * x, y, -0.35), V(0, 0, 1), 0.52 - i * 0.06, 0.18, '#f77f9b', '#ffd4db')));
    });
    return group(
      body(k, p),
      head,
      legs4(p, { x: 0.28, y: 0.4, zb: -0.5, zf: 0.3, r: 0.12, spread: 1.5, claw: 0.06 }),
      ridge(k, { from: 0.12, to: 0.82, count: 11, size: 0.34, style: 'leaf', color: '#ff8fa8', tip: '#ffd9de', lean: 1 }),
      leaf(t.p.clone().add(V(0.05, 0, 0.05)), V(-0.5, 1, -0.5), V(1, 0, 0), 0.62, 0.36, '#ff8fa8', '#ffd9de'),
      leaf(t.p.clone().add(V(0.05, 0, 0.05)), V(-1, 0.1, -0.7), V(0, 1, 0.5), 0.55, 0.32, '#f77f9b', '#ffd9de'),
      ([[0.75, 1.35, 0.55, 0.13], [0.95, 0.95, 0.75, 0.08], [-0.75, 1.65, 0.1, 0.1], [0.55, 1.85, 0.2, 0.07]] as [number, number, number, number][]).map(([x, y, z, r]) => {
        const m = mesh(new THREE.SphereGeometry(r, 16, 12), new THREE.MeshPhysicalMaterial({ color: '#c9f3ff', transparent: true, opacity: 0.72, roughness: 0.05 }));
        m.position.set(x, y, z);
        return m;
      })
    );
  },
  wakaba() {
    const p: Palette = { back: '#7a5a3a', side: '#8d6b45', belly: '#e2d3a0', bellyDark: '#bfa870', horn: '#5a3f28', wing: '#5fa03a', wingEdge: '#b9d95a', eye: '#f5e663', bone: '#6b4c30', mouth: '#7a2f2a' };
    const k = wyvernSpine(0.82).map(([x, y, z, a, b]): Key => [x * 0.8, y * 0.72, z * 0.78, a, b]);
    const t = tailEnd(k);
    const head = placeHead(buildHead(p, { eye: 0.13, round: true, brow: 0.15, snout: 0.75, width: 0.98, jaw: 0.2, teeth: false }), k, { scale: 1.02, pitch: 0.12, forward: 0.12, lift: 0.06 });
    [-1, 1].forEach((s) => {
      head.add(curvedCone(V(s * 0.17, 0.3, -0.12), V(s * 0.5, 1, -0.2), V(s * 0.1, 0, -0.2), 0.52, 0.055, '#6b4c30'));
      head.add(curvedCone(V(s * 0.27, 0.5, -0.16), V(s * 1, 0.5, 0.1), V(0, 0.3, 0), 0.24, 0.032, '#6b4c30'));
      head.add(leaf(V(s * 0.4, 0.68, -0.22), V(s * 0.7, 1, 0), V(0, 0.2, 1), 0.3, 0.16, '#5fa03a', '#b9d95a'));
      head.add(leaf(V(s * 0.5, 0.58, -0.12), V(s, 0.35, 0.2), V(0, 0.3, 1), 0.26, 0.14, '#6fb045', '#cbe56a'));
    });
    return group(
      body(k, p),
      head,
      wingPair(p, { style: 'leaf', scale: 0.72, yaw: 0.2 }, [0.18, 1.08, 0.08]),
      legs2(p, { x: 0.24, y: 0.6, z: -0.12, r: 0.14, claw: 0.08 }),
      ridge(k, { from: 0.08, to: 0.8, count: 8, size: 0.26, style: 'leaf', color: '#5fa03a', tip: '#b9d95a', lean: 1.1 }),
      leaf(t.p, V(-0.5, 1, -0.4), V(1, 0, 0.3), 0.5, 0.28, '#5fa03a', '#b9d95a'),
      leaf(t.p, V(-1, 0.3, -0.2), V(0, 0.4, 1), 0.42, 0.24, '#6fb045', '#cbe56a')
    );
  },
  hayate() {
    const p: Palette = { back: '#dfe9f2', side: '#cfdeea', belly: '#ffffff', bellyDark: '#dde8f0', horn: '#f2b84b', wing: '#a9cfe8', wingEdge: '#f4fbff', feather: '#7fb2d6', eye: '#2b4f86', bone: '#c4d7e6', mouth: '#c06a7a' };
    const k = wyvernSpine(0.78).map(([x, y, z, a, b]): Key => [x * 0.7, y * 0.72 + 0.35, z * 0.75, a, b]);
    const t = tailEnd(k);
    const head = placeHead(buildHead(p, { eye: 0.125, round: true, brow: 0.1, snout: 0.8, width: 0.92, teeth: false, jaw: 0.16, horns: [horn([0.16, 0.28, -0.14], [0.2, 0.6, -1], [0, 0.35, 0], 0.42, 0.06)] }), k, { scale: 0.98, pitch: 0.12, forward: 0.12, lift: 0.06 });
    return group(
      body(k, p),
      head,
      wingPair(p, { style: 'feather', scale: 1.02, yaw: 0.12, lift: 0.8 }, [0.16, 1.42, 0.05]),
      [1, -1].map((s) => {
        const l = leg(p, { hip: [s * 0.2, 0.62, -0.12], foot: [s * 0.24, 0, -0.35], r: 0.12, claw: 0.08 });
        l.position.y = 0.42;
        return l;
      }),
      [-0.5, -0.17, 0.17, 0.5].map((a) => leaf(t.p, t.dir.clone().add(V(a, 0.25 - Math.abs(a) * 0.4, a * 0.6)), V(0, 1, 0.3), 0.72 - Math.abs(a) * 0.3, 0.2, '#7fb2d6', '#f4fbff'))
    );
  },
  hibana() {
    const p: Palette = { back: '#a85a2c', side: '#c4733c', belly: '#8fd8c0', bellyDark: '#5fb09a', horn: '#4fae98', wing: '#4fae98', wingEdge: '#b8f2e0', eye: '#e9ffff', bone: '#8f4a24', mouth: '#5a2430', claw: '#4fae98', metal: { metalness: 0.4, roughness: 0.4 } };
    const spark = () => glow('#4fe8ff', 0.95);
    const k: Key[] = [
      [0.95, 1.25, -1.3, 0.05, 0.05],
      [0.78, 0.68, -1.25, 0.08, 0.08],
      [0.25, 0.42, -0.98, 0.14, 0.13],
      [0, 0.6, -0.5, 0.29, 0.28],
      [0, 0.72, 0, 0.34, 0.33],
      [0, 0.98, 0.34, 0.25, 0.26],
      [0, 1.3, 0.48, 0.17, 0.17],
    ];
    const t = tailEnd(k);
    const orb = (at: THREE.Vector3, r: number) => {
      const m = mesh(new THREE.IcosahedronGeometry(r, 1), spark());
      m.position.copy(at);
      return m;
    };
    const coil = (at: THREE.Vector3, dir: THREE.Vector3, len: number, r: number) => {
      const g = new THREE.Group();
      for (let i = 0; i < 5; i++) {
        const m = mesh(new THREE.TorusGeometry(r * (1 - i * 0.1), r * 0.28, 5, 12), solid(i % 2 ? '#d98a4e' : '#a85a2c', { metalness: 0.5, roughness: 0.35 }));
        m.rotation.x = Math.PI / 2;
        m.position.y = (i / 5) * len;
        g.add(m);
      }
      const rod = mesh(new THREE.CylinderGeometry(r * 0.45, r * 0.6, len, 6), solid('#4fae98'));
      rod.position.y = len / 2;
      g.add(rod, orb(V(0, len + r * 0.7, 0), r * 1.05));
      return orient(g, at, dir);
    };
    const head = placeHead(buildHead(p, { eye: 0.135, round: true, brow: 0.2, snout: 0.7, width: 0.95, jaw: 0.24 }), k, { scale: 1.12, pitch: 0.06, forward: 0.1, lift: 0.08 });
    [-1, 1].forEach((s) => {
      head.add(coil(V(s * 0.19, 0.28, -0.12), V(s * 0.55, 1, -0.25), 0.42, 0.095));
      ([[1, 0.3], [1, -0.15]] as [number, number][]).forEach(([x, y]) => head.add(leaf(V(s * 0.31, 0.02, -0.16), V(s * x, y, -0.6), V(0, 0, 1), 0.36, 0.17, '#4fae98', '#b8f2e0')));
    });
    return group(
      body(k, p),
      head,
      wingPair(p, { scale: 0.52, yaw: 0.3, sag: 0.34 }, [0.2, 0.96, 0]),
      legs4(p, { x: 0.24, y: 0.5, zb: -0.44, zf: 0.22, r: 0.13, claw: 0.09 }),
      ridge(k, { from: 0.18, to: 0.84, count: 8, size: 0.26, style: 'crystal', material: spark(), lean: 0.7 }),
      orb(t.p.clone().addScaledVector(t.dir, 0.12), 0.17),
    );
  },
  tsurara() {
    const p: Palette = { back: '#6fa8d6', side: '#8fc2e6', belly: '#f2fbff', bellyDark: '#c3dff0', horn: '#d6f4ff', wing: '#8fd0ee', wingEdge: '#e9fbff', eye: '#ffffff', bone: '#5a92c2', mouth: '#3e5f8a', claw: '#eafaff' };
    const ice = new THREE.MeshPhysicalMaterial({ color: '#c4f0ff', flatShading: true, roughness: 0.12, transmission: 0, clearcoat: 1, emissive: '#5fb8e6', emissiveIntensity: 0.25 });
    const k = quadSpine(0.85);
    const t = tailEnd(k);
    const head = placeHead(buildHead(p, { eye: 0.095, brow: 0.6, snout: 1, width: 0.95, eyeGlow: false }), k, { scale: 1, pitch: 0.2 });
    [-1, 1].forEach((s) => {
      head.add(crystal(V(s * 0.17, 0.26, -0.16), V(s * 0.3, 0.6, -1), 0.78, 0.09, ice));
      head.add(crystal(V(s * 0.28, 0.12, -0.18), V(s * 0.8, 0.25, -1), 0.46, 0.065, ice));
    });
    return group(
      body(k, p),
      head,
      legs4(p, { x: 0.34, y: 0.86, zb: -0.45, zf: 0.52, r: 0.18 }),
      ridge(k, { from: 0.3, to: 0.72, count: 9, size: 0.95, style: 'crystal', material: ice, lean: 0.55 }),
      ridge(k, { from: 0.4, to: 0.66, count: 5, size: 0.62, style: 'crystal', material: ice, lean: 0.4, angle: 0.75 }),
      ridge(k, { from: 0.4, to: 0.66, count: 5, size: 0.62, style: 'crystal', material: ice, lean: 0.4, angle: -0.75 }),
      ridge(k, { from: 0.78, to: 0.94, count: 3, size: 0.36, style: 'crystal', material: ice, lean: 0.8, profile: () => 1 }),
      [V(0.3, 1, -0.3), V(-0.5, 0.9, -0.3), V(0.9, 0.4, -0.5)].map((d, i) => crystal(t.p, d, 0.62 - i * 0.1, 0.09, ice))
    );
  },
  dokunuma() {
    const p: Palette = { back: '#5f7d3a', side: '#7b9a48', belly: '#e6e0a0', bellyDark: '#c2bc72', horn: '#3f4f2a', wing: '#8a5fb0', wingEdge: '#c78ae0', eye: '#ffb52e', mouth: '#8f3fa8' };
    const k: Key[] = [
      [-0.8, 0.22, -1.35, 0.04, 0.04],
      [-0.5, 0.2, -1.2, 0.12, 0.11],
      [-0.1, 0.4, -0.85, 0.34, 0.28],
      [0, 0.68, -0.35, 0.68, 0.54],
      [0, 0.74, 0.15, 0.72, 0.6],
      [0, 0.88, 0.55, 0.5, 0.46],
      [0, 1.02, 0.78, 0.38, 0.34],
    ];
    const bubble = new THREE.MeshPhysicalMaterial({ color: '#b86fe0', roughness: 0.15, clearcoat: 1, emissive: '#7a2fb0', emissiveIntensity: 0.35 });
    const head = placeHead(buildHead(p, { eye: 0.13, brow: 0.2, snout: 0.5, width: 1.65, jaw: 0.42 }), k, { scale: 1.16, pitch: -0.02, forward: 0.12, lift: 0.08 });
    [-1, 1].forEach((s) => {
      ([[0.62, 0.35], [1, -0.05], [0.8, -0.45]] as [number, number][]).forEach(([x, y], i) => head.add(leaf(V(s * 0.46, 0.05 - i * 0.05, -0.18), V(s * x, y, -0.4), V(0, 0, 1), 0.42, 0.2, '#8a5fb0', '#d7a4ec')));
    });
    const sac = mesh(new THREE.IcosahedronGeometry(0.36, 2), solid('#d8d27c'));
    sac.position.set(0, 0.72, 0.86);
    sac.scale.set(1.15, 0.85, 0.8);
    const warts: THREE.Object3D[] = [];
    const rnd = seeded(5);
    for (let i = 0; i < 17; i++) {
      const o = onSpine(k, 0.36 + rnd() * 0.42, (rnd() - 0.5) * 2.3);
      const m = mesh(new THREE.SphereGeometry(0.07 + rnd() * 0.1, 12, 9), bubble);
      m.position.copy(o.p);
      warts.push(m);
    }
    return group(body(k, p, { belly: -0.45 }), sac, head, legs4(p, { x: 0.62, y: 0.42, zb: -0.4, zf: 0.42, r: 0.22, spread: 1.25, paw: 1.3, claw: 0.1 }), warts);
  },
  kurogane() {
    const p: Palette = { back: '#6d7682', side: '#87919e', belly: '#c58a4a', bellyDark: '#8f5f30', horn: '#d9a35a', eye: '#ff8a3a', mouth: '#5b1f1f', metal: { metalness: 0.45, roughness: 0.42 } };
    const steel = solid('#aab4c0', { metalness: 0.6, roughness: 0.35 });
    const brass = solid('#d9a35a', { metalness: 0.6, roughness: 0.35 });
    const k: Key[] = [
      [1.05, 0.8, -1.95, 0.08, 0.08],
      [0.8, 0.55, -1.75, 0.11, 0.11],
      [0.32, 0.5, -1.35, 0.18, 0.17],
      [0.03, 0.72, -0.85, 0.36, 0.32],
      [0, 0.88, -0.3, 0.55, 0.45],
      [0, 0.9, 0.25, 0.56, 0.47],
      [0, 1.02, 0.7, 0.42, 0.38],
      [0, 1.22, 1.0, 0.27, 0.26],
    ];
    const t = tailEnd(k);
    const club = group(mesh(new THREE.DodecahedronGeometry(0.32), steel), [V(1, 0, 0), V(-1, 0, 0), V(0, 1, 0), V(0, 0, 1), V(0, 0, -1), V(0, -1, 0)].map((d) => curvedCone(d.clone().multiplyScalar(0.24), d, V(0, 0, 0), 0.26, 0.11, '#d9a35a')));
    club.position.copy(t.p);
    const head = placeHead(buildHead(p, { eye: 0.085, brow: 0.7, snout: 0.8, width: 1.12, jaw: 0.15, horns: [horn([0.27, 0.16, -0.18], [1, 0.3, 0.1], [-0.35, 0.25, 0.55], 0.52, 0.11)] }), k, { scale: 1.12, pitch: 0.2, forward: 0.18 });
    head.add(plate(V(0, 0.3, 0.16), V(0, 0.25, -1), V(1, 0, 0), 0.5, 0.42, 0.06, steel));
    head.add(curvedCone(V(0, 0.1, 0.6), V(0, 1, 0.45), V(0, 0, -0.2), 0.3, 0.09, '#d9a35a'));
    const armor: THREE.Object3D[] = [];
    for (let i = 0; i < 7; i++) {
      const u = 0.3 + i * 0.085;
      [-1.15, -0.58, 0, 0.58, 1.15].forEach((a) => {
        const o = onSpine(k, u, a);
        const s = (o.rx + o.ry) * 0.62;
        armor.push(plate(o.p.clone().addScaledVector(o.t, 0.12), o.t.clone().multiplyScalar(-1).addScaledVector(o.dir, 0.42), o.dir.clone().cross(o.t), s, s * 0.82, 0.05, a === 0 && i % 2 ? brass : steel));
      });
    }
    return group(body(k, p), head, armor, club, legs4(p, { x: 0.46, y: 0.66, zb: -0.45, zf: 0.52, r: 0.23, paw: 1.2, claw: 0.12 }));
  },
  tsukikage() {
    const p: Palette = { back: '#6a5fa8', side: '#8278c4', belly: '#f3ecff', bellyDark: '#cfc4ea', horn: '#fff1c2', wing: '#5a4f9e', wingEdge: '#c9b8ff', eye: '#ffefa8', bone: '#7f74c0', mouth: '#5b2f6b' };
    const k = wyvernSpine(0.8).map(([x, y, z, a, b]): Key => [x * 0.6, y * 0.76 + 0.32, z * 0.7, a, b]);
    const moon = (() => {
      const s = new THREE.Shape();
      s.absarc(0, 0, 0.5, 0.9, Math.PI * 2 - 0.9, false);
      s.absarc(0.26, 0, 0.42, Math.PI * 2 - 1.24, 1.24, true);
      const g = new THREE.ExtrudeGeometry(s, { depth: 0.1, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 1 });
      return mesh(g, glow('#fff1b8', 0.6));
    })();
    const head = placeHead(buildHead(p, { eye: 0.13, round: true, brow: 0.05, snout: 0.6, width: 0.95, jaw: 0.1, teeth: false }), k, { scale: 1, pitch: 0.14, forward: 0.1, lift: 0.05 });
    [-1, 1].forEach((s) => {
      for (let i = 0; i < 6; i++) head.add(leaf(V(s * (0.14 + i * 0.05), 0.3 + i * 0.1, -0.08 - i * 0.02), V(s * 1, 0.35 + i * 0.1, 0), V(0, 0, 1), 0.3 - i * 0.03, 0.08, '#c9b8ff', '#fff1c2'));
      head.add(curvedCone(V(s * 0.12, 0.28, -0.08), V(s * 0.45, 1, -0.1), V(s * 0.15, 0, 0), 0.7, 0.03, '#c9b8ff'));
    });
    moon.position.set(0.1, 3.1, -0.45);
    moon.rotation.set(0, 0.5, 1.57);
    const spots = [1, -1].flatMap((s) => ([[0.98, 1.72, 0.17], [0.86, 0.98, 0.11]] as [number, number, number][]).map(([x, y, r]) => {
      const m = group(mesh(new THREE.CylinderGeometry(r, r, 0.05, 20), glow('#fff1b8', 0.55)), mesh(new THREE.CylinderGeometry(r * 0.5, r * 0.5, 0.075, 16), solid('#3d3470')));
      m.position.set(s * (x + 0.3), y + 0.42, -0.22);
      m.rotation.set(1.45, 0, -s * 0.42);
      return m;
    }));
    const ruff: THREE.Object3D[] = [];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const o = onSpine(k, 0.8, a);
      ruff.push(leaf(o.p, o.dir.clone().addScaledVector(o.t, -0.5), o.t, 0.3, 0.2, '#f3ecff', '#cfc4ea'));
    }
    return group(
      body(k, p),
      head,
      wingPair(p, { scale: 0.92, yaw: 0.12, sag: 0.05, tips: [[1.75, 1.95, -0.2], [2.0, 1.35, -0.3], [1.55, 0.72, -0.35], [1.45, -0.25, -0.5]] }, [0.15, 1.42, 0]),
      spots,
      ruff,
      moon,
      [1, -1].map((s) => {
        const l = leg(p, { hip: [s * 0.2, 0.62, -0.12], foot: [s * 0.24, 0, -0.32], r: 0.12, claw: 0.08 });
        l.position.y = 0.42;
        return l;
      })
    );
  },
  sango() {
    const p: Palette = { back: '#128a8f', side: '#1fa8a4', belly: '#ffe3c2', bellyDark: '#f0b58e', horn: '#ff7a5c', eye: '#ffe066', wing: '#ff8d6b', wingEdge: '#ffd0a8', mouth: '#7a2f45' };
    const k: Key[] = [
      [0.35, 0.12, 0.62, 0.05, 0.07],
      [0.85, 0.16, 0.15, 0.11, 0.13],
      [0.55, 0.22, -0.65, 0.17, 0.18],
      [-0.35, 0.3, -0.72, 0.23, 0.24],
      [-0.72, 0.5, 0.02, 0.28, 0.28],
      [-0.22, 0.92, 0.42, 0.31, 0.31],
      [0.12, 1.4, 0.1, 0.3, 0.32],
      [0.02, 1.92, -0.04, 0.24, 0.26],
      [0, 2.3, 0.22, 0.19, 0.2],
    ];
    const coral = (at: THREE.Vector3, dir: THREE.Vector3, size: number, color: string) => {
      const g = new THREE.Group();
      const grow = (q: THREE.Vector3, d: THREE.Vector3, len: number, r: number, depth: number) => {
        g.add(curvedCone(q, d, V(0, 0.1, 0), len, r, color, { segs: 5, rings: 3 }));
        if (!depth) return;
        [-1, 1].forEach((s) => grow(q.clone().addScaledVector(d, len * (0.45 + 0.1 * s)), d.clone().add(V(s * 0.75, 0.1, s * 0.2)).normalize(), len * 0.62, r * 0.72, depth - 1));
      };
      grow(at, dir.clone().normalize(), size, size * 0.13, 2);
      return g;
    };
    const head = placeHead(buildHead(p, { eye: 0.105, brow: 0.45, snout: 1.05, width: 0.92 }), k, { scale: 1.08, pitch: 0.18, forward: 0.16 });
    [-1, 1].forEach((s) => {
      head.add(coral(V(s * 0.18, 0.24, -0.14), V(s * 0.5, 1, -0.45), 0.72, '#ff7a5c'));
      ([[1, 0.35], [1, -0.15], [0.7, -0.6]] as [number, number][]).forEach(([x, y], i) => head.add(leaf(V(s * 0.3, 0, -0.18), V(s * x, y, -0.5), V(0, 0, 1), 0.55 - i * 0.08, 0.22, '#ff8d6b', '#ffe0c0')));
    });
    return group(
      body(k, p, { rings: 46 }),
      head,
      ridge(k, { from: 0.06, to: 0.92, count: 22, size: 0.56, style: 'leaf', color: '#ff8d6b', tip: '#ffe0c0', lean: 0.8, profile: (s) => 0.6 + 0.4 * Math.sin(Math.PI * s) }),
      [1, -1].map((s) => {
        const o = onSpine(k, 0.72, s * 1.4);
        return [0.5, 0, -0.5].map((a, i) => leaf(o.p, V(s * 1, a, -0.2), V(0, 0.2, 1), 0.72 - i * 0.12, 0.3, '#ff8d6b', '#ffe0c0'));
      }).flat()
    );
  },
  kazan() {
    const p: Palette = { back: '#3a2e30', side: '#4b3a3a', belly: '#ff8a2a', bellyDark: '#ff5a1a', horn: '#201819', wing: '#c23a1a', wingEdge: '#ff9a3a', eye: '#ffe27a', bone: '#2d2426', mouth: '#ff6a1a', claw: '#1c1516' };
    const lava = glow('#ff6a1a', 0.9);
    const k = quadSpine(1.28).map(([x, y, z, a, b]): Key => [x, y * 0.94, z, a, b]);
    const t = tailEnd(k);
    const head = placeHead(buildHead(p, { eye: 0.09, eyeGlow: true, noPupil: true, brow: 0.8, snout: 0.85, width: 1.25, jaw: 0.42, horns: [horn([0.24, 0.24, -0.16], [0.9, 0.5, -0.3], [-0.45, 0.5, 0.75], 0.85, 0.14), horn([0.32, 0.02, -0.2], [1, -0.1, -0.5], [0, 0.2, 0], 0.32, 0.08)] }), k, { scale: 1.1, pitch: 0.2, forward: 0.16 });
    const cracks: THREE.Object3D[] = [];
    const rnd = seeded(11);
    for (let i = 0; i < 26; i++) {
      const o = onSpine(k, 0.3 + rnd() * 0.5, (rnd() - 0.5) * 3.4);
      const m = mesh(new THREE.TetrahedronGeometry(0.1 + rnd() * 0.08), lava);
      m.position.copy(o.p).addScaledVector(o.dir, 0.03);
      m.scale.set(0.5, 0.35, 1.8);
      m.rotation.set(rnd() * 6, rnd() * 6, rnd() * 6);
      cracks.push(m);
    }
    const slabs: THREE.Object3D[] = [];
    for (let i = 0; i < 9; i++) {
      const o = onSpine(k, 0.3 + i * 0.058, 0);
      const s = 0.42 + 0.34 * Math.sin((Math.PI * i) / 8);
      slabs.push(plate(o.p.clone().addScaledVector(o.dir, -0.05), o.dir.clone().addScaledVector(o.t, -0.35), o.t, s, s * 0.85, 0.09, solid(i % 2 ? '#2a2021' : '#3d3031')));
      slabs.push(plate(o.p.clone().addScaledVector(o.dir, -0.05), o.dir.clone().addScaledVector(o.t, -0.2), o.t, s * 0.62, s * 0.85, 0.05, lava));
    }
    return group(
      body(k, p),
      head,
      cracks,
      slabs,
      wingPair(p, { scale: 0.95, yaw: 0.3, emissive: '#ff5a1a', lift: 0.9 }, [0.34, 1.42, 0.35]),
      legs4(p, { x: 0.5, y: 0.8, zb: -0.45, zf: 0.52, r: 0.27, paw: 1.25, claw: 0.17 }),
      rock(t.p, 0.27, solid('#2a2021'), 31),
      [V(1, 0.4, 0), V(-0.8, 0.7, 0.3), V(0, 1, -0.4), V(0.2, 0.3, 1), V(0, 0, -1)].map((d) => curvedCone(t.p.clone().addScaledVector(d.clone().normalize(), 0.18), d, V(0, 0, 0), 0.22, 0.08, '#ff6a1a', { segs: 5, rings: 2, material: lava }))
    );
  },
  inazuma() {
    const p: Palette = { back: '#2f4aa8', side: '#3d62cc', belly: '#dfe9ff', bellyDark: '#a9bdf0', horn: '#ffe14a', wing: '#24367e', wingEdge: '#5f8cff', eye: '#fff27a', bone: '#1f2f70', mouth: '#7a2446' };
    const k = wyvernSpine(1);
    const t = tailEnd(k);
    const arc = (pts: [number, number, number][], r: number) => {
      const keys = pts.map((q, i): Key => [q[0], q[1], q[2], r * (1 - i / pts.length) + 0.008, r * (1 - i / pts.length) + 0.008]);
      const g = new THREE.Group();
      for (let i = 0; i < keys.length - 1; i++) g.add(loft([keys[i]!, keys[i + 1]!], { rings: 1, segs: 4, color: '#fff27a', side: V(0, 0, 1), material: glow('#ffee66', 1) }));
      return g;
    };
    const head = placeHead(buildHead(p, { eye: 0.09, brow: 0.75, snout: 1.15, width: 0.95, jaw: 0.34, horns: [horn([0.18, 0.26, -0.16], [0.35, 0.8, -1], [0, 0.35, 0], 0.7, 0.08), horn([0.28, 0.1, -0.2], [0.8, 0.2, -1], [0, 0.3, 0], 0.42, 0.06)] }), k, { scale: 1, pitch: 0.2 });
    head.add(curvedCone(V(0, 0.12, 0.45), V(0, 1, 0.75), V(0, 0.1, -0.2), 0.75, 0.075, '#ffe14a', { material: glow('#ffe14a', 0.55) }));
    const spikes = [0.4, 0.05, -0.3].map((a) => curvedCone(t.p, t.dir.clone().add(V(a, 0.3, -a)), V(0, 0.2, 0), 0.45, 0.06, '#ffe14a', { material: glow('#ffe14a', 0.55) }));
    return group(
      body(k, p),
      head,
      wingPair(p, { scale: 1.2, yaw: 0.14, sag: 0.3 }, [0.22, 1.52, 0.1]),
      legs2(p, { x: 0.3, y: 0.9, z: -0.15, r: 0.19, claw: 0.15 }),
      ridge(k, { from: 0.1, to: 0.9, count: 15, size: 0.34, color: '#ffe14a', tip: '#fff9c2', lean: 0.9 }),
      spikes,
      arc([[0.05, 3.05, 1.55], [0.35, 3.3, 1.45], [0.3, 3.5, 1.4], [0.7, 3.8, 1.3]], 0.05),
      arc([[1.15, 3.05, 0.0], [1.5, 2.75, 0.2], [1.45, 2.5, 0.25], [1.85, 2.15, 0.35]], 0.045),
      arc([[-1.15, 3.05, 0.0], [-1.45, 2.7, 0.2], [-1.4, 2.45, 0.25], [-1.75, 2.0, 0.35]], 0.045)
    );
  },
  shikkoku() {
    const p: Palette = { back: '#2b2738', side: '#3a3450', belly: '#6d5f94', bellyDark: '#4d4370', horn: '#b9b3cc', wing: '#1f1b2b', wingEdge: '#7a4fd0', eye: '#ff3d6e', bone: '#2b2738', mouth: '#5a1030', claw: '#d8d3e6' };
    const blade = solid('#cfd2e2', { metalness: 0.7, roughness: 0.25 });
    const k: Key[] = [
      [1.15, 1.25, -1.7, 0.03, 0.03],
      [0.95, 0.75, -1.75, 0.07, 0.07],
      [0.4, 0.5, -1.45, 0.12, 0.12],
      [0.04, 0.75, -0.95, 0.21, 0.22],
      [0, 0.88, -0.4, 0.3, 0.31],
      [0, 0.8, 0.15, 0.32, 0.34],
      [0, 0.86, 0.62, 0.3, 0.32],
      [0, 1.08, 0.98, 0.2, 0.22],
      [0, 1.32, 1.24, 0.16, 0.17],
    ];
    const t = tailEnd(k);
    const head = placeHead(buildHead(p, { eye: 0.075, eyeGlow: true, noPupil: true, brow: 0.95, snout: 1.15, width: 0.86, jaw: 0.24, horns: [horn([0.17, 0.24, -0.16], [0.35, 0.25, -1], [0, 0.4, 0], 0.88, 0.08), horn([0.26, 0.02, -0.2], [0.7, -0.15, -1], [0, 0.25, 0], 0.5, 0.055)] }), k, { scale: 1, pitch: 0.12, forward: 0.16 });
    const scythe = (() => {
      const s = new THREE.Shape();
      s.moveTo(0, -0.1);
      s.quadraticCurveTo(0.12, 0.7, 0.85, 1.0);
      s.quadraticCurveTo(0.35, 0.55, 0.22, -0.1);
      s.closePath();
      return mesh(new THREE.ExtrudeGeometry(s, { depth: 0.04, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 1 }), blade);
    })();
    scythe.position.copy(t.p);
    scythe.rotation.set(0, -0.2, 0.35);
    const elbows = [1, -1].map((s) => curvedCone(V(s * 0.3, 0.55, 0.45), V(s * 0.35, 0.6, -1), V(0, 0.35, 0), 0.55, 0.06, '#cfd2e2', { material: blade }));
    return group(
      body(k, p),
      head,
      wingPair(p, { scale: 0.98, yaw: 0.55, sag: 0.36, sweep: -0.7, lift: 0.78 }, [0.2, 1.05, 0.3]),
      legs4(p, { x: 0.3, y: 0.68, zb: -0.5, zf: 0.6, r: 0.16, claw: 0.17 }),
      ridge(k, { from: 0.2, to: 0.85, count: 12, size: 0.24, color: '#cfd2e2', material: blade, lean: 1.2 }),
      elbows,
      scythe
    );
  },
  kodama() {
    const p: Palette = { back: '#4e7a4a', side: '#6b9660', belly: '#efe3bd', bellyDark: '#cdbb88', horn: '#8a6442', wing: '#6fa845', wingEdge: '#d9e36a', eye: '#ffd24a', bone: '#7a5a3a', mouth: '#7a2f2a' };
    const k = quadSpine(0.95);
    const t = tailEnd(k);
    const head = placeHead(buildHead(p, { eye: 0.095, brow: 0.35, snout: 1.05, width: 0.95, jaw: 0.14, teeth: false }), k, { scale: 1, pitch: 0.22 });
    const branch = (q: THREE.Vector3, d: THREE.Vector3, len: number, r: number, depth: number, s: number) => {
      head.add(curvedCone(q, d, V(s * 0.12, 0.3, 0.05), len, r, '#8a6442', { rings: 5 }));
      if (depth) {
        [0.35, 0.65].forEach((u, i) => branch(q.clone().addScaledVector(d, len * u).add(V(s * 0.12 * u * u * len, 0.3 * u * u * len, 0)), V(s * (i ? 0.2 : 0.9), 1, i ? 0.5 : -0.1).normalize(), len * 0.48, r * 0.6, depth - 1, s));
      } else {
        head.add(leaf(q.clone().addScaledVector(d, len * 0.9), d.clone().add(V(0, 0.3, 0.2)), V(0, 0.2, 1), 0.34, 0.2, '#6fa845', '#d9e36a'));
      }
    };
    [-1, 1].forEach((s) => branch(V(s * 0.16, 0.26, -0.14), V(s * 0.75, 1, -0.35).normalize(), 1.05, 0.085, 2, s));
    const mane: THREE.Object3D[] = [];
    const rnd = seeded(3);
    for (let i = 0; i < 74; i++) {
      const o = onSpine(k, 0.6 + rnd() * 0.36, (rnd() - 0.5) * 4.6);
      mane.push(leaf(o.p, o.dir.clone().addScaledVector(o.t, -0.95).add(V(0, -0.25, 0)), o.dir, 0.36 + rnd() * 0.18, 0.2, rnd() > 0.5 ? '#4f8a35' : '#6fa845', rnd() > 0.8 ? '#f0c04a' : '#c6de62'));
    }
    const flowers = [0.32, 0.4, 0.48, 0.56].map((u, i) => {
      const o = onSpine(k, u, i % 2 ? 0.35 : -0.3);
      const f = group([0, 1, 2, 3, 4].map((j) => leaf(V(0, 0.03, 0), V(Math.cos(j * 1.257), 0.5, Math.sin(j * 1.257)), V(0, 1, 0), 0.19, 0.13, '#ffffff', '#ffc2d8')), mesh(new THREE.SphereGeometry(0.05, 8, 6), solid('#ffcf4a')));
      return orient(f, o.p, o.dir);
    });
    return group(
      body(k, p),
      head,
      mane,
      flowers,
      legs4(p, { x: 0.36, y: 0.88, zb: -0.45, zf: 0.52, r: 0.19 }),
      ridge(k, { from: 0.05, to: 0.55, count: 9, size: 0.32, style: 'leaf', color: '#4f8a35', tip: '#c6de62', lean: 1 }),
      [0.6, 0, -0.6].map((a) => leaf(t.p, t.dir.clone().add(V(a, 0.5, a * 0.4)), V(0, 0.4, 1), 0.55, 0.26, '#6fa845', '#f0c04a'))
    );
  },
  suigin() {
    const p: Palette = { back: '#a7b3c4', side: '#c6d0de', belly: '#5f6b80', bellyDark: '#485367', horn: '#e8eef6', wing: '#8d9ab0', wingEdge: '#dfe7f2', eye: '#6dffe0', mouth: '#1f7a70', metal: { metalness: 0.75, roughness: 0.24 }, claw: '#e8eef6' };
    const trunk: Key[] = [
      [-1.0, 0.75, -2.0, 0.03, 0.03],
      [-0.8, 0.38, -1.75, 0.09, 0.09],
      [-0.3, 0.42, -1.4, 0.18, 0.18],
      [0, 0.78, -0.9, 0.34, 0.32],
      [0, 1.0, -0.35, 0.52, 0.48],
      [0, 1.08, 0.15, 0.56, 0.52],
      [0, 1.25, 0.5, 0.42, 0.4],
    ];
    const necks: { k: Key[]; yaw: number; s: number }[] = [
      { k: [[0, 1.1, 0.25, 0.32, 0.32], [0, 1.7, 0.65, 0.25, 0.26], [0, 2.35, 0.55, 0.2, 0.21], [0, 2.9, 0.72, 0.17, 0.18]], yaw: 0, s: 1 },
      { k: [[0.3, 1.1, 0.25, 0.3, 0.3], [0.85, 1.55, 0.6, 0.22, 0.23], [1.15, 2.0, 0.6, 0.18, 0.18], [1.2, 2.3, 0.85, 0.15, 0.16]], yaw: 0.45, s: 0.88 },
      { k: [[-0.3, 1.1, 0.25, 0.3, 0.3], [-0.85, 1.5, 0.65, 0.22, 0.23], [-1.2, 1.85, 0.75, 0.18, 0.18], [-1.25, 2.12, 1.02, 0.15, 0.16]], yaw: -0.4, s: 0.88 },
    ];
    const heads = necks.flatMap(({ k, yaw, s }, i) => [
      body(k, p, { rings: 14 }),
      placeHead(buildHead(p, { eye: 0.08, eyeGlow: true, noPupil: true, brow: 0.8, snout: 1.05, width: 0.9, jaw: i ? 0.42 : 0.26, horns: [horn([0.17, 0.25, -0.16], [0.3, 0.6, -1], [0, 0.3, 0], 0.62, 0.07), horn([0.28, 0.06, -0.2], [0.8, 0, -1], [0, 0.2, 0], 0.32, 0.05)] }), k, { scale: s, pitch: 0.2, yaw }),
      ridge(k, { from: 0.25, to: 0.92, count: 6, size: 0.24, color: '#e8eef6', lean: 0.9 }),
    ]);
    return group(body(trunk, p), heads, legs4(p, { x: 0.48, y: 0.78, zb: -0.45, zf: 0.42, r: 0.25, paw: 1.2, claw: 0.15 }), ridge(trunk, { from: 0.08, to: 0.8, count: 10, size: 0.36, color: '#e8eef6', lean: 0.9 }));
  },
  ryusei() {
    const p: Palette = { back: '#2a2f86', side: '#3f49b8', belly: '#ffd9a0', bellyDark: '#e8a86a', horn: '#ffe9b0', eye: '#fff4c2', mouth: '#8c2350', claw: '#ffe9b0' };
    const k: Key[] = [
      [1.55, 0.75, -0.9, 0.03, 0.03],
      [1.3, 0.45, -0.25, 0.1, 0.1],
      [0.65, 0.55, 0.35, 0.17, 0.17],
      [-0.35, 0.8, 0.35, 0.22, 0.22],
      [-1.1, 1.2, -0.25, 0.25, 0.25],
      [-0.85, 1.65, -0.95, 0.27, 0.27],
      [0.15, 1.85, -1.0, 0.27, 0.28],
      [0.95, 2.05, -0.45, 0.26, 0.27],
      [0.8, 2.45, 0.2, 0.24, 0.25],
      [0.15, 2.8, 0.3, 0.21, 0.22],
      [-0.12, 3.05, 0.62, 0.19, 0.2],
    ];
    const starMat = glow('#ffe9a0', 0.8);
    const star = (q: [number, number, number], r: number) => {
      const s = new THREE.Shape();
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
        const rr = i % 2 ? r * 0.45 : r;
        i ? s.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : s.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      const m = mesh(new THREE.ExtrudeGeometry(s, { depth: r * 0.3, bevelEnabled: false }), starMat);
      m.position.set(...q);
      m.rotation.y = 0.45;
      return m;
    };
    const head = placeHead(buildHead(p, { eye: 0.1, brow: 0.55, snout: 1.15, width: 0.98, jaw: 0.36 }), k, { scale: 1.12, pitch: 0.12, forward: 0.16, yaw: 0.12 });
    [-1, 1].forEach((s) => {
      head.add(curvedCone(V(s * 0.15, 0.27, -0.12), V(s * 0.4, 0.75, -1), V(s * 0.1, 0.4, 0), 0.85, 0.06, '#ffe9b0'));
      head.add(curvedCone(V(s * 0.27, 0.52, -0.38), V(s * 0.5, 1, 0.1), V(0, 0.1, -0.2), 0.36, 0.04, '#ffe9b0'));
      const w = loft([[s * 0.18, -0.02, 0.62, 0.028, 0.028], [s * 0.5, -0.02, 0.85, 0.022, 0.022], [s * 0.85, 0.15, 0.7, 0.018, 0.018], [s * 1.15, 0.0, 0.5, 0.008, 0.008]], { rings: 10, segs: 4, color: '#ffd98a', side: V(0, 1, 0), material: glow('#ffd98a', 0.4) });
      head.add(w);
      for (let i = 0; i < 7; i++) head.add(leaf(V(s * (0.12 + i * 0.045), 0.24 - i * 0.075, -0.18), V(s * (0.25 + i * 0.14), 0.55 - i * 0.2, -1), V(s, 0.4, 0), 0.72 - i * 0.04, 0.2, '#ff8f5a', '#ffe08a'));
    });
    const t = tailEnd(k);
    const feet = ([[0.3, 1], [0.3, -1], [0.66, 1], [0.66, -1]] as [number, number][]).map(([u, s]) => {
      const o = onSpine(k, u, s * 2.1);
      const f = group(
        loft([[0, 0, 0, 0.12, 0.12], [0, 0.22, 0.05, 0.09, 0.09], [0, 0.4, 0.18, 0.08, 0.08]], { rings: 4, segs: 6, color: '#3f49b8' }),
        [-0.5, 0, 0.5].map((a) => curvedCone(V(a * 0.1, 0.38, 0.18), V(a, 0.7, 0.8), V(0, -0.3, 0.3), 0.24, 0.035, '#ffe9b0', { segs: 5, rings: 3 }))
      );
      return orient(f, o.p, o.dir.clone().add(V(0, -0.35, 0.25)));
    });
    return group(
      body(k, p, { rings: 58 }),
      head,
      feet,
      ridge(k, { from: 0.04, to: 0.95, count: 34, size: 0.4, style: 'leaf', color: '#ff8f5a', tip: '#ffe08a', lean: 1.1, profile: (s) => 0.65 + 0.35 * s }),
      [0.5, 0.15, -0.2, -0.55].map((a) => leaf(t.p, t.dir.clone().add(V(a, 0.45, a)), V(0.3, 0.2, 1), 0.7, 0.2, '#ff8f5a', '#ffe08a')),
      star([1.5, 2.75, 0.3], 0.17),
      star([-1.35, 2.25, 0.2], 0.13),
      star([-1.0, 3.3, -0.2], 0.1),
      star([1.25, 1.35, 0.55], 0.11),
      star([0.95, 3.45, -0.1], 0.08),
    );
  },
  gaikotsu() {
    const p: Palette = { back: '#e6dcc3', side: '#d6caac', belly: '#b8aa88', bellyDark: '#94876a', horn: '#6f6350', eye: '#54ffb0', wing: '#3f6f5f', wingEdge: '#54d6a0', bone: '#e6dcc3', mouth: '#1f3f35', claw: '#8f826a' };
    const spirit = glow('#3ff0a0', 0.85);
    const k = quadSpine(0.4).map(([x, y, z, a, b], i): Key => [x, y + (i > 3 ? 0.12 : 0), z, Math.max(a, 0.05), Math.max(b, 0.05)]);
    const head = placeHead(buildHead(p, { eye: 0.115, eyeGlow: true, noPupil: true, brow: 0.7, snout: 1.05, width: 1, jaw: 0.5, horns: [horn([0.2, 0.24, -0.16], [0.6, 0.5, -1], [-0.1, 0.5, 0.35], 0.95, 0.1), horn([0.3, 0.04, -0.2], [0.9, 0, -0.8], [0, 0.2, 0], 0.36, 0.06)] }), k, { scale: 1.12, pitch: 0.2 });
    const vertebrae: THREE.Object3D[] = [];
    for (let i = 0; i < 24; i++) {
      const o = onSpine(k, 0.04 + i * 0.04, 0);
      const s = 0.1 + o.rx * 0.75;
      const v = mesh(new THREE.DodecahedronGeometry(s), solid(i % 2 ? '#e6dcc3' : '#d2c6a8'));
      v.position.copy(o.c);
      vertebrae.push(v, curvedCone(o.c.clone().addScaledVector(o.dir, s * 0.6), o.dir.clone().addScaledVector(o.t, -0.7), V(0, 0, 0), 0.16 + o.rx * 1.3, 0.05, '#e6dcc3', { segs: 5, rings: 3 }));
    }
    const ribs: THREE.Object3D[] = [];
    for (let i = 0; i < 7; i++) {
      const z = -0.35 + i * 0.16;
      const w = 0.34 + 0.12 * Math.sin((Math.PI * (i + 1.5)) / 8);
      [-1, 1].forEach((s) => ribs.push(loft([[s * 0.08, 1.2, z, 0.05, 0.05], [s * w, 1.08, z + 0.02, 0.045, 0.05], [s * w * 1.02, 0.78, z + 0.08, 0.04, 0.045], [s * 0.1, 0.6, z + 0.14, 0.02, 0.02]], { rings: 8, segs: 5, color: '#e6dcc3', side: V(0, 0, 1) })));
    }
    const heart = mesh(new THREE.IcosahedronGeometry(0.22, 1), spirit);
    heart.position.set(0, 0.93, 0.18);
    const bones4 = [1, -1].flatMap((s) => ([[-0.5, -0.1], [0.55, 0.12]] as [number, number][]).flatMap(([z, f]) => {
      const seg = (a: [number, number, number], b: [number, number, number], r: number) => loft([[...a, r * 1.7, r * 1.7], [a[0] * 0.7 + b[0] * 0.3, a[1] * 0.7 + b[1] * 0.3, a[2] * 0.7 + b[2] * 0.3, r, r], [a[0] * 0.3 + b[0] * 0.7, a[1] * 0.3 + b[1] * 0.7, a[2] * 0.3 + b[2] * 0.7, r, r], [...b, r * 1.6, r * 1.6]], { rings: 7, segs: 6, color: '#e6dcc3' });
      const hip: [number, number, number] = [s * 0.2, 1.05, z];
      const kn: [number, number, number] = [s * 0.44, 0.58, z + (z < 0 ? 0.22 : -0.08)];
      const an: [number, number, number] = [s * 0.4, 0.12, z + f];
      return [seg(hip, kn, 0.065), seg(kn, an, 0.055), ...[-1, 0, 1].map((i) => curvedCone(V(an[0], 0.1, an[2]), V(i * 0.4, -0.1, 1), V(0, -0.1, 0), 0.36, 0.05, '#cfc2a2'))];
    }));
    return group(
      body(k, p),
      head,
      vertebrae,
      ribs,
      heart,
      bones4,
      wingPair(p, { scale: 1.05, yaw: 0.22, sag: 0.5, opacity: 0.72, emissive: '#1f9a6a' }, [0.14, 1.4, 0.4])
    );
  },
  nichirin() {
    const p: Palette = { back: '#e8a92a', side: '#f5c24a', belly: '#fffaf0', bellyDark: '#ffe3a8', horn: '#fff8e0', wing: '#fff3d0', wingEdge: '#ffb52e', feather: '#f0951f', eye: '#2f8fe0', bone: '#e8a92a', mouth: '#a83a2a', metal: { metalness: 0.35, roughness: 0.38 }, claw: '#fff8e0' };
    const gold = glow('#ffcf4a', 0.6);
    const k = quadSpine(1.02);
    const t = tailEnd(k);
    const head = placeHead(buildHead(p, { eye: 0.095, brow: 0.55, snout: 1.08, width: 0.98, jaw: 0.2, horns: [horn([0.16, 0.27, -0.16], [0.35, 0.9, -0.9], [0.05, 0.4, 0.05], 0.88, 0.085), horn([0.28, 0.14, -0.2], [0.9, 0.45, -0.9], [0, 0.35, 0.1], 0.58, 0.065), horn([0.31, -0.04, -0.2], [1, -0.1, -0.8], [0, 0.25, 0], 0.38, 0.05)] }), k, { scale: 1.06, pitch: 0.2 });
    const sun = new THREE.Group();
    const ring = mesh(new THREE.TorusGeometry(0.98, 0.045, 6, 48), gold);
    sun.add(ring);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const d = V(Math.cos(a), Math.sin(a), 0);
      sun.add(curvedCone(d.clone().multiplyScalar(1.06), d, V(0, 0, 0), i % 2 ? 0.26 : 0.5, i % 2 ? 0.06 : 0.085, '#ffcf4a', { segs: 4, rings: 2, material: gold }));
    }
    sun.position.set(0, 2.6, 0.55);
    const mane: THREE.Object3D[] = [];
    for (let i = 0; i < 40; i++) {
      const o = onSpine(k, 0.62 + (i % 10) * 0.035, -1.9 + Math.floor(i / 10) * 1.25 + (i % 2) * 0.3);
      mane.push(leaf(o.p, o.dir.clone().addScaledVector(o.t, -1).add(V(0, -0.1, 0)), o.dir, 0.42, 0.2, '#f0951f', '#fff0b8'));
    }
    return group(
      body(k, p),
      head,
      mane,
      sun,
      wingPair(p, { style: 'feather', scale: 1.28, yaw: 0.16, count: 16 }, [0.26, 1.45, 0.35]),
      legs4(p, { x: 0.37, y: 0.9, zb: -0.45, zf: 0.52, r: 0.2, claw: 0.15 }),
      ridge(k, { from: 0.1, to: 0.58, count: 9, size: 0.3, color: '#fff8e0', lean: 0.9 }),
      [0.7, 0.25, -0.25, -0.7].map((a) => leaf(t.p, t.dir.clone().add(V(a, 0.5, a * 0.5)), V(0, 0.4, 1), 0.72, 0.24, '#f0951f', '#fff0b8'))
    );
  },
  kurayami() {
    const p: Palette = { back: '#1d1730', side: '#2a2145', belly: '#6a2fb8', bellyDark: '#43208a', horn: '#c9a8ff', wing: '#1a1330', wingEdge: '#7a35d8', eye: '#ff5ad0', bone: '#241b3d', mouth: '#a02fd0', claw: '#d8c2ff' };
    const violet = glow('#a24bff', 0.9);
    const k = quadSpine(1.12).map(([x, y, z, a, b], i): Key => [x, y + (i > 6 ? 0.14 * (i - 6) : 0), z, a, b]);
    const t = tailEnd(k);
    const head = placeHead(buildHead(p, { eye: 0.085, eyeGlow: true, noPupil: true, brow: 0.95, snout: 1.15, width: 1.02, jaw: 0.42, horns: [horn([0.18, 0.26, -0.16], [0.6, 0.7, -0.8], [-0.15, 0.6, 0.55], 1.25, 0.11, { tip: '#ffffff' }), horn([0.29, 0.1, -0.2], [1, 0.1, -0.7], [-0.1, 0.35, 0.3], 0.75, 0.075, { tip: '#ffffff' }), horn([0.3, -0.08, -0.16], [0.9, -0.4, -0.5], [0, 0.1, 0.2], 0.4, 0.05)] }), k, { scale: 1.08, pitch: 0.22 });
    const hole = new THREE.Group();
    const core = mesh(new THREE.SphereGeometry(0.42, 28, 20), new THREE.MeshBasicMaterial({ color: '#05030a' }));
    const disc = mesh(new THREE.TorusGeometry(0.66, 0.075, 8, 48), violet);
    disc.scale.z = 0.35;
    const disc2 = mesh(new THREE.TorusGeometry(0.88, 0.035, 6, 48), glow('#ff7ae0', 0.8));
    disc2.scale.z = 0.35;
    hole.add(core, disc, disc2);
    hole.position.set(0, 4.65, -0.3);
    hole.rotation.set(1.15, 0.25, 0);
    const runes: THREE.Object3D[] = [];
    for (let i = 0; i < 9; i++) {
      [-1, 1].forEach((s) => {
        const o = onSpine(k, 0.26 + i * 0.065, s * 1.25);
        const m = mesh(new THREE.OctahedronGeometry(0.07), violet);
        m.position.copy(o.p).addScaledVector(o.dir, 0.03);
        m.scale.set(0.6, 1.4, 0.8);
        runes.push(m);
      });
    }
    const shards = ([[1.5, 3.9, 0.3, 0.12], [-1.4, 4.2, 0.1, 0.1], [0.95, 4.75, -0.1, 0.08], [-0.85, 4.95, -0.2, 0.09], [1.95, 3.2, 0.5, 0.08]] as [number, number, number, number][]).map(([x, y, z, r], i) => {
      const m = mesh(new THREE.OctahedronGeometry(r), i % 2 ? violet : solid('#2a2145'));
      m.position.set(x, y, z);
      m.scale.y = 1.8;
      m.rotation.z = i;
      return m;
    });
    return group(
      body(k, p),
      head,
      runes,
      wingPair(p, { scale: 1.42, yaw: 0.14, sag: 0.3 }, [0.28, 1.5, 0.4]),
      wingPair(p, { scale: 0.92, yaw: 0.45, sag: 0.3, lift: 0.35, sweep: -0.5 }, [0.28, 1.22, -0.15]),
      legs4(p, { x: 0.42, y: 0.88, zb: -0.45, zf: 0.54, r: 0.23, claw: 0.19, paw: 1.1 }),
      ridge(k, { from: 0.08, to: 0.93, count: 17, size: 0.42, color: '#7a35d8', tip: '#e6ccff', lean: 0.8 }),
      [0.5, 0, -0.5].map((a) => curvedCone(t.p, t.dir.clone().add(V(a, 0.4, a * 0.5)), V(0, 0.3, 0), 0.6, 0.08, '#c9a8ff')),
      hole,
      shards
    );
  },
} satisfies Record<string, () => THREE.Group>;

export type DragonModel = keyof typeof dragonModels;
