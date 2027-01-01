import { breedOf, CALLS_FOR_CHALLENGE, canCall, canUnleash, castingOf, CELL_LENGTH, challengeState, costOf, dragonOf, dragons, enemies, energyOf, fusionsOf, isCircle, isFlooded, isHighland, isScorched, isSheltered, isShoreOfLava, isStruck, POWERS_FOR_CHALLENGE, powerCostOf, powerRangeOf, rangeOf, rechargeOf, refundOf, seatOf, beatOf, sameHex, souls, spentBy, TICKS_PER_SECOND, ticksUntilSkill } from '@ryujin/sim';
import type { Battle, Biome, Card, ChallengeId, DragonId, EnemyKind, Fighter, Hex, PlacedDragon, PlacementCheck, PowerCheck, Roster, Seat, SoulId } from '@ryujin/sim';
import { abilityOf, cellsText, counted, elements, groundOf, powerTexts } from './bestiary.ts';
import { conditionOf } from './condition.ts';
import { challengeTexts, circleText, edgeText, enemyTexts, highlandText, rodText, ruleTexts, shoalText } from './cards.ts';
import { element, setLabel, setText, setVariable } from './dom.ts';
import { effectOf } from './soul-texts.ts';
import { showSoul } from './souls.ts';
import { ofName } from './tenkaku-texts.ts';

const counters: Partial<Record<ChallengeId, (battle: Battle) => string>> = {
  powerful: ({ stats }) => ` (${Math.min(stats.powers, POWERS_FOR_CHALLENGE)} sur ${POWERS_FOR_CHALLENGE})`,
  swift: ({ stats }) => ` (${Math.min(stats.calls, CALLS_FOR_CHALLENGE)} sur ${CALLS_FOR_CHALLENGE})`,
};

type Refusal = Exclude<PlacementCheck | PowerCheck, 'ok'>;

const idleTexts: Partial<Record<DragonId, string>> = {
  kitsunebi: 'Le chemin est déjà couvert de feux follets.',
  enishi: 'Il faut au moins 2 ennemis à relier.',
  kumo: 'Le chemin est déjà couvert de toiles.',
  renge: 'Aucun autre pouvoir n’a besoin d’être rechargé.',
  shikkoku: 'Aucun ennemi n’a moins de 30 % de sa vie.',
  gaikotsu: 'Aucun ennemi vaincu à relever.',
};

const refusals: Record<Refusal, string | ((dragon: DragonId, biome: Biome, source: DragonId) => string)> = {
  blocked: (dragon, biome) => `Pose ${dragons[dragon].name} sur ${groundOf(dragon, biome)} libre.`,
  energy: 'Pas assez d’énergie : bats des ennemis pour en gagner.',
  placed: 'Ce dragon est déjà posé.',
  absent: 'Pose d’abord ce dragon sur le terrain.',
  recharging: 'Ce pouvoir se recharge.',
  sealed: 'Son âme Démon scelle son pouvoir.',
  empty: (_dragon, _biome, source) => idleTexts[source] ?? 'Aucun ennemi à portée de ce pouvoir.',
  useless: (dragon) => (dragons[dragon].power.echoes ? 'Rien à rejouer : lance le pouvoir d’un autre dragon.' : `${dragons[dragon].name} a déjà sa dernière forme.`),
  held: 'Ce dragon est pris au filet : touche-le pour le libérer.',
};

type Halt = 'tide' | 'lava';

const halts: Record<Halt, string> = { tide: 'arrêté par la marée', lava: 'arrêté par la lave' };
const surprises: Record<Halt | 'lightning' | 'ambush', string> = {
  tide: 'Marée haute : les dragons posés sur le sable mouillé s’arrêtent 5 secondes.',
  lava: 'La lave passe : les dragons posés au bord du chemin s’arrêtent.',
  lightning: 'La foudre frappe ton dragon : il attaque 2 fois plus vite !',
  ambush: 'Des ennemis sortent de l’eau, au milieu du chemin !',
};

function haltOf(battle: Battle, placed: PlacedDragon): Halt | '' {
  const { level, tick } = battle;
  const { hex } = placed;
  if (isSheltered(battle, placed)) return '';
  if (isFlooded(level, hex, tick)) return 'tide';
  return isScorched(level, hex, tick) ? 'lava' : '';
}

