import { CHALLENGE_EXPERIENCE, describeCard, effortOf, FLOORS, hexDistance, rewardFor, sameHex, SANCTUARY, STARTING_TEAM, teamSize } from '@ryujin/sim';
import type { Card, DailyEvent, Hex } from '@ryujin/sim';
import type { Friend, Player } from '@ryujin/server/protocol';
import type { MapSight } from '../scene/map-sight.ts';
import { biomeTexts, challengeTexts, effortTexts, eventTexts, noticeOf, ruleTexts } from './cards.ts';
import { createButton, element, setLabel, setText } from './dom.ts';
import { advances, askedDifficulty } from './quest-texts.ts';
import { formatCount } from './summon-texts.ts';
import { climbedBy } from './tenkaku-texts.ts';

const TAP_DISTANCE = 10;

export class Atlas {
  private readonly map: MapSight;
  private readonly canvas: HTMLCanvasElement;
  private readonly sheet = element('sheet');
  private readonly measure: () => void;
  private readonly fingers = new Map<number, { x: number; y: number }>();
  private card: Card | null = null;
  private shown: Hex | null = null;
  private events = '';
  private next: Hex = SANCTUARY;
  private rank = 1;
  private team = STARTING_TEAM;
  private travelled = 0;
  private player: Player | null = null;

  constructor(map: MapSight, canvas: HTMLCanvasElement, explore: (card: Card) => void, measure: () => void) {
    this.map = map;
    this.canvas = canvas;
    this.measure = measure;
    element('explore').addEventListener('click', () => this.card && explore(this.card));
    element('sheet-close').addEventListener('click', () => this.close());
    element('map-next').addEventListener('click', () => {
      this.lead(this.next);
      element('explore').focus();
    });
    element('map-friends').addEventListener('click', () => this.toggleFriends());
    canvas.addEventListener('pointerdown', (event) => this.touch(event));
    canvas.addEventListener('pointermove', (event) => this.slide(event));
    canvas.addEventListener('pointerup', (event) => this.lift(event));
    canvas.addEventListener('pointercancel', (event) => this.fingers.delete(event.pointerId));
    canvas.addEventListener('wheel', (event) => this.isShown() && this.map.zoomBy(event.deltaY > 0 ? 0.92 : 1.08), { passive: true });
  }

  get chosen(): Card | null {
    return this.card;
  }

  get advised(): Hex {
    return this.next;
  }

  private update(player: Player): void {
    this.player = player;
    this.rank = player.rank;
    this.team = Math.min(player.dragons.length, teamSize(player.rank));
    setText(element('map-name'), player.name);
    setText(element('map-rank'), `niveau ${player.rank}`);
    setText(element('map-shards'), formatCount(player.shards));
    setText(element('map-tenkaku').querySelector('b')!, `${climbedBy(player).length}/${FLOORS}`);
    setLabel(element('map-tenkaku'), `Tenkaku, étages gagnés : ${climbedBy(player).length} sur ${FLOORS}`);
    const asked = askedDifficulty(player.quests);
    this.map.explore(player.won, player.rank, this.team, player.events, climbedBy(player), asked === 1 ? null : asked);
    const events = JSON.stringify(player.events);
    if (events === this.events) return;
    this.events = events;
    element('map-events').replaceChildren(...player.events.map((daily) => this.badgeOf(daily)));
  }

  private badgeOf({ hex, event }: DailyEvent): HTMLButtonElement {
    const badge = createButton('badge', () => this.lead(hex));
    const picture = Object.assign(document.createElement('img'), { src: `./events/${event}.webp`, alt: '', draggable: false });
    setLabel(badge, `${eventTexts[event].name}, difficulté ${hexDistance(hex, SANCTUARY)}`);
    badge.append(picture);
    return badge;
  }

  lead(hex: Hex): void {
    this.toggleFriends(false);
    this.choose(hex);
    this.map.glideTo(hex);
  }

  refresh(player: Player): void {
    this.update(player);
    if (this.shown && this.map.placeAt(this.shown) !== 'hidden') this.choose(this.shown);
  }

