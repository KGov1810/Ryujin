import * as THREE from 'three';
import { V, crystal, curvedCone, frames, glow, leaf, loft, matte, mesh, plate, sampleKeys, solid } from './parts.ts';
import type { Key, Paint } from './parts.ts';

export interface Palette {
  back: string;
  belly: string;
  horn: string;
  eye: string;
  side?: string;
  bellyDark?: string;
  wing?: string;
  wingEdge?: string;
  feather?: string;
  bone?: string;
  mouth?: string;
  tooth?: string;
  claw?: string;
  metal?: THREE.MeshStandardMaterialParameters;
}

type Triple = [number, number, number];

export interface Horn {
  at: Triple;
  dir: Triple;
  bend: Triple;
  len: number;
  r: number;
  rings?: number;
  color?: string;
  tip?: string;
  glow?: boolean;
}

export interface HeadOptions {
  snout?: number;
  width?: number;
  jaw?: number;
  teeth?: boolean;
  eye?: number;
  brow?: number;
  eyeGlow?: boolean;
  noPupil?: boolean;
  round?: boolean;
  horns?: Horn[];
}

export interface WingOptions {
  scale?: number;
  lift?: number;
  sweep?: number;
  sag?: number;
  yaw?: number;
  roll?: number;
  count?: number;
  opacity?: number;
  emissive?: string;
  tips?: Triple[];
  style?: 'feather' | 'bone' | 'leaf';
}

export interface LegOptions {
  hip: Triple;
  foot: Triple;
  r?: number;
  front?: boolean;
  claw?: number;
  paw?: number;
}

export interface SkinOptions {
  stripes?: number;
  belly?: number;
}

export const mix = (a: THREE.ColorRepresentation, b: THREE.ColorRepresentation, t: number): THREE.Color => new THREE.Color(a).lerp(new THREE.Color(b), t);

export function skin(p: Palette, { stripes = 0.1, belly = -0.62 }: SkinOptions = {}) {
  return (_u: number, up: number, i: number): THREE.Color => {
    if (up < belly) return mix(p.belly, p.bellyDark || p.back, i % 2 ? 0.2 : 0);
    const base = mix(p.side || p.back, p.back, Math.max(0, up));
    return base.multiplyScalar(i % 2 ? 1 : 1 - stripes);
  };
}

