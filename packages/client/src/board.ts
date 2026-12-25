import { createBattle } from '@ryujin/sim';
import type { Battle, DragonId, Hex, Level, Recording } from '@ryujin/sim';
import { CameraRig } from './scene/camera.ts';
import { heightAt } from './scene/ground.ts';
import { hexToWorld, worldToHex } from './scene/units.ts';

const BODY_HEIGHT = 0.8;

export class Board {
  readonly rig: CameraRig;
  battle: Battle;
  recording: Recording = [];
  protected level: Level;

  constructor(level: Level) {
    this.level = level;
    this.rig = new CameraRig(level);
    this.battle = createBattle(level, 1);
  }

  drag(dx: number, dy: number): void {
    this.rig.drag(dx, dy);
  }

  zoomBy(factor: number): void {
    this.rig.zoomBy(factor);
  }

  hexAt(clientX: number, clientY: number): Hex | null {
    const point = this.rig.groundPoint(clientX, clientY);
    return point && worldToHex(point.x, point.z);
  }

  screenOf(hex: Hex): { x: number; y: number } {
    return this.rig.toScreen(hexToWorld(hex));
  }

  dragonAt(hex: Hex): DragonId | null {
    return this.battle.dragons.find((d) => d.hex.q === hex.q && d.hex.r === hex.r)?.id ?? null;
  }

  isHeld(dragon: DragonId): boolean {
    return this.battle.dragons.some((d) => d.id === dragon && d.held > 0);
  }

  heldNear(clientX: number, clientY: number, reach: number): DragonId | null {
    let best: { dragon: DragonId; away: number } | null = null;
    for (const { id, hex, held } of this.battle.dragons) {
      if (held === 0) continue;
      const { x, y } = this.rig.toScreen(hexToWorld(hex, heightAt(this.level, hex) + BODY_HEIGHT));
      const away = Math.hypot(x - clientX, y - clientY);
      if (away <= reach && (!best || away < best.away)) best = { dragon: id, away };
    }
    return best?.dragon ?? null;
  }
}