  keepInSight(): void {
    if (this.shown && !this.map.isInView(this.shown)) this.map.glideTo(this.shown);
  }

  open(player: Player, near: Hex | null, instantly: boolean, isChosen: boolean): void {
    this.close();
    this.update(player);
    const last = near ?? (player.won.length > 0 ? { q: player.won.at(-1)![0], r: player.won.at(-1)![1] } : { q: 0, r: 0 });
    const effort = (hex: Hex): number => Math.abs(describeCard(hex).difficulty - this.rank) * 2 + hexDistance(hex, last);
    const places = this.map.openPlaces();
    const counting = places.filter((hex) => advances(player.quests, describeCard(hex)));
    const choices = counting.length > 0 ? counting : places;
    const isOpen = near !== null && this.map.placeAt(near) === 'open';
    this.next = isOpen ? near : choices.reduce((best, hex) => (effort(hex) < effort(best) ? hex : best), choices[0]!);
    if (isOpen && isChosen) {
      this.choose(near);
      return this.keepInSight();
    }
    this.map.glideTo(last, instantly);
    if (player.won.length > 0) this.map.glideTo(this.next);
  }

  welcome(friends: readonly Friend[]): void {
    this.map.welcome(friends);
    element('map-friends').hidden = friends.length === 0;
    setText(element('map-friends').querySelector('b')!, String(friends.length));
    setLabel(element('map-friends'), friends.length > 1 ? `${friends.length} amis` : '1 ami');
    if (friends.length === 0 || !this.player) return this.toggleFriends(false);
    const { name, rank, won } = this.player;
    const last = won.at(-1);
    const self: Friend = { name: `${name} (toi)`, rank, hex: last ? { q: last[0], r: last[1] } : SANCTUARY };
    element('friends').replaceChildren(...[self, ...friends].map((friend) => this.rowOf(friend)));
  }

  private rowOf({ name, rank, hex }: Friend): HTMLLIElement {
    const row = document.createElement('li');
    const button = document.createElement('button');
    const [who, where] = [document.createElement('strong'), document.createElement('span')];
    const difficulty = hex ? hexDistance(hex, SANCTUARY) : 0;
    button.type = 'button';
    button.disabled = !hex;
    setText(who, name);
    setText(where, `Niveau ${rank}, ${difficulty > 0 ? `difficulté ${difficulty}` : 'au sanctuaire'}`);
    button.append(who, where);
    button.addEventListener('click', () => {
      this.toggleFriends(false);
      if (hex) this.visit(name, hex);
    });
    row.append(button);
    return row;
  }

  private visit(name: string, hex: Hex): void {
    if (this.map.placeAt(hex) !== 'hidden') this.choose(hex);
    else {
      this.map.select(null);
      this.card = null;
      this.describe(name, `Terres de difficulté ${hexDistance(hex, SANCTUARY)}, cachées par la brume. Explore jusqu’ici pour les voir.`);
      this.show(hex);
    }
    this.map.glideTo(hex);
  }

  private show(hex: Hex): void {
    this.shown = hex;
    this.sheet.dataset['place'] = this.map.placeAt(hex);
    this.sheet.hidden = false;
    this.measure();
  }

  private close(): void {
    this.shown = null;
    this.card = null;
    this.map.select(null);
    this.sheet.hidden = true;
    this.measure();
  }

  toggleFriends(shown = element('friends').hidden): void {
    element('friends').hidden = !shown;
    element('map-friends').setAttribute('aria-expanded', String(shown));
  }

  choose(hex: Hex): void {
    const place = this.map.placeAt(hex);
    if (place === 'hidden') return this.close();
    this.map.select(hex);
    this.card = place === 'open' ? this.map.cardAt(hex) : null;
    if (place === 'home') this.describe('Ton sanctuaire', 'Gagne les cartes qui l’entourent pour dévoiler le monde. Au-dessus s’élève Tenkaku, la tour où tu combats avec tes amis.');
    if (place === 'won') this.describe('Carte gagnée', 'Tes dragons gardent cet endroit. Explore plus loin.');
    if (place === 'far') this.describe(this.nameFromAfar(describeCard(hex)), 'Gagne une carte voisine pour y accéder.');
    if (this.card) this.describeCard(this.card);
    this.show(hex);
  }

