import { dragons, shardsFor, souls } from '@ryujin/sim';
import type { DragonId, SoulId } from '@ryujin/sim';
import { ofDragon } from './soul-offers.ts';

const richer = shardsFor(true) / shardsFor();

export const mapTexts = {
  world: 'Voici la carte du monde, la même pour tous tes amis. Au centre, ton sanctuaire. Glisse un doigt pour te déplacer, deux pour zoomer.',
  tower: 'Chaque tour est un combat. Gagne-la pour ouvrir ses voisines : une carte gagnée ne se rejoue pas.',
  mist: `Dans la brume se cachent d’autres terres et les tanières des boss. Battre un boss rapporte ${richer} fois plus d’éclats.`,
  events: 'Voici les événements du jour. Touche une icône pour aller à sa tour : elle rapporte plus que les autres, jusqu’à minuit.',
  level: 'Voici la fiche d’une tour. Sa couleur dit si elle est à ta portée : du vert, facile, au rouge, très difficile.',
  gains: 'Le défi est facultatif et donne plus d’expérience. Les éclats servent à invoquer d’autres dragons.',
  fight: 'Touche n’importe quelle tour pour ouvrir sa fiche. « Équipe » change tes dragons, et « Combattre » lance la bataille.',
} as const;

export const soulTexts = {
  found: (soul: SoulId, dragon: DragonId): string => `Voici ton âme ${souls[soul].name}. Elle ne sert que si un dragon la porte : donne-la à ${dragons[dragon].name}.`,
  slot: (dragon: DragonId): string => `Tu es dans ta Collection, sur la fiche ${ofDragon(dragon)}. Touche cet emplacement pour choisir son âme.`,
  worn: (soul: SoulId, dragon: DragonId): string => `${dragons[dragon].name} porte l’âme ${souls[soul].name} : elle agit dans tous ses combats. En changer est gratuit, ici ou avec « Équipe » avant un combat.`,
};

export const NEXT = 'Suivant';
export const START = 'C’est parti';
export const CHOOSE = 'Choisir';
export const DONE = 'Compris';
export const seeText = (dragon: DragonId): string => `Voir ${dragons[dragon].name}`;
