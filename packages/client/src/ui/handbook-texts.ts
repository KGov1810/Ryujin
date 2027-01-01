import { biomeRules, CHALLENGE_EXPERIENCE, DAILY_SHARDS, describeFloor, dragons, EVENTS_PER_DAY, eventIds, FLOOR_SHARDS, FLOORS, floorsOf, forestEdge, FULL_DAY_SHARDS, FUSION_DAMAGE, fusionPrice, GROWTH_PER_RANK, lands, LEAST_PLAYERS, lowestRank, MAX_FUSIONS, MAX_RANK, MOST_PLAYERS, QUESTS_PER_DAY, recycledShards, shardsFor, shareOf, souls, SPINS_PER_SOUL, STARTING_TEAM, SUMMON_PRICE, teamSize, TICKS_PER_SECOND } from '@ryujin/sim';
import type { Biome, Effort, EnemyKind, RuleId } from '@ryujin/sim';
import { listed } from './bestiary.ts';
import { biomeTexts, circleText, edgeText, effortTexts, enemyTexts, eventTexts, highlandText, rodText, ruleTexts, shoalText } from './cards.ts';
import { bossOf } from './quest-texts.ts';
import { formatChance } from './soul-offers.ts';
import { effectOf, soulShelves } from './soul-texts.ts';
import { describeShards } from './summon-texts.ts';

export type ChapterId = 'battle' | 'map' | 'tower' | 'dragons' | 'souls' | 'quests';

export interface Topic {
  title: string;
  text: string;
  list?: readonly (readonly [name: string, text: string])[];
}

export interface Chapter {
  id: ChapterId;
  title: string;
  topics: readonly Topic[];
}

const biomes = Object.keys(biomeRules) as Biome[];
const recharges = Object.values(dragons).map(({ power }) => power.recharge / TICKS_PER_SECOND);
const prices = Array.from({ length: MAX_FUSIONS }, (_, fusions) => String(fusionPrice(fusions)));
const everywhere: readonly EnemyKind[] = ['glider', 'bearer', 'healer', 'colossus', 'berserker'];
const hues: Readonly<Record<Effort, string>> = { easy: 'Vert', fair: 'Jaune', hard: 'Orange', brutal: 'Rouge' };

const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

function pairOf(text: string): readonly [string, string] {
  const [name, effect] = text.split(' : ') as [string, string];
  return [name, capital(effect)];
}

const foeOf = (kind: EnemyKind): readonly [string, string] => [enemyTexts[kind]!.name, capital(enemyTexts[kind]!.trait)];

function landOf(biome: Biome): readonly [string, string] {
  const { name, ground } = biomeTexts[biome];
  return [name, ground ? `${ground.name}. ${capital(ground.effect)}` : 'Aucune particularité.'];
}

function floorsIn(biome: Biome): readonly [string, string] {
  const [first, last] = [floorsOf(biome)[0]!, floorsOf(biome).at(-1)!];
  return [biomeTexts[biome].name, `Étages ${first} à ${last}, difficulté ${describeFloor(first).difficulty} à ${describeFloor(last).difficulty}. Boss : ${bossOf(biome)}.`];
}

const crews = Array.from({ length: MOST_PLAYERS - LEAST_PLAYERS + 1 }, (_, i) => LEAST_PLAYERS + i);

