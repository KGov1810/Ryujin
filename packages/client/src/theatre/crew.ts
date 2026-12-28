import type { BattleEvent } from '@ryujin/sim';
import { tellCalm } from '../scene/motion.ts';
import type { Rises } from '../scene/stands.ts';
import type { Opening, Order, Report } from './orders.ts';
import { Pace } from './pace.ts';
import { Theatre } from './theatre.ts';

const RATES_EVERY = 250;

export type Obey = (order: Order) => void;

export function perform({ canvas, density, level, isCalm }: Opening, report: (message: Report) => void): Obey {
  let isChanged = false;
  let events: BattleEvent[] = [];
  let round = 0;
  let told = 0;
  let reported = -Infinity;
  let raised: Rises | null = null;

  function tell(): void {
    if (!isChanged) return;
    const { battle, recording } = theatre.game;
    const { level: _, ...rest } = battle;
    report({ news: { round, battle: rest, recorded: recording.slice(told), events } });
    told = recording.length;
    events = [];
    isChanged = false;
  }

  tellCalm(isCalm);
  const theatre = new Theatre(canvas as unknown as HTMLCanvasElement, density, level, {
    changed: () => (isChanged = true),
    event: (event) => events.push(event),
    mark: (...mark) => report({ mark }),
    lost: () => report({ isLost: true }),
    sanctuary: (state) => report({ sanctuary: state }),
  });
  canvas.addEventListener('webglcontextrestored', () => report({ isLost: false }));
  const { game } = theatre;
  const pace = new Pace((now) => {
    theatre.frame(now);
    if (game.stage.isCapped) pace.followClock();
    tell();
    const { rises } = game.map;
    if (rises && rises !== raised) report({ rises });
    raised = rises;
    if (now - reported < RATES_EVERY) return;
    reported = now;
    report({ rates: theatre.rates });
  });
  pace.run();

  return (order) => {
    if ('game' in order) {
      const [name, ...args] = order.game;
      if (name === 'restart') round += 1;
      (game[name] as (...values: unknown[]) => unknown).call(game, ...args);
      tell();
    }
    if ('map' in order) {
      const [name, ...args] = order.map;
      (game.map[name] as (...values: unknown[]) => unknown).call(game.map, ...args);
    }
    if ('pace' in order) Object.assign(game, order.pace);
    if ('view' in order) theatre.view = order.view;
    if ('isCalm' in order) tellCalm(order.isCalm);
    if (!('isAwake' in order)) return;
    if (order.isAwake) pace.run();
    else pace.rest();
  };
}