type Newcomer = EnemyKind | keyof typeof surprises;

function introductionOf(newcomer: Newcomer): string | undefined {
  if (newcomer in surprises) return surprises[newcomer as keyof typeof surprises];
  const text = enemyTexts[newcomer as EnemyKind];
  return text && `${text.name} : ${text.trait}`;
}

function surprisesOf(battle: Battle): (keyof typeof surprises)[] {
  const { level, tick, dragons: placed, enemies: crowd } = battle;
  const halted = placed.map((dragon) => haltOf(battle, dragon)).filter((halt) => halt !== '');
  const isCharged = placed.some(({ hex }) => isStruck(level, hex, tick));
  const isAmbushed = level.spring !== undefined && crowd.some(({ born, progress }) => tick - born < 2 && progress > CELL_LENGTH * 2);
  return [...halted, ...(isCharged ? ['lightning' as const] : []), ...(isAmbushed ? ['ambush' as const] : [])];
}

const ONE_ROW = 4;
const RECHARGE_STEPS = 50;
const INTRODUCTION = 4000;

export interface HudActions {
  pause(): void;
  speed(): void;
  callWave(): void;
  unleash(dragon: Fighter): void;
  retreat(dragon: Fighter): void;
}

export class Hud {
  readonly dock = element('dock');
  private readonly cards = new Map<Fighter, HTMLButtonElement>();
  private readonly lives = element('lives');
  private readonly wave = element<HTMLButtonElement>('wave');
  private readonly energy = element('energy');
  private readonly toast = element('toast');
  private readonly details = element('details');
  private readonly boss = element('boss');
  private shownLives = 0;
  private toastTimer = 0;
  private inspected: Fighter | null = null;
  private seat: Seat = 0;
  private names: readonly string[] = [];
  private battle: Battle | null = null;
  private card: Card | null = null;
  private readonly introduced = new Set<Newcomer>();
  private readonly expected = new Set<Newcomer>();
  private introducedUntil = 0;

  constructor(actions: HudActions) {
    element('pause').addEventListener('click', () => actions.pause());
    element('speed').addEventListener('click', () => actions.speed());
    this.wave.addEventListener('click', () => actions.callWave());
    element('unleash').addEventListener('click', () => this.inspected && actions.unleash(this.inspected));
    element('retreat').addEventListener('click', () => this.inspected && actions.retreat(this.inspected));
  }

  prepare(card: Card | null, team: readonly Fighter[], worn: Roster<SoulId>, names: readonly string[] = []): void {
    this.card = card;
    this.names = names;
    this.expected.clear();
    this.seat = seatOf(team[0]!);
    this.field(team);
    for (const [id, button] of this.cards) showSoul(button.querySelector<HTMLElement>('.soul-badge')!, worn[id]);
    element('goals').hidden = !card;
    element('goal-rule').hidden = !card?.rule;
    if (card?.rule) setText(element('goal-rule'), ruleTexts[card.rule].name);
  }

