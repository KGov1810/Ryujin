import '@fontsource/grenze-gotisch/latin-700.css';
import '@fontsource/grenze/latin-400.css';
import '@fontsource/grenze/latin-600.css';
import './style.css';
import './ui/collection.css';
import './ui/handbook.css';
import './ui/hoard.css';
import './ui/lesson.css';
import './ui/quests.css';
import './ui/soul-ceremony.css';
import './ui/souls.css';
import './ui/squad.css';
import './ui/summon.css';
import './ui/tenkaku.css';
import './ui/visit.css';
import './ui/wheel.css';
import './ui/wood.css';
import './ui/home.css';
import './ui/tabs.css';
import type { FloorOutcome, LiveBattle, Player, RoomNews, Ticket } from '@ryujin/server/protocol';
import { breedOf, describeCard, dragonOf, fightersOf, floorLevel, forestEdge, formatFingerprint, lessonLevel, levelOf, sameHex, sameRank, seatOf, starterRanks, trainingLevel } from '@ryujin/sim';
import type { BattleStatus, Card, DragonId, Fighter, Hex, Level, Ranks, Roster, SoulId } from '@ryujin/sim';
import { Account, ServerError } from './account.ts';
import type { Verdict } from './account.ts';
import type { Game } from './game.ts';
import { Extras, extrasNames, rehearseCrew } from './live/extras.ts';
import { LiveHand } from './live/hand.ts';
import { recall, retain } from './session.ts';
import { openShow } from './theatre/open.ts';
import type { Show } from './theatre/play.ts';
import type { Theatre } from './theatre/theatre.ts';
import { Atlas } from './ui/atlas.ts';
import { groundOf } from './ui/bestiary.ts';
import { Collection } from './ui/collection.ts';
import { checkCompatibility } from './ui/compatibility.ts';
import { Controls } from './ui/controls.ts';
import { countLives, describeLoss, DrillReport } from './ui/drill-report.ts';
import { element, isInstalled, isShallow, safeArea, setText } from './ui/dom.ts';
import { Equipment } from './ui/equipment.ts';
import { Guide } from './ui/guide.ts';
import { Handbook } from './ui/handbook.ts';
import { Hoard } from './ui/hoard.ts';
import { Hud } from './ui/hud.ts';
import { Lesson } from './ui/lesson.ts';
import { showMates, showShares } from './ui/mates.ts';
import { explain, explainLateVerdict, warnOf } from './ui/messages.ts';
import { Profile } from './ui/profile.ts';
import type { AccountScreen } from './ui/profile.ts';
import { Quests } from './ui/quests.ts';
import { watchButtons } from './ui/rouse.ts';
import { SoulPicker } from './ui/soul-picker.ts';
import { Squad } from './ui/squad.ts';
import { Scenery } from './ui/summon-scenery.ts';
import { Summon } from './ui/summon.ts';
import { ignoreStrayTaps } from './ui/taps.ts';
import { describeClimb } from './ui/tenkaku-texts.ts';
import { Tenkaku } from './ui/tenkaku.ts';
import { Tips } from './ui/tips.ts';
import { Training } from './ui/training.ts';
import type { Drill } from './ui/training.ts';
import { Visits } from './ui/visits.ts';
import { guardWayBack } from './ui/way-back.ts';
import { FortuneWheel } from './ui/wheel.ts';
import { endingText, WishBox } from './ui/wish.ts';

declare global {
  interface Window {
    ryujin?: { game: Game; atlas: Atlas; scenery: Theatre['sanctuary']; start(seed: number, ranks?: Ranks): void; preview(hex: Hex): void };
  }
}

interface Setup {
  card?: Card;
  seed?: number;
  fusions?: Roster<number>;
  souls?: Roster<SoulId>;
  pupil?: DragonId;
  live?: LiveBattle;
  names?: readonly string[];
}

type Screen = AccountScreen | 'training' | 'summon' | 'hoard' | 'quests' | 'wheel' | 'collection' | 'squad' | 'tenkaku' | 'map' | 'play' | 'result';

