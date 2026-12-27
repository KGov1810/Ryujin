import { biomeAt, hexDistance, hexKey, neighbors, SANCTUARY } from '@ryujin/sim';
import type { Hex } from '@ryujin/sim';
import * as THREE from 'three';
import { strangers } from './evenings.ts';
import { distanceToLine, FAR, Marks, noise, smooth } from './ground.ts';
import type { Mark } from './ground.ts';
import type { Place } from './map-sight.ts';
import { hexToWorld, worldToHex } from './units.ts';

export type Trail = [number, number][];

interface Cell {
  place: Place;
  x: number;
  z: number;
  trail: Trail | null;
  stranger: number;
}

interface Around {
  cells: Cell[];
  trails: Trail[];
  isHidden: boolean;
  hasWon: boolean;
}

const DENSITY = 3;
const PATCH = 12;
const SPACING = 1.732;
const MARGIN = 1.5;
const EDGE = 1.6;
const SHARES = 3;
const VALUES = SHARES + strangers.length;
const looks: Record<Place, { wild: number; mist: number }> = {
  home: { wild: 0, mist: 0 },
  won: { wild: 0, mist: 0 },
  open: { wild: 1, mist: 0 },
  far: { wild: 1, mist: 0.74 },
  hidden: { wild: 1, mist: 1 },
};
const UNKNOWN = [FAR, 1, 1];

export class Lands {
  private readonly find: (hex: Hex) => Place;
  private readonly places = new Map<string, Place>();
  private readonly cells = new Map<string, Cell>();
  private readonly arounds = new Map<string, Around>();
  private readonly patches = new Map<string, Float32Array<ArrayBuffer>>();
  private readonly sums = new Float64Array(strangers.length);
  private last = { left: NaN, top: NaN, patch: new Float32Array() };

  constructor(find: (hex: Hex) => Place) {
    this.find = find;
  }

  placeAt(hex: Hex): Place {
    const key = hexKey(hex);
    const place = this.places.get(key) ?? this.find(hex);
    this.places.set(key, place);
    return place;
  }

  trailsBy(hex: Hex): readonly Trail[] {
    return this.around(hex).trails;
  }

  marksAround(center: Hex, radius: number): Marks {
    const middle = hexToWorld(center);
    const reach = (radius + MARGIN) * SPACING;
    const snapped = (value: number): number => Math.round(value * DENSITY) / DENSITY;
    const side = snapped(reach * 2);
    return new Marks({ x: snapped(middle.x - reach), z: snapped(middle.z - reach), width: side, depth: side }, DENSITY, (x, z) => {
      const mark = this.read(x, z);
      const away = Math.hypot(x - middle.x, z - middle.z);
      return away < reach - EDGE * 2 ? mark : { ...mark, mist: Math.max(mark.mist, smooth(reach - EDGE * 2, reach - EDGE, away)) };
    });
  }

  blendOver({ area, texture: { image } }: Marks): THREE.DataTexture {
    const { width, height } = image as { width: number; height: number };
    const shares = new Uint8Array(width * height * strangers.length);
    for (let row = 0, i = 0; row < height; row++) {
      for (let column = 0; column < width; column++) {
        const at = this.locate(area.x + (column + 0.5) / DENSITY, area.z + (row + 0.5) / DENSITY);
        for (let stranger = 0; stranger < strangers.length; stranger++, i++) shares[i] = Math.round(this.last.patch[at + SHARES + stranger]! * 255);
      }
    }
    const texture = new THREE.DataTexture(shares, width, height);
    texture.magFilter = texture.minFilter = THREE.LinearFilter;
    texture.needsUpdate = true;
    return texture;
  }

  read(x: number, z: number): Mark {
    const at = this.locate(x, z);
    const { patch } = this.last;
    return { path: patch[at]!, shade: 0, wild: patch[at + 1]!, mist: patch[at + 2]! };
  }

  private locate(x: number, z: number): number {
    const [column, row] = [Math.floor(x * DENSITY), Math.floor(z * DENSITY)];
    const [left, top] = [Math.floor(column / PATCH), Math.floor(row / PATCH)];
    if (left !== this.last.left || top !== this.last.top) this.last = { left, top, patch: this.patchAt(left, top) };
    return ((row - top * PATCH) * PATCH + column - left * PATCH) * VALUES;
  }