export function buildHead(p: Palette, h: HeadOptions = {}): THREE.Group {
  const g = new THREE.Group();
  const L = h.snout ?? 1;
  const W = h.width ?? 1;
  const material = matte(p.metal || {});
  const c = skin(p, { stripes: 0.05, belly: -0.8 });
  g.add(
    loft(
      [
        [0, -0.04, -0.34, 0.17 * W, 0.17],
        [0, 0.05, -0.16, 0.33 * W, 0.29],
        [0, 0.08, 0.06, 0.37 * W, 0.31],
        [0, 0.02, 0.27, 0.29 * W, 0.22],
        [0, -0.03, 0.27 + 0.2 * L, 0.21 * W, 0.145],
        [0, -0.03, 0.27 + 0.4 * L, 0.2 * W, 0.135],
        [0, -0.05, 0.27 + 0.52 * L, 0.11 * W, 0.075],
      ],
      { rings: 14, segs: 10, color: c, material }
    )
  );
  const jaw = new THREE.Group();
  jaw.position.set(0, -0.12, 0.02);
  jaw.rotation.x = h.jaw ?? 0.28;
  jaw.add(
    loft(
      [
        [0, -0.02, -0.1, 0.24 * W, 0.13],
        [0, -0.04, 0.12, 0.25 * W, 0.1],
        [0, -0.04, 0.24 + 0.2 * L, 0.175 * W, 0.07],
        [0, -0.03, 0.22 + 0.42 * L, 0.09 * W, 0.04],
      ],
      { rings: 8, segs: 8, color: (_u, up) => (up > 0.55 ? new THREE.Color(p.mouth || '#7a1f2b') : new THREE.Color(p.belly)), material }
    )
  );
  if (h.teeth !== false) {
    [-1, 1].forEach((s) => {
      [0.16, 0.32].forEach((z, i) => {
        const t = curvedCone(V(s * (0.14 - i * 0.03) * W, 0.03, 0.2 + z * L), V(0, 1, 0), V(0, 0, 0), 0.09, 0.03, p.tooth || '#fff6e0', { segs: 4, rings: 2 });
        jaw.add(t);
      });
    });
  }
  g.add(jaw);
  const eyeR = h.eye ?? 0.1;
  const angry = h.brow ?? 0.5;
  [-1, 1].forEach((s) => {
    const eye = new THREE.Group();
    eye.position.set(s * 0.275 * W, 0.13, 0.17);
    eye.rotation.y = s * 0.72;
    eye.rotation.x = -0.12;
    const ball = mesh(new THREE.SphereGeometry(eyeR, 14, 10), h.eyeGlow ? glow(p.eye, 0.9) : solid(p.eye, { flatShading: false, roughness: 0.25 }));
    ball.scale.set(1, 1.08, 0.62);
    eye.add(ball);
    if (!h.noPupil) {
      const pupil = mesh(new THREE.SphereGeometry(eyeR * 0.6, 10, 8), solid('#150f1c', { flatShading: false, roughness: 0.2 }));
      pupil.scale.set(h.round ? 0.95 : 0.48, 1.18, 0.45);
      pupil.position.set(-s * eyeR * 0.12, 0, eyeR * 0.42);
      const glint = mesh(new THREE.SphereGeometry(eyeR * 0.2, 8, 6), glow('#ffffff', 1));
      glint.position.set(eyeR * 0.22, eyeR * 0.36, eyeR * 0.64);
      eye.add(pupil, glint);
    }
    g.add(eye);
    if (angry > 0) {
      const brow = loft(
        [
          [s * 0.34 * W, 0.2 + eyeR * 0.45, 0.0, 0.03, 0.03],
          [s * 0.3 * W, 0.18 + eyeR * 0.75, 0.16, 0.055, 0.05],
          [s * 0.17 * W, 0.2 + eyeR * 0.75 - angry * 0.12, 0.33, 0.03, 0.03],
        ],
        { rings: 5, segs: 5, color: mix(p.back, '#000000', 0.25) }
      );
      g.add(brow);
    }
    const nostril = mesh(new THREE.SphereGeometry(0.026, 6, 5), solid(mix(p.back, '#000000', 0.6)));
    nostril.position.set(s * 0.09 * W, 0.045, 0.27 + 0.43 * L);
    g.add(nostril);
  });
  (h.horns || []).forEach((o) => {
    [-1, 1].forEach((s) => {
      g.add(
        curvedCone(
          V(s * o.at[0] * W, o.at[1], o.at[2]),
          V(s * o.dir[0], o.dir[1], o.dir[2]),
          V(s * o.bend[0], o.bend[1], o.bend[2]),
          o.len,
          o.r,
          (u, _up, i) => mix(o.color || p.horn, o.tip || o.color || p.horn, u).multiplyScalar(i % 2 ? 1 : 0.88),
          { rings: o.rings || 8, ...(o.glow ? { material: glow(o.color || p.horn, 0.8) } : {}) }
        )
      );
    });
  });
  return g;
}