const PANELS = ['home', 'join', 'recover', 'code', 'account', 'training', 'summon', 'hoard', 'quests', 'wheel', 'collection', 'squad', 'tenkaku', 'result'] as const;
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

function measure({ game, rates: { framesPerSecond, sharpness, isStill } }: Show): void {
  setText(element('meter'), `${framesPerSecond} i/s, netteté ×${sharpness.toFixed(2)}${isStill ? ', décor fixe' : ''}, ${game.battle.enemies.length} ennemis`);
}

async function boot(): Promise<void> {
  const debug = new URLSearchParams(location.search).has('debug');
  const canvas = element<HTMLCanvasElement>('scene');

  const hud = new Hud({
    pause: () => {
      if (game.battle.status === 'running') setPaused(true);
    },
    speed: () => {
      if (live && game.speed > 1) return tenkaku.party.send({ type: 'slow' });
      if (live) return tenkaku.party.send({ type: 'ask', kind: 'pace' });
      game.speed = game.speed === 1 ? 2 : 1;
      hud.showSpeed(game.speed, false);
    },
    callWave: () => {
      if (live) tenkaku.party.send({ type: 'ask', kind: 'wave' });
      else if (!game.paused) game.callWave();
    },
    unleash: (dragon) => controls.unleash(dragon),
    retreat: (dragon) => {
      controls.hand.retreat(dragon);
      controls.cancel();
    },
  });

  const guide = new Guide({
    hold: () => {
      game.paused = true;
    },
    resume: () => element('veil').hidden && setPaused(false),
    skip: () => {
      guide.teach(null);
      game.paused = true;
      lesson.endFight(false);
    },
  });

  let rescue = 0;
  const theatre = await openShow(canvas, forestEdge, {
    changed: (battle) => {
      hud.update(battle);
      guide.follow(battle);
      document.body.dataset['status'] = battle.status;
      if (document.body.classList.contains('is-waiting') && battle.dragons.length > 0) begin();
    },
    event: (event) => {
      if (event.type === 'wave') hud.say(`Vague ${event.wave}`, 1400);
      if (event.type === 'net') hud.say(`${dragonOf(event.dragon).name} est pris au filet : touche-le !`, 2600);
      const warning = event.type === 'harpoon' && isForeign(event.dragon) ? '' : warnOf(event);
      if (warning) hud.say(warning, 2600);
      if (event.type === 'power') hud.say(`${dragonOf(event.dragon).power.name}${event.source === event.dragon ? '' : ` : ${dragonOf(event.source).power.name}`} !`, 1100);
      if (event.type === 'end') finish(event.status);
    },
    mark: (tick, fingerprint) => tenkaku.party.send({ type: 'mark', tick, fingerprint }),
    lost: () => {
      document.body.classList.add('is-loading');
      pauseBattle();
      window.clearTimeout(rescue);
      rescue = window.setTimeout(reloadIfLost, RESTORE_DELAY);
    },
    sanctuary: (state) => scenery.show(state),
  });
  const { game } = theatre;

  const controls = new Controls(game, hud, canvas);
  const atlas = new Atlas(game.map, canvas, (chosen) => void explore(chosen, element<HTMLButtonElement>('explore')), measureMap);
  const picker = new SoulPicker();
  const training = new Training(picker, (chosen) => {
    drill = chosen;
    train();
  });
  const report = new DrillReport();
  const wishes = new WishBox((kind, isYes) => tenkaku.party.send({ type: 'answer', kind, isYes }));
  let ticket: Ticket | null = null;
  let before: Player | null = null;
  let card: Card | null = null;
  let drill: Drill | null = null;
  let seeded = 0;
  let isEager = false;
  let live: LiveBattle | null = null;
  let climb: FloorOutcome | null = null;
  let extras: Extras | null = null;
  let usualSpeed = 1;

  const isAt = (screen: Screen): boolean => document.body.dataset['screen'] === screen;

  const account = new Account(() => {
    if (isAt('home') ? lesson.isUnderWay : lesson.isOpen && !account.player) show('home');
    if (isEager) play();
    profile.update();
    if (account.player) squad.update(account.player);
    summon.update();
    lesson.update();
    hoard.update();
    quests.update();
    collection.update();
    visits.update();
    wheel.update();
    if (isAt('home')) greet();
    if (isAt('tenkaku')) tenkaku.update();
    if (!isAt('map')) return;
    const { player } = account;
    if (player) noticeMidnight(() => atlas.refresh(player));
    else show('home');
  }, hearVerdict);
  const summon = new Summon(account);
  const scenery = new Scenery(summon);
  const tips = new Tips(account, hud);
  const visits = new Visits(account, atlas, game.map, openCollection, (soul) => hoard.reveal(soul));
  const wheel = new FortuneWheel(account, {
    open: () => {
      show('wheel');
      wheel.open();
    },
    home: () => show('home'),
    souls: openHoard,
    dragon: (draws) => {
      openSummon();
      void summon.receive(draws);
    },
  });
  const lesson = new Lesson(account, summon, {
    fight: (dragon) => {
      ticket = null;
      drill = null;
      start(lessonLevel(dragon), { [dragon]: 1 }, { pupil: dragon });
    },
    summon: openSummon,
    leave: () => {
      hud.hush();
      show('home');
    },
  });

  function greet(): void {
    if (!tips.isShown && !tips.show('home')) wheel.greet();
  }

  function show(screen: Screen): void {
    tips.leave();
    if (isAt('wheel')) wheel.leave();
    visits.leave(screen);
    if (screen === 'home' && lesson.isUnderWay) return openLesson();
    document.body.dataset['screen'] = screen;
    if (screen !== 'summon') element<HTMLDialogElement>('ceremony').close();
    if (screen !== 'hoard') element<HTMLDialogElement>('hatching').close();
    for (const name of PANELS) element(name).hidden = name !== screen;
    element('veil').hidden = true;
    for (const name of ['top', 'bottom']) element(name).hidden = screen !== 'play';
    element('map-top').hidden = screen !== 'map';
    if (screen !== 'map') element('sheet').hidden = true;
    atlas.toggleFriends(false);
    element('goals').hidden = screen !== 'play' || !card;
    element('mates').hidden = screen !== 'play' || !live;
    element('guide').hidden = screen !== 'play' || !guide.isActive;
    game.showMap(screen === 'map');
    if (screen !== 'result') layout();
    if (screen === 'home') greet();
  }

  function setPaused(paused: boolean): void {
    if (paused) controls.cancel();
    game.paused = !live && (paused || document.body.classList.contains('is-waiting'));
    hud.showSpeed(game.speed, paused);
    element('veil').hidden = !paused;
    element('restart').hidden = live !== null || guide.isActive;
    element('veil-note').hidden = true;
  }

  function pauseBattle(): void {
    if (!live && !game.paused && game.battle.status === 'running') setPaused(true);
  }

  const isForeign = (dragon: Fighter): boolean => live !== null && seatOf(dragon) !== live.seat;

  function hearWish(news: Extract<RoomNews, { type: 'wish' | 'wished' }>): void {
    if (!live) return;
    if (news.type === 'wish') return wishes.show(news, live, tenkaku.party.room);
    wishes.hide();
    const ending = endingText(news, live);
    if (ending) hud.say(ending, 2200);
  }

  function setLive(battle: LiveBattle | null): void {
    if (battle && !live) usualSpeed = game.speed;
    if (!battle && live) game.speed = usualSpeed;
    live = battle;
    climb = null;
    wishes.hide();
    if (battle) before = account.player;
    setText(element('veil-title'), live ? 'Menu' : 'Pause');
    element('veil-text').hidden = !live;
    setText(element('quit'), live ? 'Quitter le combat' : 'Quitter le niveau');
  }

  function start(level: Level, ranks: Roster<number>, { card: chosen, seed = (Date.now() % 1_000_000_000) + 1, fusions = {}, souls = {}, pupil, live: joined, names = joined?.names }: Setup = {}): void {
    card = chosen ?? null;
    extras?.stop();
    extras = null;
    setLive(joined ?? null);
    seeded = seed;
    report.hide();
    document.body.classList.add('is-waiting');
    document.body.dataset['land'] = level.biome;
    controls.cancel();
    game.paused = true;
    game.open(level);
    const seat = joined?.seat ?? 0;
    const team = fightersOf(ranks).filter((id) => seatOf(id) === seat);
    hud.prepare(card, team, souls, names);
    controls.hand = joined ? new LiveHand(game, seat, (command) => tenkaku.party.send({ type: 'act', command })) : game;
    guide.teach(pupil ?? null);
    game.restart(seed, ranks, fusions, souls, seat);
    if (joined) game.follow(joined.orders, joined.until, joined.speed);
    show('play');
    hud.showSpeed(game.speed, false);
    if (guide.isActive) hud.hush();
    else hud.say(`Glisse un dragon sur ${groundOf(breedOf(team.find((id) => !dragonOf(id).holds) ?? 'ishigaki'), level.biome)}.`, 0);
    if (!joined) return;
    document.body.classList.remove('is-waiting');
    setPaused(false);
  }

  function openMap(near: Hex | null = null, isChosen = false): void {
    if (!account.player) return show('home');
    const arriving = document.body.dataset['screen'] !== 'map';
    hud.hush();
    show('map');
    const { player } = account;
    noticeMidnight(() => atlas.open(player, near, arriving, isChosen));
    layout();
    if (!atlas.chosen && !visits.showMap() && !tips.show('map') && player.won.length === 0) hud.say('Touche une tour pour voir sa carte.', 5000);
    void account.friends().then((friends) => friends && atlas.welcome(friends));
  }

  function noticeMidnight(update: () => void): void {
    const before = atlas.chosen;
    update();
    const after = atlas.chosen;
    if (before && after && sameHex(before.hex, after.hex) && before.event !== after.event) hud.say(explain(new ServerError('event')), 5000);
  }

  function openLesson(): void {
    show('summon');
    summon.showAltar();
    lesson.open();
    scenery.open();
  }

  function openSummon(): void {
    lesson.close();
    show('summon');
    summon.open();
    scenery.open();
  }

  function openCollection(): Collection {
    show('collection');
    collection.open();
    return collection;
  }

  function openHoard(): void {
    show('hoard');
    hoard.open();
  }

  function chooseTeam(chosen: Card, refusal = ''): void {
    show('squad');
    squad.open(chosen, refusal);
  }

  function reloadOnce(): boolean {
    if (recall(RELOAD_KEY) || !retain(RELOAD_KEY, '1')) return false;
    location.reload();
    return true;
  }

  function reloadIfLost(): void {
    if (!theatre.isLost) return;
    if (!document.hidden) return location.reload();
    document.addEventListener('visibilitychange', () => window.setTimeout(reloadIfLost, RESTORE_DELAY), { once: true });
  }

  function train(): void {
    ticket = null;
    if (!drill) return start(forestEdge, starterRanks);
    const { threat, difficulty, place, biome, team, souls } = drill;
    start(trainingLevel(threat, difficulty, place, biome), sameRank(team, account.player?.rank ?? 1), { souls });
  }

  function openTenkaku(): void {
    setLive(null);
    hud.hush();
    show('tenkaku');
    tenkaku.open();
    void account.refresh();
  }

  function tryExtras(): void {
    const { level, crew, plan } = rehearseCrew();
    ticket = null;
    drill = null;
    start(level, crew.ranks, { names: extrasNames });
    extras = new Extras(game, plan);
  }

  function leave(): void {
    hud.hush();
    if (live) {
      setLive(null);
      tenkaku.party.leave();
      return openMap();
    }
    if (card) return openMap(card.hex);
    show(drill ? 'training' : 'home');
  }

  function goBack(): boolean {
    const opened = [...document.querySelectorAll('dialog[open]')].at(-1);
    const arrow = [...(opened ?? document).querySelectorAll<HTMLElement>('.return, #map-home')].find((button) => button.getClientRects().length > 0);
    if (arrow) arrow.click();
    else if (!opened && isAt('result')) leave();
    else if (!opened && isAt('play') && game.battle.status === 'running') setPaused(true);
    return !isAt('home') || document.querySelector('dialog[open]') !== null;
  }

  async function explore(chosen: Card, button: HTMLButtonElement): Promise<void> {
    const screen = document.body.dataset['screen'];
    const last = ticket;
    const isGone = (): boolean => document.body.dataset['screen'] !== screen || ticket !== last || (screen === 'map' && !(atlas.chosen && sameHex(atlas.chosen.hex, chosen.hex)));
    button.disabled = true;
    try {
      const { team } = squad;
      const granted = await account.startBattle(chosen, team);
      retain(RELOAD_KEY, null);
      if (isGone()) return;
      ticket = granted;
      squad.engage(team);
      const place = describeCard(ticket.hex, ticket.event);
      drill = null;
      start(levelOf(place), ticket.ranks, { card: place, seed: ticket.seed, fusions: ticket.fusions, souls: ticket.souls });
    } catch (error) {
      if (isGone()) return;
      if (error instanceof ServerError && error.code === 'outdated' && reloadOnce()) return;
      if (isAt('play')) return regret(error);
      openMap(chosen.hex, true);
      hud.say(explain(error), 5000);
      if (error instanceof ServerError && error.code !== 'offline') void account.load();
      if (error instanceof ServerError && error.code === 'team') chooseTeam(chosen, explain(error));
    } finally {
      button.disabled = false;
    }
  }

  function regret(error: unknown): void {
    setText(element('veil-note'), explain(error));
    element('veil-note').hidden = false;
  }

  function fightAgain(button: HTMLButtonElement): void {
    if (extras) return tryExtras();
    if (!card) return train();
    void explore(card, button);
  }

  function claimReward(won: boolean): void {
    profile.hideOutcome();
    if (live) return won ? claimClimb() : undefined;
    before = account.player;
    if (!won || !ticket) return;
    profile.waitForOutcome();
    void account.finishBattle(ticket.id, game.recording);
  }

  function claimClimb(): void {
    if (climb) profile.showClimb(before, climb);
    else profile.waitForOutcome();
  }

  function hearGains(battle: string, outcome: FloorOutcome): void {
    const isAwaited = battle === live?.id && (isAt('play') || isAt('result'));
    if (!isAwaited) {
      void account.refresh();
      return hud.say(describeClimb(outcome), 8000);
    }
    climb = outcome;
    account.hearGains(outcome.player);
    if (game.battle.status === 'won') claimClimb();
  }

  function missEnd(): void {
    if (!live || !isAt('play')) return;
    const news = climb ? describeClimb(climb) : 'Le combat s’est terminé pendant ton absence.';
    openTenkaku();
    hud.say(news, 8000);
  }

  function hearVerdict(battle: string, verdict: Verdict): void {
    const screen = document.body.dataset['screen'];
    const isShown = battle === ticket?.id && (screen === 'result' || (screen === 'play' && game.battle.status === 'won'));
    if (isShown) return profile.showVerdict(before, verdict, card);
    const news = explainLateVerdict(verdict);
    if (news) hud.say(news, 8000);
  }

  function begin(): void {
    document.body.classList.remove('is-waiting');
    hud.hush();
    setPaused(false);
  }

  function finish(status: BattleStatus): void {
    const won = status === 'won';
    controls.cancel();
    wishes.hide();
    claimReward(won);
    window.setTimeout(() => {
      if (document.body.dataset['screen'] !== 'play') return;
      if (guide.isActive) return lesson.endFight(won);
      setText(element('result-title'), won ? 'Victoire' : 'Défaite');
      setText(element('result-text'), won ? `Le sanctuaire tient bon avec ${countLives(game.battle.lives)} sur ${game.battle.level.lives}.` : describeLoss(game.battle));
      setText(element('result-code'), formatFingerprint(game.battle.fingerprint));
      setText(element('replay'), live ? 'Retour au salon' : !card ? 'Rejouer' : won ? 'Continuer' : 'Réessayer');
      setText(element('leave'), live ? 'Quitter le salon' : card ? 'Carte du monde' : drill ? 'Entraînement' : 'Accueil');
      element('leave').hidden = card !== null && won;
      element('result').classList.toggle('is-lost', !won);
      showShares(live, game.battle);
      if (live) hud.hush();
      if (drill && !card) void report.show(game.battle, seeded, game.recording);
      show('result');
    }, 900);
  }

  const isBeside = (panel: HTMLElement): boolean => !panel.hidden && panel.offsetLeft > window.innerWidth / 3;
  const spaceUnder = (panel: HTMLElement): number => (panel.hidden || isBeside(panel) ? 20 : window.innerHeight - panel.offsetTop + 6);
  const spaceBeside = (panel: HTMLElement): number => (isBeside(panel) ? window.innerWidth - panel.offsetLeft : 0);

  function measureMap(): void {
    const sheet = element('sheet');
    if (document.body.dataset['screen'] === 'map') game.map.resize(window.innerWidth, window.innerHeight, spaceUnder(sheet), spaceBeside(sheet));
  }

  function layout(): void {
    const screen = document.body.dataset['screen'];
    const [header, footer] = screen === 'map' ? ['map-top', 'sheet'] : [live ? 'mates' : card ? 'goals' : guide.isActive && !isShallow() ? 'guide' : 'top', 'bottom'];
    const framed = screen === 'play' || screen === 'map';
    const under = element(header!).getBoundingClientRect().bottom + 6;
    if (framed) document.body.style.setProperty('--under-header', `${under}px`);
    element('edge').hidden = !isInstalled() || isShallow() || screen === 'home' || (safeArea().top === 0 && window.innerHeight >= window.screen.height);
    const top = framed ? under + (screen === 'play' && !isShallow() ? HINT_HEIGHT : 0) : 20;
    const bottom = framed ? spaceUnder(element(footer!)) : 20;
    game.resize(window.innerWidth, window.innerHeight, { top, bottom, right: framed ? spaceBeside(element(footer!)) : 0 });
  }

  function play(): void {
    isEager = account.status === 'loading';
    element<HTMLButtonElement>('play').disabled = isEager;
    if (isEager || document.body.dataset['screen'] !== 'home') return;
    drill = null;
    if (account.status === 'member') openMap();
    else train();
  }

  element('play').addEventListener('click', play);
  element('open-training').addEventListener('click', () => {
    show('training');
    training.open(account.player?.rank ?? 1);
  });
  element('open-summon').addEventListener('click', openSummon);
  element('open-hoard').addEventListener('click', openHoard);
  element('open-quests').addEventListener('click', () => {
    show('quests');
    quests.open();
  });
  for (const id of ['map-tenkaku', 'sheet-tenkaku']) element(id).addEventListener('click', openTenkaku);
  element('open-collection').addEventListener('click', openCollection);
  element('open-squad').addEventListener('click', () => atlas.chosen && chooseTeam(atlas.chosen));
  element('squad-done').addEventListener('click', () => {
    squad.close();
    openMap(atlas.chosen?.hex ?? null, true);
  });
  element('replay').addEventListener('click', () => {
    if (live) return openTenkaku();
    if (card && game.battle.status === 'won') return openMap(card.hex);
    fightAgain(element<HTMLButtonElement>('replay'));
  });
  element('restart').addEventListener('click', () => fightAgain(element<HTMLButtonElement>('restart')));
  element('leave').addEventListener('click', leave);
  element('gains-open').addEventListener('click', () => {
    if (live) {
      setLive(null);
      tenkaku.party.leave();
    }
    openHoard();
  });
  element('map-home').addEventListener('click', () => show('home'));
  element('resume').addEventListener('click', () => setPaused(false));
  element('quit').addEventListener('click', leave);
  window.addEventListener('resize', () => {
    layout();
    atlas.keepInSight();
  });
  new ResizeObserver(measureMap).observe(element('sheet'));
  document.addEventListener('visibilitychange', () => document.hidden && pauseBattle());
  document.addEventListener('gesturestart', (event) => event.preventDefault());

  if (debug) {
    window.ryujin = { game: game as Game, atlas, scenery: (theatre as Theatre).sanctuary, start: (seed, ranks = starterRanks) => start(forestEdge, ranks, { seed }), preview: (hex) => start(levelOf(describeCard(hex)), starterRanks, { card: describeCard(hex), seed: 1 }) };
    element('meter').hidden = false;
    element('tenkaku-extras').hidden = false;
    element('tenkaku-extras').addEventListener('click', tryExtras);
  }

  show('home');
  const profile = new Profile(account, show);
  const hoard = new Hoard(account, () => visits.showSouls());
  const quests = new Quests(account);
  const equipment = new Equipment(account, picker);
  const collection = new Collection(account, equipment, openSummon);
  const squad = new Squad(equipment);
  const tenkaku = new Tenkaku(account, squad, {
    begin: (battle) => {
      retain(RELOAD_KEY, null);
      ticket = null;
      drill = null;
      showMates(battle, tenkaku.party.room);
      start(floorLevel(battle.floor, battle.names.length), battle.crew.ranks, { seed: battle.seed, fusions: battle.crew.fusions, souls: battle.crew.souls, live: battle });
    },
    follow: ({ orders, until, speed }) => {
      if (speed !== game.speed) hud.showSpeed(speed, false);
      game.follow(orders, until, speed);
    },
    changed: (room) => {
      if (live) showMates(live, room);
      if (tenkaku.party.isCut) wishes.hide();
      if (isAt('play')) layout();
    },
    wish: hearWish,
    gains: hearGains,
    missed: missEnd,
    show: openTenkaku,
    leave: () => openMap(),
    isFighting: () => live !== null && isAt('play'),
    isIdle: () => isAt('home') || isAt('map') || isAt('wheel'),
    reload: reloadOnce,
    say: (message, duration = 4000) => hud.say(message, duration),
  });
  guardWayBack(goBack);
  void account.load().then(() => tenkaku.comeBack());
  window.addEventListener('online', () => void account.reconnect());
  void document.fonts.ready.then(layout);

  function unveil(): void {
    document.body.classList.remove('is-loading');
    if (isAt('home')) greet();
  }

  function loop(now: number): void {
    const isCovered = theatre.isReady && !(['home', 'map', 'play', 'summon'] as const).some(isAt);
    theatre.update(now, { summon: scenery.view(), isHidden: isCovered || summon.hidesTheScene || hoard.hidesTheScene });
    if (document.body.classList.contains('is-loading') && theatre.isReady && !theatre.isLost) unveil();
    account.watchMidnight();
    if (debug) measure(theatre);
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
}

ignoreStrayTaps(document.body);
watchButtons(document.body);
new Handbook(() => (element('mates').hidden ? 'battle' : 'tower'));
element('check').addEventListener('click', () => void testPhone());

async function launch(): Promise<void> {
  try {
    await boot();
  } catch (error) {
    console.error(error);
    document.body.classList.remove('is-loading');
    element<HTMLButtonElement>('play').disabled = true;
    setText(element('lead'), 'Ce navigateur ne peut pas afficher la 3D. Mets-le à jour ou essaie un autre téléphone.');
  }
}

requestAnimationFrame(() => window.setTimeout(() => void launch()));
