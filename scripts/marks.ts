export type Range = readonly [number, number];

export interface Tint {
  hue?: Range;
  saturation?: Range;
  value?: Range;
  strength: number;
}

export interface Marks {
  stars: Tint[];
  glow: Tint[];
}

const SOFT_HUE = 12;

const ramp = ([from, to]: Range, value: number): number => Math.min(1, Math.max(0, (value - from) / (to - from)));

function hueOf(r: number, g: number, b: number, top: number, spread: number): number {
  if (spread === 0) return 0;
  const sector = top === r ? (g - b) / spread : top === g ? 2 + (b - r) / spread : 4 + (r - g) / spread;
  return (sector * 60 + 360) % 360;
}

function within([from, to]: Range, hue: number): number {
  const half = (to - from) / 2;
  const away = Math.abs(((hue - from - half + 540) % 360) - 180);
  return ramp([half + SOFT_HUE, half], away);
}

function strongest(tints: Tint[], r: number, g: number, b: number): number {
  const top = Math.max(r, g, b);
  const spread = top - Math.min(r, g, b);
  const hue = hueOf(r, g, b, top, spread);
  return tints.reduce((most, tint) => Math.max(most, tint.strength * (tint.hue ? within(tint.hue, hue) : 1) * (tint.saturation ? ramp(tint.saturation, top && spread / top) : 1) * (tint.value ? ramp(tint.value, top) : 1)), 0);
}

export function markPixels(pixels: Uint8Array, side: number, size: number, { stars, glow }: Marks): Uint8Array {
  const marked = new Uint8Array(size * size * 4);
  const step = side / size;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let [star, light] = [0, 0];
    for (let j = 0; j < step; j++) for (let i = 0; i < step; i++) {
      const at = ((y * step + j) * side + x * step + i) * 4;
      const [r, g, b] = [pixels[at]! / 255, pixels[at + 1]! / 255, pixels[at + 2]! / 255];
      star += strongest(stars, r, g, b);
      light += strongest(glow, r, g, b);
    }
    marked.set([Math.round((255 * star) / step ** 2), Math.round((255 * light) / step ** 2), 0, 255], (y * size + x) * 4);
  }
  return marked;
}
