import { biomeRules, dragonIds, MAX_FUSIONS } from '@ryujin/sim';
import type { Biome, DragonId } from '@ryujin/sim';
import { describe, expect, it } from 'vitest';
import { abilityOf, cellsText, counted, groundOf } from '../src/ui/bestiary.ts';

const FUSIONS = Array.from({ length: MAX_FUSIONS + 1 }, (_, fusions) => fusions);

const plain: Partial<Record<DragonId, string>> = {
  shizuku: 'Ses bulles ralentissent la cible de 25 % pendant 2 secondes.',
  ishigaki: 'Se pose sur le chemin, arrête 2 ennemis et frappe tous ceux qui l’entourent. Un colosse compte pour 2.',
  hayate: 'Frappe vite et loin. Une attaque sur 5 repousse la cible d’une case.',
  tsurara: 'Une attaque sur 4 gèle la cible pendant 1 seconde.',
  tsukikage: 'Les dragons à sa portée attaquent 15 % plus vite.',
  tsubame: 'Vise d’abord les ennemis volants et leur fait 60 % de dégâts en plus.',
  sabi: 'Chaque attaque ronge l’armure jusqu’à la détruire : 5 coups pour un porte-bouclier, 2 coups pour un cuirassier.',
  hotaru: 'Marque sa cible pendant 3 secondes : tous les dragons lui font 10 % de dégâts en plus.',
  kitsunebi: 'Toutes les 4 secondes, pose sur le chemin un feu follet qui explose au premier ennemi au sol. 5 feux au maximum.',
  tatsuko: 'Arrive toute petite, puis grandit après 10 et 30 ennemis vaincus à sa portée. Chaque forme frappe plus fort et plus loin. Si tu la retires, elle redevient petite.',
  ibuki: 'Rend 1 vie au sanctuaire tous les 20 ennemis vaincus à sa portée, 5 au maximum par combat.',
  kagami: 'Copie l’attaque du dragon le plus rare posé à côté de lui, à 70 % de ses dégâts. Il frappe toujours sa cible au moins aussi fort que seul.',
  enishi: 'Relie les 4 ennemis les plus avancés à sa portée. Quand l’un est frappé, les autres reçoivent 35 % de ces dégâts, 2 fois par seconde au maximum.',
  shikkoku: 'Achève l’ennemi qu’il frappe s’il lui reste moins de 12 % de vie, sauf le boss.',
  kodama: 'Chaque ennemi vaincu à sa portée donne 1 énergie de plus, s’il en donnait déjà.',
  gaikotsu: 'Relève un ennemi vaincu à sa portée : pendant 6 secondes, il remonte le chemin et blesse les autres. Pas les colosses ni le boss.',
  kurayami: 'Frappe partout sur la carte. Toutes les 25 secondes, il ramène tous les ennemis de 3 cases, sauf le boss et les Enragés.',
};

const growing: [DragonId, string[]][] = [
  ['shizuku', ['25 %', '28 %', '31 %', '34 %', '37 %', '40 %']],
  ['ishigaki', ['2 ennemis', '2 ennemis', '2 ennemis', '3 ennemis', '3 ennemis', '4 ennemis']],
  ['hayate', ['d’une case', 'de 1,2 case', 'de 1,4 case', 'de 1,6 case', 'de 1,8 case', 'de 2 cases']],
  ['tsurara', ['1 seconde', '1,1 seconde', '1,2 seconde', '1,3 seconde', '1,4 seconde', '1,5 seconde']],
  ['tsukikage', ['15 %', '17 %', '19 %', '21 %', '23 %', '25 %']],
  ['tsubame', ['60 %', '72 %', '84 %', '96 %', '108 %', '120 %']],
  ['hotaru', ['10 %', '13 %', '16 %', '19 %', '22 %', '25 %']],
  ['kitsunebi', ['5 feux', '5 feux', '6 feux', '6 feux', '7 feux', '8 feux']],
  ['tatsuko', ['10 et 30', '10 et 28', '9 et 26', '8 et 23', '7 et 21', '6 et 18']],
  ['ibuki', ['20 ennemis', '19 ennemis', '17 ennemis', '16 ennemis', '14 ennemis', '12 ennemis']],
  ['kagami', ['70 %', '74 %', '78 %', '82 %', '86 %', '90 %']],
  ['enishi', ['4 ennemis', '4 ennemis', '4 ennemis', '5 ennemis', '5 ennemis', '6 ennemis']],
  ['shikkoku', ['12 %', '13 %', '14 %', '15 %', '16 %', '18 %']],
  ['kodama', ['1 énergie', '1 énergie', '1 énergie', '1 énergie', '1 énergie', '2 énergies']],
  ['gaikotsu', ['6 secondes', '6,8 secondes', '7,6 secondes', '8,4 secondes', '9,2 secondes', '10 secondes']],
  ['kurayami', ['3 cases', '3,4 cases', '3,8 cases', '4,2 cases', '4,6 cases', '5 cases']],
];

it('names the ground of each biome where a dragon goes', () => {
  expect((Object.keys(biomeRules) as Biome[]).map((biome) => groundOf('okibi', biome))).toEqual(['une case d’herbe', 'une case d’herbe', 'une case de sable', 'une case de cendre', 'une case d’herbe']);
  expect((Object.keys(biomeRules) as Biome[]).map((biome) => groundOf('ishigaki', biome))).toEqual(Array(5).fill('une case du chemin'));
});

describe('the ability of a dragon', () => {
  it('reads as before without fusions', () => {
    for (const [id, text] of Object.entries(plain)) expect(abilityOf(id as DragonId)).toBe(text);
  });

  it.each(growing)('follows the fusions of %s, and only changes that number', (id, numbers) => {
    expect(FUSIONS.map((fusions) => abilityOf(id, fusions))).toEqual(numbers.map((number) => plain[id]!.replace(numbers[0]!, number)));
  });

  it('counts the blows of Sabi needed for each armour', () => {
    const blows = FUSIONS.map((fusions) => abilityOf('sabi', fusions).match(/\d+ coup/g)!.map((text) => parseInt(text, 10)));
    expect(blows).toEqual([[5, 2], [5, 2], [4, 2], [4, 2], [3, 2], [3, 1]]);
  });

  it('stays the same for the dragons that only gain damage', () => {
    const others = dragonIds.filter((id) => !plain[id]);
    expect(others).toHaveLength(11);
    for (const id of others) expect(new Set(FUSIONS.map((fusions) => abilityOf(id, fusions))).size).toBe(1);
  });
});

it('writes a plural from two only, with a comma', () => {
  expect([counted(1, 'fusion'), counted(1.8, 'case'), counted(2, 'fusion')]).toEqual(['1 fusion', '1,8 case', '2 fusions']);
  expect([cellsText(1), cellsText(3), cellsText(Infinity)]).toEqual(['1 case', '3 cases', 'toute la carte']);
});
