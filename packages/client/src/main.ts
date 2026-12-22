import '@fontsource/grenze-gotisch/latin-700.css';
import '@fontsource/grenze/latin-400.css';
import '@fontsource/grenze/latin-600.css';
import './style.css';
import { dragons, forestEdge, formatFingerprint } from '@ryujin/sim';
import type { BattleStatus } from '@ryujin/sim';
import { Game } from './game.ts';
import { checkCompatibility } from './ui/compatibility.ts';
import { Controls } from './ui/controls.ts';
import { element, setText } from './ui/dom.ts';
import { Hud } from './ui/hud.ts';

declare global {
  interface Window {
    ryujin?: { game: Game; start(seed: number): void };
  }
}

type Screen = 'home' | 'play' | 'result';

async function testPhone(): Promise<void> {
  const button = element<HTMLButtonElement>('check');
  const report = element('check-report');
  button.disabled = true;
  report.hidden = false;
  report.dataset['state'] = 'running';
  const { compatible, fingerprint } = await checkCompatibility((ratio) => setText(report, `Test en cours : ${Math.round(ratio * 100)} %`));
  report.dataset['state'] = compatible ? 'ok' : 'failed';
  setText(report, compatible ? `Compatible : 1 000 parties identiques (${fingerprint}).` : `Différence trouvée (${fingerprint}). Transmets ce code au créateur du jeu.`);
  button.disabled = false;
}

function boot(): void {
  const debug = new URLSearchParams(location.search).has('debug');
  const canvas = element<HTMLCanvasElement>('scene');

  const hud = new Hud({
    pause: () => setPaused(!game.paused),
    speed: () => {
      game.speed = game.speed === 1 ? 2 : 1;
      hud.showSpeed(game.speed, game.paused);
    },
    unleash: (dragon) => controls.unleash(dragon),
    retreat: (dragon) => {
      game.retreat(dragon);
      controls.cancel();
    },
  });

  const game = new Game(canvas, forestEdge, {
    changed: (battle) => {
      hud.update(battle);
      document.body.dataset['status'] = battle.status;
      if (document.body.classList.contains('is-waiting') && battle.dragons.length > 0) begin();
    },
    event: (event) => {
      if (event.type === 'wave') hud.say(`Vague ${event.wave}`, 1400);
      if (event.type === 'power') hud.say(`${dragons[event.dragon].power.name} !`, 1100);
      if (event.type === 'end') finish(event.status);
    },
  });

  const controls = new Controls(game, hud, canvas);

  function show(screen: Screen): void {
    document.body.dataset['screen'] = screen;
    for (const name of ['home', 'result'] as const) element(name).hidden = name !== screen;
    for (const name of ['top', 'bottom']) element(name).hidden = screen !== 'play';
    if (screen !== 'result') layout();
  }

  function setPaused(paused: boolean): void {
    if (document.body.classList.contains('is-waiting') && !paused) {
      hud.say('Pose un premier dragon pour commencer.');
      return;
    }
    game.paused = paused;
    hud.showSpeed(game.speed, paused);
    element('veil').hidden = !paused || document.body.classList.contains('is-waiting');
  }

  function start(seed = (Date.now() % 1_000_000_000) + 1): void {
    document.body.classList.add('is-waiting');
    controls.cancel();
    game.paused = true;
    game.restart(seed);
    element('veil').hidden = true;
    show('play');
    hud.showSpeed(game.speed, false);
    hud.say('Glisse un dragon sur une case d’herbe.', 0);
  }

  function begin(): void {
    document.body.classList.remove('is-waiting');
    hud.hush();
    setPaused(false);
  }

  function finish(status: BattleStatus): void {
    const won = status === 'won';
    controls.cancel();
    window.setTimeout(() => {
      setText(element('result-title'), won ? 'Victoire' : 'Défaite');
      setText(element('result-text'), won ? `Le sanctuaire tient bon avec ${game.battle.lives} vies sur ${game.battle.level.lives}.` : `Les chasseurs ont pris le sanctuaire à la vague ${game.battle.wave}.`);
      setText(element('result-code'), formatFingerprint(game.battle.fingerprint));
      element('result').classList.toggle('is-lost', !won);
      show('result');
    }, 900);
  }

  function layout(): void {
    const playing = document.body.dataset['screen'] === 'play';
    const top = playing ? element('top').getBoundingClientRect().bottom + 6 : 20;
    const bottom = playing ? window.innerHeight - element('bottom').getBoundingClientRect().top + 6 : 20;
    game.resize(window.innerWidth, window.innerHeight, { top, bottom });
  }

  element('play').addEventListener('click', () => start());
  element('replay').addEventListener('click', () => start());
  element('leave').addEventListener('click', () => show('home'));
  element('resume').addEventListener('click', () => setPaused(false));
  element('quit').addEventListener('click', () => {
    element('veil').hidden = true;
    show('home');
  });
  window.addEventListener('resize', layout);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && !game.paused && game.battle.status === 'running') setPaused(true);
  });
  document.addEventListener('gesturestart', (event) => event.preventDefault());

  if (debug) {
    window.ryujin = { game, start };
    element('meter').hidden = false;
  }

  show('home');
  void document.fonts.ready.then(layout);

  function loop(now: number): void {
    game.frame(now);
    if (debug) setText(element('meter'), `${game.stage.framesPerSecond} i/s, netteté ×${game.stage.sharpness.toFixed(2)}, ${game.battle.enemies.length} ennemis`);
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
}

element('check').addEventListener('click', () => void testPhone());

try {
  boot();
} catch (error) {
  console.error(error);
  element<HTMLButtonElement>('play').disabled = true;
  setText(element('lead'), 'Ce navigateur ne peut pas afficher la 3D. Mets-le à jour ou essaie un autre téléphone.');
}
