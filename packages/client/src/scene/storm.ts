import type { Level } from '@ryujin/sim';
import * as THREE from 'three';
import { seeded, V } from '../models/parts.ts';
import type { Biome, Setting, Weather } from './biomes.ts';
import { cloudSea, skyOf, VAPOUR } from './clouds.ts';
import { Drops } from './drops.ts';
import { smooth } from './ground.ts';
import { Lightning } from './lightning.ts';
import { paint } from './marsh.ts';
import { breeze, kept } from './materials.ts';
import { ball, fade, limb, mossy, Sculpt } from './props.ts';
import { hexToWorld } from './units.ts';

const STONE = '#a9a7d0';
const LICHEN = '#cbd9ab';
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
  land += ${paint('#ffd9a0')} * 0.3 * smoothstep(0.035, 0.0, abs(brink - 0.46)) * (0.4 + 0.6 * slab.b);
  if (brink > 0.46) {
    vec2 bank = vWorld.xz * 0.072 + vec2(0.4, 0.1);
    float heap = textureLod(uDetail, bank, 1.6).b;
    float turned = heap - textureLod(uDetail, bank + vec2(0.02, -0.022), 1.6).b;
    float ridges = textureLod(uDetail, vec2(vWorld.x * 0.34, vWorld.z * 0.045 + 0.2), 0.5).b;
    float down = clamp((brink - 0.5) * 2.5, 0.0, 1.0);
    vec3 wall = mix(${paint('#4c4488')}, uRock, smoothstep(0.36, 0.66, ridges + grit * 0.22)) * mix(1.0, 0.42, down) + ${paint(VAPOUR.heart)} * 0.22 * down * down;
    vec3 cloud = mix(${paint(VAPOUR.deep)}, ${paint(VAPOUR.middle)}, smoothstep(0.36, 0.66, heap));
    cloud = mix(cloud, ${paint(VAPOUR.light)}, 0.55 * smoothstep(0.02, 0.12, turned));
    cloud = mix(cloud, ${paint(VAPOUR.gold)}, 0.5 * smoothstep(0.08, 0.14, turned) * smoothstep(0.42, 0.6, heap));
    cloud += ${paint(VAPOUR.heart)} * 0.4 * smoothstep(0.46, 0.3, heap) * smoothstep(0.46, 0.62, broad.b);
    land = mix(land, wall, smoothstep(0.48, 0.52, brink));
    land = mix(land, cloud * (1.0 - 0.5 * marks.g), smoothstep(0.78, 0.92, brink + (heap - 0.5) * 0.5));
  }
  diffuseColor.rgb = land;
