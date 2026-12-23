import type { DragonId } from '@ryujin/sim';
import * as THREE from 'three';
import { DragonView } from './src/scene/dragons.ts';
import { modelOf, sculptedIds } from './src/scene/models.ts';

declare global {
  interface Window {
    portrait?: (id: DragonId) => Promise<string>;
  }
}

const SIZE = 384;
const poses: Record<DragonId, { look: [number, number]; from: [number, number, number]; aim: [number, number, number]; span: number }> = {
  okibi: { look: [-1, 0.75], from: [0.1, 0.2, 1], aim: [0.45, 0.1, 0], span: 1.7 },
  shizuku: { look: [-1, 0.1], from: [0, 0.9, 1], aim: [0.4, -0.2, 0], span: 1.6 },
  hibana: { look: [-1, 0.75], from: [0.1, 0.2, 1], aim: [0.45, 0.2, 0], span: 1.75 },
  ishigaki: { look: [-1, 0.75], from: [0.1, 0.3, 1], aim: [0.45, 0.15, 0], span: 1.9 },
  wakaba: { look: [-1, 0.75], from: [0.1, 0.2, 1], aim: [0.4, 0.25, 0], span: 1.9 },
  hayate: { look: [-1, 0.75], from: [0.1, 0.2, 1], aim: [0.45, 0.1, 0], span: 1.8 },
  tsurara: { look: [-1, 0.75], from: [0.1, 0.2, 1], aim: [0.5, 0.15, 0], span: 1.9 },
  dokunuma: { look: [-1, 0.75], from: [0.1, 0.3, 1], aim: [0.4, 0.1, 0], span: 1.7 },
  kurogane: { look: [-1, 0.75], from: [0.1, 0.2, 1], aim: [0.45, 0.1, 0], span: 1.8 },
  tsukikage: { look: [-1, 0.75], from: [0.1, 0.2, 1], aim: [0.45, 0.2, 0], span: 1.8 },
  sango: { look: [-1, 0.75], from: [0.1, 0.2, 1], aim: [0.45, 0.35, 0], span: 2.1 },
  kazan: { look: [-1, 0.75], from: [0.1, 0.2, 1], aim: [0.55, 0.15, 0], span: 2.1 },
  inazuma: { look: [-1, 0.75], from: [0.1, 0.2, 1], aim: [0.45, 0.2, 0], span: 2 },
  shikkoku: { look: [-1, 0.75], from: [0.1, 0.2, 1], aim: [0.55, 0.2, 0], span: 1.8 },
  kodama: { look: [-1, 0.75], from: [0.1, 0.2, 1], aim: [0.5, 0.45, 0], span: 2.3 },
  suigin: { look: [-1, 0.75], from: [0.1, 0.2, 1], aim: [0.4, -0.1, 0], span: 2.3 },
  ryusei: { look: [-1, 0.75], from: [0.1, 0.2, 1], aim: [0.45, 0.1, 0], span: 2.1 },
  gaikotsu: { look: [-1, 0.75], from: [0.1, 0.2, 1], aim: [0.5, 0.2, 0], span: 2 },
  nichirin: { look: [-1, 0.75], from: [0.1, 0.2, 1], aim: [0.55, 0.25, 0], span: 2.3 },
  kurayami: { look: [-1, 0.75], from: [0.1, 0.2, 1], aim: [0.55, 0.25, 0], span: 2.3 },
};

const canvas = document.querySelector<HTMLCanvasElement>('#portrait')!;
const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });

window.portrait = async (id) => {
  const limit = performance.now() + 20_000;
  while (!modelOf(id) && sculptedIds.some((sculpted) => sculpted === id)) {
    if (performance.now() > limit) throw new Error(`The model of ${id} did not load`);
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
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
