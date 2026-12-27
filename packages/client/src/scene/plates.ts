import { hasBoss } from '@ryujin/sim';
import type { Biome, Card, Effort, EventId, ThreatId } from '@ryujin/sim';
import type { Friend } from '@ryujin/server/protocol';
import * as THREE from 'three';
import { createBoard, loadPicture } from './pictures.ts';

export interface PlateLook {
  fill: string;
  ink: string;
  border: string;
  opacity: number;
}

const FLAG = { width: 256, height: 88 };
const PLATE = { height: 104, border: 7, corner: 24, units: 0.26, least: 20, most: 34 };
const SIGN = { depthTest: false, transparent: true, fog: false, sizeAttenuation: false };
const VIEW = 2 * Math.tan(Math.PI / 10);
export const flagHeight = 38;
export const FLAG_RATIO = FLAG.width / FLAG.height;
export const rings: Record<Effort, string> = { easy: '#8fdc7c', fair: '#ffd84a', hard: '#ff9838', brutal: '#ff5140' };
const plates = new Map<string, THREE.SpriteMaterial>();
const flags = new Map<string, THREE.SpriteMaterial>();
const medals = new Map<EventId, THREE.SpriteMaterial>();

const glyphs: Record<ThreatId | Biome, (pen: CanvasRenderingContext2D) => void> = {
  forest: antlers,
  marsh: vial,
  reef: harpoon,
  volcano: hammer,
  storm: junk,
  horde: (pen) => {
    for (const [x, y] of [[0, -10], [-11, 9], [11, 9]] as const) {
      pen.beginPath();
      pen.arc(x, y, 7.5, 0, Math.PI * 2);
      pen.fill();
    }
  },
  stampede: (pen) => {
    pen.lineWidth = 7;
    for (const x of [-11, 5]) {
      pen.beginPath();
      pen.moveTo(x, -13);
      pen.lineTo(x + 10, 0);
      pen.lineTo(x, 13);
      pen.stroke();
    }
  },
  raid: (pen) => {
    pen.beginPath();
    pen.moveTo(0, -15);
    pen.lineTo(20, 12);
    pen.lineTo(0, 4);
    pen.lineTo(-20, 12);
    pen.fill();
  },
  siege: (pen) => {
    pen.beginPath();
    pen.moveTo(-14, -14);
    pen.lineTo(14, -14);
    pen.lineTo(14, 3);
    pen.quadraticCurveTo(12, 14, 0, 19);
    pen.quadraticCurveTo(-12, 14, -14, 3);
    pen.fill();
  },
};

function antlers(pen: CanvasRenderingContext2D): void {
  pen.lineWidth = 6;
  pen.lineCap = 'round';
  for (const side of [-1, 1]) {
    pen.beginPath();
    pen.moveTo(side * 4, 8);
    pen.quadraticCurveTo(side * 20, 4, side * 19, -17);
    pen.moveTo(side * 14, -1);
    pen.lineTo(side * 6, -13);
    pen.stroke();
  }
  pen.beginPath();
  pen.moveTo(-7, 4);
  pen.lineTo(7, 4);
  pen.lineTo(0, 20);
  pen.fill();
}

function vial(pen: CanvasRenderingContext2D): void {
  pen.beginPath();
  pen.roundRect(-10, -19, 20, 6, 3);
  pen.roundRect(-5, -15, 10, 14, 1);
  pen.fill();
  pen.beginPath();
  pen.arc(0, 7, 12.5, 0, Math.PI * 2);
  pen.fill();
}

function harpoon(pen: CanvasRenderingContext2D): void {
  pen.lineWidth = 6;
  pen.beginPath();
  pen.moveTo(-14, 17);
  pen.lineTo(9, -9);
  pen.stroke();
  pen.beginPath();
  pen.moveTo(17, -18);
  pen.lineTo(13, 1);
  pen.lineTo(6, -5);
  pen.lineTo(-1, -12);
  pen.fill();
}

function hammer(pen: CanvasRenderingContext2D): void {
  pen.beginPath();
  pen.roundRect(-17, -18, 34, 15, 3);
  pen.rect(-3.5, -4, 7, 23);
  pen.fill();
}

