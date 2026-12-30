import { canPlace, canUnleash, createBattle, dragonIds, enlist, floorLevel, FLOORS, MAX_RANK, MOST_PLAYERS, sameRank, seatOf, shareOf, skilled } from '@ryujin/sim';
import type { Crew, Level, Plan } from '@ryujin/sim';
import type { Play } from '../theatre/play.ts';

const EVERY = 300;
const PLENTY = 80;
const SEED = 20;

export const extrasNames = ['Toi', 'Robot 1', 'Robot 2', 'Robot 3'];

export interface Rehearsal {
  level: Level;
  crew: Crew;
  plan: Plan;
}

export function rehearseCrew(): Rehearsal {
  const share = shareOf(MOST_PLAYERS);
  const rarest = dragonIds.slice(-share * MOST_PLAYERS);
  const crew = enlist(Array.from({ length: MOST_PLAYERS }, (_, seat) => ({ ranks: sameRank(rarest.filter((_dragon, i) => i % MOST_PLAYERS === seat), MAX_RANK), fusions: {}, souls: {} })));
  const level = { ...floorLevel(FLOORS, MOST_PLAYERS), id: 'tower:rehearsal', startEnergy: PLENTY };
  return { level, crew, plan: skilled(level, SEED, createBattle(level, SEED, crew.ranks).fighters) };
}

export class Extras {
  private readonly game: Play;
  private waiting: Plan;
  private readonly timer: number;

  constructor(game: Play, plan: Plan) {
    this.game = game;
    this.waiting = plan.filter(({ dragon }) => seatOf(dragon) > 0);
    this.timer = window.setInterval(() => this.play(), EVERY);
  }

  stop(): void {
    window.clearInterval(this.timer);
  }

  private play(): void {
    const { battle, paused } = this.game;
    if (battle.status !== 'running') return this.stop();
    if (paused && battle.tick > 0) return;
    const next = this.waiting.find(({ dragon, hex }) => canPlace(battle, dragon, hex) === 'ok');
    if (next) {
      this.waiting = this.waiting.filter((place) => place !== next);
      this.game.place(next.dragon, next.hex);
      return;
    }
    const ready = battle.dragons.find(({ id }) => seatOf(id) > 0 && canUnleash(battle, id) === 'ok');
    if (ready) this.game.unleash(ready.id);
  }
}
