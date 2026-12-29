import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { contrast, gradientOf, weightOf } from './drawings.ts';

const css = readFileSync(new URL('../src/ui/tenkaku.css', import.meta.url), 'utf8');
const ruleOf = (selector: string): string => new RegExp(`^${selector.replace(/[.[\]()*+?^$|\\]/g, '\\$&')} \\{([^}]*)\\}`, 'm').exec(css)![1]!;
const inkOf = (selector: string): string => /(?:^|;)\s*color: (#[0-9a-f]{6})/.exec(ruleOf(selector))![1]!;
const woodsOf = (selector: string): string[] => /background: ([^;]+)/.exec(ruleOf(selector))![1]!.match(/#[0-9a-f]{6}/g)!;

describe('the look of Tenkaku', () => {
  it.each([['.tower-floor'], ['.tower-floor.is-won'], ['.tower-floor:disabled']])('the numbers of %s stay readable', (selector) => {
    const ink = inkOf(selector);
    for (const wood of woodsOf(selector)) expect(contrast(ink, wood)).toBeGreaterThanOrEqual(4.5);
  });

  it.each([['.tower-floor.is-won'], ['.tower-floor:disabled']])('the word Boss stays readable on %s', (selector) => {
    const ink = inkOf(`${selector} small`);
    for (const wood of woodsOf(selector)) expect(contrast(ink, wood)).toBeGreaterThanOrEqual(4.5);
  });

  it('the words of a wish stay readable on its plank', () => {
    const ink = inkOf('#wish');
    for (const wood of gradientOf('plank-fresh-2', 'w')) expect(contrast(ink, wood)).toBeGreaterThanOrEqual(4.5);
  });

  it('the roof is light, and the name of the land readable on it', () => {
    expect(weightOf('tower-roof')).toBeLessThan(4096);
    for (const colour of gradientOf('tower-roof', 'r')) expect(contrast('#ffffff', colour)).toBeGreaterThanOrEqual(4.5);
  });
});
