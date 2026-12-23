import type { Mesh } from './charts.ts';

export interface Skin extends Mesh {
  uv: Float32Array;
}

export interface Picture {
  pixels: Uint8Array;
  side: number;
}

const CELLS = 256;
const FACING = 0.25;
const REACH = 24;

export class Surface {
  private readonly skin: Skin;
  private readonly picture: Picture;
  private readonly normals: Float32Array;
  private readonly middles: Float32Array;
  private readonly starts: Uint32Array;
  private readonly sorted: Uint32Array;
  private readonly low: [number, number, number];
  private readonly cell: number;

  constructor(skin: Skin, picture: Picture) {
    this.skin = skin;
    this.picture = picture;
    const { position, index } = skin;
    const count = index.length / 3;
    const [low, high] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
    for (let i = 0; i < position.length; i++) {
      low[i % 3] = Math.min(low[i % 3]!, position[i]!);
      high[i % 3] = Math.max(high[i % 3]!, position[i]!);
    }
    this.low = [low[0]!, low[1]!, low[2]!];
    this.cell = (Math.max(...high.map((v, axis) => v - low[axis]!)) * 1.0001) / CELLS;
    this.normals = new Float32Array(count * 3);
    this.middles = new Float32Array(count * 3);
    this.starts = new Uint32Array(CELLS ** 3 + 1);
    this.sorted = new Uint32Array(count);
    const homes = new Uint32Array(count);
    for (let t = 0; t < count; t++) {
      const [a, b, c] = [index[t * 3]! * 3, index[t * 3 + 1]! * 3, index[t * 3 + 2]! * 3];
      const [ux, uy, uz] = [position[b]! - position[a]!, position[b + 1]! - position[a + 1]!, position[b + 2]! - position[a + 2]!];
      const [vx, vy, vz] = [position[c]! - position[a]!, position[c + 1]! - position[a + 1]!, position[c + 2]! - position[a + 2]!];
      const [nx, ny, nz] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
      const size = Math.hypot(nx, ny, nz) || 1;
      this.normals[t * 3] = nx / size;
      this.normals[t * 3 + 1] = ny / size;
      this.normals[t * 3 + 2] = nz / size;
      for (let axis = 0; axis < 3; axis++) this.middles[t * 3 + axis] = (position[a + axis]! + position[b + axis]! + position[c + axis]!) / 3;
      homes[t] = this.home(this.middles[t * 3]!, 0) + this.home(this.middles[t * 3 + 1]!, 1) * CELLS + this.home(this.middles[t * 3 + 2]!, 2) * CELLS * CELLS;
      this.starts[homes[t]! + 1]!++;
    }
    for (let i = 0; i < CELLS ** 3; i++) this.starts[i + 1]! += this.starts[i]!;
    const next = this.starts.slice();
    for (let t = 0; t < count; t++) this.sorted[next[homes[t]!]!++] = t;
  }

  private home(value: number, axis: number): number {
    return Math.min(CELLS - 1, Math.max(0, Math.floor((value - this.low[axis]!) / this.cell)));
  }

  private closest(x: number, y: number, z: number, nx: number, ny: number, nz: number, facing: number): number {
    const { normals, middles, starts, sorted } = this;
    const [cx, cy, cz] = [this.home(x, 0), this.home(y, 1), this.home(z, 2)];
    let [best, distance, last] = [-1, Infinity, REACH];
    for (let ring = 0; ring <= last; ring++) {
      for (let k = Math.max(0, cz - ring); k <= Math.min(CELLS - 1, cz + ring); k++) {
        for (let j = Math.max(0, cy - ring); j <= Math.min(CELLS - 1, cy + ring); j++) {
          const step = Math.abs(k - cz) === ring || Math.abs(j - cy) === ring ? 1 : Math.max(1, ring * 2);
          for (let i = cx - ring; i <= cx + ring; i += step) {
            if (i < 0 || i >= CELLS) continue;
            const cell = i + j * CELLS + k * CELLS * CELLS;
            for (let at = starts[cell]!; at < starts[cell + 1]!; at++) {
              const t = sorted[at]! * 3;
              const away = (middles[t]! - x) ** 2 + (middles[t + 1]! - y) ** 2 + (middles[t + 2]! - z) ** 2;
              if (away >= distance || normals[t]! * nx + normals[t + 1]! * ny + normals[t + 2]! * nz < facing) continue;
              [best, distance] = [t / 3, away];
            }
          }
        }
      }
      if (best >= 0) last = Math.min(last, Math.ceil(Math.sqrt(distance) / this.cell));
    }
    return best;
  }

  paint(x: number, y: number, z: number, nx: number, ny: number, nz: number, out: Uint8Array, at: number): void {
    const facing = this.closest(x, y, z, nx, ny, nz, FACING);
    const triangle = facing >= 0 ? facing : this.closest(x, y, z, nx, ny, nz, -1);
    if (triangle < 0) return;
    const { position, index, uv } = this.skin;
    const [a, b, c] = [index[triangle * 3]!, index[triangle * 3 + 1]!, index[triangle * 3 + 2]!];
    const [ux, uy, uz] = [position[b * 3]! - position[a * 3]!, position[b * 3 + 1]! - position[a * 3 + 1]!, position[b * 3 + 2]! - position[a * 3 + 2]!];
    const [vx, vy, vz] = [position[c * 3]! - position[a * 3]!, position[c * 3 + 1]! - position[a * 3 + 1]!, position[c * 3 + 2]! - position[a * 3 + 2]!];
    const [px, py, pz] = [x - position[a * 3]!, y - position[a * 3 + 1]!, z - position[a * 3 + 2]!];
    const [uu, uv2, vv, pu, pv] = [ux * ux + uy * uy + uz * uz, ux * vx + uy * vy + uz * vz, vx * vx + vy * vy + vz * vz, px * ux + py * uy + pz * uz, px * vx + py * vy + pz * vz];
    const double = uu * vv - uv2 * uv2 || 1;
    const v = Math.max(0, (vv * pu - uv2 * pv) / double);
    const w = Math.max(0, (uu * pv - uv2 * pu) / double);
    const over = Math.max(1, v + w);
    const [sb, sc] = [v / over, w / over];
    const sa = 1 - sb - sc;
    this.sample(uv[a * 2]! * sa + uv[b * 2]! * sb + uv[c * 2]! * sc, uv[a * 2 + 1]! * sa + uv[b * 2 + 1]! * sb + uv[c * 2 + 1]! * sc, out, at);
  }

  private sample(u: number, v: number, out: Uint8Array, at: number): void {
    const { pixels, side } = this.picture;
    const [x, y] = [Math.min(side - 1.001, Math.max(0, u * side - 0.5)), Math.min(side - 1.001, Math.max(0, v * side - 0.5))];
    const [left, top] = [Math.floor(x), Math.floor(y)];
    const [right, down] = [x - left, y - top];
    const from = (top * side + left) * 4;
    for (let n = 0; n < 3; n++) {
      const upper = pixels[from + n]! * (1 - right) + pixels[from + 4 + n]! * right;
      const lower = pixels[from + side * 4 + n]! * (1 - right) + pixels[from + side * 4 + 4 + n]! * right;
      out[at + n] = Math.round(upper * (1 - down) + lower * down);
    }
    out[at + 3] = 255;
  }
}
