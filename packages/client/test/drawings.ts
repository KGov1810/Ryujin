import { readFileSync, statSync } from 'node:fs';

const folder = new URL('../src/icons/', import.meta.url);

export const drawing = (name: string): string => readFileSync(new URL(`${name}.svg`, folder), 'utf8');
export const weightOf = (name: string): number => statSync(new URL(`${name}.svg`, folder)).size;

export function gradientOf(name: string, id: string): string[] {
  const gradient = new RegExp(`<linearGradient id="${id}".*?</linearGradient>`).exec(drawing(name))![0];
  return [...gradient.matchAll(/stop-color="(#[0-9a-f]{6})"/g)].map((stop) => stop[1]!);
}

function lightOf(colour: string): number {
  const [red, green, blue] = [1, 3, 5].map((at) => {
    const share = Number.parseInt(colour.slice(at, at + 2), 16) / 255;
    return share <= 0.03928 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red! + 0.7152 * green! + 0.0722 * blue!;
}

export function contrast(one: string, other: string): number {
  const [dark, bright] = [lightOf(one), lightOf(other)].sort((a, b) => a - b);
  return (bright! + 0.05) / (dark! + 0.05);
}
