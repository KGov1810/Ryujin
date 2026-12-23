import '@fontsource/grenze-gotisch/latin-700.css';
import '@fontsource/grenze/latin-400.css';
import '@fontsource/grenze/latin-600.css';
import './style.css';
import type { Ticket } from '@ryujin/server/protocol';
import { describeCard, dragons, forestEdge, formatFingerprint, levelOf, sameRank, starterRanks, teamOf, trainingLevel } from '@ryujin/sim';
import type { BattleStatus, Card, Hex, Level, Ranks } from '@ryujin/sim';
import { Account, ServerError } from './account.ts';
import { Game } from './game.ts';
import { Atlas } from './ui/atlas.ts';
import { checkCompatibility } from './ui/compatibility.ts';
import { Controls } from './ui/controls.ts';
import { element, isInstalled, isShallow, safeArea, setText } from './ui/dom.ts';
import { Hero } from './ui/hero.ts';
import { Hud } from './ui/hud.ts';
import { explain } from './ui/messages.ts';
import { Profile } from './ui/profile.ts';
import type { AccountScreen } from './ui/profile.ts';
import { watchButtons } from './ui/rouse.ts';
import { Training } from './ui/training.ts';
import type { Drill } from './ui/training.ts';

declare global {
  interface Window {
    ryujin?: { game: Game; atlas: Atlas; start(seed: number, ranks?: Ranks): void; preview(hex: Hex): void };
  }
}

type Screen = AccountScreen | 'training' | 'map' | 'play' | 'result';

const PANELS = ['home', 'join', 'recover', 'code', 'account', 'training', 'result'] as const;
const RELOAD_KEY = 'ryujin.reloaded';
const HINT_HEIGHT = 46;
const RESTORE_DELAY = 4000;

function describeScreen(): string {
  const { top, bottom } = safeArea();
  return `Écran ${window.screen.width}×${window.screen.height}, jeu ${window.innerWidth}×${window.innerHeight}, marges ${top} et ${bottom}${isInstalled() ? ', depuis l’icône' : ''}.`;
}

async function testPhone(): Promise<void> {
  const button = element<HTMLButtonElement>('check');
  const report = element('check-report');
  button.disabled = true;
  report.hidden = false;
  report.dataset['state'] = 'running';
  const { compatible, fingerprint } = await checkCompatibility((ratio) => setText(report, `Test en cours : ${Math.round(ratio * 100)} %`));
  report.dataset['state'] = compatible ? 'ok' : 'failed';
  const verdict = compatible ? `Compatible : 1 000 parties identiques (${fingerprint}).` : `Différence trouvée (${fingerprint}). Transmets ce code au créateur du jeu.`;
  setText(report, `${verdict} ${describeScreen()}`);
  button.disabled = false;
}