function junk(pen: CanvasRenderingContext2D): void {
  pen.beginPath();
  for (const [left, top, right] of [[-9, -20, 9], [-12, -12, 13], [-13, -4, 15]] as const) {
    pen.moveTo(left, top + 1);
    pen.lineTo(right, top - 3);
    pen.lineTo(right + 2, top + 3);
    pen.lineTo(left - 1, top + 6.5);
    pen.closePath();
  }
  pen.moveTo(-22, 2);
  pen.quadraticCurveTo(-13, 8, 0, 8);
  pen.quadraticCurveTo(13, 8, 23, 0);
  pen.quadraticCurveTo(20, 19, 9, 20);
  pen.lineTo(-9, 20);
  pen.quadraticCurveTo(-20, 19, -22, 2);
  pen.fill();
}

function pictureOf(canvas: HTMLCanvasElement, opacity = 1): THREE.SpriteMaterial {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.SpriteMaterial({ ...SIGN, map: texture, opacity });
}

export function medalOf(event: EventId): THREE.SpriteMaterial {
  const known = medals.get(event);
  if (known) return known;
  const material = new THREE.SpriteMaterial({ ...SIGN, visible: false });
  medals.set(event, material);
  loadPicture(`./events/${event}.webp`).then(
    (map) => {
      Object.assign(map, { colorSpace: THREE.SRGBColorSpace, flipY: false });
      map.repeat.setY(-1);
      map.offset.setY(1);
      material.map = map;
      material.visible = true;
      material.needsUpdate = true;
    },
    (error: unknown) => {
      medals.delete(event);
      console.warn('The badge of an event did not load', error);
    },
  );
  return material;
}

export function flagOf({ name, rank }: Friend): THREE.SpriteMaterial {
  const key = `${rank}:${name}`;
  const known = flags.get(key);
  if (known) return known;
  const canvas = createBoard(FLAG.width, FLAG.height);
  const pen = canvas.getContext('2d')!;
  pen.beginPath();
  pen.roundRect(4, 4, FLAG.width - 8, 58, 14);
  pen.moveTo(FLAG.width / 2 - 13, 61);
  pen.lineTo(FLAG.width / 2, 84);
  pen.lineTo(FLAG.width / 2 + 13, 61);
  pen.fillStyle = '#1b6f78';
  pen.fill();
  pen.lineWidth = 4;
  pen.strokeStyle = '#8fe6e0';
  pen.stroke();
  pen.fillStyle = '#ffffff';
  pen.font = '600 34px Grenze, serif';
  pen.textAlign = 'center';
  pen.textBaseline = 'middle';
  pen.fillText(name, FLAG.width / 2, 33, FLAG.width - 34);
  const material = pictureOf(canvas);
  flags.set(key, material);
  return material;
}

export function plateLook(card: Card, effort: Effort, isReachable: boolean): PlateLook {
  return { fill: hasBoss(card) ? '#7a1420' : card.rule ? '#4a2d7a' : '#1e2233', ink: '#ffffff', border: rings[effort], opacity: isReachable ? 1 : 0.72 };
}

export const plateHeight = (distance: number, screenHeight: number): number => THREE.MathUtils.clamp((PLATE.units * screenHeight) / (VIEW * distance), PLATE.least, PLATE.most);

export const plateRatio = ({ difficulty }: Card): number => (difficulty > 99 ? 2.3 : 1.9);

export function plateOf(card: Card, effort: Effort, isReachable: boolean): THREE.SpriteMaterial {
  const { difficulty, threat, rule, biome } = card;
  const sign = hasBoss(card) ? biome : threat;
  const key = `${difficulty}:${sign}:${effort}:${rule !== null}:${isReachable}`;
  const known = plates.get(key);
  if (known) return known;
  const { fill, ink, border, opacity } = plateLook(card, effort, isReachable);
  const { height } = PLATE;
  const width = Math.round(height * plateRatio(card));
  const canvas = createBoard(width, height);
  const pen = canvas.getContext('2d')!;
  pen.beginPath();
  pen.roundRect(PLATE.border / 2, PLATE.border / 2, width - PLATE.border, height - PLATE.border, PLATE.corner);
  pen.fillStyle = fill;
  pen.fill();
  pen.lineWidth = PLATE.border;
  pen.strokeStyle = border;
  pen.stroke();
  pen.fillStyle = pen.strokeStyle = ink;
  pen.font = '600 84px Grenze, serif';
  pen.textAlign = 'center';
  const { actualBoundingBoxAscent: above, actualBoundingBoxDescent: below } = pen.measureText(String(difficulty));
  pen.fillText(String(difficulty), (width - height * 0.72) / 2, (height + above - below) / 2);
  pen.translate(width - height * 0.5, height / 2);
  pen.scale(1.3, 1.3);
  glyphs[sign](pen);
  const material = pictureOf(canvas, opacity);
  plates.set(key, material);
  return material;
}