  update(battle: Battle): void {
    this.battle = battle;
    setText(this.lives, String(battle.lives));
    if (battle.lives < this.shownLives) this.pulse(this.lives.parentElement!);
    this.shownLives = battle.lives;
    const callable = battle.wave > 0 && canCall(battle);
    this.wave.disabled = !callable;
    setText(this.wave, callable ? `Lancer la vague ${battle.wave + 1}` : battle.wave === 0 ? 'Prépare-toi' : `Vague ${battle.wave} sur ${battle.level.waves.length}`);
    this.introduce(battle);
    this.showBoss(battle);
    if (this.card) this.showChallenge(battle, this.card.challenge);
    setText(this.energy, String(battle.energy[this.seat] ?? 0));
    for (const [id, card] of this.cards) {
      const dragon = battle.dragons.find((d) => d.id === id);
      const placed = dragon !== undefined;
      const held = placed && dragon.held > 0;
      const dulled = placed && !held && dragon.dulled > 0;
      const { name, power } = dragonOf(id);
      const halt = placed && !held ? haltOf(battle, dragon) : '';
      const sealed = placed && canUnleash(battle, id) === 'sealed';
      const price = placed ? spentBy(battle, id) : costOf(battle, id);
      const returned = battle.returned.some((sent) => sent.dragon === id);
      const recharge = placed ? rechargeOf(battle, id) : 0;
      card.classList.toggle('is-placed', placed);
      card.classList.toggle('is-held', held);
      card.classList.toggle('is-dulled', dulled);
      card.dataset['halt'] = halt;
      card.classList.toggle('is-short', energyOf(battle, id) < price);
      card.classList.toggle('is-ready', returned || ['ok', 'empty'].includes(canUnleash(battle, id)));
      setVariable(card, '--recharge', String(Math.ceil((recharge / power.recharge) * RECHARGE_STEPS) / RECHARGE_STEPS));
      setText(card.querySelector<HTMLElement>('.card-timer')!, recharge > 0 ? String(Math.ceil(recharge / TICKS_PER_SECOND)) : '');
      setText(card.querySelector<HTMLElement>('.card-name')!, held ? 'Libérer' : sealed ? 'Scellé' : placed ? power.name : returned ? 'Reposer' : name);
      setText(card.querySelector<HTMLElement>('.card-cost b')!, String(price));
      const soul = battle.souls[id];
      const worn = soul ? `, âme ${souls[soul].name}` : '';
      setLabel(card, held ? `Libérer ${name} du filet` : sealed ? `Pouvoir de ${name} scellé${worn}` : placed ? `${power.name}, pouvoir de ${name}, coûte ${price} d’énergie${worn}${dulled ? ', ralenti par la fiole' : ''}${halt ? `, ${halts[halt]}` : ''}` : returned ? `Reposer ${name}, gratuit${worn}` : `${name}, coûte ${price} d’énergie${worn}`);
    }
    if (!this.inspected) return;
    const inspected = battle.dragons.find((d) => d.id === this.inspected);
    if (inspected) this.describe(battle, inspected);
    else this.inspect(null);
  }

  select(dragon: Fighter | null): void {
    for (const [id, card] of this.cards) card.classList.toggle('is-selected', id === dragon);
  }

  inspect(dragon: Fighter | null): void {
    this.inspected = dragon;
    this.details.hidden = !dragon;
    const placed = this.battle?.dragons.find((d) => d.id === dragon);
    if (!dragon || !this.battle || !placed) return;
    const breed = breedOf(dragon);
    this.details.dataset['element'] = elements[breed];
    const { level, ranks, fusions } = this.battle;
    const { name, power } = dragonOf(dragon);
    const fused = fusions[dragon] ?? 0;
    const soul = this.battle.souls[dragon];
    const owner = seatOf(dragon) === this.seat ? '' : ` ${ofName(this.names[seatOf(dragon)] ?? '')}`;
    setText(element('details-name'), `${name}${owner}, niveau ${ranks[dragon] ?? 1}${fused > 0 ? `, ${counted(fused, 'fusion')}` : ''}`);
    this.describe(this.battle, placed);
    element('details-soul').hidden = !soul;
    showSoul(element('details-badge'), soul);
    setText(element('details-effect'), soul ? `Âme ${souls[soul].name}\u00a0: ${effectOf(soul)}` : '');
    setText(element('details-power'), `${power.name}\u00a0: ${powerTexts[breed](powerRangeOf(level, dragon, placed.hex))}`);
    for (const order of ['unleash', 'retreat']) element(order).hidden = seatOf(dragon) !== this.seat;
    setText(element('unleash'), soul && souls[soul].sealed ? 'Pouvoir scellé' : `${power.name} (${power.coins ? 'tout' : powerCostOf(this.battle, dragon)})`);
    setText(element('retreat'), `Retirer (+${refundOf(this.battle, dragon)})`);
  }

  private describe(battle: Battle, placed: PlacedDragon): void {
    const { id, hex } = placed;
    setText(element('details-text'), `${abilityOf(breedOf(id), fusionsOf(battle, id))} Portée : ${cellsText(rangeOf(battle, id, hex))}. ${conditionOf(battle, placed)} ${this.bonusAt(hex)}`.trim());
  }

  showSpeed(speed: number, paused: boolean): void {
    setText(element('speed'), `×${speed}`);
    element('speed').setAttribute('aria-label', `Vitesse ×${speed}`);
    element('pause').classList.toggle('is-paused', paused);
    element('pause').setAttribute('aria-label', paused ? 'Reprendre' : 'Pause');
  }

  refuse(check: Refusal, dragon: Fighter): void {
    const text = refusals[check];
    const battle = this.battle!;
    this.say(typeof text === 'string' ? text : text(breedOf(dragon), battle.level.biome, breedOf(castingOf(battle, dragon)?.source ?? dragon)));
  }