export const chapters: readonly Chapter[] = [
  {
    id: 'battle',
    title: 'Combat',
    topics: [
      { title: 'Le but', text: `Des chasseurs suivent le chemin jusqu’à ton sanctuaire. Il a ${forestEdge.lives} vies. À zéro, la carte est perdue, mais tu peux la retenter.` },
      { title: 'Poser un dragon', text: `Glisse sa carte sur une case libre, à côté du chemin. ${dragons.ishigaki.name}, lui, se pose sur le chemin. Retirer un dragon te rend la moitié de ce qu’il a coûté.` },
      { title: 'L’énergie', text: 'Tu en gagnes en battant des ennemis. Elle sert à poser tes dragons, puis à lancer leurs pouvoirs.' },
      { title: 'Les pouvoirs', text: `Quand la carte d’un dragon posé brille, touche-la pour lancer son pouvoir. Il se recharge ensuite en ${Math.min(...recharges)} à ${Math.max(...recharges)} secondes.` },
      { title: 'Aller plus vite', text: 'Quand le bouton du haut devient doré, touche-le pour lancer la vague suivante en avance. « ×2 » double la vitesse du combat.' },
      { title: 'Les cases spéciales', text: 'Touche un dragon posé pour voir l’effet de sa case.', list: [highlandText, circleText, shoalText, edgeText, rodText].map(pairOf) },
      { title: 'Les ennemis à connaître', text: 'Sauf en forêt, chaque terre a aussi un ennemi à elle, présenté à sa première apparition.', list: everywhere.map(foeOf) },
    ],
  },
  {
    id: 'map',
    title: 'Carte du monde',
    topics: [
      { title: 'Avancer', text: 'Chaque tour est un combat. La gagner ouvre ses voisines, et une carte gagnée ne se rejoue pas. Plus tu t’éloignes du sanctuaire, plus c’est difficile.' },
      { title: 'Les couleurs', text: 'La couleur d’une tour compare sa difficulté à ton niveau.', list: (Object.keys(hues) as Effort[]).map((effort) => [hues[effort], `${capital(effortTexts[effort])}.`]) },
      { title: 'Les terres', text: `Il y en a ${biomes.length}, et chacune a son terrain.`, list: biomes.map(landOf) },
      { title: 'Les boss', text: `Une tanière cache le boss de sa terre. Le battre rapporte ${shardsFor(true)} éclats au lieu de ${shardsFor()}. S’il atteint le sanctuaire, tu perds.`, list: biomes.map((biome) => foeOf(biomeRules[biome].finale[0]!.enemy)) },
      { title: 'Les événements', text: `Chaque jour, ${EVENTS_PER_DAY} tours que tu peux atteindre en reçoivent un, jusqu’à minuit.`, list: eventIds.map((id) => [eventTexts[id].name, `${capital(eventTexts[id].gain)}.`]) },
      { title: 'Les règles', text: 'Certaines cartes en imposent une, écrite en violet sur leur fiche.', list: (Object.keys(ruleTexts) as RuleId[]).map((id) => [ruleTexts[id].name, ruleTexts[id].effect]) },
      { title: 'Les défis', text: `Ils sont facultatifs. Réussir celui d’une carte donne ${CHALLENGE_EXPERIENCE} % d’expérience en plus.` },
      { title: 'Tes amis', text: 'Un bouton en haut à droite de la carte montre leur niveau et jusqu’où ils sont allés.' },
    ],
  },
  {
    id: 'tower',
    title: 'Tenkaku',
    topics: [
      { title: 'La tour à plusieurs', text: `Défendez le même sanctuaire en direct, de ${LEAST_PLAYERS} à ${MOST_PLAYERS} joueurs, chacun sur son téléphone. Touche la tour ronde, à droite de la carte du monde.` },
      { title: 'Le salon', text: 'Choisis un étage et ouvre un salon, ou rejoins celui d’un ami. Chacun prend ses dragons et touche « Prêt ». Celui qui a ouvert le salon lance le combat.' },
      { title: 'Vos dragons', text: 'Plus vous êtes nombreux, moins chacun en prend. Un anneau de couleur montre à qui est chaque dragon.', list: crews.map((players) => [`${players} joueurs`, `${shareOf(players)} dragons chacun au plus.`]) },
      { title: 'Combattre ensemble', text: 'Chacun a son énergie, et un ennemi battu en donne à tout le monde. Seuls les bonus de Kodama et de l’âme Moisson restent à leur joueur. Tu ne commandes que tes dragons, mais tu peux libérer du filet celui d’un ami.' },
      { title: 'Décider ensemble', text: 'La vague suivante en avance et la vitesse ×2 demandent l’accord de tous. Il n’y a pas de pause : le combat continue pendant que tu ouvres le menu.' },
      { title: 'Les étages', text: `Il y en a ${FLOORS}. Gagner un étage ouvre le suivant. Avec un ami, tu peux aussi en rejoindre un plus haut.`, list: lands.map(floorsIn) },
      { title: 'Gagner un étage', text: `La première victoire donne ${FLOOR_SHARDS} éclats, et une âme scellée si l’étage a un boss. Le regagner ne donne que la moitié de l’expérience. Perdre ne coûte rien.` },
      { title: 'Une coupure', text: 'Tes dragons continuent d’attaquer sans toi, et tu reprends le combat dès ton retour. Même absent à la fin, tu reçois tes gains.' },
    ],
  },
  {
    id: 'dragons',
    title: 'Dragons',
    topics: [
      { title: 'Les niveaux', text: `À chaque victoire, ton équipe gagne la même expérience que toi. Un niveau donne ${GROWTH_PER_RANK} % de dégâts en plus, jusqu’au niveau ${MAX_RANK}. Un dragon laissé de côté ne reste jamais à plus de ${MAX_RANK - lowestRank(MAX_RANK)} niveaux du tien.` },
      { title: 'L’équipe', text: `Tu emmènes ${STARTING_TEAM} dragons au départ, puis 1 de plus tous les 10 niveaux, jusqu’à ${teamSize(MAX_RANK)}. Choisis-les avec « Équipe », sur la fiche d’une tour.` },
      { title: 'Invoquer', text: `Une invocation coûte ${SUMMON_PRICE} éclats et donne un dragon au hasard. Les chances sont fixes, sans garantie, et affichées sur la page « Invoquer ».` },
      { title: 'Fusionner', text: `Tes doublons renforcent un dragon, ${MAX_FUSIONS} fois au plus, depuis sa fiche dans la « Collection ». Il en faut ${listed(prices).replace(' et ', ', puis ')}. Chaque fusion donne ${FUSION_DAMAGE} % de dégâts en plus.` },
      { title: 'Doublons en trop', text: `Quand un dragon a tous ceux qu’il lui faut, les suivants deviennent tout de suite des éclats : de ${recycledShards.common} à ${recycledShards.legendary} selon sa rareté.` },
    ],
  },
  {
    id: 'souls',
    title: 'Âmes',
    topics: [
      { title: 'En trouver', text: `Chaque victoire a ${formatChance()} de chances de te donner une âme scellée. Ouvre-la dans « Mes âmes ».` },
      { title: 'L’équiper', text: 'Touche l’emplacement d’âme sur la fiche d’un dragon, dans la « Collection » ou dans « Équipe ». Un dragon n’en porte qu’une, et en changer est gratuit.' },
      { title: 'La recycler', text: `Une âme que personne ne porte se change en éclats dans « Mes âmes » : de ${recycledShards.common} à ${recycledShards.legendary} selon sa rareté.` },
      ...soulShelves.map(({ name, ids }): Topic => ({ title: name, text: '', list: ids.map((id) => [souls[id].name, effectOf(id)]) })),
    ],
  },
  {
    id: 'quests',
    title: 'Quêtes et partie',
    topics: [
      { title: 'Quêtes du jour', text: `Tu en as ${QUESTS_PER_DAY} jusqu’à minuit. Chacune donne ${describeShards(DAILY_SHARDS)}, et les finir toutes en donne ${FULL_DAY_SHARDS} de plus. Seules comptent les cartes du monde assez difficiles : une lanterne les signale sur la carte. Les étages de Tenkaku ne comptent pas.` },
      { title: 'Roue du jour', text: `Un tour gratuit par jour, depuis l’accueil : des éclats, de l’expérience, une âme ou un dragon. Chaque ${SPINS_PER_SOUL}e tour offre une âme en plus, même si tu sautes des jours.` },
      { title: 'Voyage et succès', text: 'Ces quêtes se font une seule fois. Elles sont payées dès que tu les finis, sans rien toucher.' },
      { title: 'Entraînement', text: `Essaie tous les dragons, toutes les âmes et les ${biomes.length} boss sur le terrain de ton choix. Tu n’y gagnes rien et tu n’y perds rien.` },
      { title: 'Changer de téléphone', text: 'Entre ton code de récupération dans « Retrouver ma partie ». Si tu l’as perdu, « Mon compte » t’en donne un nouveau, qui remplace l’ancien.' },
    ],
  },
];
