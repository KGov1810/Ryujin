import { CELL_LENGTH, dragons, enemies, fusedDragon, SHELL, TICKS_PER_SECOND } from '@ryujin/sim';
import type { Biome, DragonDefinition, DragonId, Rarity } from '@ryujin/sim';
import type { Element } from './rouse.ts';

export const elements: Readonly<Record<DragonId, Element>> = {
  okibi: 'fire',
  shizuku: 'water',
  hibana: 'lightning',
  ishigaki: 'stone',
  wakaba: 'leaf',
  hayate: 'wind',
  tsubame: 'wind',
  tsurara: 'ice',
  dokunuma: 'venom',
  kurogane: 'iron',
  tsukikage: 'moon',
  sango: 'coral',
  sabi: 'iron',
  hotaru: 'sun',
  kazan: 'magma',
  inazuma: 'storm',
  shikkoku: 'shadow',
  kodama: 'spirit',
  kitsunebi: 'soul',
  tatsuko: 'leaf',
  ibuki: 'spirit',
  suigin: 'mercury',
  ryusei: 'comet',
  gaikotsu: 'soul',
  kagami: 'mercury',
  nichirin: 'sun',
  kurayami: 'void',
  enishi: 'coral',
};

export const rarityTexts: Readonly<Record<Rarity, string>> = {
  common: 'commun',
  uncommon: 'peu commun',
  rare: 'rare',
  epic: 'épique',
  legendary: 'légendaire',
};

const conjunction = new Intl.ListFormat('fr');

export const listed = (names: readonly string[]): string => conjunction.format(names);

export const counted = (count: number, noun: string): string => `${String(count).replace('.', ',')} ${noun}${count >= 2 ? 's' : ''}`;

export const cellsText = (cells: number): string => (cells === Infinity ? 'toute la carte' : counted(cells, 'case'));

export const secondsText = (ticks: number): string => counted(ticks / TICKS_PER_SECOND, 'seconde');

const pushText = (push: number): string => (push === CELL_LENGTH ? 'd’une case' : `de ${cellsText(push / CELL_LENGTH)}`);

const BEARER_ARMOR = enemies.bearer.armor!;

const abilities: Readonly<Record<DragonId, (definition: DragonDefinition) => string>> = {
  okibi: () => 'Souffle un cône de feu qui touche plusieurs ennemis et les brûle 3 secondes.',
  shizuku: ({ slow }) => `Ses bulles ralentissent la cible de ${slow!.percent} % pendant 2 secondes.`,
  hibana: () => 'Son éclair rebondit sur un deuxième ennemi proche.',
  ishigaki: ({ holds }) => `Se pose sur le chemin, arrête ${holds} ennemis et frappe tous ceux qui l’entourent. Un colosse compte pour 2.`,
  wakaba: () => 'Fait pousser des ronces qui blessent les ennemis au sol pendant 3 secondes.',
  hayate: ({ rhythm }) => `Frappe vite et loin. Une attaque sur 5 repousse la cible ${pushText(rhythm!.push!)}.`,
  tsubame: ({ aloft }) => `Vise d’abord les ennemis volants et leur fait ${aloft} % de dégâts en plus.`,
  tsurara: ({ rhythm }) => `Une attaque sur 4 gèle la cible pendant ${secondsText(rhythm!.stun!)}.`,
  dokunuma: () => 'Éclabousse un groupe d’un poison de 4 secondes, qui se cumule 5 fois.',
  kurogane: () => 'Frappe tout autour de lui, traverse les boucliers et étourdit une demi-seconde.',
  tsukikage: ({ aura }) => `Les dragons à sa portée attaquent ${aura} % plus vite.`,
  sango: () => 'Son jet traverse tous les ennemis alignés.',
  sabi: ({ rust }) => `Chaque attaque ronge l’armure jusqu’à la détruire : ${counted(Math.ceil(BEARER_ARMOR / rust!.armor), 'coup')} pour un porte-bouclier, ${counted(Math.ceil(SHELL.hits / rust!.shell), 'coup')} pour un cuirassier.`,
  hotaru: ({ mark }) => `Marque sa cible pendant ${secondsText(mark!.ticks)} : tous les dragons lui font ${mark!.percent} % de dégâts en plus.`,
  kazan: () => 'Crache une boule de magma. Toutes les 12 secondes, une éruption jaillit sous tous les ennemis à sa portée.',
  inazuma: () => 'Son éclair saute sur 5 ennemis, avec 15 % de dégâts en moins à chaque saut.',
  shikkoku: ({ executes }) => `Achève l’ennemi qu’il frappe s’il lui reste moins de ${executes} % de vie, sauf le boss.`,
  kodama: ({ harvest }) => `Chaque ennemi vaincu à sa portée donne ${counted(harvest!, 'énergie')} de plus, s’il en donnait déjà.`,
  kitsunebi: ({ wisps }) => `Toutes les 4 secondes, pose sur le chemin un feu follet qui explose au premier ennemi au sol. ${wisps!.most} feux au maximum.`,
  tatsuko: ({ molts }) => `Arrive toute petite, puis grandit après ${molts!.middle.kills} et ${molts!.last.kills} ennemis vaincus à sa portée. Chaque forme frappe plus fort et plus loin. Si tu la retires, elle redevient petite.`,
  ibuki: ({ mends }) => `Rend 1 vie au sanctuaire tous les ${mends!.kills} ennemis vaincus à sa portée, ${mends!.most} au maximum par combat.`,
  suigin: () => 'Ses 3 têtes attaquent 3 ennemis à la fois.',
  ryusei: () => 'Fait tomber 5 météores sur le plus gros groupe à sa portée.',
  gaikotsu: ({ haunting }) => `Relève un ennemi vaincu à sa portée : pendant ${secondsText(haunting!.ticks)}, il remonte le chemin et blesse les autres. Pas les colosses ni le boss.`,
  kagami: ({ mirrors }) => `Copie l’attaque du dragon le plus rare posé à côté de lui, à ${mirrors} % de ses dégâts. Il frappe toujours sa cible au moins aussi fort que seul.`,
  nichirin: () => 'Son rayon gagne 10 % de dégâts par seconde sur la même cible, jusqu’à les doubler.',
  kurayami: ({ rhythm }) => `Frappe partout sur la carte. Toutes les 25 secondes, il ramène tous les ennemis de ${cellsText(rhythm!.push! / CELL_LENGTH)}, sauf le boss et les Enragés.`,
  enishi: ({ binds }) => `Relie les ${binds!.most} ennemis les plus avancés à sa portée. Quand l’un est frappé, les autres reçoivent ${binds!.share} % de ces dégâts, 2 fois par seconde au maximum.`,
};