  say(message: string, duration = 2200): void {
    window.clearTimeout(this.toastTimer);
    setText(this.toast, message);
    this.toast.classList.add('is-visible');
    if (duration > 0) this.toastTimer = window.setTimeout(() => this.hush(), duration);
  }

  hush(): void {
    this.toast.classList.remove('is-visible');
  }

  hint(hex: Hex): void {
    const text = this.bonusAt(hex);
    if (text) this.say(text, 1500);
  }

  private field(team: readonly Fighter[]): void {
    if (team.length === this.cards.size && team.every((id) => this.cards.has(id))) return;
    this.cards.clear();
    for (const id of team) this.cards.set(id, this.createCard(id));
    element('tray').replaceChildren(...this.cards.values());
    const cells = team.length + 1;
    this.dock.classList.toggle('is-tight', team.length > 3);
    this.dock.classList.toggle('is-double', team.length > ONE_ROW);
    this.dock.style.setProperty('--columns', String(team.length > ONE_ROW ? Math.ceil(cells / 2) : cells));
  }

  private createCard(id: Fighter): HTMLButtonElement {
    const breed = breedOf(id);
    const { name, cost } = dragons[breed];
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'card';
    card.dataset['dragon'] = id;
    card.dataset['element'] = elements[breed];
    card.innerHTML = `<img src="./portraits/${breed}.webp" alt="" draggable="false"><i class="card-recharge"></i><span class="card-timer"></span><span class="card-name">${name}</span><span class="card-cost"><i class="gem"></i><b>${cost}</b></span><i class="soul-badge"></i>`;
    return card;
  }

  private introduce(battle: Battle): void {
    for (const surprise of surprisesOf(battle)) this.expect(surprise);
    for (const { kind } of battle.enemies) this.expect(kind);
    const [next] = this.expected;
    if (!next || performance.now() < this.introducedUntil) return;
    this.expected.delete(next);
    this.introduced.add(next);
    this.introducedUntil = performance.now() + INTRODUCTION;
    this.say(introductionOf(next)!, INTRODUCTION);
  }

  private expect(newcomer: Newcomer): void {
    if (!this.introduced.has(newcomer) && introductionOf(newcomer)) this.expected.add(newcomer);
  }

  private showBoss(battle: Battle): void {
    const hunter = battle.enemies.find(({ kind }) => enemies[kind].steady);
    this.boss.hidden = !hunter;
    if (!hunter) return;
    const { net, vial, harpoon } = enemies[hunter.kind];
    const beat = beatOf(enemies[hunter.kind]);
    const skill = net ? 'Filet' : vial ? 'Fiole' : harpoon ? 'Harpon' : 'Armure';
    const name = enemyTexts[hunter.kind]?.name ?? '';
    setLabel(this.boss, name);
    setText(this.boss.querySelector('strong')!, name);
    setText(element('boss-net'), beat ? `${skill} dans ${Math.ceil(ticksUntilSkill(beat, battle.tick - hunter.born) / TICKS_PER_SECOND)} s` : 'Il vole');
    element('boss-bar').style.setProperty('--left', String(Math.max(0, hunter.health / hunter.maxHealth)));
  }

  private bonusAt(hex: Hex): string {
    if (!this.battle) return '';
    const { level } = this.battle;
    const ground = [
      ...(isCircle(level, hex) ? [circleText] : []),
      ...(isHighland(level, hex) ? [highlandText] : []),
      ...(level.shoals?.some((cell) => sameHex(cell, hex)) ? [shoalText] : []),
      ...(level.rods?.some((cell) => sameHex(cell, hex)) ? [rodText] : []),
      ...(isShoreOfLava(level, hex) ? [edgeText] : []),
    ];
    return ground.join(' ');
  }

  private showChallenge(battle: Battle, challenge: ChallengeId): void {
    const goal = element('goal-challenge');
    goal.dataset['state'] = challengeState(battle, challenge);
    setText(goal, `Défi : ${challengeTexts[challenge]}${counters[challenge]?.(battle) ?? ''}`);
  }

  private pulse(target: HTMLElement): void {
    target.classList.remove('is-hit');
    void target.offsetWidth;
    target.classList.add('is-hit');
  }
}
