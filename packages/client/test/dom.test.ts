import { expect, it } from 'vitest';
import { typeset } from '../src/ui/dom.ts';

it.each([
  ['+25 % d’expérience', '+25\u00a0% d’expérience'],
  ['Une âme scellée !', 'Une âme scellée\u00a0!'],
  ['Mes âmes : aucune ; « Fureur » ?', 'Mes âmes\u00a0: aucune\u00a0; «\u00a0Fureur\u00a0»\u00a0?'],
  ['Niveau 3, 20 sur 140 d’expérience', 'Niveau 3, 20 sur 140 d’expérience'],
])('never leaves a sign alone at the start of a line: %s', (text, expected) => {
  expect(typeset(text)).toBe(expected);
  expect(typeset(expected)).toBe(expected);
});
