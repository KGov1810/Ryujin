import * as THREE from 'three';

export type Key = [number, number, number, number, number];
export type Paint = THREE.ColorRepresentation | ((u: number, up: number, ring: number, segment: number) => THREE.ColorRepresentation);

export const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
const col = (c: THREE.ColorRepresentation): THREE.Color => (c instanceof THREE.Color ? c : new THREE.Color(c));

export function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function matte(opts: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    vertexColors: true,
    flatShading: true,
    side: THREE.DoubleSide,
    roughness: 0.72,
    metalness: 0,
    ...opts,
  });
}

export function glow(color: THREE.ColorRepresentation, intensity = 1): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(color).multiplyScalar(0.3),
    emissive: color,
    emissiveIntensity: intensity,
    flatShading: true,
    side: THREE.DoubleSide,
    roughness: 0.5,
  });
}

export function solid(color: THREE.ColorRepresentation, opts: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    flatShading: true,
    side: THREE.DoubleSide,
    roughness: 0.65,
    ...opts,
  });
}

export function mesh(geometry: THREE.BufferGeometry, material: THREE.Material): THREE.Mesh {
  return new THREE.Mesh(geometry, material);
}

function catmull(a: number, b: number, c: number, d: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t3);
}

export function sampleKeys(keys: Key[], u: number): Key {
  const n = keys.length - 1;
  const f = Math.min(Math.max(u, 0), 1) * n;
  const i = Math.min(Math.floor(f), n - 1);
  const t = f - i;
  const k0 = keys[Math.max(i - 1, 0)]!;
  const k1 = keys[i]!;
  const k2 = keys[i + 1]!;
  const k3 = keys[Math.min(i + 2, n)]!;
  return k1.map((value, j) => catmull(k0[j]!, value, k2[j]!, k3[j]!, t)) as Key;
}

export interface Frame {
  c: THREE.Vector3;
  rx: number;
  ry: number;
  t: THREE.Vector3;
  side: THREE.Vector3;
  up: THREE.Vector3;
}

export function frames(keys: Key[], rings: number, side0: THREE.Vector3 = V(1, 0, 0)): Frame[] {
  const pts: Frame[] = [];
  for (let i = 0; i <= rings; i++) {
    const k = sampleKeys(keys, i / rings);
    pts.push({ c: V(k[0], k[1], k[2]), rx: Math.max(k[3], 0.002), ry: Math.max(k[4], 0.002), t: V(0, 0, 1), side: V(1, 0, 0), up: V(0, 1, 0) });
  }
  let side = side0.clone();
  pts.forEach((p, i) => {
    const a = pts[Math.max(i - 1, 0)]!.c;
    const b = pts[Math.min(i + 1, rings)]!.c;
    p.t = b.clone().sub(a).normalize();
    side = side.clone().addScaledVector(p.t, -side.dot(p.t)).normalize();
    p.side = side;
    p.up = p.t.clone().cross(side).normalize();
  });
  return pts;
}

interface LoftOptions {
  rings?: number;
  segs?: number;
  color: Paint;
  side?: THREE.Vector3;
  material?: THREE.Material;
}

