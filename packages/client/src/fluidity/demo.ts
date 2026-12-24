import { buildableCells, hexDistance, roadCells, sameRank, trainingLevel } from '@ryujin/sim';
import type { DragonId } from '@ryujin/sim';
import { Game } from '../game.ts';

export interface View {
  width: number;
  height: number;
}

const team: DragonId[] = ['okibi', 'shizuku', 'hibana', 'ishigaki', 'wakaba'];
const RANK = 7;
const level = trainingLevel('horde', RANK, 0);
const INSETS = { top: 8, bottom: 8 };
const ZOOM = 1.45;
const GLIDE = { distance: 90, seconds: 3 };
const POWER_EVERY = 4;
const RICH = 900;

function posts(): ReturnType<typeof buildableCells> {
  const road = roadCells(level);
  const close = buildableCells(level).filter((cell) => road.some((hex) => hexDistance(hex, cell) === 1));
  return team.map((_, order) => close[Math.floor(((order + 0.5) * close.length) / team.length)]!);
}

export function createDemo(canvas: HTMLCanvasElement, { width, height }: View): (now: number) => void {
  const game = new Game(canvas, level, { changed: () => {}, event: () => {} });
  const ranks = sameRank(team, RANK);
  const cells = posts();
  let start = 0;
  let glided = 0;
  let powered = 0;

  const restart = (): void => {
    game.restart(1, ranks);
    game.battle.energy = RICH;
    team.forEach((dragon, order) => game.place(dragon, cells[order]!));
    game.paused = false;
  };

  game.resize(width, height, INSETS);
  game.rig.zoomBy(ZOOM);
  restart();

  return (now) => {
    start ||= now;
    const time = (now - start) / 1000;
    if (game.battle.status !== 'running') restart();
    game.battle.energy = RICH;
    if (Math.floor(time / POWER_EVERY) > powered) {
      powered += 1;
      game.unleash(team[powered % team.length]!);
    }
    const glide = Math.sin((time * 2 * Math.PI) / GLIDE.seconds) * GLIDE.distance;
    game.rig.drag(glide - glided, 0);
    glided = glide;
    game.frame(now);
  };
}
