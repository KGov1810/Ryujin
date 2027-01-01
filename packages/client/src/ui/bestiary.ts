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
  kinoko: 'leaf',
  kiba: 'shadow',
  tsurara: 'ice',
  dokunuma: 'venom',
  kurogane: 'iron',
  tsukikage: 'moon',
  sango: 'coral',
  sabi: 'iron',
  hotaru: 'sun',
  kumo: 'void',
  renge: 'coral',
  kazan: 'magma',
  inazuma: 'storm',
  shikkoku: 'shadow',
  kodama: 'spirit',
  kitsunebi: 'soul',
  tatsuko: 'leaf',
  ibuki: 'spirit',
  mogura: 'stone',
  taiko: 'sun',
  mamori: 'spirit',
  suigin: 'mercury',
  ryusei: 'comet',
  gaikotsu: 'soul',
  kagami: 'mercury',
  goshiki: 'storm',
  iai: 'iron',
  kogane: 'sun',
  nichirin: 'sun',
  kurayami: 'void',
  enishi: 'coral',
  toki: 'moon',
  suzaku: 'fire',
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
  kinoko: ({ spores }) => `Couvre sa cible de spores pendant ${secondsText(spores!.ticks)}. Si elle meurt, elles explosent sur les ennemis tout proches.`,
  kiba: ({ fresh }) => `Mord l’ennemi qui a le plus de vie, et lui fait ${fresh} % de dégâts en plus tant qu’il a plus de la moitié de sa vie.`,
  tsurara: ({ rhythm }) => `Une attaque sur 4 gèle la cible pendant ${secondsText(rhythm!.stun!)}.`,
  dokunuma: () => 'Éclabousse un groupe d’un poison de 4 secondes, qui se cumule 5 fois.',
  kurogane: () => 'Frappe tout autour de lui, traverse les boucliers et étourdit une demi-seconde.',
  tsukikage: ({ aura }) => `Les dragons à sa portée attaquent ${aura} % plus vite.`,
  sango: () => 'Son jet traverse tous les ennemis alignés.',
  sabi: ({ rust }) => `Chaque attaque ronge l’armure jusqu’à la détruire : ${counted(Math.ceil(BEARER_ARMOR / rust!.armor), 'coup')} pour un porte-bouclier, ${counted(Math.ceil(SHELL.hits / rust!.shell), 'coup')} pour un cuirassier.`,
  hotaru: ({ mark }) => `Marque sa cible pendant ${secondsText(mark!.ticks)} : tous les dragons lui font ${mark!.percent} % de dégâts en plus.`,
  kumo: ({ wisps }) => `Toutes les ${secondsText(wisps!.every!)}, tend une toile sur le chemin. Elle arrête ${secondsText(wisps!.hold!)} le premier ennemi au sol. ${wisps!.most} toiles au maximum.`,
  renge: ({ refreshes }) => `Les pouvoirs des dragons à ${cellsText(refreshes!.range)} ou moins d’elle se rechargent ${refreshes!.percent} % plus vite.`,
  kazan: () => 'Crache une boule de magma. Toutes les 12 secondes, une éruption jaillit sous tous les ennemis à sa portée.',
  inazuma: () => 'Son éclair saute sur 5 ennemis, avec 15 % de dégâts en moins à chaque saut.',
  shikkoku: ({ executes }) => `Achève l’ennemi qu’il frappe s’il lui reste moins de ${executes} % de vie, sauf le boss.`,
  kodama: ({ harvest }) => `Chaque ennemi vaincu à sa portée donne ${counted(harvest!, 'énergie')} de plus, s’il en donnait déjà.`,
  kitsunebi: ({ wisps }) => `Toutes les 4 secondes, pose sur le chemin un feu follet qui explose au premier ennemi au sol. ${wisps!.most} feux au maximum.`,
  tatsuko: ({ molts }) => `Arrive toute petite, puis grandit après ${molts!.middle.kills} et ${molts!.last.kills} ennemis vaincus à sa portée. Chaque forme frappe plus fort et plus loin. Si tu la retires, elle redevient petite.`,
  ibuki: ({ mends }) => `Rend 1 vie au sanctuaire tous les ${mends!.kills} ennemis vaincus à sa portée, ${mends!.most} au maximum par combat.`,
  mogura: ({ swallows }) => `Toutes les ${secondsText(swallows!.every)}, avale l’ennemi au sol le plus avancé et le recrache ${cellsText(swallows!.back / CELL_LENGTH)} en arrière. Pas les colosses, les Enragés ni le boss.`,
  taiko: ({ drums }) => `Toutes les ${drums!.every} attaques des dragons à ${cellsText(drums!.radius)} ou moins, son tambour blesse tous les ennemis à sa portée. Ses propres attaques comptent aussi.`,
  mamori: ({ shelters }) => `Les dragons à ${cellsText(shelters!)} ou moins de lui ne craignent plus les filets, les fioles, les harpons, la marée ni la lave. Il ne se protège pas lui-même.`,
  suigin: () => 'Ses 3 têtes attaquent 3 ennemis à la fois.',
  ryusei: () => 'Fait tomber 5 météores sur le plus gros groupe à sa portée.',
  gaikotsu: ({ haunting }) => `Relève un ennemi vaincu à sa portée : pendant ${secondsText(haunting!.ticks)}, il remonte le chemin et blesse les autres. Pas les colosses ni le boss.`,
  kagami: ({ mirrors }) => `Copie l’attaque du dragon le plus rare posé à côté de lui, à ${mirrors} % de ses dégâts. Il frappe toujours sa cible au moins aussi fort que seul.`,
  goshiki: ({ breaths }) => `Change de souffle à chaque attaque : le feu brûle, la glace ralentit, la foudre rebondit, le venin empoisonne, le vent repousse.${breaths!.mixed > 1 ? ` Il en mélange ${breaths!.mixed} à la fois.` : ''}`,
  iai: ({ cooldown }) => `Se concentre ${secondsText(cooldown + 1)}, puis donne un seul coup énorme à l’ennemi qui a le plus de vie. Il ignore l’armure.`,
  kogane: ({ hoards }) => `Fait ${hoards!.percent} % de dégâts en plus par énergie que tu gardes, jusqu’à ${hoards!.limit} %.`,
  nichirin: () => 'Son rayon gagne 10 % de dégâts par seconde sur la même cible, jusqu’à les doubler.',
  kurayami: ({ rhythm }) => `Frappe partout sur la carte. Toutes les 25 secondes, il ramène tous les ennemis de ${cellsText(rhythm!.push! / CELL_LENGTH)}, sauf le boss et les Enragés. Un colosse recule deux fois moins.`,
  enishi: ({ binds }) => `Relie les ${binds!.most} ennemis les plus avancés à sa portée. Quand l’un est frappé, les autres reçoivent ${binds!.share} % de ces dégâts, 2 fois par seconde au maximum.`,
  toki: ({ rewinds }) => `Toutes les ${secondsText(rewinds!.every)}, renvoie les ennemis à sa portée là où ils étaient ${secondsText(rewinds!.ticks)} plus tôt. Un boss recule deux fois moins, un Enragé pas du tout.`,
  suzaku: ({ revives }) => `Ses flammes brûlent 3 secondes. Une fois par combat, s’il est posé quand le sanctuaire tombe, il le relève avec ${counted(revives!, 'vie')}. Pas si c’est un boss qui l’a détruit.`,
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
  kinoko: (range) => `Couvre de spores tous les ennemis à ${cellsText(range)} ou moins pendant 6 secondes. Elles explosent plus fort que celles de ses attaques.`,
  kiba: (range) => `Mord très fort l’ennemi à ${cellsText(range)} ou moins qui a le plus de vie.`,
  tsurara: (range) => `Gèle les ennemis à ${cellsText(range)} ou moins pendant 3 secondes. ${resistance}`,
  dokunuma: (range) => `Ajoute 3 doses de poison aux ennemis à ${cellsText(range)} ou moins, pendant 5 secondes.`,
  kurogane: (range) => `Blesse et étourdit 1,5 seconde les ennemis à ${cellsText(range)} ou moins, puis 4 à 10 rochers leur retombent dessus. ${resistance}`,
  tsukikage: () => 'Tous tes dragons attaquent 2 fois plus vite pendant 6 secondes.',
  sango: () => 'Une vague remonte tout le chemin et frappe les ennemis au sol.',
  sabi: (range) => `Détruit l’armure des ennemis à ${cellsText(range)} ou moins, et les empêche d’en recevoir une pendant 8 secondes.`,
  hotaru: () => 'Marque tous les ennemis pendant 6 secondes : ils subissent 30 % de dégâts en plus. Un plongeur marqué ne se cache plus sous l’eau.',
  kumo: () => 'Tend 6 toiles de plus tout le long du chemin. Elles attendent les ennemis, même entre deux vagues.',
  renge: () => 'Avance de 6 secondes la recharge du pouvoir de tous les autres dragons.',
  kazan: (range) => `Recouvre de lave le chemin à ${cellsText(range)} ou moins pendant 8 secondes.`,
  inazuma: () => '20 éclairs frappent des ennemis au hasard sur toute la carte.',
  shikkoku: () => 'Achève tous les ennemis de la carte qui ont moins de 30 % de vie, sauf le boss.',
  kodama: () => 'Les ennemis vaincus donnent 2 fois plus d’énergie pendant 6 secondes.',
  kitsunebi: () => 'Pose 10 feux follets de plus tout le long du chemin. Ils attendent les ennemis, même entre deux vagues.',
  tatsuko: () => 'Prend sa dernière forme pendant 10 secondes.',
  ibuki: () => 'Le sanctuaire ne perd aucune vie pendant 5 secondes. Un boss passe quand même.',
  mogura: (range) => `Blesse les ennemis au sol à ${cellsText(range)} ou moins et les recrache 3 cases en arrière. ${resistance}`,
  taiko: () => 'Frappe 5 fois son tambour en 3 secondes.',
  mamori: () => 'Libère tous les dragons, puis les protège tous pendant 8 secondes, lui compris.',
  suigin: () => 'Ses 3 têtes attaquent 3 fois plus vite pendant 6 secondes.',
  ryusei: () => 'Une comète écrase l’endroit le plus rempli de la carte.',
  gaikotsu: () => 'Relève les 10 derniers ennemis vaincus pendant 10 secondes.',
  kagami: () => 'Rejoue le dernier pouvoir lancé par un autre dragon, à 60 % de sa force.',
  goshiki: (range) => `Lance ses cinq souffles à la fois sur tous les ennemis à ${cellsText(range)} ou moins. ${resistance}`,
  iai: (range) => `Donne un coup énorme à chaque ennemi à ${cellsText(range)} ou moins, en une seule fois. Il ignore l’armure.`,
  kogane: () => 'Dépense toute ton énergie, 10 au moins. Chaque énergie devient une pièce qui frappe un ennemi au hasard.',
  nichirin: () => 'Son rayon balaie toute la carte et frappe tous les ennemis.',
  kurayami: () => 'Aspire tous les ennemis vers un même point et les blesse. Le boss et les Enragés ne bougent pas, un colosse seulement à moitié.',
  enishi: () => 'Relie tous les ennemis de la carte pendant 6 secondes. Un boss ne reçoit que la moitié des dégâts partagés.',
  toki: () => `Arrête tous les ennemis de la carte pendant 4 secondes, et un boss pendant 2 secondes. ${resistance}`,
  suzaku: () => 'Brûle tous les ennemis de la carte pendant 5 secondes et rend 2 vies au sanctuaire.',
};

const soils: Readonly<Record<Biome, string>> = { forest: 'd’herbe', marsh: 'd’herbe', reef: 'de sable', volcano: 'de cendre', storm: 'd’herbe' };

export const groundOf = (dragon: DragonId, biome: Biome): string => `une case ${dragons[dragon].holds ? 'du chemin' : soils[biome]}`;
