import { CELL_LENGTH, createBattle, dragonIds, dragons, forestEdge, fromOffset, sameRank, step, TICKS_PER_SECOND } from '@ryujin/sim';
import type { Battle, DragonId, Hex } from '@ryujin/sim';
import * as THREE from 'three';
import { biomes } from './src/scene/biomes.ts';
import { burstSpores } from './src/scene/casts/kinoko.ts';
import { closeWeb } from './src/scene/casts/kumo.ts';
import { beat } from './src/scene/casts/taiko.ts';
import { DragonView } from './src/scene/dragons.ts';
import { Effects } from './src/scene/effects.ts';
import { modelOf, sculptedIds } from './src/scene/models.ts';
import { attacks, powers } from './src/scene/spells.ts';
import { relight, rewind, swallow } from './src/scene/tricks.ts';
import { hexToWorld } from './src/scene/units.ts';
import { Zones } from './src/scene/zones.ts';

declare global {
  interface Window {
    sheet?: (id: DragonId) => Promise<string>;
    overview?: (isGrey: boolean) => Promise<string>;
  }
}

type Act = 'attack' | 'special' | 'power' | 'trick';

interface Row {
  act: Act;
  name: string;
  breath?: number;
  mixed?: number;
}

const SIZE = 340;
const CELL = 1.732;
const TILT = 1.07;
const moments: Record<Act, readonly number[]> = { attack: [0.05, 0.15, 0.3, 0.6, 1.1], special: [0.05, 0.15, 0.3, 0.6, 1.1], power: [0.2, 0.5, 0.9, 1.4, 2], trick: [0.05, 0.15, 0.3, 0.6, 1.1] };
const wallMoments = [0.12, 0.3, 0.5, 1.4, 4.3];
const COLUMNS = 5;
const GLANCE = 0.3;
const FRAME = 1 / 60;
const HEAT = 0.8;
const distances: Record<Act, number> = { attack: 11, special: 11, power: 21, trick: 15 };
const STEP_BACK = 4;
const SHOWER = 30;
const soldiers = [new THREE.Vector3(1.3, 0, 1.9), new THREE.Vector3(-0.5, 0, 2.3), new THREE.Vector3(-2.2, 0, 1.8), new THREE.Vector3(3.3, 0, 2.2), new THREE.Vector3(-4.6, 0, 2)];
const road = Array.from({ length: 13 }, (_, order) => {
  const turn = Math.sign(order - 6) * Math.max(0, Math.abs(order - 6) - 3);
  return { at: new THREE.Vector3((order - 6 - turn / 2) * CELL, -0.12, 2 - turn * CELL * Math.sin(Math.PI / 3)), order };
});
const MIDDLE = 6;
const crossing = fromOffset(8, 5);
const shifted = (q: number, r: number): Hex => ({ q: crossing.q + q, r: crossing.r + r });
const level = {
  ...forestEdge,
  columns: 17,
  obstacles: [],
  path: road.map(({ order }) => {
    const turn = Math.sign(order - MIDDLE) * Math.max(0, Math.abs(order - MIDDLE) - 3);
    return shifted(order - MIDDLE, -turn);
  }).reverse(),
};
const { ground, path, sky, sun, shade } = biomes.forest;
const breathNames = ['fire', 'ice', 'lightning', 'venom', 'wind'];
const tricks: Partial<Record<DragonId, (effects: Effects) => void>> = {
  kinoko: (effects) => burstSpores(effects, soldiers[1]!),
  kumo: (effects) => closeWeb(effects, soldiers[1]!),
  mogura: (effects) => swallow(effects, soldiers[0]!, soldiers[2]!),
  taiko: (effects) => beat(effects, new THREE.Vector3(), 3.5 * CELL, soldiers),
  toki: (effects) => rewind(effects, new THREE.Vector3(), soldiers.slice(0, 3), soldiers.slice(0, 3).map((at) => at.clone().setX(at.x + 2.6))),
  suzaku: (effects) => relight(effects, new THREE.Vector3(0, 0, 2)),
};

const canvas = document.querySelector<HTMLCanvasElement>('#stage')!;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, stencil: true, preserveDrawingBuffer: true });
renderer.setSize(SIZE, SIZE, false);

let seed = 1;
Math.random = () => {
  seed = (Math.imul(seed, 1_103_515_245) + 12_345) & 0x7fffffff;
  return seed / 0x80000000;
};

