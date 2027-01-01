import { dragonIds, dragons } from '@ryujin/sim';
import type { DragonId } from '@ryujin/sim';
import * as THREE from 'three';
import { TILT } from './src/scene/camera.ts';
import { DragonView } from './src/scene/dragons.ts';
import { modelOf, sculptedIds } from './src/scene/models.ts';
import { RELEASE, WINDUP } from './src/scene/strikes.ts';

declare global {
  interface Window {
    portrait?: (id: DragonId) => Promise<string>;
    lineup?: (id: DragonId, beside: DragonId) => Promise<string>;
    shadows?: () => Promise<string>;
    greys?: (...ids: DragonId[]) => Promise<string>;
  }
}

const SIZE = 384;
const poses: Record<DragonId, { look: [number, number]; from: [number, number, number]; aim: [number, number, number]; span: number }> = {
  okibi: { look: [-1, 0.75], from: [0.1, 0.2, 1], aim: [0.45, 0.1, 0], span: 1.7 },
  shizuku: { look: [-1, 1.1], from: [0.1, 0.22, 1], aim: [0.3, -0.08, 0], span: 1.85 },
  hibana: { look: [-1, 0.75], from: [0.1, 0.2, 1], aim: [0.45, 0.2, 0], span: 1.75 },
  ishigaki: { look: [-1, 0.75], from: [0.1, 0.2, 1], aim: [0.32, 0.15, 0], span: 1.4 },
  wakaba: { look: [-1, 1.1], from: [0.1, 0.2, 1], aim: [0.2, 0.22, 0], span: 1.5 },
  hayate: { look: [-1, 0.75], from: [0.1, 0.2, 1], aim: [0.3, 0.05, 0], span: 1.4 },
  tsubame: { look: [-1, 0.75], from: [0.1, 0.2, 1], aim: [0.41, 0.25, 0], span: 1.5 },
  tsurara: { look: [-1, 0.35], from: [0.1, 0.2, 1], aim: [0.3, 0.12, 0], span: 1.3 },
  dokunuma: { look: [-1, 0.75], from: [0.1, 0.3, 1], aim: [0.42, 0.12, 0], span: 1.55 },
  kurogane: { look: [-1, 0.6], from: [0.1, 0.2, 1], aim: [0.35, 0.1, 0], span: 1.35 },
  tsukikage: { look: [-1, 0.3], from: [0.1, 0.2, 1], aim: [0.3, 0.15, 0], span: 1.35 },
  sango: { look: [-1, 0.75], from: [0.1, 0.2, 1], aim: [0.25, 0.15, 0], span: 1.6 },
  sabi: { look: [-1, 0.75], from: [0.1, 0.2, 1], aim: [0.36, 0.1, 0], span: 1.25 },
  hotaru: { look: [-1, 0.75], from: [0.1, 0.2, 1], aim: [0.34, 0.04, 0], span: 1.35 },
  kazan: { look: [-1, 0.45], from: [0.1, 0.2, 1], aim: [0.35, 0.08, 0], span: 1.35 },
  inazuma: { look: [-1, 0.55], from: [0.1, 0.2, 1], aim: [0.3, 0.15, 0], span: 1.4 },
  shikkoku: { look: [-1, 0.55], from: [0.1, 0.1, 1], aim: [0.35, 0.25, 0], span: 1.4 },
  kodama: { look: [-1, 0.75], from: [0.1, 0.2, 1], aim: [0.35, 0.22, 0], span: 1.65 },
  kitsunebi: { look: [-1, 0.75], from: [0.1, 0.2, 1], aim: [0.48, 0.04, 0], span: 1.42 },
  tatsuko: { look: [-1, 0.75], from: [0.1, 0.2, 1], aim: [0.3, 0.04, 0], span: 1.4 },
  ibuki: { look: [-1, 0.75], from: [0.1, 0.2, 1], aim: [0.42, 0.07, 0], span: 1.62 },
  suigin: { look: [-1, 0.95], from: [0.1, 0.2, 1], aim: [0.3, 0.02, 0], span: 1.8 },
  ryusei: { look: [-1, 0.75], from: [0.1, 0.2, 1], aim: [0.3, 0.15, 0], span: 1.6 },
  gaikotsu: { look: [-0.8, -0.6], from: [0.1, 0.2, 1], aim: [0.3, 0.05, 0], span: 1.4 },
  kagami: { look: [-1, 0.75], from: [0.1, 0.2, 1], aim: [0.31, 0.09, 0], span: 1.3 },
  nichirin: { look: [-1, 0.5], from: [0.1, 0.2, 1], aim: [0.3, 0.2, 0], span: 1.6 },
  kurayami: { look: [-1, 0.35], from: [0.1, 0.2, 1], aim: [0.3, 0.18, 0], span: 1.45 },
  enishi: { look: [-1, 0.75], from: [0.1, 0.2, 1], aim: [0.31, 0.07, 0], span: 1.35 },
  kinoko: { look: [-1, 1.1], from: [0.1, 0.15, 1], aim: [0.4, 0.2, 0], span: 1.75 },
  kiba: { look: [-1, 1.3], from: [0.1, 0.2, 1], aim: [0.36, 0.06, 0], span: 1.55 },
  kumo: { look: [-1, 1.8], from: [0.1, 0.42, 1], aim: [0.34, 0.3, 0], span: 1.35 },
  renge: { look: [-1, 1.1], from: [0.1, 0.2, 1], aim: [0.27, 0.12, 0], span: 1.55 },
  mogura: { look: [-1, 1.1], from: [0.1, 0.2, 1], aim: [0.34, 0.14, 0], span: 1.25 },
  taiko: { look: [-1, 1.1], from: [0.1, 0.2, 1], aim: [0.26, -0.1, 0], span: 1.65 },
  mamori: { look: [-1, 0.9], from: [0.1, 0.2, 1], aim: [0.34, 0.03, 0], span: 1.5 },
  goshiki: { look: [-0.2, 1.4], from: [0.05, 0.12, 1], aim: [0.17, 0.08, 0], span: 2.2 },
  iai: { look: [-1, 1.1], from: [0.1, 0.2, 1], aim: [0.42, 0.17, 0], span: 1.4 },
  kogane: { look: [-1, 1.4], from: [0.1, 0.3, 1], aim: [0.45, -0.2, 0], span: 2.2 },
  toki: { look: [-1, 1.4], from: [0.1, 0.22, 1], aim: [0.18, -0.26, 0], span: 2.1 },
  suzaku: { look: [-1, 1.5], from: [0.1, 0.2, 1], aim: [0.38, 0.12, 0], span: 1.6 },
};