export function loft(keys: Key[], { rings = 24, segs = 9, color, side, material }: LoftOptions): THREE.Mesh {
  const fr = frames(keys, rings, side);
  const pos: number[] = [];
  const cols: number[] = [];
  const ringPoints = fr.map((f) =>
    Array.from({ length: segs }, (_, j) => {
      const a = ((j + 0.5) / segs) * Math.PI * 2 + Math.PI / 2;
      return f.c.clone().addScaledVector(f.side, Math.cos(a) * f.rx).addScaledVector(f.up, Math.sin(a) * f.ry);
    })
  );
  const push = (p: THREE.Vector3, c: THREE.Color) => {
    pos.push(p.x, p.y, p.z);
    cols.push(c.r, c.g, c.b);
  };
  for (let i = 0; i < rings; i++) {
    for (let j = 0; j < segs; j++) {
      const j2 = (j + 1) % segs;
      const ang = ((j + 1) / segs) * Math.PI * 2 + Math.PI / 2;
      const c = col(typeof color === 'function' ? color((i + 0.5) / rings, Math.sin(ang), i, j) : color);
      const a = ringPoints[i]![j]!;
      const b = ringPoints[i]![j2]!;
      const d = ringPoints[i + 1]![j]!;
      const e = ringPoints[i + 1]![j2]!;
      [a, b, e, a, e, d].forEach((p) => push(p, c));
    }
  }
  [0, rings].forEach((i) => {
    const c = col(typeof color === 'function' ? color(i / rings, 0, i, 0) : color);
    for (let j = 0; j < segs; j++) {
      push(fr[i]!.c, c);
      push(ringPoints[i]![j]!, c);
      push(ringPoints[i]![(j + 1) % segs]!, c);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  g.computeVertexNormals();
  return mesh(g, material || matte());
}

interface ConeOptions {
  segs?: number;
  rings?: number;
  flat?: number;
  material?: THREE.Material;
}

export function curvedCone(p: THREE.Vector3, dir: THREE.Vector3, bend: THREE.Vector3, len: number, r: number, color: Paint, { segs = 6, rings = 7, flat = 1, material }: ConeOptions = {}): THREE.Mesh {
  const d = dir.clone().normalize();
  const keys: Key[] = [];
  for (let i = 0; i <= 4; i++) {
    const s = i / 4;
    const q = p.clone().addScaledVector(d, s * len).addScaledVector(bend, s * s * len);
    const rr = r * Math.pow(1 - s, 0.8) + 0.004;
    keys.push([q.x, q.y, q.z, rr, rr * flat]);
  }
  const side = Math.abs(d.x) > 0.9 ? V(0, 0, 1) : V(1, 0, 0);
  return loft(keys, { rings, segs, color, side, material });
}

export function orient<T extends THREE.Object3D>(object: T, p: THREE.Vector3, dir: THREE.Vector3): T {
  object.position.copy(p);
  object.quaternion.setFromUnitVectors(V(0, 1, 0), dir.clone().normalize());
  return object;
}

export function crystal(p: THREE.Vector3, dir: THREE.Vector3, len: number, r: number, material: THREE.Material): THREE.Group {
  const g = new THREE.CylinderGeometry(r, r * 0.72, len * 0.68, 6, 1);
  g.translate(0, len * 0.34, 0);
  const tip = new THREE.ConeGeometry(r, len * 0.32, 6);
  tip.translate(0, len * 0.84, 0);
  const group = new THREE.Group();
  group.add(mesh(g, material), mesh(tip, material));
  return orient(group, p, dir);
}

export function plate(p: THREE.Vector3, dir: THREE.Vector3, facing: THREE.Vector3, len: number, width: number, thick: number, material: THREE.Material): THREE.Mesh {
  const s = new THREE.Shape();
  s.moveTo(-width * 0.5, 0);
  s.lineTo(-width * 0.42, len * 0.5);
  s.lineTo(0, len);
  s.lineTo(width * 0.42, len * 0.5);
  s.lineTo(width * 0.5, 0);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: true, bevelThickness: thick * 0.4, bevelSize: thick * 0.4, bevelSegments: 1 });
  g.translate(0, 0, -thick / 2);
  const m = mesh(g, material);
  const y = dir.clone().normalize();
  const x = facing.clone().addScaledVector(y, -facing.dot(y)).normalize();
  const z = x.clone().cross(y);
  m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
  m.position.copy(p);
  return m;
}

export function leaf(p: THREE.Vector3, dir: THREE.Vector3, normal: THREE.Vector3, len: number, width: number, base: THREE.ColorRepresentation, tip: THREE.ColorRepresentation): THREE.Mesh {
  const y = dir.clone().normalize();
  const n = normal.clone().addScaledVector(y, -normal.dot(y)).normalize();
  const x = y.clone().cross(n);
  const at = (a: number, b: number, c: number) => p.clone().addScaledVector(x, a * width).addScaledVector(y, b * len).addScaledVector(n, c * len);
  const rows: [number, number, number][] = [[0, 0, 0], [0.34, 0.28, 0.05], [0.5, 0.55, 0.06], [0.3, 0.8, 0.02], [0, 1, -0.06]];
  const pos: number[] = [];
  const cols: number[] = [];
  const cb = col(base);
  const ct = col(tip);
  for (let i = 0; i < rows.length - 1; i++) {
    [-1, 1].forEach((s) => {
      const a = at(0, rows[i]![1], 0);
      const b = at(rows[i]![0] * s, rows[i]![1], rows[i]![2]);
      const c = at(rows[i + 1]![0] * s, rows[i + 1]![1], rows[i + 1]![2]);
      const d = at(0, rows[i + 1]![1], i === rows.length - 2 ? -0.06 : 0);
      const shade = cb.clone().lerp(ct, (i + 0.5) / 4).multiplyScalar(s > 0 ? 1 : 0.88);
      [a, b, c, a, c, d].forEach((q) => {
        pos.push(q.x, q.y, q.z);
        cols.push(shade.r, shade.g, shade.b);
      });
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  g.computeVertexNormals();
  return mesh(g, matte());
}

export function flame(p: THREE.Vector3, size: number, outer: THREE.ColorRepresentation, inner: THREE.ColorRepresentation, dir: THREE.Vector3 = V(0, 1, 0)): THREE.Group {
  const group = new THREE.Group();
  const tongues: [number, number, number, number][] = [[0, 0, 1, 0.3], [0.17, 0.05, 0.68, 0.2], [-0.16, -0.06, 0.74, 0.2], [0.02, -0.17, 0.6, 0.18], [0.02, 0.17, 0.56, 0.17]];
  tongues.forEach(([x, z, h, r], i) => {
    const m = curvedCone(V(x, 0, z), V(x * 0.7, 1, z * 0.7), V(i % 2 ? 0.16 : -0.16, 0, -0.08), h, r, outer, { material: glow(outer, 0.75) });
    group.add(m);
  });
  const core = curvedCone(V(0, 0, 0.12), V(0, 1, 0.12), V(-0.1, 0, 0), 0.62, 0.2, inner, { material: glow(inner, 0.95) });
  group.add(core);
  const base = mesh(new THREE.IcosahedronGeometry(0.3, 1), glow(outer, 0.75));
  group.add(base);
  group.scale.setScalar(size);
  return orient(group, p, dir);
}

export function rock(p: THREE.Vector3, r: number, material: THREE.Material, seed = 1): THREE.Mesh {
  const g = new THREE.IcosahedronGeometry(r, 1);
  const rnd = seeded(seed);
  const map = new Map<string, number>();
  const a = g.getAttribute('position');
  for (let i = 0; i < a.count; i++) {
    const key = [a.getX(i), a.getY(i), a.getZ(i)].map((v) => v.toFixed(3)).join();
    if (!map.has(key)) map.set(key, 0.8 + rnd() * 0.34);
    const k = map.get(key)!;
    a.setXYZ(i, a.getX(i) * k, a.getY(i) * k * 0.86, a.getZ(i) * k);
  }
  g.computeVertexNormals();
  const m = mesh(g, material);
  m.position.copy(p);
  return m;
}