const momentsOf = (id: DragonId, act: Act): readonly number[] => (act === 'power' && dragons[id].power.wall ? wallMoments : moments[act]);
const centerOf = (id: DragonId): THREE.Vector3 => (dragons[id].holds ? road[MIDDLE]!.at.clone().setY(0) : new THREE.Vector3());
const rowsOf = (id: DragonId): Row[] => {
  const { breaths, rhythm } = dragons[id];
  const attack: Row = { act: 'attack', name: 'attack' };
  const rows = breaths ? [...breathNames.map((name, breath) => ({ ...attack, name, breath })), { ...attack, name: 'mixed', breath: 1, mixed: 2 }] : [attack];
  if (rhythm) rows.push({ act: 'special', name: 'special' });
  rows.push({ act: 'power', name: 'power' });
  if (tricks[id]) rows.push({ act: 'trick', name: 'trick' });
  return rows;
};

async function modelsOf(id: DragonId): Promise<void> {
  const limit = performance.now() + 20_000;
  while (!modelOf('soldier') || (sculptedIds.some((sculpted) => sculpted === id) && !modelOf(id))) {
    if (performance.now() > limit) throw new Error(`The models of ${id} did not load`);
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}

const flat = (width: number, depth: number, color: string, height: number): THREE.Mesh => {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, depth).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color }));
  mesh.position.set(0, height, height < 0 ? 2 : 0);
  return mesh;
};

function paved(at: THREE.Vector3): THREE.Mesh {
  const cell = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.02, 6), new THREE.MeshLambertMaterial({ color: path }));
  cell.position.copy(at);
  return cell;
}

function setOf(view: DragonView, effects: Effects): THREE.Scene {
  const hunter = modelOf('soldier')!;
  const grass = flat(60, 60, ground[1], 0);
  grass.position.y = -0.14;
  const light = new THREE.DirectionalLight(sun.color, sun.intensity);
  light.position.set(7, 16, -7);
  const scene = new THREE.Scene().add(grass, ...road.map(({ at }) => paved(at)), view.object, effects.object, light, new THREE.HemisphereLight(shade.sky, shade.ground, shade.intensity));
  for (const at of soldiers) {
    const soldier = new THREE.Mesh(hunter.geometry, new THREE.MeshLambertMaterial({ map: hunter.map }));
    soldier.position.copy(at);
    scene.add(soldier);
  }
  scene.background = new THREE.Color(sky);
  return scene;
}

function battleOf(id: DragonId): Battle {
  const battle = createBattle(level, 1, sameRank([id], 1));
  battle.energy = 100;
  step(battle, [{ type: 'place', dragon: id, hex: dragons[id].holds ? crossing : shifted(0, -1) }]);
  while (battle.enemies.length === 0) step(battle, []);
  battle.enemies[0]!.progress = MIDDLE * CELL_LENGTH;
  battle.recharge[id] = 0;
  battle.energy = 100;
  step(battle, [{ type: 'power', dragon: id }]);
  return battle;
}

function lasting(id: DragonId, effects: Effects): { object: THREE.Object3D; update(time: number): void } {
  const zones = new Zones();
  effects.onPieces = (geometries) => zones.fill(geometries);
  zones.object.position.copy(road[MIDDLE]!.at).sub(hexToWorld(crossing)).setY(0);
  zones.land = () => road[MIDDLE]!.at.y;
  const battle = battleOf(id);
  const start = battle.tick;
  return {
    object: zones.object,
    update: (time) => {
      while (battle.tick - start < Math.floor(time * TICKS_PER_SECOND)) step(battle, []);
      zones.update(battle, time * TICKS_PER_SECOND - (battle.tick - start), time);
    },
  };
}

