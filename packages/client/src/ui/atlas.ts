import { CHALLENGE_EXPERIENCE, describeCard, effortOf, hexDistance, rewardFor } from '@ryujin/sim';
import type { Card, Hex } from '@ryujin/sim';
import type { Player } from '@ryujin/server/protocol';
import type { WorldMap } from '../scene/worldmap.ts';
import { challengeTexts, effortTexts, ruleTexts, threatTexts } from './cards.ts';
import { element, setText } from './dom.ts';

const TAP_DISTANCE = 10;

export class Atlas {
  private readonly map: WorldMap;
  private readonly fingers = new Map<number, { x: number; y: number }>();
  private card: Card | null = null;
  private rank = 1;
  private travelled = 0;

  constructor(map: WorldMap, canvas: HTMLCanvasElement, explore: (card: Card) => void) {
    this.map = map;
    element('explore').addEventListener('click', () => this.card && explore(this.card));
    canvas.addEventListener('pointerdown', (event) => this.touch(event));
    canvas.addEventListener('pointermove', (event) => this.slide(event));
    canvas.addEventListener('pointerup', (event) => this.lift(event));
    canvas.addEventListener('pointercancel', (event) => this.fingers.delete(event.pointerId));
    canvas.addEventListener('wheel', (event) => this.isShown() && this.map.zoomBy(event.deltaY > 0 ? 0.92 : 1.08), { passive: true });
  }

  private update(player: Player): void {
    this.rank = player.rank;
    setText(element('map-name'), `${player.name}, niveau ${player.rank}`);
    setText(element('map-shards'), String(player.shards));
    this.map.explore(player.won, player.rank);
  }

  refresh(player: Player): void {
    this.update(player);
    if (this.card) this.choose(this.card.hex);
  }

  open(player: Player, near: Hex | null, instantly: boolean): void {
    this.update(player);
    const last = near ?? (player.won.length > 0 ? { q: player.won.at(-1)![0], r: player.won.at(-1)![1] } : { q: 0, r: 0 });
    const effort = (hex: Hex): number => Math.abs(describeCard(hex).difficulty - this.rank) * 2 + hexDistance(hex, last);
    const places = this.map.openPlaces();
    const next = near && this.map.placeAt(near) === 'open' ? near : places.reduce((best, hex) => (effort(hex) < effort(best) ? hex : best), places[0]!);
    this.map.glideTo(last, instantly);
    if (player.won.length > 0) this.map.glideTo(next);
    this.choose(next);
  }

  choose(hex: Hex): void {
    const place = this.map.placeAt(hex);
    if (place === 'hidden') return;
    this.map.select(hex);
    this.card = place === 'open' ? describeCard(hex) : null;
    element('sheet').dataset['place'] = place;
    if (place === 'home') this.describe('Ton sanctuaire', 'Gagne les cartes qui l’entourent pour dévoiler le monde.');
    if (place === 'won') this.describe('Carte gagnée', 'Tes dragons gardent cet endroit. Explore plus loin.');
    if (place === 'far') this.describe('Terre inconnue', 'Gagne une carte voisine pour y accéder.');
    if (this.card) this.describeCard(this.card);
  }

  private describe(title: string, note: string): void {
    setText(element('sheet-title'), title);
    setText(element('sheet-note'), note);
    setText(element('sheet-level'), '');
  }

  private describeCard(card: Card): void {
    const { difficulty, threat, rule, challenge } = card;
    const effort = effortOf(difficulty, this.rank);
    const reward = rewardFor(card, false);
    this.describe(`${threatTexts[threat].name} en forêt`, effort === 'brutal' ? `${threatTexts[threat].advice} Gagne d’abord des niveaux sur des cartes plus proches.` : threatTexts[threat].advice);
    element('sheet-level').dataset['effort'] = effort;
    setText(element('sheet-level'), `Difficulté ${difficulty} : ${effortTexts[effort]}`);
    element('sheet-rule').hidden = rule === null;
    if (rule) {
      setText(element('sheet-rule-name'), ruleTexts[rule].name);
      setText(element('sheet-rule-effect'), ruleTexts[rule].effect);
    }
    setText(element('sheet-challenge'), challengeTexts[challenge]);
    setText(element('sheet-bonus'), `(+${CHALLENGE_EXPERIENCE} % d’expérience)`);
    setText(element('sheet-experience'), `+${reward.experience}`);
    setText(element('sheet-shards'), `+${reward.shards}`);
  }

  private isShown(): boolean {
    return document.body.dataset['screen'] === 'map';
  }

  private touch(event: PointerEvent): void {
    if (!this.isShown()) return;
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
    this.fingers.set(event.pointerId, now);
  }

  private lift(event: PointerEvent): void {
    if (!this.fingers.delete(event.pointerId) || !this.isShown() || this.travelled > TAP_DISTANCE) return;
    const hex = this.map.hexAt(event.clientX, event.clientY);
    if (!hex) return;
    this.choose(hex);
    if (!this.map.isInView(hex)) this.map.glideTo(hex);
  }
}
