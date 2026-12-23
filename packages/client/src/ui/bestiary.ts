import { dragons } from '@ryujin/sim';
import type { DragonId, Rarity } from '@ryujin/sim';
import type { Element } from './rouse.ts';

export const elements: Readonly<Record<DragonId, Element>> = {
  okibi: 'fire',
  shizuku: 'water',
  hibana: 'lightning',
  ishigaki: 'stone',
  wakaba: 'leaf',
  hayate: 'wind',
  tsurara: 'ice',
  dokunuma: 'venom',
  kurogane: 'iron',
  tsukikage: 'moon',
  sango: 'coral',
};

export const rarityTexts: Readonly<Record<Rarity, string>> = {
  common: 'commun',
  uncommon: 'peu commun',
  rare: 'rare',
  epic: 'épique',
  legendary: 'légendaire',
};

export const abilities: Readonly<Record<DragonId, string>> = {
  okibi: 'Souffle un cône de feu qui touche plusieurs ennemis et les brûle 3 secondes.',
  shizuku: 'Ses bulles ralentissent la cible de 25 % pendant 2 secondes.',
  hibana: 'Son éclair rebondit sur un deuxième ennemi proche.',
  ishigaki: 'Se pose sur le chemin, arrête 2 ennemis et frappe tous ceux qui l’entourent. Un colosse compte pour 2.',
  wakaba: 'Fait pousser des ronces qui blessent les ennemis au sol pendant 3 secondes.',
  hayate: 'Frappe vite et loin. Une attaque sur 5 repousse la cible d’une case.',
  tsurara: 'Une attaque sur 4 gèle la cible pendant 1 seconde.',
  dokunuma: 'Éclabousse un groupe d’un poison de 4 secondes, qui se cumule 5 fois.',
  kurogane: 'Frappe tout autour de lui, traverse les boucliers et étourdit une demi-seconde.',
  tsukikage: 'Les dragons à sa portée attaquent 15 % plus vite.',
  sango: 'Son jet traverse tous les ennemis alignés.',
};

export const powerTexts: Readonly<Record<DragonId, (range: number) => string>> = {
  okibi: (range) => `Embrase tous les ennemis à ${range} cases ou moins.`,
  shizuku: (range) => `Inonde les ennemis à ${range} cases ou moins et les ralentit de 80 % pendant 4 secondes.`,
  hibana: () => 'Foudroie les 8 ennemis les plus avancés, où qu’ils soient.',
  ishigaki: (range) => `Dresse un mur qui bloque les ennemis au sol à ${range} cases ou moins pendant 4 secondes.`,
  wakaba: () => 'Couvre de ronces les 8 cases de chemin les plus proches pendant 6 secondes.',
  hayate: (range) => `Repousse de 3 cases les ennemis à ${range} cases ou moins.`,
  tsurara: (range) => `Gèle les ennemis à ${range} cases ou moins pendant 3 secondes.`,
  dokunuma: (range) => `Empoisonne à fond les ennemis à ${range} cases ou moins pendant 8 secondes.`,
  kurogane: (range) => `Blesse et étourdit 1,5 seconde les ennemis à ${range} cases ou moins.`,
  tsukikage: () => 'Tous tes dragons attaquent 2 fois plus vite pendant 6 secondes.',
  sango: () => 'Une vague remonte tout le chemin et frappe les ennemis au sol.',
};

export const groundOf = (dragon: DragonId): string => (dragons[dragon].holds ? 'une case du chemin' : 'une case d’herbe');