const canvas = document.querySelector<HTMLCanvasElement>('#portrait')!;
const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });

async function loaded(id: DragonId): Promise<void> {
  const limit = performance.now() + 20_000;
  while (!modelOf(id) && sculptedIds.some((sculpted) => sculpted === id)) {
    if (performance.now() > limit) throw new Error(`The model of ${id} did not load`);
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}

window.portrait = async (id) => {
  await loaded(id);
  const { look, from, aim, span } = poses[id];
  const view = new DragonView(id);
  view.face(new THREE.Vector3(look[0], 0, look[1]));
  view.update(1, 0);
  const scene = new THREE.Scene().add(view.object, new THREE.HemisphereLight('#ffffff', '#8a7fa8', 2));
  const sun = new THREE.DirectionalLight('#fff1d6', 2);
  sun.position.set(-2, 4, 4);
  scene.add(sun);
  const target = view.mouth().add(new THREE.Vector3(...aim));
  const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 50);
  const distance = span / 2 / Math.tan(THREE.MathUtils.degToRad(12));
  camera.position.copy(target).addScaledVector(new THREE.Vector3(...from).normalize(), distance);
  camera.lookAt(target);
  renderer.render(scene, camera);
  view.dispose();
  const small = document.createElement('canvas');
  small.width = small.height = SIZE;
  const pen = small.getContext('2d')!;
  pen.imageSmoothingQuality = 'high';
  pen.drawImage(canvas, 0, 0, SIZE, SIZE);
  const fade = pen.createRadialGradient(SIZE / 2, SIZE * 0.46, SIZE * 0.36, SIZE / 2, SIZE * 0.46, SIZE * 0.5);
  fade.addColorStop(0, '#000000');
  fade.addColorStop(1, 'transparent');
  pen.globalCompositeOperation = 'destination-in';
  pen.fillStyle = fade;
  pen.fillRect(0, 0, SIZE, SIZE);
  return small.toDataURL('image/webp', 0.8);
};

const [WIDTH, TALL, SMALL, ACTION] = [1600, 560, 440, 400];
const STAGES = [0.55, 0.8, 1.08];
const GROUNDS = ['#7f9a5a', '#24262f'];
const VIEWS = [[-1, 1.1], [0, 1], [-1, 0], [0, -1]] as const;
const FOE = new THREE.Vector3(-3.4, 0, 3.7);
const PAPER = '#f2efe6';
const LABEL = 24;

const moments: readonly ((view: DragonView) => void)[] = [
  () => undefined,
  (view) => {
    view.aim(FOE, WINDUP);
    view.update(WINDUP, 0);
  },
  (view) => {
    view.attack(FOE);
    view.update(RELEASE * 0.99, 0);
  },
  (view) => {
    view.unleash();
    view.update(0.3, 0);
    view.object.position.y -= 0.9;
  },
];

function board(width: number, height: number): { pen: CanvasRenderingContext2D; url: () => string } {
  const sheet = Object.assign(document.createElement('canvas'), { width, height });
  const pen = sheet.getContext('2d')!;
  pen.imageSmoothingQuality = 'high';
  return { pen, url: () => sheet.toDataURL('image/png') };
}

