import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { contrast, gradientOf, weightOf } from './drawings.ts';

const css = readFileSync(new URL('../src/ui/tenkaku.css', import.meta.url), 'utf8');
const ruleOf = (selector: string): string => new RegExp(`^${selector.replace(/[.[\]()*+?^$|\\]/g, '\\$&')} \\{([^}]*)\\}`, 'm').exec(css)![1]!;

describe('the look of Tenkaku', () => {
  it.each([['.tower-floor'], ['.tower-floor.is-won'], ['.tower-floor:disabled']])('the numbers of %s stay readable', (selector) => {
    const rule = ruleOf(selector);
    const ink = /(?:^|;)\s*color: (#[0-9a-f]{6})/.exec(rule)![1]!;
    const background = /background: ([^;]+)/.exec(rule)![1]!;
    for (const [wood] of background.matchAll(/#[0-9a-f]{6}/g)) expect(contrast(ink, wood)).toBeGreaterThanOrEqual(4.5);
  });

  it('the word Boss stays readable on lit and closed windows', () => {
    for (const [ink, wood] of [['#7a160d', '#e59a34'], ['#ffc3a4', '#6a4226']] as const) {
      expect(css).toContain(ink);
      expect(css).toContain(wood);
      expect(contrast(ink, wood)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('the roof is light, and the name of the land readable on it', () => {
    expect(weightOf('tower-roof')).toBeLessThan(4096);
    for (const colour of gradientOf('tower-roof', 'r')) expect(contrast('#ffffff', colour)).toBeGreaterThanOrEqual(4.5);
  });
});
