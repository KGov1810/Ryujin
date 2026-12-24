const DARKEST = 0.33;
const FADE_IN = 0.12;
const FADE_OUT = 0.6;

interface Dim {
  level: number;
  seconds: number;
  age: number;
}

const darknessOf = ({ level, seconds, age }: Dim): number => level * Math.min(1, age / Math.min(FADE_IN, seconds * 0.2), (seconds - age) / Math.min(FADE_OUT, seconds * 0.5));

export class Dimmer {
  private dims: Dim[] = [];
  private full: number[] = [];
  private readonly lights: readonly { intensity: number }[];

  constructor(lights: readonly { intensity: number }[]) {
    this.lights = lights;
  }

  get light(): number {
    return 1 - Math.max(0, ...this.dims.map(darknessOf));
  }

  keep(): void {
    this.full = this.lights.map(({ intensity }) => intensity);
    this.apply();
  }

  dim(level: number, seconds: number): void {
    this.dims.push({ level: Math.min(DARKEST, level), seconds, age: 0 });
  }

  clear(): void {
    this.dims = [];
    this.apply();
  }

  update(elapsed: number): void {
    if (this.dims.length === 0) return;
    for (const dim of this.dims) dim.age += elapsed;
    this.dims = this.dims.filter(({ age, seconds }) => age < seconds);
    this.apply();
  }

  private apply(): void {
    const share = this.light;
    this.lights.forEach((light, i) => (light.intensity = this.full[i]! * share));
  }
}
