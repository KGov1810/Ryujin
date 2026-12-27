import type { Level } from '@ryujin/sim';
import * as THREE from 'three';
import { seeded, V } from '../models/parts.ts';
import type { Biome, Setting, Weather } from './biomes.ts';
import { cloudSea, skyOf, VAPOUR } from './clouds.ts';
import { Drops } from './drops.ts';
import { Lightning } from './lightning.ts';
import { paint } from './marsh.ts';
import { breeze, kept } from './materials.ts';
import { carved, limb, Sculpt } from './props.ts';
import { stormProps } from './storm-props.ts';
import { hexToWorld } from './units.ts';

const STONE = '#4c566c';
const FLAGS = ['#4f86e0', '#fbf6ea', '#e2503f', '#58b27a', '#f6c84c'] as const;

const soil = `
  vec4 marks = texture2D(uMarks, vMarks);
  vec4 fine = texture2D(uDetail, mat2(0.5, 0.87, -0.87, 0.5) * vWorld.xz * uZoom);
  vec4 broad = texture2D(uDetail, vWorld.zx * 0.043 + 0.31);
  vec4 slab = texture2D(uDetail, vWorld.xz * uZoom * 0.62 + 0.17);
  float grit = fine.b - 0.5;
  float away = marks.r * 2.0 + grit * 0.12;
  float brink = marks.b + (slab.b - 0.5) * 0.22 * smoothstep(0.1, 0.4, marks.b) * smoothstep(1.0, 0.8, marks.b);
  float gust = sin(dot(vWorld.xz, vec2(1.5, 2.6)) + broad.b * 15.0) * 0.5 + 0.5;
  vec3 grass = mix(uGround, uGroundLight, clamp(0.75 * smoothstep(0.32, 0.7, broad.b) + 0.45 * gust * gust, 0.0, 1.0)) * (0.62 + 0.76 * fine.r);
  grass = mix(grass, uBloom, fine.a * smoothstep(0.44, 0.58, broad.b));
  vec3 bare = uRock * (0.66 + 0.62 * fine.b) * (0.86 + 0.3 * slab.b);
  grass = mix(grass, bare * 1.1, smoothstep(0.26, 0.42, brink + grit * 0.6));
  grass = mix(grass, bare, 0.7 * smoothstep(0.62, 0.7, slab.b + grit * 0.3));
  grass = mix(grass, (uGroundLight + vec3(0.1, 0.09, 0.04)) * (0.7 + 0.7 * fine.r), 0.75 * smoothstep(0.2, 0.32, vWorld.y));
  grass = mix(grass, bare, smoothstep(0.06, 0.2, 1.0 - vUpright) * smoothstep(0.72, 0.8, away));
  grass *= 1.0 - 0.38 * smoothstep(0.94, 0.66, away);
  vec3 paving = uPath * mix(0.5, 1.0, smoothstep(0.0, 0.7, slab.g)) * (0.74 + 0.46 * slab.g) * (0.92 + 0.16 * broad.b);
  paving = mix(paving, paving * vec3(0.7, 0.72, 0.86), smoothstep(0.42, 0.62, away));
  vec3 land = mix(paving, grass, smoothstep(0.6, 0.66, away + (fine.r - 0.5) * 0.12)) * (1.0 - 0.6 * marks.g);
  land += ${paint('#cfe0ff')} * 0.22 * smoothstep(0.035, 0.0, abs(brink - 0.46)) * (0.4 + 0.6 * slab.b);
  if (brink > 0.46) {
    vec2 bank = vWorld.xz * 0.072 + vec2(0.4, 0.1);
    float heap = textureLod(uDetail, bank, 1.6).b;
    float turned = heap - textureLod(uDetail, bank + vec2(0.02, -0.022), 1.6).b;
    float ridges = textureLod(uDetail, vec2(vWorld.x * 0.34, vWorld.z * 0.045 + 0.2), 0.5).b;
    float down = clamp((brink - 0.5) * 2.5, 0.0, 1.0);
    vec3 wall = mix(${paint('#2b344d')}, uRock, smoothstep(0.36, 0.66, ridges + grit * 0.22)) * mix(1.0, 0.42, down) + ${paint(VAPOUR.heart)} * 0.22 * down * down;
    vec3 cloud = mix(${paint(VAPOUR.deep)}, ${paint(VAPOUR.middle)}, smoothstep(0.36, 0.66, heap));
    cloud = mix(cloud, ${paint(VAPOUR.light)}, 0.55 * smoothstep(0.02, 0.12, turned));
    cloud = mix(cloud, ${paint(VAPOUR.gold)}, 0.5 * smoothstep(0.08, 0.14, turned) * smoothstep(0.42, 0.6, heap));
    cloud += ${paint(VAPOUR.heart)} * 0.4 * smoothstep(0.46, 0.3, heap) * smoothstep(0.46, 0.62, broad.b);
    land = mix(land, wall, smoothstep(0.48, 0.52, brink));
    land = mix(land, cloud * (1.0 - 0.5 * marks.g), smoothstep(0.78, 0.92, brink + (heap - 0.5) * 0.5));
  }
  diffuseColor.rgb = land;
`;