export function wing(p: Palette, w: WingOptions = {}): THREE.Group {
  const membrane = p.wing || p.back;
  const g = new THREE.Group();
  const k = w.scale ?? 1;
  const lift = w.lift ?? 1;
  const sweep = w.sweep ?? 0;
  const at = (x: number, y: number, z: number) => V(x * k, y * k * lift, (z + sweep * x * 0.4) * k);
  const S = V(0, 0, 0);
  const E = at(0.5, 0.62, -0.22);
  const W = at(0.92, 1.28, -0.02);
  const tips = w.tips
    ? w.tips.map((t) => at(...t))
    : [at(2.0, 1.95, -0.35), at(2.15, 1.05, -0.75), at(1.75, 0.3, -1.0), at(1.05, -0.12, -1.05)];
  const root = at(0.05, -0.2, -0.85);
  const base = new THREE.Color(membrane);
  const edge = new THREE.Color(p.wingEdge || membrane);
  const boneColor = p.bone || p.back;
  const pos: number[] = [];
  const cols: number[] = [];
  const tri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, shade: THREE.Color) => {
    [a, b, c].forEach((q) => {
      pos.push(q.x, q.y, q.z);
      cols.push(shade.r, shade.g, shade.b);
    });
  };
  const panel = (O: THREE.Vector3, A: THREE.Vector3, B: THREE.Vector3, sag: number, dark: number) => {
    const n = 4;
    const m = 3;
    const normal = A.clone().sub(O).cross(B.clone().sub(O)).normalize();
    const point = (r: number, u: number) => {
      const end = A.clone().lerp(B, u);
      end.lerp(O, sag * 4 * u * (1 - u));
      const q = O.clone().lerp(end, r);
      return q.addScaledVector(normal, Math.sin(Math.PI * u) * r * 0.09 * k);
    };
    for (let i = 0; i < m; i++) {
      for (let j = 0; j < n; j++) {
        const r0 = i / m;
        const r1 = (i + 1) / m;
        const shade = base.clone().lerp(edge, r0 + 0.12).multiplyScalar((j % 2 ? 0.93 : 1) * dark);
        const a = point(r0, j / n);
        const b = point(r1, j / n);
        const c = point(r1, (j + 1) / n);
        const d = point(r0, (j + 1) / n);
        tri(a, b, c, shade);
        if (i) tri(a, c, d, shade);
      }
    }
  };
  if (w.style !== 'feather' && w.style !== 'bone' && w.style !== 'leaf') {
    for (let i = 0; i < tips.length - 1; i++) panel(W, tips[i]!, tips[i + 1]!, w.sag ?? 0.2, 1 - i * 0.05);
    panel(E, tips[tips.length - 1]!, root, 0.14, 0.84);
    tri(E, W, tips[tips.length - 1]!, base.clone().multiplyScalar(0.86));
    tri(S, E, root, base.clone().multiplyScalar(0.78));
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    geo.computeVertexNormals();
    g.add(mesh(geo, matte({ transparent: !!w.opacity, opacity: w.opacity ?? 1, emissive: w.emissive || '#000000', emissiveIntensity: w.emissive ? 0.35 : 0 })));
  }
  const bone = (a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number) => {
    const mid = a.clone().lerp(b, 0.5);
    g.add(loft([[a.x, a.y, a.z, r0, r0], [mid.x, mid.y, mid.z, (r0 + r1) / 2, (r0 + r1) / 2], [b.x, b.y, b.z, r1, r1]], { rings: 3, segs: 5, color: boneColor, side: V(0, 0, 1), material: matte(p.metal || {}) }));
  };
  bone(S, E, 0.13 * k, 0.09 * k);
  bone(E, W, 0.09 * k, 0.065 * k);
  if (w.style === 'feather') {
    const line = [S, E, W, tips[0]!];
    const count = w.count || 13;
    for (let i = 0; i < count; i++) {
      const u = i / (count - 1);
      const f = u * 2.4;
      const s = Math.min(Math.floor(f), 2);
      const start = line[s]!.clone().lerp(line[s + 1]!, f - s);
      const target = tips[0]!.clone().lerp(tips[3]!, Math.pow(1 - u, 0.8)).lerp(root, Math.pow(1 - u, 3) * 0.7);
      const dir = target.sub(start);
      const len = Math.max(dir.length(), 0.5 * k) * (0.95 + 0.12 * (i % 2));
      g.add(leaf(start, dir, V(0.2, 0.3, 1), len, 0.34 * k, membrane, p.wingEdge || membrane));
      if (i > 1) g.add(leaf(start.clone().add(V(0, 0, 0.06)), dir, V(0.2, 0.3, 1), len * 0.5, 0.28 * k, p.feather || p.wingEdge || membrane, membrane));
    }
  } else if (w.style === 'leaf') {
    const n = V(0.1, 0.5, 1);
    tips.forEach((t, i) => g.add(leaf(i === 3 ? E : W, t.clone().sub(i === 3 ? E : W), n, t.distanceTo(i === 3 ? E : W) * 1.08, 0.62 * k, membrane, p.wingEdge || membrane)));
    g.add(leaf(E, root.clone().sub(E), n, root.distanceTo(E) * 1.1, 0.5 * k, membrane, p.wingEdge || membrane));
  } else {
    tips.forEach((t) => bone(W, t, 0.05 * k, 0.014 * k));
  }
  g.add(curvedCone(W, V(0.1, 1, 0.35), V(-0.1, 0, 0.3), 0.26 * k, 0.05 * k, p.horn));
  return g;
}

export function wingPair(p: Palette, w: WingOptions, at: Triple): THREE.Group {
  const g = new THREE.Group();
  [1, -1].forEach((s) => {
    const one = wing(p, w);
    const holder = new THREE.Group();
    one.rotation.y = w.yaw ?? 0.25;
    one.rotation.z = w.roll ?? 0;
    holder.add(one);
    holder.scale.x = s;
    holder.position.set(s * at[0], at[1], at[2]);
    g.add(holder);
  });
  return g;
}

