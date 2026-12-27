import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { biomes } from '../src/scene/biomes.ts';
import { drawPuffs, duskGround, duskProps, duskSkirt, duskTowers } from '../src/scene/dusk.ts';
import type { Veil } from '../src/scene/dusk.ts';
import { evenings } from '../src/scene/evenings.ts';
import { FAR, Marks } from '../src/scene/ground.ts';
import { paint } from '../src/scene/marsh.ts';
import { groundMaterial, propMaterials } from '../src/scene/materials.ts';

const marksOf = (): Marks => new Marks({ x: 0, z: 0, width: 4, depth: 4 }, 2, () => ({ path: FAR, shade: 0, wild: 0, mist: 0 }));
const veil: Veil = { marks: marksOf(), past: marksOf(), blend: new THREE.Texture(), share: { value: 0.3 } };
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
  const old: Veil = { marks: marksOf(), past: marksOf(), blend: new THREE.Texture(), share: { value: 1 } };
  const freed: string[] = [];
  for (const [name, texture] of [['marks', old.marks.texture], ['past', old.past.texture], ['blend', old.blend]] as const) texture.addEventListener('dispose', () => freed.push(name));
  duskGround(biomes.forest, old).dispose();
  expect(freed.toSorted()).toEqual(['blend', 'marks', 'past']);
});

describe('the ground of the biomes', () => {
  const [ground, ...others] = dusk.map(compiled);
  const { code, uniforms } = ground!;
  const colors = ['uGround', 'uGroundLight', 'uWild', 'uBloom', 'uPath'];
  const FOREIGN = 'if (strange > 0.0) {';
  const readings = (shader: string): number => shader.match(/\btexture(2D|Lod)\(|\b(mistAt|blendUnder)\(/g)?.length ?? 0;

  function blockAt(shader: string, start: number): string {
    let end = shader.indexOf('{', start) + 1;
    for (let depth = 1; depth > 0; end++) depth += shader[end] === '{' ? 1 : shader[end] === '}' ? -1 : 0;
    return shader.slice(start, end);
  }

  it('is only worked out away from the forest', () => {
    const blocks = [code.indexOf(FOREIGN), code.lastIndexOf(FOREIGN)].map((start) => blockAt(code, start));
    const forest = blocks.reduce((rest, block) => rest.replace(block, ''), code);
    expect(blocks[1]).not.toBe(blocks[0]);
    for (const { soil, relief } of Object.values(evenings)) {
      expect(blocks[1]).toContain(relief);
      for (const color of Object.values(soil)) expect(blocks[0]).toContain(paint(color));
      expect(forest).not.toContain(relief);
      for (const color of Object.values(soil)) expect(forest).not.toContain(paint(color));
    }
    for (const color of colors) expect(forest).toMatch(new RegExp(`vec3 (\\w+) = ${color};[^]*#define ${color} \\1\\n`));
  });

  it('reads no more pictures than the marsh did, in the forest and in every biome', () => {
    const painted = code.slice(code.lastIndexOf('void main() {'));
    const [soil, relief] = [painted.indexOf(FOREIGN), painted.lastIndexOf(FOREIGN)].map((start) => blockAt(painted, start));
    expect(readings(painted.replace(soil!, '').replace(relief!, ''))).toBeLessThanOrEqual(5);
    expect(readings(soil!)).toBe(0);
    for (const [name, evening] of Object.entries(evenings)) expect(readings(evening.relief), name).toBeLessThanOrEqual(2);
  });

  it('gives every biome its own channel', () => {
    ['marsh', 'reef', 'volcano', 'storm'].forEach((biome, channel) => {
      const block = blockAt(code, code.indexOf(`if (blend[${channel}] > 0.0)`));
      expect(block).toContain(evenings[biome as keyof typeof evenings].relief);
      expect(block).toContain(`float share = blend[${channel}];`);
    });
    expect(uniforms['uBlend']!.value).toBe(veil.blend);
  });

  it('takes the place of the colours that paint the forest', () => {
    for (const color of colors) {
      const change = code.indexOf(`#define ${color} `);
      expect(change, color).toBeGreaterThan(code.indexOf('void main() {', code.indexOf('uniform vec3')));
      expect(code.slice(change).match(new RegExp(`\\b${color}\\b`, 'g'))!.length, color).toBeGreaterThan(1);
    }
  });

  it('lays its relief over the painted ground, before the light', () => {
    const [painted, relief, light] = ['diffuseColor.rgb = mix(paving', FOREIGN, 'reflectedLight.directDiffuse ='].map((part) => code.lastIndexOf(part));
    expect(painted).toBeGreaterThan(code.indexOf('#define uPath '));
    expect(relief).toBeGreaterThan(painted!);
    expect(light).toBeGreaterThan(relief!);
  });

  it('tints the mist of every surface, and stays out of the battle', () => {
    for (const { air } of Object.values(evenings)) {
      const tint = `vec3(${air.map((value) => (value - 1).toFixed(4)).join(', ')})`;
      for (const surface of dusk.map(compiled)) expect(surface.code).toContain(tint);
    }
    for (const other of others) {
      expect(other.uniforms['uBlend']!.value).toBe(veil.blend);
      expect(other.code).toContain('vAir = airOf(blendUnder(vMarks, vMist.x));');
      expect(other.code).not.toContain(FOREIGN);
    }
    for (const material of day) expect(compiled(material).code).not.toContain('uBlend');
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