  private nameFromAfar({ biome, den }: Card): string {
    return den ? biomeTexts[biome].den.name : biomeTexts[biome].unknown;
  }

  private describe(title: string, note: string): void {
    setText(element('sheet-title'), title);
    setText(element('sheet-note'), note);
    setText(element('sheet-level'), '');
  }

  private describeCard(card: Card): void {
    const { difficulty, biome, rule, challenge, event } = card;
    const effort = effortOf(difficulty, this.rank, this.team);
    const reward = rewardFor(card, false);
    const { name, advice } = noticeOf(card);
    const { ground } = biomeTexts[biome];
    this.describe(name, effort === 'brutal' ? `${advice} Gagne d’abord des niveaux sur des cartes plus proches.` : advice);
    element('sheet-level').dataset['effort'] = effort;
    setText(element('sheet-level'), `Difficulté ${difficulty} : ${effortTexts[effort]}`);
    element('sheet-event').hidden = event === null;
    if (event) {
      setText(element('sheet-event-name'), `${eventTexts[event].name}, jusqu’à minuit`);
      setText(element('sheet-event-effect'), eventTexts[event].effect(biome));
    }
    element('sheet-rule').hidden = rule === null;
    if (rule) {
      setText(element('sheet-rule-name'), ruleTexts[rule].name);
      setText(element('sheet-rule-effect'), ruleTexts[rule].effect);
    }
    element('sheet-ground').hidden = ground === null;
    if (ground) {
      setText(element('sheet-ground-name'), ground.name);
      setText(element('sheet-ground-effect'), ground.brief);
    }
    setText(element('sheet-challenge'), challengeTexts[challenge]);
    setText(element('sheet-bonus'), `(+${CHALLENGE_EXPERIENCE} % d’expérience)`);
    setText(element('sheet-experience'), `+${reward.experience}`);
    setText(element('sheet-shards'), `+${reward.shards}`);
    element('sheet-quests').hidden = !this.player || !advances(this.player.quests, card);
  }

  private isShown(): boolean {
    return document.body.dataset['screen'] === 'map';
  }

  private touch(event: PointerEvent): void {
    if (!this.isShown()) return;
    this.toggleFriends(false);
    this.canvas.setPointerCapture(event.pointerId);
    this.fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    this.travelled = this.fingers.size === 1 ? 0 : TAP_DISTANCE + 1;
  }

  private slide(event: PointerEvent): void {
    const before = this.fingers.get(event.pointerId);
    if (!before || !this.isShown()) return;
    const now = { x: event.clientX, y: event.clientY };
    if (this.fingers.size === 2) {
      const other = [...this.fingers].find(([id]) => id !== event.pointerId)![1];
      const old = Math.hypot(before.x - other.x, before.y - other.y);
      if (old > 0) this.map.zoomBy(Math.hypot(now.x - other.x, now.y - other.y) / old);
      this.map.drag((now.x - before.x) / 2, (now.y - before.y) / 2);
    } else {
      this.travelled += Math.hypot(now.x - before.x, now.y - before.y);
      if (this.travelled > TAP_DISTANCE) this.map.drag(now.x - before.x, now.y - before.y);
    }
    if (this.shown && this.travelled > TAP_DISTANCE) this.close();
    this.fingers.set(event.pointerId, now);
  }

  private lift(event: PointerEvent): void {
    if (!this.fingers.delete(event.pointerId) || !this.isShown() || this.travelled > TAP_DISTANCE) return;
    const hex = this.map.hexAt(event.clientX, event.clientY);
    if (!hex) return;
    if (this.shown && sameHex(this.shown, hex)) return this.close();
    this.choose(hex);
    this.keepInSight();
  }
}
