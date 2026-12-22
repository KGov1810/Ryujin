import '@fontsource/grenze-gotisch/latin-700.css';
import '@fontsource/grenze/latin-400.css';
import '@fontsource/grenze/latin-600.css';
import './style.css';
import type { Ticket } from '@ryujin/server/protocol';
import { dragons, forestEdge, formatFingerprint } from '@ryujin/sim';
import type { BattleStatus, Ranks } from '@ryujin/sim';
import { Account, ServerError } from './account.ts';
import { Game } from './game.ts';
import { checkCompatibility } from './ui/compatibility.ts';
import { Controls } from './ui/controls.ts';
import { element, setText } from './ui/dom.ts';
import { Hud } from './ui/hud.ts';
import { explain } from './ui/messages.ts';
import { Profile } from './ui/profile.ts';
import type { AccountScreen } from './ui/profile.ts';

declare global {
  interface Window {
    ryujin?: { game: Game; start(seed: number): void };
  }
}

type Screen = AccountScreen | 'play' | 'result';

const PANELS = ['home', 'join', 'recover', 'code', 'account', 'result'] as const;
const RELOAD_KEY = 'ryujin.reloaded';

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
  let ticket: Ticket | null = null;

  function show(screen: Screen): void {
    document.body.dataset['screen'] = screen;
    for (const name of PANELS) element(name).hidden = name !== screen;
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

  function start(seed = (Date.now() % 1_000_000_000) + 1, ranks: Ranks = {}): void {
    document.body.classList.add('is-waiting');
    controls.cancel();
    game.paused = true;
    game.restart(seed, ranks);
    element('veil').hidden = true;
    show('play');
    hud.showSpeed(game.speed, false);
    hud.say('Glisse un dragon sur une case d’herbe.', 0);
  }

  function reloadOnce(): boolean {
    if (sessionStorage.getItem(RELOAD_KEY)) return false;
    sessionStorage.setItem(RELOAD_KEY, '1');
    location.reload();
    return true;
  }

  async function launch(button: HTMLButtonElement): Promise<void> {
    ticket = null;
    if (account.status !== 'member') return start();
    button.disabled = true;
    try {
      ticket = await account.startBattle();
      sessionStorage.removeItem(RELOAD_KEY);
      start(ticket.seed, ticket.ranks);
    } catch (error) {
      if (error instanceof ServerError && error.code === 'outdated' && reloadOnce()) return;
      start();
      hud.say(`${explain(error)} Cette partie ne rapportera rien.`, 5000);
    } finally {
      button.disabled = false;
    }
  }

  async function claimReward(won: boolean): Promise<void> {
    profile.hideOutcome();
    const before = account.player;
    if (!won || !ticket || !before) return;
    profile.waitForOutcome();
    try {
      profile.showOutcome(before, await account.finishBattle(ticket, game.recording));
    } catch (error) {
      profile.failOutcome(error);
    }
  }

  function begin(): void {
    document.body.classList.remove('is-waiting');
    hud.hush();
    setPaused(false);
  }

  function finish(status: BattleStatus): void {
    const won = status === 'won';
    controls.cancel();
    void claimReward(won);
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

  for (const id of ['play', 'replay']) {
    const button = element<HTMLButtonElement>(id);
    button.addEventListener('click', () => void launch(button));
  }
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
  const account = new Account(() => profile.update());
  const profile = new Profile(account, show);
  void account.load();
  window.addEventListener('online', () => void (account.status === 'member' ? account.flush() : account.load()));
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