function standing(id: DragonId, [x, z]: readonly [number, number], at = 0, size = 1): DragonView {
  const view = new DragonView(id);
  view.object.position.x = at;
  view.grow(size);
  view.face(new THREE.Vector3(at + x, 0, z));
  view.update(1, 0);
  view.update(1, 0);
  return view;
}

function shooter() {
  const film = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  return (pen: CanvasRenderingContext2D, views: DragonView[], [x, y, width, height]: readonly [number, number, number, number], high: number, tilt: number, ground: string, matter: THREE.Material | null = null): void => {
    const sun = new THREE.DirectionalLight('#fff1d6', 2);
    sun.position.set(-2, 4, 4);
    const scene = new THREE.Scene().add(...views.map(({ object }) => object), new THREE.HemisphereLight('#ffffff', '#8a7fa8', 2), sun);
    scene.overrideMaterial = matter;
    const half = high / 2;
    const wide = (half * width) / height;
    const camera = new THREE.OrthographicCamera(-wide, wide, half, -half, 0.1, 60);
    camera.position.set(0, 1.1 + Math.sin(tilt) * 20, Math.cos(tilt) * 20);
    camera.lookAt(0, 1.1, 0);
    film.setSize(width * 2, height * 2, false);
    film.render(scene, camera);
    pen.fillStyle = ground;
    pen.fillRect(x, y, width, height);
    pen.drawImage(film.domElement, x, y, width, height);
    for (const view of views) view.dispose();
  };
}

function label(pen: CanvasRenderingContext2D, name: string, x: number, y: number, width: number): void {
  pen.fillStyle = PAPER;
  pen.fillRect(x, y, width, LABEL);
  pen.fillStyle = '#22242b';
  pen.font = '16px sans-serif';
  pen.fillText(name, x + 12, y + 16);
}

window.lineup = async (id, beside) => {
  await Promise.all([loaded(id), loaded(beside)]);
  const { pen, url } = board(WIDTH, TALL + SMALL + ACTION);
  const shoot = shooter();
  const side = WIDTH / VIEWS.length;
  VIEWS.forEach((look, i) => shoot(pen, [standing(id, look)], [i * side, 0, side, TALL], 4.1, 0.2, i % 2 ? '#8c9a8f' : '#96a499'));
  shoot(pen, [standing(id, [-0.5, 1], -1.4), standing(beside, [0.5, 1], 1.4)], [0, TALL, WIDTH / 2, SMALL], 3.4, 0.35, '#7f9a5a');
  const sizes = dragons[id].molts ? STAGES : [1];
  const each = SMALL / GROUNDS.length;
  GROUNDS.forEach((ground, i) => shoot(pen, [...sizes.map((size, n) => standing(id, [-1, 1], (n - sizes.length) * 2.8, size)), standing(beside, [-1, 1], 2.8)], [WIDTH / 2, TALL + i * each, WIDTH / 2, each], 7.6, TILT, ground));
  const wide = WIDTH / moments.length;
  moments.forEach((act, i) => {
    const view = standing(id, [FOE.x, FOE.z]);
    act(view);
    shoot(pen, [view], [i * wide, TALL + SMALL, wide, ACTION], 5.2, 0.35, i % 2 ? '#8c9a8f' : '#96a499');
  });
  return url();
};

window.shadows = async () => {
  await Promise.all(dragonIds.map(loaded));
  const [columns, side] = [7, 230];
  const { pen, url } = board(columns * side, Math.ceil(dragonIds.length / columns) * (side + LABEL));
  const shoot = shooter();
  const ink = new THREE.MeshBasicMaterial({ color: '#4a4d57' });
  dragonIds.forEach((id, i) => {
    const [x, y] = [(i % columns) * side, Math.floor(i / columns) * (side + LABEL)];
    const view = standing(id, [-1, 1.1]);
    view.object.children[0]!.visible = false;
    shoot(pen, [view], [x, y, side, side], 3.4, 0.35, PAPER, ink);
    label(pen, dragons[id].name, x, y + side, side);
  });
  return url();
};

window.greys = async (...ids) => {
  await Promise.all(ids.map(loaded));
  const [columns, side] = [4, 300];
  const { pen, url } = board(columns * side * 2, Math.ceil(ids.length / columns) * (side + LABEL));
  const shoot = shooter();
  const clay = new THREE.MeshLambertMaterial({ color: '#9a9ca3' });
  ids.forEach((id, i) => {
    const [x, y] = [(i % columns) * side * 2, Math.floor(i / columns) * (side + LABEL)];
    [0.2, TILT].forEach((tilt, n) => {
      const view = standing(id, VIEWS[0]);
      view.object.children[0]!.visible = false;
      shoot(pen, [view], [x + n * side, y, side, side], 3.2, tilt, PAPER, clay);
    });
    label(pen, dragons[id].name, x, y + side, side * 2);
  });
  return url();
};