`;

const NEEDLES = { dark: '#1f5558', light: '#93c99c' };

function pad(tree: Sculpt, [x, y, z, radius]: [number, number, number, number], seed: number): Sculpt {
  return tree
    .add(ball(radius * 0.8, 1, 0.16, seed), { color: ({ y: up }) => new THREE.Color(NEEDLES.dark).lerp(new THREE.Color(NEEDLES.light), 0.55 * smooth(y, y + radius * 0.3, up)) }, { at: [x, y, z], scale: [1, 0.34, 0.92] })
    .leaves(V(x, y, z), V(radius * 0.92, radius * 0.26, radius * 0.84), 17, radius * 0.4, NEEDLES.dark, NEEDLES.light, 1, seed);
}

function bentPine(): THREE.BufferGeometry {
  const bark = { color: fade('#33263c', '#86697a', -0.1, 1) };
  const tree = new Sculpt()
    .add(limb([[0, -0.1, 0, 0.16], [-0.12, 0.3, 0.02, 0.11], [0.06, 0.66, 0, 0.09], [0.4, 0.92, 0.02, 0.07], [0.46, 1.28, 0, 0.05], [0.8, 1.52, 0, 0.02]], 5, 7), bark)
    .add(limb([[0, 0.5, 0, 0.06], [-0.26, 0.76, 0.1, 0.04], [-0.46, 0.86, 0.12, 0.02]], 4, 2), bark);
  const pads: [number, number, number, number][] = [[-0.5, 0.92, 0.14, 0.4], [0.5, 1.04, 0.36, 0.36], [0.16, 1.3, -0.24, 0.4], [0.84, 1.6, 0, 0.5]];
  pads.forEach((at, i) => pad(tree, at, 13 + i * 6));
  return tree.build();
}

function shrineOfFlags(): THREE.BufferGeometry {
  const lime = { color: fade('#b9b3dc', '#fffaf0', 0, 0.5) };
  const g = new Sculpt()
    .add(new THREE.CylinderGeometry(0.44, 0.52, 0.16, 4), { color: mossy('#c4c1e0', LICHEN, 0.9) }, { at: [0, 0.04, 0], turn: [0, 0.4, 0] })
    .add(new THREE.CylinderGeometry(0.36, 0.4, 0.14, 4), lime, { at: [0, 0.19, 0], turn: [0, 0.4, 0] })
    .add(new THREE.SphereGeometry(0.28, 12, 5, 0, Math.PI * 2, 0, Math.PI * 0.55), lime, { at: [0, 0.32, 0], scale: [1, 1.1, 1] })
    .add(new THREE.CylinderGeometry(0.285, 0.285, 0.05, 12, 1, true), { color: '#d8483a' }, { at: [0, 0.38, 0] })
    .add(new THREE.BoxGeometry(0.17, 0.12, 0.17), { color: '#ffc545' }, { at: [0, 0.68, 0], turn: [0, 0.4, 0] })
    .add(new THREE.ConeGeometry(0.1, 0.42, 8), { color: '#ffd05e', glow: 0.35 }, { at: [0, 0.94, 0] });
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

function islet(): THREE.BufferGeometry {
  const g = new Sculpt()
    .add(limb([[0, 1.62, 0, 0.5], [0.02, 1.36, 0, 0.56], [0.06, 0.98, 0, 0.34], [0.02, 0.56, 0, 0.16], [0.06, 0.24, 0, 0.015]], 7, 6), { color: ({ x, y }) => new THREE.Color('#4d4590').lerp(new THREE.Color(STONE), smooth(0.5, 1.5, y + Math.sin(x * 9) * 0.12)) })
    .add(ball(0.55, 1, 0.12, 5), { color: fade('#8f8cc2', '#a8d69c', 1.6, 1.7) }, { at: [0, 1.62, 0], scale: [1, 0.36, 1] });
  return pad(g.add(limb([[0.05, 1.66, 0, 0.05], [-0.06, 1.94, 0, 0.035], [0.16, 2.14, 0, 0.02]], 4, 2), { color: '#5f4a60' }), [0.14, 2.18, 0, 0.32], 29).build();
}

const mote = (): THREE.BufferGeometry =>
  new Sculpt()
    .add(limb([[0, 0.94, 0, 0.02], [0, 0.88, 0, 0.2], [0.02, 0.72, 0, 0.25], [0.02, 0.5, 0, 0.13], [0.05, 0.26, 0, 0.01]], 5, 5), { color: ({ y }) => new THREE.Color('#544c98').lerp(new THREE.Color('#c3bfe6'), smooth(0.4, 0.92, y)) })
    .build();

function spire(): THREE.BufferGeometry {
  const look = { color: ({ y }: THREE.Vector3, normal: THREE.Vector3) => new THREE.Color('#5d53a3').lerp(new THREE.Color(STONE), smooth(0, 1.1, y)).lerp(new THREE.Color(LICHEN), 0.7 * smooth(0.5, 0.9, normal.y)) };
  return new Sculpt()
    .add(limb([[0, -0.2, 0, 0.5], [0.05, 0.5, 0, 0.36], [0, 1.15, 0.04, 0.22], [0.08, 1.62, 0, 0.03]], 6, 5), look)
    .add(limb([[0.5, -0.2, 0.12, 0.3], [0.52, 0.36, 0.14, 0.2], [0.56, 0.86, 0.12, 0.02]], 5, 3), look)
    .build();
}

const cairn = (): THREE.BufferGeometry =>
  new Sculpt()
    .add(ball(0.5, 1, 0.34, 4), { color: mossy(STONE, LICHEN, 0.62) }, { at: [0, 0.14, 0], scale: [1, 0.8, 0.9] })
    .add(ball(0.32, 1, 0.3, 9), { color: mossy('#bab6dc', LICHEN, 0.75) }, { at: [0.06, 0.56, 0], scale: [1.1, 0.62, 0.95], turn: [0, 1, 0.12] })
    .add(ball(0.24, 1, 0.3, 12), { color: mossy(STONE, LICHEN, 0.7) }, { at: [0.48, 0.05, 0.24] })
    .build();

const slate = (): THREE.BufferGeometry => new Sculpt().add(ball(0.4, 1, 0.36, 21), { color: mossy(STONE, LICHEN, 0.72) }, { at: [0, 0.05, 0], scale: [1.15, 0.56, 0.82] }).build();

function tussock(seed: number, dark: string, light: string, size: number): THREE.BufferGeometry {
  const g = new Sculpt().add(ball(0.42, 1, 0.34, seed), { color: mossy(STONE, LICHEN, 0.8) }, { at: [0, 0, 0], scale: [1.15, 0.5, 0.9] });
  for (const [x, z, turn] of [[-0.12, 0.1, -0.4], [0.14, 0.02, 0.5], [0, -0.12, 0.1]] as const) g.card(new THREE.PlaneGeometry(size, size * 0.8).translate(0, size * 0.3, 0).rotateX(-0.45).rotateY(turn).translate(x, 0.14, z), 2, dark, light);
  return g.build();
}

const windswept = (): THREE.BufferGeometry =>
  new Sculpt()
    .card(new THREE.PlaneGeometry(0.5, 0.34).translate(0.06, 0.12, 0).rotateX(-0.45).rotateY(-0.35), 2, '#8f9f72', '#f1efc0')
    .card(new THREE.PlaneGeometry(0.42, 0.28).translate(0.06, 0.1, 0).rotateX(-0.45).rotateY(0.3), 2, '#8f9f72', '#f1efc0')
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
  for (let i = 0; i < GLOWS; i++) add('glow', V(-2.4 + ((i * 5.3 + random() * 2) % 16), 0.5, -3.4 - random() * 4.2), [1.7 + random() * 0.9, 0, 0], '#8f80ff');
  for (let i = 0; i < HAZE; i++) add('haze', V(-3 + ((i * 6.1 + random() * 2) % 18), 0.45 + random() * 0.4, i % 3 ? -2.9 - random() * 3.4 : 18.4 + random() * 1.6), [1.3 + random() * 0.9, 0, 0], '#b3a9ee');
  for (let i = 0; i < RAIN; i++) add('rain', V(random() * 17 - 2.6, 0, -2.5 - random() * 4.5), [0.012, 0.34, 0], '#dcd8ff');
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
  ground: ['#7d9f8c', '#cadba6'],
  wild: '#5b5398',
  bloom: '#fdfbff',
  path: '#dcdeec',
  rock: STONE,
  mist: VAPOUR.mist,
  sky: VAPOUR.mist,
  sun: { color: '#ffeccc', intensity: 2.8 },
  shade: { sky: '#d6d6f4', ground: '#6a62a0', intensity: 1.45 },
  crafts: { stone: '#c6c3de', moss: '#b4ba84', timber: '#352b42', lacquer: '#c63a30', roof: '#2d2f55', gold: '#ffd05e', flame: '#ffab45', magic: '#8fe9ff' },
  plants: kept(() => [
    { geometry: bentPine(), share: 0 },
    { geometry: shrineOfFlags(), share: 0 },
    { geometry: islet(), share: 0.6 },
    { geometry: spire(), share: 0.4 },
  ]),
  shrubs: kept(() => [
    { geometry: tussock(3, '#7d9a72', '#e6eeb8', 0.5), share: 0.62 },
    { geometry: tussock(8, '#6d4fa6', '#dcb4f4', 0.42), share: 0.38 },
  ]),
  rocks: kept(() => [
    { geometry: cairn(), share: 0.3 },
    { geometry: slate(), share: 0.7 },
  ]),
  tufts: kept(() => [{ geometry: windswept(), share: 1 }]),
  particle: null,
  soil: {
    name: 'storm',
    color: soil,
    relief: 0,
    gaps: 0.9,
    wild: skyOf,
    pond: kept(mote),
    stir: (level) => new THREE.Group().add(cloudSea(level), skyLife(level)),
  },
  weather,
};
