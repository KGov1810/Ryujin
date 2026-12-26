import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { biomes } from '../src/scene/biomes.ts';
import { drawPuffs, duskGround, duskProps, duskSkirt, duskTowers } from '../src/scene/dusk.ts';
import type { Veil } from '../src/scene/dusk.ts';
import { FAR, Marks } from '../src/scene/ground.ts';
import { groundMaterial, propMaterials } from '../src/scene/materials.ts';

const marksOf = (): Marks => new Marks({ x: 0, z: 0, width: 4, depth: 4 }, 2, () => ({ path: FAR, shade: 0, wild: 0, mist: 0 }));
const veil: Veil = { marks: marksOf(), past: marksOf(), air: new THREE.Texture(), share: { value: 0.3 } };
const picture = new THREE.Texture();
const day = [groundMaterial(biomes.forest, veil.marks), ...propMaterials(veil.marks)];
const dusk = [duskGround(biomes.forest, veil), ...duskProps(veil), duskTowers(veil, picture, picture)];

function compiled(material: THREE.Material): { code: string; uniforms: Record<string, THREE.IUniform> } {
  const { vertexShader, fragmentShader } = material instanceof THREE.MeshBasicMaterial ? THREE.ShaderLib.basic : THREE.ShaderLib.lambert;
  const shader = { vertexShader, fragmentShader, uniforms: {} as Record<string, THREE.IUniform> };
  material.onBeforeCompile(shader as never, null as never);
  return { code: shader.vertexShader + shader.fragmentShader, uniforms: shader.uniforms };
}

describe('the light of the map', () => {
  it('stays out of the battle', () => {
    for (const material of day) {
      expect(material).toHaveProperty('fog', true);
      expect(compiled(material).code).toContain('#include <lights_fragment_begin>');
      expect(compiled(material).code).not.toContain('uPast');
    }
  });

  it('never takes the light nor the fog of the day', () => {
    for (const material of dusk) {
      expect(material).toHaveProperty('fog', false);
      expect(compiled(material).code).not.toContain('#include <lights_fragment_begin>');
      expect(day.map((other) => other.customProgramCacheKey())).not.toContain(material.customProgramCacheKey());
    }
    expect(new Set(dusk.map((material) => material.customProgramCacheKey())).size).toBe(dusk.length);
  });

  it('blends the mist of before with the mist of now, together on every surface', () => {
    for (const material of dusk) {
      const { uniforms } = compiled(material);
      expect(uniforms['uShare']).toBe(veil.share);
      expect(uniforms['uPast']!.value).toBe(veil.past.texture);
      expect(uniforms['uMarks']!.value).toBe(veil.marks.texture);
    }
  });
});

it('frees every picture of a map that is replaced', () => {
  const old: Veil = { marks: marksOf(), past: marksOf(), air: new THREE.Texture(), share: { value: 1 } };
  const freed: string[] = [];
  for (const [name, texture] of [['marks', old.marks.texture], ['past', old.past.texture], ['air', old.air]] as const) texture.addEventListener('dispose', () => freed.push(name));
  duskGround(biomes.forest, old).dispose();
  expect(freed.toSorted()).toEqual(['air', 'marks', 'past']);
});

describe('the ground of the marsh', () => {
  const [ground, ...others] = dusk.map(compiled);
  const { code, uniforms } = ground!;
  const colors = ['uGround', 'uGroundLight', 'uWild', 'uBloom', 'uPath'];

  it('takes the place of the colours that paint the forest', () => {
    for (const color of colors) {
      const change = code.indexOf(`#define ${color} `);
      expect(change, color).toBeGreaterThan(code.indexOf('void main() {', code.indexOf('uniform vec3')));
      expect(code.slice(change).match(new RegExp(`\\b${color}\\b`, 'g'))!.length, color).toBeGreaterThan(1);
    }
  });

  it('lays its water over the painted ground, before the light', () => {
    const [painted, water, light] = ['diffuseColor.rgb = mix(paving', 'if (marshHere > 0.0)', 'reflectedLight.directDiffuse ='].map((part) => code.lastIndexOf(part));
    expect(code).toContain('vec4 marks = texture2D(uMarks, vMarks);');
    expect(painted).toBeGreaterThan(code.indexOf('#define uPath '));
    expect(water).toBeGreaterThan(painted!);
    expect(light).toBeGreaterThan(water!);
  });

  it('tints the mist of every surface, and stays out of the battle', () => {
    expect(uniforms['uAir']!.value).toBe(veil.air);
    for (const other of others) {
      expect(other.uniforms['uAir']!.value).toBe(veil.air);
      expect(other.code).toContain('airAt(vMarks)');
      expect(other.code).not.toContain('marshHere');
    }
    for (const material of day) expect(compiled(material).code).not.toContain('uAir');
  });
});

describe('the clouds of the mist', () => {
  const { size, data } = drawPuffs();

  it('repeat without a seam', () => {
    const steps = (from: number, to: number, stride: number): number => {
      let sum = 0;
      for (let i = 0; i < size; i++) sum += Math.abs(data[(from + i * stride) * 4]! - data[(to + i * stride) * 4]!);
      return sum / size;
    };
    expect(steps(0, size - 1, size)).toBeLessThan(2 * steps(0, 1, size) + 2);
    expect(steps(0, (size - 1) * size, 1)).toBeLessThan(2 * steps(0, size, 1) + 2);
  });

  it('have clear heads and dark hollows', () => {
    for (const channel of [0, 1]) {
      const values = Array.from({ length: size * size }, (_, i) => data[i * 4 + channel]!).sort((a, b) => a - b);
      expect(values[Math.floor(values.length * 0.95)]! - values[Math.floor(values.length * 0.05)]!).toBeGreaterThan(60);
    }
  });

  it('go on under the whole map, wider than any screen', () => {
    const skirt = duskSkirt();
    const { x, z } = new THREE.Box3().setFromObject(skirt).getSize(new THREE.Vector3());
    expect(Math.min(x, z)).toBeGreaterThanOrEqual(160);
    expect(skirt.position.y).toBeLessThan(0);
  });
});
