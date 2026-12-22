import type { DragonId, Hex } from '@ryujin/sim';
import type { Game } from '../game.ts';
import type { Hud } from './hud.ts';

const TAP_DISTANCE = 10;
const FINGER_LIFT = 46;
const FREE_REACH = 64;

interface Drag {
  dragon: DragonId;
  pointer: number;
  startX: number;
  startY: number;
  moved: boolean;
}

export class Controls {
  private readonly game: Game;
  private readonly hud: Hud;
  private readonly canvas: HTMLCanvasElement;
  private drag: Drag | null = null;
  private selected: DragonId | null = null;
  private readonly fingers = new Map<number, { x: number; y: number }>();
  private travelled = 0;

  constructor(game: Game, hud: Hud, canvas: HTMLCanvasElement) {
    this.game = game;
    this.hud = hud;
    this.canvas = canvas;
    for (const [dragon, card] of hud.cards) {
      card.addEventListener('pointerdown', (event) => this.grab(dragon, card, event));
      card.addEventListener('pointermove', (event) => this.move(event));
      card.addEventListener('pointerup', (event) => this.release(event));
      card.addEventListener('pointercancel', () => this.cancel());
      card.addEventListener('click', (event) => event.detail === 0 && this.choose(dragon));
    }
    canvas.addEventListener('pointerdown', (event) => this.touch(event));
    canvas.addEventListener('pointermove', (event) => this.slide(event));
    canvas.addEventListener('pointerup', (event) => this.lift(event));
    canvas.addEventListener('pointercancel', (event) => this.fingers.delete(event.pointerId));
    canvas.addEventListener('wheel', (event) => document.body.dataset['screen'] === 'play' && this.game.rig.zoomBy(event.deltaY > 0 ? 0.92 : 1.08), { passive: true });
  }

  cancel(): void {
    this.drag = null;
    this.selected = null;
    this.hud.select(null);
    this.hud.inspect(null);
    this.game.clearAim();
  }

  unleash(dragon: DragonId): void {
    this.cancel();
    const check = this.game.unleash(dragon);
    if (check !== 'ok') this.hud.refuse(check);
  }

  private isPlaced(dragon: DragonId): boolean {
    return this.game.battle.dragons.some((d) => d.id === dragon);
  }

  private grab(dragon: DragonId, card: HTMLButtonElement, event: PointerEvent): void {
    if (this.game.battle.status !== 'running') return;
    card.setPointerCapture(event.pointerId);
    this.drag = { dragon, pointer: event.pointerId, startX: event.clientX, startY: event.clientY, moved: false };
  }

  private move(event: PointerEvent): void {
    const drag = this.drag;
    if (!drag || drag.pointer !== event.pointerId || this.isPlaced(drag.dragon)) return;
    if (!drag.moved && Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < TAP_DISTANCE) return;
    if (!drag.moved) {
      drag.moved = true;
      this.hud.inspect(null);
      this.hud.select(drag.dragon);
    }
    const hex = this.target(event);
    this.game.aim(drag.dragon, hex);
    if (hex) this.hud.hint(hex);
  }

  private release(event: PointerEvent): void {
    const drag = this.drag;
    if (!drag || drag.pointer !== event.pointerId) return;
    this.drag = null;
    if (!drag.moved) {
      this.choose(drag.dragon);
      return;
    }
    const hex = this.target(event);
    this.cancel();
    if (hex) this.settle(drag.dragon, hex);
  }

  private choose(dragon: DragonId): void {
    if (this.game.freeDragon(dragon)) return;
    if (this.isPlaced(dragon)) {
      this.unleash(dragon);
      return;
    }
    if (this.selected === dragon) {
      this.cancel();
      return;
    }
    this.hud.inspect(null);
    this.selected = dragon;
    this.hud.select(dragon);
    this.game.aim(dragon, null);
    this.hud.say('Touche une case d’herbe pour le poser.');
  }

  private settle(dragon: DragonId, hex: Hex): void {
    const check = this.game.place(dragon, hex);
    if (check !== 'ok') this.hud.refuse(check);
  }

  private target(event: PointerEvent): Hex | null {
    const lift = event.pointerType === 'mouse' ? 0 : FINGER_LIFT;
    const tray = this.hud.cards.get(this.drag?.dragon ?? 'okibi')!.getBoundingClientRect();
    if (event.clientY > tray.top) return null;
    return this.game.hexAt(event.clientX, event.clientY - lift);
  }

  private touch(event: PointerEvent): void {
    if (document.body.dataset['screen'] !== 'play') return;
    this.canvas.setPointerCapture(event.pointerId);
    this.fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (this.fingers.size === 1) this.travelled = 0;
    else this.travelled = TAP_DISTANCE + 1;
  }

  private slide(event: PointerEvent): void {
    const before = this.fingers.get(event.pointerId);
    if (!before) return;
    const now = { x: event.clientX, y: event.clientY };
    if (this.fingers.size === 2) {
      const other = [...this.fingers].find(([id]) => id !== event.pointerId)![1];
      const old = Math.hypot(before.x - other.x, before.y - other.y);
      if (old > 0) this.game.rig.zoomBy(Math.hypot(now.x - other.x, now.y - other.y) / old);
      this.game.rig.drag((now.x - before.x) / 2, (now.y - before.y) / 2);
    } else {
      this.travelled += Math.hypot(now.x - before.x, now.y - before.y);
      if (this.travelled > TAP_DISTANCE) this.game.rig.drag(now.x - before.x, now.y - before.y);
    }
    this.fingers.set(event.pointerId, now);
  }

  private lift(event: PointerEvent): void {
    if (!this.fingers.delete(event.pointerId) || this.travelled > TAP_DISTANCE || this.game.battle.status !== 'running') return;
    const held = this.selected ? null : this.game.heldNear(event.clientX, event.clientY, FREE_REACH);
    if (held) {
      this.cancel();
      this.game.freeDragon(held);
      return;
    }
    const hex = this.game.hexAt(event.clientX, event.clientY);
    if (!hex) return;
    if (this.selected) {
      const dragon = this.selected;
      this.cancel();
      this.settle(dragon, hex);
      return;
    }
    const dragon = this.game.dragonAt(hex);
    this.hud.inspect(dragon);
    this.game.inspect(dragon);
  }
}