  private patchAt(left: number, top: number): Float32Array<ArrayBuffer> {
    const key = `${left},${top}`;
    const patch = this.patches.get(key) ?? this.paint(left * PATCH, top * PATCH);
    this.patches.set(key, patch);
    return patch;
  }

  private paint(left: number, top: number): Float32Array<ArrayBuffer> {
    const patch = new Float32Array(PATCH * PATCH * VALUES);
    for (let row = 0, at = 0; row < PATCH; row++) {
      for (let column = 0; column < PATCH; column++, at += VALUES) {
        this.paintSoil(patch, at, (left + column + 0.5) / DENSITY, (top + row + 0.5) / DENSITY);
      }
    }
    return patch;
  }

  private paintSoil(patch: Float32Array<ArrayBuffer>, at: number, x: number, z: number): void {
    const here = this.around(worldToHex(x, z));
    patch.set(UNKNOWN, at);
    if (here.isHidden) return;
    const [px, pz] = [x + (noise(x * 1.3, z * 1.3) - 0.5) * 0.8, z + (noise(x * 1.3 + 9, z * 1.3) - 0.5) * 0.8];
    const near = this.around(worldToHex(px, pz));
    if (near.isHidden) return;
    let [sum, wild, mist, clearing] = [0, 0, 0, 0];
    this.sums.fill(0);
    for (const { place, x: cx, z: cz, stranger } of near.cells) {
      const away = Math.hypot(px - cx, pz - cz);
      const weight = Math.max(0, 1.32 - away) ** 2;
      sum += weight;
      wild += weight * looks[place].wild;
      mist += weight * looks[place].mist;
      if (stranger >= 0) this.sums[stranger]! += weight;
      if (place === 'open') clearing = Math.max(clearing, smooth(0.95, 0.45, away));
    }
    let path = FAR;
    if (near.hasWon) for (const trail of here.trails) path = Math.min(path, distanceToLine(x, z, trail) + 0.45);
    patch[at] = path;
    patch[at + 1] = (wild / sum) * (1 - clearing * 0.6);
    patch[at + 2] = mist / sum;
    for (let stranger = 0; stranger < strangers.length; stranger++) patch[at + SHARES + stranger] = this.sums[stranger]! / sum;
  }

  private around(hex: Hex): Around {
    const key = hexKey(hex);
    const known = this.arounds.get(key);
    if (known) return known;
    const cells = [hex, ...neighbors(hex)].map((cell) => this.cellAt(cell));
    const around = {
      cells,
      trails: cells.flatMap(({ trail }) => (trail ? [trail] : [])),
      isHidden: cells.every(({ place }) => place === 'hidden'),
      hasWon: cells.some(({ place }) => place === 'won'),
    };
    this.arounds.set(key, around);
    return around;
  }

  private cellAt(hex: Hex): Cell {
    const key = hexKey(hex);
    const known = this.cells.get(key);
    if (known) return known;
    const { x, z } = hexToWorld(hex);
    const place = this.placeAt(hex);
    const cell = { place, x, z, trail: place === 'won' ? this.trailFrom(hex) : null, stranger: strangers.indexOf(place === 'hidden' ? 'forest' : biomeAt(hex)) };
    this.cells.set(key, cell);
    return cell;
  }

  private trailFrom(hex: Hex): Trail | null {
    const near = neighbors(hex)
      .filter((cell) => ['home', 'won'].includes(this.placeAt(cell)))
      .sort((a, b) => hexDistance(a, SANCTUARY) - hexDistance(b, SANCTUARY))[0];
    if (!near) return null;
    const [from, to] = [hexToWorld(hex), hexToWorld(near)];
    const bend = (noise(hex.q * 3.7, hex.r * 5.3) - 0.5) * 0.5;
    const middle = { x: (from.x + to.x) / 2 + (to.z - from.z) * bend, z: (from.z + to.z) / 2 + (from.x - to.x) * bend };
    return [[from.x, from.z], [middle.x, middle.z], [to.x, to.z]];
  }
}