export const abilityOf = (dragon: DragonId, fusions = 0): string => abilities[dragon](fusedDragon(dragon, fusions));

const resistance = 'Au total, un ennemi ne subit que 2 effets de ce genre, le second à moitié.';

export const powerTexts: Readonly<Record<DragonId, (range: number) => string>> = {
  okibi: (range) => `Embrase tous les ennemis à ${cellsText(range)} ou moins.`,
  shizuku: (range) => `Inonde les ennemis à ${cellsText(range)} ou moins et les ralentit de 80 % pendant 4 secondes. ${resistance}`,
  hibana: () => 'Foudroie les 8 ennemis les plus avancés, où qu’ils soient.',
  ishigaki: (range) => `Dresse un mur qui bloque les ennemis au sol à ${cellsText(range)} ou moins pendant 4 secondes. ${resistance}`,
  wakaba: () => 'Couvre de ronces les 8 cases de chemin les plus proches pendant 6 secondes.',
  hayate: (range) => `Repousse de 3 cases les ennemis à ${cellsText(range)} ou moins. ${resistance}`,
  tsubame: () => `Frappe et arrête 2 secondes tous les ennemis volants, ou les 3 ennemis les plus avancés s’il n’y en a pas. ${resistance}`,
  tsurara: (range) => `Gèle les ennemis à ${cellsText(range)} ou moins pendant 3 secondes. ${resistance}`,
  dokunuma: (range) => `Ajoute 3 doses de poison aux ennemis à ${cellsText(range)} ou moins, pendant 5 secondes.`,
  kurogane: (range) => `Blesse et étourdit 1,5 seconde les ennemis à ${cellsText(range)} ou moins, puis 4 à 10 rochers leur retombent dessus. ${resistance}`,
  tsukikage: () => 'Tous tes dragons attaquent 2 fois plus vite pendant 6 secondes.',
  sango: () => 'Une vague remonte tout le chemin et frappe les ennemis au sol.',
  sabi: (range) => `Détruit l’armure des ennemis à ${cellsText(range)} ou moins, et les empêche d’en recevoir une pendant 8 secondes.`,
  hotaru: () => 'Marque tous les ennemis pendant 6 secondes : ils subissent 30 % de dégâts en plus. Un plongeur marqué ne se cache plus sous l’eau.',
  kazan: (range) => `Recouvre de lave le chemin à ${cellsText(range)} ou moins pendant 8 secondes.`,
  inazuma: () => '20 éclairs frappent des ennemis au hasard sur toute la carte.',
  shikkoku: () => 'Achève tous les ennemis de la carte qui ont moins de 30 % de vie, sauf le boss.',
  kodama: () => 'Les ennemis vaincus donnent 2 fois plus d’énergie pendant 8 secondes.',
  kitsunebi: () => 'Pose 10 feux follets de plus tout le long du chemin. Ils attendent les ennemis, même entre deux vagues.',
  tatsuko: () => 'Prend sa dernière forme pendant 10 secondes.',
  ibuki: () => 'Le sanctuaire ne perd aucune vie pendant 5 secondes. Un boss passe quand même.',
  suigin: () => 'Ses 3 têtes attaquent 3 fois plus vite pendant 6 secondes.',
  ryusei: () => 'Une comète écrase l’endroit le plus rempli de la carte.',
  gaikotsu: () => 'Relève les 10 derniers ennemis vaincus pendant 10 secondes.',
  kagami: () => 'Rejoue le dernier pouvoir lancé par un autre dragon, à 60 % de sa force.',
  nichirin: () => 'Son rayon balaie toute la carte et frappe tous les ennemis.',
  kurayami: () => 'Aspire tous les ennemis vers un même point et les blesse. Le boss et les Enragés ne bougent pas.',
  enishi: () => 'Relie tous les ennemis de la carte pendant 6 secondes. Un boss ne reçoit que la moitié des dégâts partagés.',
};

const soils: Readonly<Record<Biome, string>> = { forest: 'd’herbe', marsh: 'd’herbe', reef: 'de sable', volcano: 'de cendre', storm: 'd’herbe' };

export const groundOf = (dragon: DragonId, biome: Biome): string => `une case ${dragons[dragon].holds ? 'du chemin' : soils[biome]}`;
