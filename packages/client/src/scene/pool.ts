import * as THREE from 'three';

interface Look {
  vertexShader: string;
  fragmentShader: string;
  blended?: boolean;
}

const GRAIN = 128;
const LOOSE = 8;

const grain = (() => {
  const values = Uint8Array.from({ length: GRAIN * GRAIN }, (_, i) => { const mixed = Math.imul(i + 1, 0x9e3779b1); return Math.imul(mixed ^ (mixed >>> 15), 0x85ebca6b) >>> 24; });
  const texture = new THREE.DataTexture(values, GRAIN, GRAIN, THREE.RedFormat);
  Object.assign(texture, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, needsUpdate: true });
  return texture;
})();

const lifetime = `
  attribute vec2 aLife;
  uniform float uTime;
  float age() { return (uTime - aLife.x) / aLife.y; }
  bool isOver() { float t = age(); return t < 0.0 || t >= 1.0; }
`;

export class Pool {
  readonly object: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly ends: Float64Array;
  private readonly time = { value: 0 };
  private warmingUp = true;

  constructor(shape: THREE.BufferGeometry, capacity: number, fields: Record<string, number>, { vertexShader, fragmentShader, blended = true }: Look) {
    this.ends = new Float64Array(capacity);
    const geometry = new THREE.InstancedBufferGeometry().setIndex(shape.getIndex());
    for (const [name, attribute] of Object.entries(shape.attributes)) geometry.setAttribute(name, attribute);
    for (const [name, size] of Object.entries({ ...fields, aLife: 2 })) geometry.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(capacity * size), size).setUsage(THREE.DynamicDrawUsage));
    geometry.instanceCount = 0;
    const material = new THREE.ShaderMaterial({
      uniforms: { uTime: this.time, uNoise: { value: grain } },
      vertexShader: lifetime + vertexShader,
      fragmentShader,
      side: THREE.DoubleSide,
      ...(blended ? { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } : {}),
    });
    this.object = new THREE.Mesh(geometry, material);
    this.object.frustumCulled = false;
  }

  add(span: number, values: Record<string, readonly number[]>): void {
    const { geometry } = this.object;
    const index = this.place();
    for (const [name, value] of Object.entries({ ...values, aLife: [this.time.value, span] })) {
      const attribute = geometry.getAttribute(name) as THREE.InstancedBufferAttribute;
      attribute.set(value, index * attribute.itemSize);
      attribute.addUpdateRange(index * attribute.itemSize, attribute.itemSize);
      attribute.needsUpdate = true;
    }
    geometry.instanceCount = Math.max(geometry.instanceCount, index + 1);
    this.ends[index] = this.time.value + span;
    this.object.visible = true;
  }

  update(elapsed: number): void {
    this.time.value += elapsed;
    if (this.warmingUp) {
      this.warmingUp = false;
      return;
    }
    const { geometry } = this.object;
    while (geometry.instanceCount > 0 && this.isFree(geometry.instanceCount - 1)) geometry.instanceCount--;
    let free = 0;
    for (let i = 0; i < geometry.instanceCount; i++) if (this.isFree(i)) free++;
    if (free > LOOSE && free > geometry.instanceCount / 2) this.tighten();
    this.object.visible = geometry.instanceCount > 0;
  }

  clear(): void {
    this.object.geometry.instanceCount = 0;
    if (!this.warmingUp) this.object.visible = false;
  }

  private isFree(index: number): boolean {
    return this.ends[index]! <= this.time.value;
  }

  private place(): number {
    const { geometry } = this.object;
    if (geometry.instanceCount === this.ends.length) this.tighten();
    return geometry.instanceCount < this.ends.length ? geometry.instanceCount : this.ends.indexOf(Math.min(...this.ends));
  }

  /** Closes the gaps left by what is over, so that the graphics card only draws what lives; the newest stays on top. */
  private tighten(): void {
    const { geometry } = this.object;
    const fields = Object.values(geometry.attributes).filter((attribute) => attribute instanceof THREE.InstancedBufferAttribute);
    let kept = 0;
    for (let i = 0; i < geometry.instanceCount; i++) {
      if (this.isFree(i)) continue;
      if (i !== kept) for (const { array, itemSize } of fields) array.copyWithin(kept * itemSize, i * itemSize, (i + 1) * itemSize);
      this.ends[kept++] = this.ends[i]!;
    }
    geometry.instanceCount = kept;
    for (const attribute of fields) {
      attribute.clearUpdateRanges();
      attribute.addUpdateRange(0, kept * attribute.itemSize);
      attribute.needsUpdate = true;
    }
  }
}

export function tone(color: string): [number, number, number] {
  const { r, g, b } = new THREE.Color().setStyle(color, THREE.LinearSRGBColorSpace);
  return [r, g, b];
}

export const noise = `
  float scatter(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  uniform sampler2D uNoise;
  float noise(vec2 p) {
    vec2 f = fract(p);
    return textureLod(uNoise, (floor(p) + f * f * (3.0 - 2.0 * f) + 0.5) / ${GRAIN}.0, 0.0).r;
  }
`;