function boot(): void {
  const debug = new URLSearchParams(location.search).has('debug');
  const canvas = element<HTMLCanvasElement>('scene');

  const hud = new Hud({
    pause: () => setPaused(true),
    speed: () => {
      game.speed = game.speed === 1 ? 2 : 1;
      hud.showSpeed(game.speed, false);
    },
    callWave: () => {
      if (!game.paused) game.callWave();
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
      if (event.type === 'net') hud.say(`${dragons[event.dragon].name} est pris au filet : touche-le !`, 2600);
      if (event.type === 'power') hud.say(`${dragons[event.dragon].power.name} !`, 1100);
      if (event.type === 'end') finish(event.status);
    },
  });

  const controls = new Controls(game, hud, canvas);
  const hero = new Hero(game);
  const atlas = new Atlas(game.map, canvas, (chosen) => void explore(chosen, element<HTMLButtonElement>('explore')));
  const training = new Training((chosen) => {
    drill = chosen;
    train();
  });
  let ticket: Ticket | null = null;
  let card: Card | null = null;
  let drill: Drill | null = null;

  function show(screen: Screen): void {
    document.body.dataset['screen'] = screen;
    for (const name of PANELS) element(name).hidden = name !== screen;
    for (const name of ['top', 'bottom']) element(name).hidden = screen !== 'play';
    for (const name of ['map-top', 'sheet']) element(name).hidden = screen !== 'map';
    atlas.toggleFriends(false);
    element('goals').hidden = screen !== 'play' || !card;
    game.showMap(screen === 'map');
    if (screen !== 'result') layout();
  }

  function setPaused(paused: boolean): void {
    if (paused) controls.cancel();
    game.paused = paused || document.body.classList.contains('is-waiting');
    hud.showSpeed(game.speed, paused);
    element('veil').hidden = !paused;
  }

  function pauseBattle(): void {
    if (!game.paused && game.battle.status === 'running') setPaused(true);
  }

  function start(level: Level, ranks: Ranks, chosen: Card | null = null, seed = (Date.now() % 1_000_000_000) + 1): void {
    card = chosen;
    document.body.classList.add('is-waiting');
    controls.cancel();
    game.paused = true;
    game.open(level);
    hud.prepare(chosen, teamOf(ranks));
    game.restart(seed, ranks);
    element('veil').hidden = true;
    show('play');
    hud.showSpeed(game.speed, false);
    hud.say('Glisse un dragon sur une case d’herbe.', 0);
  }

  function openMap(near: Hex | null = null): void {
    if (!account.player) return show('home');
    const arriving = document.body.dataset['screen'] !== 'map';
    hud.hush();
    show('map');
    atlas.open(account.player, near, arriving);
    layout();
    void account.friends().then((friends) => atlas.welcome(friends));
  }

  function reloadOnce(): boolean {
    if (sessionStorage.getItem(RELOAD_KEY)) return false;
    sessionStorage.setItem(RELOAD_KEY, '1');
    location.reload();
    return true;
  }

  function reloadIfLost(): void {
    if (!game.stage.isLost) return;
    if (!document.hidden) return location.reload();
    document.addEventListener('visibilitychange', () => window.setTimeout(reloadIfLost, RESTORE_DELAY), { once: true });
  }

  function train(): void {
    ticket = null;
    if (!drill) return start(forestEdge, starterRanks);
    const { threat, difficulty, place, team } = drill;
    start(trainingLevel(threat, difficulty, place), sameRank(team, account.player?.rank ?? 1));
  }

  function leave(): void {
    hud.hush();
    if (card) return openMap(card.hex);
    show(drill ? 'training' : 'home');
  }

  async function explore(chosen: Card, button: HTMLButtonElement): Promise<void> {
    button.disabled = true;
    try {
      ticket = await account.startBattle(chosen.hex);
      sessionStorage.removeItem(RELOAD_KEY);
      const place = describeCard(ticket.hex);
      drill = null;
      start(levelOf(place), ticket.ranks, place, ticket.seed);
    } catch (error) {
      if (error instanceof ServerError && error.code === 'outdated' && reloadOnce()) return;
      openMap(chosen.hex);
      hud.say(explain(error), 5000);
      if (error instanceof ServerError && error.code !== 'offline') void account.load();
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
      setText(element('replay'), !card ? 'Rejouer' : won ? 'Continuer' : 'Réessayer');
      setText(element('leave'), card ? 'Carte du monde' : drill ? 'Entraînement' : 'Accueil');
      element('leave').hidden = card !== null && won;
      element('result').classList.toggle('is-lost', !won);
      show('result');
    }, 900);
  }

  function spaceUnder(panel: HTMLElement): number {
    const { left, top } = panel.getBoundingClientRect();
    return left > window.innerWidth / 3 ? 20 : window.innerHeight - top + 6;
  }

  function spaceBeside(panel: HTMLElement): number {
    const { left } = panel.getBoundingClientRect();
    return left > window.innerWidth / 3 ? window.innerWidth - left : 0;
  }

  function layout(): void {
    const screen = document.body.dataset['screen'];
    const [header, footer] = screen === 'map' ? ['map-top', 'sheet'] : [card ? 'goals' : 'top', 'bottom'];
    const framed = screen === 'play' || screen === 'map';
    const under = element(header!).getBoundingClientRect().bottom + 6;
    if (framed) document.body.style.setProperty('--under-header', `${under}px`);
    element('edge').hidden = !isInstalled() || isShallow() || screen === 'home' || (safeArea().top === 0 && window.innerHeight >= window.screen.height);
    const top = framed ? under + (screen === 'play' && !isShallow() ? HINT_HEIGHT : 0) : 20;
    const bottom = framed ? spaceUnder(element(footer!)) : 20;
    game.resize(window.innerWidth, window.innerHeight, { top, bottom, right: framed ? spaceBeside(element(footer!)) : 0 });
  }

  element('play').addEventListener('click', () => {
    drill = null;
    if (account.status === 'member') openMap();
    else train();
  });
  element('open-training').addEventListener('click', () => {
    show('training');
    training.open(account.player?.rank ?? 1);
  });
  element('replay').addEventListener('click', () => {
    if (!card) return train();
    if (game.battle.status === 'won') return openMap(card.hex);
    void explore(card, element<HTMLButtonElement>('replay'));
  });
  element('leave').addEventListener('click', leave);
  element('map-home').addEventListener('click', () => show('home'));
  element('resume').addEventListener('click', () => setPaused(false));
  element('quit').addEventListener('click', () => {
    element('veil').hidden = true;
    leave();
  });
  window.addEventListener('resize', layout);
  new ResizeObserver(() => {
    if (document.body.dataset['screen'] === 'map') game.map.resize(window.innerWidth, window.innerHeight, spaceUnder(element('sheet')), spaceBeside(element('sheet')));
  }).observe(element('sheet'));
  document.addEventListener('visibilitychange', () => document.hidden && pauseBattle());
  canvas.addEventListener('webglcontextlost', () => {
    document.body.classList.add('is-loading');
    pauseBattle();
    window.setTimeout(reloadIfLost, RESTORE_DELAY);
  });
  document.addEventListener('gesturestart', (event) => event.preventDefault());

  if (debug) {
    window.ryujin = { game, atlas, start: (seed, ranks = starterRanks) => start(forestEdge, ranks, null, seed), preview: (hex) => start(levelOf(describeCard(hex)), starterRanks, describeCard(hex), 1) };
    element('meter').hidden = false;
  }

  show('home');
  const account = new Account(() => {
    profile.update();
    if (document.body.dataset['screen'] !== 'map') return;
    if (account.player) atlas.refresh(account.player);
    else show('home');
  });
  const profile = new Profile(account, show);
  void account.load();
  window.addEventListener('online', () => void (account.status === 'member' ? account.flush() : account.load()));
  void document.fonts.ready.then(layout);

  let previous = 0;
  function loop(now: number): void {
    game.frame(now);
    hero.update(Math.min((now - previous) / 1000, 0.05), now / 1000);
    previous = now;
    if (document.body.classList.contains('is-loading') && !game.stage.isLost) document.body.classList.remove('is-loading');
    if (debug) setText(element('meter'), `${game.stage.framesPerSecond} i/s, netteté ×${game.stage.sharpness.toFixed(2)}${game.stage.isStill ? ', décor fixe' : ''}, ${game.battle.enemies.length} ennemis`);
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
}

watchButtons(document.body);
element('check').addEventListener('click', () => void testPhone());

function launch(): void {
  try {
    boot();
  } catch (error) {
    console.error(error);
    document.body.classList.remove('is-loading');
    element<HTMLButtonElement>('play').disabled = true;
    setText(element('lead'), 'Ce navigateur ne peut pas afficher la 3D. Mets-le à jour ou essaie un autre téléphone.');
  }
}

requestAnimationFrame(() => window.setTimeout(launch));