const NEEDLES = ['#12302f', '#5d9484'] as const;

const bentPine = (): THREE.BufferGeometry =>
  new Sculpt()
    .carve(stormProps.pine)
    .leaves(V(0.44, 0.8, 0.36), V(0.36, 0.1, 0.24), 5, 0.17, ...NEEDLES, 1, 13)
    .leaves(V(0.66, 1.28, -0.36), V(0.38, 0.1, 0.25), 5, 0.17, ...NEEDLES, 1, 19)
    .leaves(V(0.02, 1.22, -0.05), V(0.34, 0.11, 0.25), 5, 0.17, ...NEEDLES, 1, 25)
    .leaves(V(0.98, 1.46, 0), V(0.44, 0.11, 0.27), 7, 0.18, ...NEEDLES, 1, 31)
    .build();

function shrineOfFlags(): THREE.BufferGeometry {
  const g = new Sculpt().carve(stormProps.shrine);
  for (let string = 0; string < 3; string++) {
    const angle = string * 2.094 + 0.5;
    const [across, ahead] = [Math.sin(angle), Math.cos(angle)];
    g.add(limb([[across * 0.76, -0.05, ahead * 0.76, 0.035], [across * 0.8, 0.66, ahead * 0.8, 0.025]], 4, 1), { color: '#6b5068' });
    for (let i = 0; i < 4; i++) {
      const along = (i + 0.75) / 4.4;
      const at: [number, number, number] = [across * 0.8 * along, 1.04 - 0.4 * along - 0.12 * Math.sin(along * Math.PI), ahead * 0.8 * along];
      for (const face of [0, Math.PI]) g.add(new THREE.PlaneGeometry(0.19, 0.24).rotateX(face ? 0.8 : -0.8), { color: FLAGS[(i + string * 2) % FLAGS.length]!, glow: 0.45 }, { at, turn: [0, angle + Math.PI / 2 + face, 0] });
    }
  }
  return g.build();
}

const islet = (): THREE.BufferGeometry =>
  new Sculpt()
    .carve(stormProps.isle)
    .leaves(V(0.1, 2.22, -0.02), V(0.28, 0.1, 0.21), 5, 0.14, ...NEEDLES, 1, 29)
    .build();

const GLOWS = 7;
const HAZE = 18;
const RAIN = 12;
const FLAGPOLES = [-2.35, 2.35];
const PENNANTS = 7;
const BEAM = { side: 1.05, height: 1.72 };
const POLE = 1.45;
const looks = { glow: 0, haze: 1, rain: 2, flag: 3, cord: 4 } as const;