async function play(id: DragonId, { act, breath = 0, mixed = 1 }: Row, stops: readonly number[], draw: (index: number) => void): Promise<void> {
  seed = 7;
  const view = new DragonView(id);
  const center = centerOf(id);
  view.object.position.copy(center);
  const effects = new Effects();
  const zones = act === 'power' && (dragons[id].power.wall ?? dragons[id].power.thorns) ? lasting(id, effects) : null;
  await effects.load();
  seed = 7;
  const scene = setOf(view, effects);
  if (zones) scene.add(zones.object);
  const camera = new THREE.PerspectiveCamera(36, 1, 0.5, 120);
  const away = distances[act] + (act !== 'power' && dragons[id].holds ? STEP_BACK : 0);
  camera.position.set(0, Math.sin(TILT) * away, 0.9 + Math.cos(TILT) * away);
  camera.lookAt(0, 0, 0.9);
  view.update(1, 0);
  effects.update(FRAME);
  zones?.update(0);
  renderer.compile(scene, camera);
  const { heads = 1, jumps = 0, bounce, barrage, breaths, power, cooldown } = dragons[id];
  const count = barrage?.strikes ?? (bounce ? jumps + 2 : (breaths?.cycle[breath]?.jumps ?? heads - 1) + 1);
  const high = soldiers.map((at) => at.clone().setY(0.4));
  const aimed = Array.from({ length: Math.min(count, 5) }, (_, i) => high[barrage ? i % 3 : i]!.clone());
  const [first, ...others] = act === 'special' && id !== 'hayate' && id !== 'tsurara' ? high : aimed;
  if (act === 'trick') tricks[id]!(effects);
  else if (act === 'power') {
    if (!power.molt) view.face(soldiers[0]!);
    view.unleash();
    const bolts = power.wisps ? Array.from({ length: power.wisps }, (_, i) => road[Math.trunc((i * (road.length - 1)) / (power.wisps! - 1))]!.at.clone()) : Array.from({ length: power.coins ? SHOWER : (power.bolts ?? soldiers.length) }, (_, i) => soldiers[i % soldiers.length]!.clone());
    powers[id](effects, {
      center: center.clone(),
      radius: ((power.range ?? 0) + 0.5) * CELL,
      points: power.thorns ?? power.wall ?? power.raises ?? power.fury ?? power.haste ?? power.bloom ?? power.molt ?? power.hastens ?? power.rolls ?? power.shelter ? [] : bolts,
      walks: bolts.map((at) => () => at.clone()),
      rocks: power.rocks ? soldiers.slice(0, 4).flatMap((at) => [at.clone(), at.clone()]).slice(0, 6) : [],
      strays: power.rocks ? 2 : 0,
      fall: (power.rocks?.delay ?? 0) / 20,
      place: new THREE.Vector3(0, 0, 2),
      dragons: [center.clone(), new THREE.Vector3(-3.5, 0, -1.5), new THREE.Vector3(3.5, 0, -1.5)],
      road,
    });
  } else {
    view.attack(first!);
    attacks[id](effects, { from: view.mouth(), center: center.clone(), radius: (Math.min(dragons[id].range, 8) + 0.5) * CELL, points: [first!, ...others], walks: [first!, ...others].map((at) => () => at.clone()), special: act === 'special', heat: HEAT, road, breath, mixed });
  }
  let time = 0;
  let next = cooldown / 20;
  stops.forEach((moment, index) => {
    for (; time < moment - FRAME / 2; time += FRAME) {
      if (dragons[id].beam && act === 'attack' && time >= next) {
        attacks[id](effects, { from: view.mouth(), center: center.clone(), radius: 9.5, points: [first!], walks: [() => first!.clone()], special: false, heat: HEAT, road });
        next += cooldown / 20;
      }
      view.update(FRAME, time);
      effects.update(FRAME);
      zones?.update(time);
    }
    renderer.render(scene, camera);
    draw(index);
  });
  view.dispose();
}

function paper(width: number, height: number): CanvasRenderingContext2D {
  const page = document.createElement('canvas');
  page.width = width;
  page.height = height;
  const pen = page.getContext('2d')!;
  pen.font = '600 18px sans-serif';
  return pen;
}

function label(pen: CanvasRenderingContext2D, text: string, x: number, y: number): void {
  pen.filter = 'none';
  pen.fillStyle = '#000000aa';
  pen.fillRect(x, y, pen.measureText(text).width + 14, 26);
  pen.fillStyle = '#ffffff';
  pen.fillText(text, x + 7, y + 19);
}

window.sheet = async (id) => {
  await modelsOf(id);
  const rows = rowsOf(id);
  const pen = paper(SIZE * COLUMNS, SIZE * rows.length);
  for (const [y, row] of rows.entries()) await play(id, row, momentsOf(id, row.act), (column) => {
    pen.drawImage(canvas, column * SIZE, y * SIZE);
    label(pen, `${row.name} ${momentsOf(id, row.act)[column]} s`, column * SIZE, y * SIZE);
  });
  return pen.canvas.toDataURL('image/png');
};

window.overview = async (isGrey) => {
  const columns = 4;
  const small = SIZE * 0.7;
  const pen = paper(small * 2 * columns, small * Math.ceil(dragonIds.length / columns));
  for (const [i, id] of dragonIds.entries()) {
    await modelsOf(id);
    const [x, y] = [(i % columns) * small * 2, Math.trunc(i / columns) * small];
    for (const [side, act] of (['attack', 'power'] as const).entries()) await play(id, { act, name: act }, [GLANCE], () => {
      pen.filter = isGrey ? 'grayscale(1)' : 'none';
      pen.drawImage(canvas, x + side * small, y, small, small);
    });
    label(pen, dragons[id].name, x, y);
  }
  return pen.canvas.toDataURL('image/png');
};