export function leg(p: Palette, { hip, foot, r = 0.2, front = false, claw = 0.13, paw = 1 }: LegOptions): THREE.Group {
  const g = new THREE.Group();
  const knee = V(hip[0] * 1.12, (hip[1] + foot[1]) * 0.52, (hip[2] + foot[2]) / 2 + (front ? -0.1 : 0.2));
  const ankle = V(foot[0], foot[1] + 0.16, foot[2] - (front ? 0.03 : 0.1));
  const c: Paint = (u, _up, i) => mix(p.side || p.back, p.back, 0.3).multiplyScalar((i % 2 ? 1 : 0.93) * (1 - u * 0.08));
  const material = matte(p.metal || {});
  g.add(
    loft(
      [
        [hip[0] * 0.7, hip[1] + r * 0.4, hip[2], r * 0.8, r * 0.9],
        [hip[0], hip[1] - r * 0.3, hip[2], r * 1.05, r * 1.3],
        [knee.x, knee.y, knee.z, r * 0.72, r * 0.78],
        [ankle.x, ankle.y, ankle.z, r * 0.52, r * 0.55],
        [foot[0], foot[1] + 0.03, foot[2] + 0.02, r * 0.62, r * 0.6],
      ],
      { rings: 9, segs: 8, color: c, material }
    )
  );
  g.add(
    loft(
      [
        [foot[0], foot[1] + 0.09 * paw, foot[2] - 0.12 * paw, 0.08 * paw, 0.06 * paw],
        [foot[0], foot[1] + 0.1 * paw, foot[2] + 0.02, r * 0.78 * paw, 0.1 * paw],
        [foot[0], foot[1] + 0.07 * paw, foot[2] + 0.2 * paw, r * 0.86 * paw, 0.075 * paw],
        [foot[0], foot[1] + 0.05 * paw, foot[2] + 0.28 * paw, r * 0.6 * paw, 0.04 * paw],
      ],
      { rings: 5, segs: 8, color: c, material }
    )
  );
  [-1, 0, 1].forEach((i) => {
    g.add(curvedCone(V(foot[0] + i * r * 0.55 * paw, foot[1] + 0.055 * paw, foot[2] + (0.24 - Math.abs(i) * 0.03) * paw), V(i * 0.25, 0.05, 1), V(0, -0.3, 0), claw, 0.042 * paw, p.claw || p.horn, { segs: 5, rings: 3 }));
  });
  return g;
}

export function onSpine(keys: Key[], u: number, angle = 0) {
  const fr = frames(keys, 60);
  const f = fr[Math.round(Math.min(Math.max(u, 0), 1) * 60)]!;
  const dir = f.up.clone().multiplyScalar(Math.cos(angle)).addScaledVector(f.side, Math.sin(angle));
  const p = f.c.clone().addScaledVector(f.up, Math.cos(angle) * f.ry * 0.9).addScaledVector(f.side, Math.sin(angle) * f.rx * 0.9);
  return { p, dir, t: f.t, side: f.side, up: f.up, rx: f.rx, ry: f.ry, c: f.c };
}

export interface RidgeOptions {
  from?: number;
  to?: number;
  count?: number;
  size?: number;
  style?: 'spike' | 'crystal' | 'plate' | 'leaf' | 'flame';
  color?: string;
  tip?: string;
  material?: THREE.Material;
  lean?: number;
  angle?: number;
  profile?: (s: number) => number;
}

export function ridge(keys: Key[], { from = 0.05, to = 0.95, count = 12, size = 0.25, style = 'spike', color = '#ffffff', tip, material, lean = 0.6, angle = 0, profile }: RidgeOptions): THREE.Group {
  const g = new THREE.Group();
  for (let i = 0; i < count; i++) {
    const s = i / (count - 1);
    const u = from + (to - from) * s;
    const o = onSpine(keys, u, angle);
    const k = profile ? profile(s) : 0.45 + 0.55 * Math.sin(Math.PI * s);
    const dir = o.dir.clone().addScaledVector(o.t, -lean);
    const len = size * k;
    const base = o.p.clone().addScaledVector(o.dir, -0.03);
    if (style === 'spike') g.add(curvedCone(base, dir, o.t.clone().multiplyScalar(-0.35), len, len * 0.3, tip ? (v) => mix(color, tip, v) : color, { segs: 5, rings: 4, ...(material ? { material } : {}) }));
    if (style === 'crystal') g.add(crystal(base, dir.addScaledVector(o.side, (i % 2 ? 0.3 : -0.3)), len, len * 0.2, material || solid(color)));
    if (style === 'plate') g.add(plate(base, o.dir.clone().addScaledVector(o.t, -lean * 0.5), o.t, len, len * 0.95, 0.05, material || solid(color)));
    if (style === 'leaf') g.add(leaf(base, dir, o.side, len, len * 0.55, color, tip || color));
    if (style === 'flame') {
      const m = curvedCone(base, dir, V(0, 0.25, 0), len, len * 0.34, color, { material: glow(tip && i % 2 ? tip : color, 0.75) });
      g.add(m);
    }
  }
  return g;
}

export interface HeadPlacement {
  scale?: number;
  pitch?: number;
  yaw?: number;
  forward?: number;
  lift?: number;
}

export function placeHead(head: THREE.Group, keys: Key[], { scale = 1, pitch = 0.15, yaw = 0, forward = 0.12, lift = 0.02 }: HeadPlacement): THREE.Group {
  const k = sampleKeys(keys, 1);
  head.scale.setScalar(scale);
  head.position.set(k[0], k[1] + lift * scale, k[2] + forward * scale);
  head.rotation.set(pitch, yaw, 0, 'YXZ');
  return head;
}