function skyLife(level: Level): THREE.Mesh {
  const random = seeded(909);
  const places: number[] = [];
  const spans: number[] = [];
  const looksOf: number[] = [];
  const colors: number[] = [];
  const add = (look: keyof typeof looks, at: THREE.Vector3, span: [number, number, number], color: string): void => {
    places.push(...at.toArray());
    spans.push(...span);
    looksOf.push(looks[look], random());
    new THREE.Color(color).toArray(colors, colors.length);
  };
  for (let i = 0; i < GLOWS; i++) add('glow', V(-2.4 + ((i * 5.3 + random() * 2) % 16), 0.5, -3.4 - random() * 4.2), [1.7 + random() * 0.9, 0, 0], '#86aaff');
  for (let i = 0; i < HAZE; i++) add('haze', V(-3 + ((i * 6.1 + random() * 2) % 18), 0.45 + random() * 0.4, i % 3 ? -2.9 - random() * 3.4 : 18.4 + random() * 1.6), [1.3 + random() * 0.9, 0, 0], '#dde5f3');
  for (let i = 0; i < RAIN; i++) add('rain', V(random() * 17 - 2.6, 0, -2.5 - random() * 4.5), [0.012, 0.34, 0], '#dbe8ff');
  for (const hex of [level.path[0]!, ...(level.detour ?? []).slice(0, 1)]) {
    const gate = hexToWorld(hex).add(V(0, 0, -0.95));
    for (const side of FLAGPOLES) {
      const [from, to] = [gate.clone().add(V(Math.sign(side) * BEAM.side, BEAM.height, 0)), gate.clone().add(V(side, POLE, -0.35))];
      const cordAt = (along: number): THREE.Vector3 => from.clone().lerp(to, along).add(V(0, -0.3 * Math.sin(along * Math.PI), 0));
      add('cord', to.clone().setY(POLE / 2), [0.028, POLE / 2 + 0.06, 0], '#4a3a52');
      for (let i = 0; i < PENNANTS; i++) {
        const [start, end] = [cordAt(i / PENNANTS), cordAt((i + 1) / PENNANTS)];
        add('cord', start.clone().lerp(end, 0.5), [(end.x - start.x) / 2, 0.012, (end.y - start.y) / 2], '#efe3cf');
        add('flag', start.clone().lerp(end, 0.5), [0.075, 0.1, 0], FLAGS[i % FLAGS.length]!);
      }
    }
  }
  const quad = new THREE.PlaneGeometry(2, 2);
  const shape = new THREE.InstancedBufferGeometry().setIndex(quad.index).setAttribute('position', quad.getAttribute('position'));
  for (const [name, values, size] of [['place', places, 3], ['span', spans, 3], ['look', looksOf, 2], ['tone', colors, 3]] as const) shape.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(values), size));
  shape.instanceCount = places.length / 3;
  const material = new THREE.ShaderMaterial({
    uniforms: { uTime: breeze },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `
      attribute vec3 place;
      attribute vec3 span;
      attribute vec2 look;
      attribute vec3 tone;
      uniform float uTime;
      varying vec2 vAt;
      varying vec4 vTone;
      void main() {
        vAt = position.xy;
        vTone = vec4(tone, 1.0);
        vec3 at = place;
        if (look.x < 0.5) {
          float beat = fract(uTime * 0.13 + look.y);
          vTone.a = -(0.1 + 0.34 * smoothstep(0.0, 0.1, beat) * smoothstep(0.42, 0.1, beat));
          at += vec3(position.x, 0.0, -position.y * 0.7) * span.x;
        } else if (look.x < 1.5) {
          vTone.a = 0.5;
          at += vec3(position.x + 0.3 * sin(uTime * 0.12 + look.y * 6.0), 0.0, -position.y * 0.6) * span.x;
        } else if (look.x < 2.5) {
          float fall = fract(uTime * 0.9 + look.y);
          at += vec3(-fall * 0.9, 3.2 - fall * 3.2, 0.0) + vec3(position.x * span.x + position.y * span.y * 0.28, position.y * span.y, 0.0);
          vTone.a = 0.6 * sin(fall * 3.1416);
        } else if (look.x < 3.5) {
          float hang = 0.5 - position.y * 0.5;
          float gust = sin(uTime * 5.2 + place.x * 3.1) * 0.5 + sin(uTime * 3.3 + place.x * 1.7) * 0.5;
          at += vec3(position.x * span.x - hang * (0.06 + 0.035 * gust), -hang * span.y * 2.0 * (0.9 - 0.1 * gust), hang * 0.07 * gust);
          vTone.rgb *= 0.82 + 0.18 * position.y + 0.12 * gust * hang;
        } else at += vec3(position.x * span.x, position.y * span.y + position.x * span.z, 0.0);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(at, 1.0);
      }`,
    fragmentShader: `
      varying vec2 vAt;
      varying vec4 vTone;
      void main() {
        float near = max(0.0, 1.0 - dot(vAt, vAt));
        float alpha = vTone.a > 0.99 ? 1.0 : abs(vTone.a) * near * near;
        if (alpha < 0.004) discard;
        gl_FragColor = vec4(vTone.rgb, 1.0);
        #include <colorspace_fragment>
        gl_FragColor *= vec4(vec3(alpha), vTone.a < 0.0 ? 0.0 : alpha);
      }`,
  });
  return Object.assign(new THREE.Mesh(shape, material), { frustumCulled: false, renderOrder: 4 });
}

function weather({ level, effects, crowd, rise }: Setting): Weather {
  const [lightning, drops] = [new Lightning(level, effects, rise), new Drops(crowd)];
  return {
    object: new THREE.Group().add(lightning.object, drops.object),
    update(battle, alpha, elapsed, time) {
      lightning.update(battle, alpha, time);
      drops.update(elapsed);
    },
    play(event) {
      if (event.type === 'drop') drops.cast(event.enemy);
    },
    clear() {
      lightning.clear();
      drops.clear();
    },
  };
}

export const storm: Biome = {
  id: 'storm',
  ground: ['#122324', '#29413e'],
  wild: '#39455f',
  bloom: '#7f9c98',
  path: '#a4adbd',
  rock: STONE,
  mist: VAPOUR.mist,
  sky: VAPOUR.mist,
  sun: { color: '#f6f4fa', intensity: 4.4 },
  shade: { sky: '#d3dcf2', ground: '#64708c', intensity: 3 },
  crafts: { stone: '#8f9ab0', moss: '#5f8a7c', timber: '#2f2a3a', lacquer: '#c63a30', roof: '#28324c', gold: '#ffd05e', flame: '#ffab45', magic: '#8fe9ff' },
  plants: kept(() => [
    { geometry: bentPine(), share: 0 },
    { geometry: shrineOfFlags(), share: 0 },
    { geometry: islet(), share: 0.6 },
    { geometry: carved(stormProps.spire), share: 0.4 },
  ]),
  shrubs: kept(() => [
    { geometry: carved(stormProps.tussock), share: 1 },
  ]),
  rocks: kept(() => [
    { geometry: carved(stormProps.cairn), share: 0.3 },
    { geometry: carved(stormProps.slate), share: 0.7 },
  ]),
  tufts: kept(() => [{ geometry: carved(stormProps.tuft), share: 1 }]),
  particle: null,
  soil: {
    name: 'storm',
    color: soil,
    relief: 0,
    gaps: 0.9,
    wild: skyOf,
    pond: kept(() => carved(stormProps.mote)),
    stir: (level) => new THREE.Group().add(cloudSea(level), skyLife(level)),
  },
  weather,
};
