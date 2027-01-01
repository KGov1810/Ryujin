import * as THREE from 'three';
import { PLATE } from './map-sight.ts';
import { createBoard } from './pictures.ts';

const BOARD = 96;
const SIZE = 1.05;
const BESIDE = { left: 0.22, above: 0.16 };
const LANTERN_ORDER = 8.5;
let paper: THREE.SpriteMaterial | null = null;

function drawLantern(): THREE.SpriteMaterial {
  const canvas = createBoard(BOARD, BOARD);
  const pen = canvas.getContext('2d')!;
  const oval = (width: number, height: number, color: string): void => {
    pen.beginPath();
    pen.ellipse(48, 46, width, height, 0, 0, Math.PI * 2);
    pen.fillStyle = color;
    pen.fill();
  };
  const block = (x: number, y: number, width: number, height: number, color: string): void => {
    pen.fillStyle = color;
    pen.fillRect(x, y, width, height);
  };
  block(45, 78, 6, 16, '#ffd84a');
  oval(41, 35, '#fff3d6');
  oval(37, 31, '#5a120e');
  oval(33, 27, '#e2402c');
  oval(20, 19, '#ffc64a');
  oval(11, 11, '#fff6c4');
  block(31, 8, 34, 10, '#12152a');
  block(31, 74, 34, 10, '#12152a');
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.SpriteMaterial({ map, depthTest: false, transparent: true, fog: false, sizeAttenuation: false });
}

export function questLantern(ratio: number): THREE.Sprite {
  paper ??= drawLantern();
  const lantern = new THREE.Sprite(paper);
  lantern.name = 'lantern';
  lantern.renderOrder = LANTERN_ORDER;
  lantern.scale.set(SIZE / ratio, SIZE, 1);
  lantern.center.set(0.5 + (ratio / 2 + BESIDE.left) / SIZE, 0.5 - (0.5 - PLATE.anchor + BESIDE.above) / SIZE);
  return lantern;
}
