import type { Rarity } from '@ryujin/sim';
import * as THREE from 'three';
import { clamp, flights, smooth } from '../ui/hatch-shots.ts';
import type { Opening } from '../ui/summon-shots.ts';

type Stop = readonly [number, number, number];

interface Dance {
  size: number;
  ring: number;
  turns: number;
  stops: readonly Stop[];
}

export interface Track {
  dance: Dance;
  curve: THREE.CatmullRomCurve3;
  length: number;
}

const JOINTS = 72;
const RING_STEPS = 18;
const GONE = 260;
const RING_FRONT = 3.7;
const CLOSEST = 8.6;
const CLOSEST_SHARE = 0.53;
const vectors = (): THREE.Vector3[] => Array.from({ length: JOINTS + 1 }, () => new THREE.Vector3());

export const PORTRAIT = new THREE.Vector3(0, 1, 2.5);

const aroundThePillar: readonly Stop[] = [[0, -0.1, -1.8], [-0.15, 0, 0], [0.35, 0.2, 1.3], [1.45, 0.45, 1.25], [2.05, 0.65, 0], [1.5, 0.75, -1.15], [0.25, 0.45, -1.05], [-0.4, 0.1, 0.3]];
const calm: Dance = { size: 5.4, ring: 1.6, turns: 1.3, stops: [[0, -0.1, -1.8], [0, 0, 0], [0.6, 0.05, 1.7], [0.75, -0.7, 3.2], [-0.3, -1.05, 3.7], [-1.45, -0.35, 3.2]] };
const dances: Readonly<Record<Rarity, Dance>> = {
  common: calm,
  uncommon: calm,
  rare: { size: 5.8, ring: 1.64, turns: 1.3, stops: [...aroundThePillar, [-0.4, -0.8, 2.7], [-1.5, -0.35, 3.1]] },
  epic: { size: 6.6, ring: 1.66, turns: 1.35, stops: [...aroundThePillar, [-0.4, -0.8, 2.7], [-1.55, -0.35, 3.1]] },
  legendary: { size: 7.6, ring: 1.68, turns: 1.4, stops: [...aroundThePillar, [-1.1, -0.2, 3], [-1, 0.5, 6.6], [-0.1, 1.05, CLOSEST], [0.95, 0.75, 8.2], [1.1, -0.35, 6], [0, -0.95, 4.2], [-1.25, -0.2, 3.1]] },
};

function draw(dance: Dance): Track {
  const ring = Array.from({ length: RING_STEPS + 1 }, (_, i) => {
    const angle = -1.15 + (i / RING_STEPS) * dance.turns * 2 * Math.PI;
    return new THREE.Vector3(Math.sin(angle) * dance.ring, Math.cos(angle) * dance.ring, 0.12 * Math.sin(angle * 2)).add(PORTRAIT);
  });
  const curve = new THREE.CatmullRomCurve3([...dance.stops.map((stop) => new THREE.Vector3(...stop)), ...ring], false, 'centripetal');
  curve.arcLengthDivisions = 1200;
  return { dance, curve, length: curve.getLength() };
}

const tracks = new Map<Dance, Track>();

export function trackOf(rarity: Rarity): Track {
  const dance = dances[rarity];
  const track = tracks.get(dance) ?? draw(dance);
  tracks.set(dance, track);
  return track;
}

