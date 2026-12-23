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
  kazan: 'magma',
  inazuma: 'storm',
  shikkoku: 'shadow',
  kodama: 'spirit',
  suigin: 'mercury',
  ryusei: 'comet',
  gaikotsu: 'soul',
  nichirin: 'sun',
  kurayami: 'void',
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
  kazan: 'Crache une boule de magma. Toutes les 12 secondes, une éruption jaillit sous tous les ennemis à sa portée.',
  inazuma: 'Son éclair saute sur 5 ennemis, avec 15 % de dégâts en moins à chaque saut.',
  shikkoku: 'Achève l’ennemi qu’il frappe s’il lui reste moins de 12 % de vie, sauf le boss.',
  kodama: 'Chaque ennemi vaincu à sa portée donne 1 énergie de plus, s’il en donnait déjà.',
  suigin: 'Ses 3 têtes attaquent 3 ennemis à la fois.',
  ryusei: 'Fait tomber 5 météores sur le plus gros groupe à sa portée.',
  gaikotsu: 'Relève un ennemi vaincu à sa portée : pendant 6 secondes, il remonte le chemin et blesse les autres. Pas les colosses ni le boss.',
  nichirin: 'Son rayon gagne 10 % de dégâts par seconde sur la même cible, jusqu’à les doubler.',
  kurayami: 'Frappe partout sur la carte. Toutes les 25 secondes, il ramène tous les ennemis de 3 cases, sauf le boss.',
};

export const cellsText = (cells: number): string => (cells === Infinity ? 'toute la carte' : `${cells} case${cells > 1 ? 's' : ''}`);

export const powerTexts: Readonly<Record<DragonId, (range: number) => string>> = {
  okibi: (range) => `Embrase tous les ennemis à ${cellsText(range)} ou moins.`,
  shizuku: (range) => `Inonde les ennemis à ${cellsText(range)} ou moins et les ralentit de 80 % pendant 4 secondes.`,
  hibana: () => 'Foudroie les 8 ennemis les plus avancés, où qu’ils soient.',
  ishigaki: (range) => `Dresse un mur qui bloque les ennemis au sol à ${cellsText(range)} ou moins pendant 4 secondes.`,
  wakaba: () => 'Couvre de ronces les 8 cases de chemin les plus proches pendant 6 secondes.',
  hayate: (range) => `Repousse de 3 cases les ennemis à ${cellsText(range)} ou moins.`,
  tsurara: (range) => `Gèle les ennemis à ${cellsText(range)} ou moins pendant 3 secondes.`,
  dokunuma: (range) => `Empoisonne à fond les ennemis à ${cellsText(range)} ou moins pendant 8 secondes.`,
  kurogane: (range) => `Blesse et étourdit 1,5 seconde les ennemis à ${cellsText(range)} ou moins.`,
  tsukikage: () => 'Tous tes dragons attaquent 2 fois plus vite pendant 6 secondes.',
  sango: () => 'Une vague remonte tout le chemin et frappe les ennemis au sol.',
  kazan: (range) => `Recouvre de lave le chemin à ${cellsText(range)} ou moins pendant 8 secondes.`,
  inazuma: () => '20 éclairs frappent des ennemis au hasard sur toute la carte.',
  shikkoku: () => 'Achève tous les ennemis de la carte qui ont moins de 30 % de vie, sauf le boss.',
  kodama: () => 'Les ennemis vaincus donnent 2 fois plus d’énergie pendant 8 secondes.',
  suigin: () => 'Ses 3 têtes attaquent 3 fois plus vite pendant 6 secondes.',
  ryusei: () => 'Une comète écrase l’endroit le plus rempli de la carte.',
  gaikotsu: () => 'Relève les 10 derniers ennemis vaincus pendant 10 secondes.',
  nichirin: () => 'Son rayon balaie toute la carte et frappe tous les ennemis.',
  kurayami: () => 'Aspire tous les ennemis vers un même point et les blesse. Le boss ne bouge pas.',
};

export const groundOf = (dragon: DragonId): string => (dragons[dragon].holds ? 'une case du chemin' : 'une case d’herbe');