const stripShader = (main: string): { vertexShader: string; fragmentShader: string } => ({
  vertexShader: `
    attribute float gone;
    varying vec2 vUv;
    varying float vGone;
    void main() {
      vUv = uv;
      vGone = gone;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: `
    uniform sampler2D uMap;
    uniform vec3 uTone;
    uniform float uAlpha;
    varying vec2 vUv;
    varying float vGone;
    void main() {${main}}`,
});

const bodyShader = stripShader(`
  vec4 scale = texture2D(uMap, vUv);
  vec3 deep = uTone * vec3(0.62, 0.46, 0.42);
  vec3 hot = mix(uTone, vec3(1.0), 0.88);
  vec3 color = scale.r < 0.62 ? mix(deep, uTone, clamp((scale.r - 0.3) / 0.28, 0.0, 1.0)) : mix(uTone, hot, (scale.r - 0.62) / 0.38);
  gl_FragColor = vec4(color, scale.a * uAlpha * (1.0 - vGone));
`);

const auraShader = stripShader(`
  float across = (vUv.y - 0.5) * 2.0;
  float ends = smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.9, vUv.x);
  gl_FragColor = vec4(uTone * exp(-across * across * 5.0) * ends * 0.55 * uAlpha * (1.0 - vGone), 1.0);
`);

export class ShrineSpirit {
  readonly group = new THREE.Group();
  private readonly uniforms: { uMap: { value: THREE.Texture }; uTone: { value: THREE.Color }; uAlpha: { value: number } };
  private readonly strips: readonly { mesh: THREE.Mesh<THREE.BufferGeometry>; grown: number }[];
  private readonly points = vectors();
  private readonly sides = vectors();
  private readonly order = Array.from({ length: JOINTS }, (_, joint) => joint);
  private readonly spare = [new THREE.Vector3(), new THREE.Vector3()] as const;

  constructor(strip: THREE.Texture) {
    this.uniforms = { uMap: { value: Object.assign(strip, { anisotropy: 8 }) }, uTone: { value: new THREE.Color() }, uAlpha: { value: 1 } };
    this.strips = [
      { mesh: this.strip(bodyShader, THREE.NormalBlending, 3.21), grown: 1 },
      { mesh: this.strip(auraShader, THREE.AdditiveBlending, 3.2), grown: 1.5 },
    ];
    this.group.add(...this.strips.map(({ mesh }) => mesh));
  }

  update(opening: Opening | null, tone: THREE.Color, eye: THREE.Vector3): void {
    const end = opening ? opening.time - flights[opening.rarity] : 0;
    this.group.visible = opening !== null && end < GONE;
    if (!opening || !this.group.visible) return;
    this.uniforms.uTone.value.copy(tone);
    this.uniforms.uAlpha.value = 1 - smooth(-60, 240, end);
    this.fly(trackOf(opening.rarity), opening, eye);
  }

  private strip(shader: ReturnType<typeof stripShader>, blending: THREE.Blending, renderOrder: number): THREE.Mesh<THREE.BufferGeometry> {
    const geometry = new THREE.BufferGeometry();
    const changing = (size: number): THREE.BufferAttribute => new THREE.BufferAttribute(new Float32Array((JOINTS + 1) * 2 * size), size).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('position', changing(3));
    geometry.setAttribute('gone', changing(1));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(Array.from({ length: JOINTS + 1 }, (_, j) => [j / JOINTS, 1, j / JOINTS, 0]).flat(), 2));
    geometry.setIndex(new THREE.BufferAttribute(new Uint16Array(JOINTS * 6), 1).setUsage(THREE.DynamicDrawUsage));
    const material = new THREE.ShaderMaterial({ ...shader, uniforms: this.uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending });
    return Object.assign(new THREE.Mesh(geometry, material), { frustumCulled: false, renderOrder });
  }

  private fly({ dance, curve, length }: Track, { time, head }: Opening, eye: THREE.Vector3): void {
    const { points, sides, order, strips } = this;
    const [out, up] = this.spare;
    const reached = head * length;
    const closeness = clamp((eye.z * CLOSEST_SHARE - RING_FRONT) / (CLOSEST - RING_FRONT));
    points.forEach((point, joint) => {
      const behind = 1 - joint / JOINTS;
      const along = reached - behind * dance.size;
      curve.getPointAt(clamp(along / length), point);
      point.z = Math.min(point.z, RING_FRONT) + Math.max(0, point.z - RING_FRONT) * closeness;
      out.subVectors(point, PORTRAIT).setZ(0);
      const ringed = smooth(0.45, 0.15, Math.abs(out.length() - dance.ring)) * smooth(1, 0.4, Math.abs(point.z - PORTRAIT.z));
      up.set(0, 1, 0.0001).lerp(out.normalize(), ringed).normalize();
      point.addScaledVector(up, Math.sin(time / 130 - behind * 13) * 0.06 * behind);
      for (const { mesh } of strips) mesh.geometry.getAttribute('gone').setX(joint * 2, along < 0 ? 1 : 0).setX(joint * 2 + 1, along < 0 ? 1 : 0);
    });
    sides.forEach((side, joint) => {
      out.subVectors(points[Math.min(JOINTS, joint + 1)]!, points[Math.max(0, joint - 1)]!);
      side.subVectors(eye, points[joint]!).cross(out).normalize();
    });
    order.sort((a, b) => points[a]!.z - points[b]!.z || a - b);
    for (const { mesh, grown } of strips) this.lay(mesh.geometry, (dance.size / 10) * grown);
  }

  private lay(geometry: THREE.BufferGeometry, half: number): void {
    const [position, index] = [geometry.getAttribute('position'), geometry.getIndex()!];
    this.points.forEach(({ x, y, z }, joint) => {
      const side = this.sides[joint]!;
      position.setXYZ(joint * 2, x - side.x * half, y - side.y * half, z - side.z * half);
      position.setXYZ(joint * 2 + 1, x + side.x * half, y + side.y * half, z + side.z * half);
    });
    this.order.forEach((joint, i) => {
      const [a, at] = [joint * 2, i * 6];
      index.setXYZ(at, a, a + 1, a + 3);
      index.setXYZ(at + 3, a, a + 3, a + 2);
    });
    position.needsUpdate = index.needsUpdate = geometry.getAttribute('gone').needsUpdate = true;
  }
}
