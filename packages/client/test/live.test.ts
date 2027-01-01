import { buildableCells, canUnleash, createBattle, enlist, fighterOf, floorLevel, sameRank, step } from '@ryujin/sim';
import type { Battle, Command, DragonId, Fighter, Recording, SoulId } from '@ryujin/sim';
import type { Player, RoomNews, RoomState } from '@ryujin/server/protocol';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LiveHand } from '../src/live/hand.ts';
import { Party } from '../src/live/party.ts';
import type { PartyListener } from '../src/live/party.ts';
import { Score } from '../src/live/score.ts';
import type { Play } from '../src/theatre/play.ts';
import { sharesOf } from '../src/ui/mates.ts';
import { describeClimb, floorLabel, floorText, guestNote, hostNote, limitOf, mateText, prizeText, teamNote } from '../src/ui/tenkaku-texts.ts';
import { endingText, wishText } from '../src/ui/wish.ts';
import { noQuests } from './players.ts';

const team: DragonId[] = ['okibi', 'shizuku', 'hibana'];
const player: Player = { name: 'Ren', rank: 12, experience: 0, shards: 0, dragons: [], team, sealed: 0, events: [], quests: noQuests, lesson: null, tips: [], eventsEndIn: 3_600_000, souls: [], won: [] };
const level = floorLevel(1, 2);
const cells = buildableCells(level);

describe('the pace of a phone', () => {
  const heard = (until: number, speed = 1): Score => {
    const score = new Score();
    score.hear([], until, speed);
    return score;
  };

  it('stays a little behind the server, slower when it is close and faster when it is late', () => {
    expect(heard(103).paceAt(100)).toBe(1);
    expect(heard(100).paceAt(100)).toBeLessThan(1);
    expect(heard(115).paceAt(100)).toBeGreaterThan(1);
    expect(heard(106, 2).paceAt(100)).toBe(2);
    expect(heard(100).paceAt(100)).toBeGreaterThan(0);
  });

  it('leaps only when it is far behind', () => {
    expect(heard(160).landing(100)).toBeNull();
    expect(heard(161).landing(100)).toBe(158);
    expect(heard(200, 2).landing(100)).toBeNull();
  });

  it('gives each order once, at its tick', () => {
    const score = new Score();
    const call = { tick: 4, command: { type: 'call' } as const };
    score.hear([call, call, { ...call, tick: 6 }], 8, 1);
    expect([3, 4, 4, 5, 6].map((tick) => score.commandsAt(tick).length)).toEqual([0, 2, 0, 0, 1]);
  });
});

describe('the hand of a player among others', () => {
  const [mine, other] = [fighterOf('okibi', 1), fighterOf('shizuku', 1)];
  let battle: Battle;
  let sent: Command[];
  let promised: string[];
  let hand: LiveHand;
  let recording: Recording;

  function sit(mine: readonly DragonId[], souls: Partial<Record<DragonId, SoulId>> = {}): void {
    const crew = enlist([{ ranks: sameRank(team, 5), fusions: {}, souls: {} }, { ranks: sameRank(mine, 5), fusions: {}, souls }]);
    battle = createBattle(level, 1, crew.ranks, crew.fusions, crew.souls);
    battle.energy = [50, 4];
    sent = [];
    promised = [];
    recording = [];
    const game = { battle, recording, promise: (dragon: string) => promised.push(dragon) } as unknown as Play;
    hand = new LiveHand(game, 1, (command) => sent.push(command));
  }

  function serve(): void {
    const commands = sent.splice(0);
    recording.push(...commands.map((command) => ({ tick: battle.tick, command })));
    step(battle, commands);
  }

  function waitFor(dragon: Fighter): void {
    battle.energy[1] = 50;
    hand.place(dragon, cells[0]!);
    serve();
    while (battle.status === 'running' && canUnleash(battle, dragon) !== 'ok') {
      battle.lives = level.lives;
      step(battle, []);
    }
  }

  beforeEach(() => sit(team));

  it('asks the server, shows the dragon at once and does not ask twice', () => {
    expect(hand.place(mine, cells[0]!)).toBe('ok');
    expect(hand.place(mine, cells[0]!)).toBe('placed');
    expect(sent).toEqual([{ type: 'place', dragon: mine, hex: cells[0] }]);
    expect(promised).toEqual([mine]);
    expect(battle.dragons).toEqual([]);
  });

  it('counts the energy it has already asked for', () => {
    expect(hand.place(mine, cells[0]!)).toBe('ok');
    expect(hand.place(other, cells[1]!)).toBe('energy');
    serve();
    battle.energy[1] = 3;
    expect(hand.place(other, cells[1]!)).toBe('ok');
  });

  it.each([
    ['okibi', {}],
    ['okibi', { okibi: 'cadence' }],
    ['kodama', {}],
    ['kogane', {}],
  ] as const)('counts the price of a power of %s with %j only until the server takes it', (dragon, souls) => {
    sit([dragon, 'shizuku'], souls);
    const caster = fighterOf(dragon, 1);
    waitFor(caster);
    battle.energy[1] = 30;
    expect(hand.unleash(caster)).toBe('ok');
    battle.energy[1] = 3;
    expect(hand.place(other, cells[1]!)).toBe('energy');
    battle.energy[1] = 20;
    serve();
    battle.energy[1] = 3;
    expect(hand.place(other, cells[1]!)).toBe('ok');
  });

  it('launches again a power that its soul has recharged at once', () => {
    sit(team, { okibi: 'hourglass' });
    waitFor(mine);
    battle.energy[1] = 50;
    expect(hand.unleash(mine)).toBe('ok');
    expect(hand.unleash(mine)).toBe('recharging');
    serve();
    battle.recharge[mine] = 0;
    while (canUnleash(battle, mine) !== 'ok') step(battle, []);
    expect(hand.unleash(mine)).toBe('ok');
  });

  it('asks again when the server never answered', () => {
    hand.place(mine, cells[0]!);
    for (let i = 0; i < 40; i++) step(battle, []);
    expect(hand.place(mine, cells[0]!)).toBe('ok');
    expect(sent).toHaveLength(2);
  });

  it('touches only its own dragons, except to free one', () => {
    battle.energy = [50, 50];
    step(battle, [{ type: 'place', dragon: 'okibi', hex: cells[0]! }]);
    hand.retreat('okibi');
    expect(sent).toEqual([]);
    expect(hand.freeDragon('okibi')).toBe(false);
    battle.dragons[0]!.held = 50;
    expect(hand.freeDragon('okibi')).toBe(true);
    expect(hand.freeDragon('okibi')).toBe(true);
    expect(sent).toEqual([{ type: 'free', dragon: 'okibi' }]);
  });
});

class FakeLine extends EventTarget {
  static lines: FakeLine[] = [];
  readyState = 0;
  readonly sent: string[] = [];

  constructor() {
    super();
    FakeLine.lines.push(this);
  }

  send(data: string): void {
    this.sent.push(data);
  }

  close(): void {
    this.readyState = 3;
  }

  say(news: RoomNews | 'pong'): void {
    this.readyState = 1;
    this.dispatchEvent(Object.assign(new Event('message'), { data: news === 'pong' ? news : JSON.stringify(news) }));
  }

  drop(code = 1006): void {
    this.readyState = 3;
    this.dispatchEvent(Object.assign(new Event('close'), { code }));
  }
}

const mate = { name: 'Aki', rank: 12, best: 3, team, isReady: false, isHere: true };
const room: RoomState = { code: 'ABCD', floor: 1, mates: [mate, { ...mate, name: 'Ren' }], you: 1, isFighting: false };

describe('the link with the room', () => {
  let page: EventTarget & { hidden: boolean };
  let calls: string[];
  let party: Party;
  const last = (): FakeLine => FakeLine.lines.at(-1)!;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('WebSocket', { CONNECTING: 0, OPEN: 1 });
    page = Object.assign(new EventTarget(), { hidden: false });
    vi.stubGlobal('document', page);
    vi.stubGlobal('window', Object.assign(new EventTarget(), { setTimeout, clearTimeout, setInterval, clearInterval }));
    FakeLine.lines = [];
    calls = [];
    const note = (name: string) => (value?: unknown) => void calls.push(`${name} ${JSON.stringify(value ?? null)}`);
    const listener: PartyListener = { changed: () => undefined, begin: note('begin'), follow: note('follow'), wish: note('wish'), gains: note('gains'), missed: note('missed'), refused: note('refused'), over: note('over') };
    party = new Party(listener, () => new FakeLine() as unknown as WebSocket);
    party.join('ABCD');
    last().say({ type: 'room', room });
  });

  afterEach(() => {
    party.leave();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('comes back by itself after a cut', () => {
    last().drop();
    expect(party.isCut).toBe(true);
    vi.advanceTimersByTime(400);
    expect(FakeLine.lines).toHaveLength(2);
    last().say({ type: 'room', room });
    expect(party.isCut).toBe(false);
    expect(calls).toEqual([]);
  });

  it('gives up after two minutes without a network', () => {
    last().drop();
    for (let i = 0; i < 60; i++) {
      vi.advanceTimersByTime(5000);
      if (last().readyState !== 3) last().drop();
    }
    expect(calls).toEqual(['over "offline"']);
    expect(party.code).toBeNull();
    const { length } = FakeLine.lines;
    vi.advanceTimersByTime(60_000);
    expect(FakeLine.lines).toHaveLength(length);
  });

  it('notices a silent line, and lives as long as the server answers', () => {
    for (let i = 0; i < 6; i++) {
      vi.advanceTimersByTime(5000);
      expect(last().sent.at(-1)).toBe('ping');
      last().say('pong');
    }
    expect(FakeLine.lines).toHaveLength(1);
    vi.advanceTimersByTime(20_000);
    expect(FakeLine.lines.length).toBeGreaterThan(1);
  });

  it('stays away while the page is hidden, and comes back as soon as it is shown', () => {
    page.hidden = true;
    last().drop(1001);
    vi.advanceTimersByTime(60_000);
    window.dispatchEvent(new Event('online'));
    expect([FakeLine.lines.length, party.isCut]).toEqual([1, true]);
    page.hidden = false;
    page.dispatchEvent(new Event('visibilitychange'));
    expect(FakeLine.lines).toHaveLength(2);
    last().say({ type: 'room', room });
    expect([calls, party.isCut]).toEqual([[], false]);
  });

  it('gives itself two new minutes when the page is shown again, however long it was hidden', () => {
    last().drop();
    vi.advanceTimersByTime(400);
    page.hidden = true;
    vi.setSystemTime(Date.now() + 600_000);
    last().drop();
    expect(calls).toEqual([]);
    page.hidden = false;
    page.dispatchEvent(new Event('visibilitychange'));
    last().drop();
    vi.advanceTimersByTime(400);
    expect([calls, last().readyState]).toEqual([[], 0]);
    for (let i = 0; i < 60; i++) {
      vi.advanceTimersByTime(5000);
      if (last().readyState !== 3) last().drop();
    }
    expect(calls).toEqual(['over "offline"']);
  });

  it('drops a call that slept with the page, and dials again', () => {
    last().drop();
    vi.advanceTimersByTime(400);
    vi.setSystemTime(Date.now() + 600_000);
    page.dispatchEvent(new Event('visibilitychange'));
    vi.advanceTimersByTime(400);
    expect([calls, FakeLine.lines.length]).toEqual([[], 3]);
  });

  it('does not come back when it is refused, replaced or sent away', () => {
    for (const [code, reason] of [[4001, '"elsewhere"'], [1000, 'null']] as const) {
      calls = [];
      party.join('ABCD');
      last().drop(code);
      vi.advanceTimersByTime(10_000);
      expect(calls).toEqual([`over ${reason}`]);
    }
    calls = [];
    party.join('WXYZ');
    last().say({ type: 'refused', error: 'crowded' });
    last().drop(4000);
    expect(calls).toEqual(['over "crowded"']);
  });

  it('follows a battle only once it has begun', () => {
    last().say({ type: 'beat', orders: [], until: 2, speed: 1 });
    expect(calls).toEqual([]);
    last().say({ type: 'battle', battle: { id: 'one', floor: 1, seed: 1, crew: { ranks: {}, fusions: {}, souls: {} }, names: ['Aki', 'Ren'], seat: 1, orders: [], until: 0, speed: 1 } });
    last().say({ type: 'beat', orders: [], until: 2, speed: 1 });
    expect(calls.map((call) => call.split(' ')[0])).toEqual(['begin', 'follow']);
  });

  it('tells a battle that ended during a cut, but not one whose end was heard', () => {
    const battle = { id: 'one', floor: 1, seed: 1, crew: { ranks: {}, fusions: {}, souls: {} }, names: ['Aki', 'Ren'], seat: 1 as const, orders: [], until: 0, speed: 1 };
    const names = (): (string | undefined)[] => calls.map((call) => call.split(' ')[0]);
    last().say({ type: 'battle', battle });
    last().say({ type: 'room', room: { ...room, isFighting: true } });
    last().say({ type: 'end', battle: 'one', status: 'won' });
    last().say({ type: 'room', room });
    expect(names()).toEqual(['begin']);
    last().say({ type: 'battle', battle });
    last().say({ type: 'room', room: { ...room, isFighting: true } });
    last().drop();
    vi.advanceTimersByTime(400);
    last().say({ type: 'gains', battle: 'one', outcome: { floor: 1, isFirst: true, experience: 39, shards: 60, quests: [], player } });
    last().say({ type: 'room', room });
    expect(names()).toEqual(['begin', 'begin', 'gains', 'missed']);
    expect(party.live).toBeNull();
  });
});

describe('the words of a wish', () => {
  const live = { names: ['Aki', 'Ren', 'Yuna'], seat: 1 as const };
  const mates = ['Aki', 'Ren', 'Yuna'].map((name) => ({ ...mate, name }));

  it('ask the others, and tell who is awaited', () => {
    const wish = { type: 'wish', kind: 'wave', seat: 0, yes: [0], left: 8000 } as const;
    expect(wishText({ ...wish, yes: [0] }, live, { ...room, mates })).toBe('Aki veut lancer la vague suivante.');
    expect(wishText({ ...wish, kind: 'pace', yes: [0, 1] }, live, { ...room, mates })).toBe('Tu veux passer en vitesse ×2. On attend Yuna.');
    expect(wishText({ ...wish, seat: 1, yes: [1] }, live, { ...room, mates: mates.map((other) => ({ ...other, isHere: other.name !== 'Yuna' })) })).toBe('Tu veux lancer la vague suivante. On attend Aki.');
  });

  it('say why nothing changed', () => {
    const ended = { type: 'wished', kind: 'pace', seat: 2, ending: 'refused' } as const;
    expect(endingText(ended, live)).toBe('Yuna préfère attendre.');
    expect(endingText({ ...ended, seat: 1 }, live)).toBe('');
    expect(endingText({ ...ended, ending: 'late' }, live)).toContain('rien ne change');
    expect(endingText({ ...ended, ending: 'granted' }, live)).toBe('Vitesse ×2 !');
    expect(endingText({ ...ended, kind: 'wave', ending: 'granted' }, live)).toBe('');
  });
});

describe('the words of the tower', () => {
  it('say what a floor gives, and that a floor already won gives less', () => {
    const climber = { ...player, quests: { ...noQuests, feats: { ...noQuests.feats, climbed: [1, 2, 3] } } };
    expect(floorText(4)).toBe('Étage 4, forêt, difficulté 12');
    expect(prizeText(4, climber)).toBe('Boss : le Grand Veneur. Première victoire : +66\u00a0d’expérience, 60 éclats et 1 âme scellée.');
    expect(prizeText(3, climber)).toBe('Déjà gagné : +28\u00a0d’expérience.');
    expect(prizeText(20, climber)).toContain('+66\u00a0d’expérience');
    expect([1, 4, 5].map((floor) => floorLabel(floor, [1, 2, 3], floor <= 4))).toEqual(['Étage 1, gagné', 'Étage 4, boss', 'Étage 5, fermé']);
    expect(describeClimb({ floor: 4, isFirst: true, experience: 66, shards: 60, quests: [], player })).toBe('Étage 4 gagné avec tes amis : +66 d’expérience et 60 éclats.');
    expect(describeClimb({ floor: 4, isFirst: false, experience: 33, shards: 0, quests: [], player })).toBe('Étage 4 gagné avec tes amis : +33 d’expérience.');
  });
});

describe('the words of the room', () => {
  const crowd = (count: number, changes: Partial<typeof mate> = {}): RoomState => ({ ...room, mates: Array.from({ length: count }, (_, i) => ({ ...mate, name: ['Aki', 'Ren', 'Yuna', 'Sora'][i]!, rank: 60, ...changes })) });

  it('says how many dragons each one can take', () => {
    expect([2, 3, 4].map((count) => limitOf(crowd(count)))).toEqual([9, 6, 5]);
    expect(limitOf({ ...room, mates: [mate, { ...mate, rank: 1 }] })).toBe(3);
    expect(teamNote(team, crowd(3))).toBe('');
    expect(teamNote([], crowd(3))).toBe('Choisis au moins un dragon.');
    expect(teamNote(['okibi', 'shizuku', 'hibana', 'kazan', 'kodama', 'suigin', 'sango', 'hayate'], crowd(3))).toBe('À 3 joueurs, chacun prend 6 dragons au plus : retires-en 2.');
  });

  it('says who is awaited', () => {
    expect(hostNote(crowd(1))).toContain('au moins 2 joueurs');
    expect(hostNote(crowd(2))).toBe('On attend Ren.');
    expect(hostNote(crowd(3))).toBe('On attend Ren et Yuna.');
    expect(hostNote(crowd(3, { isReady: true }))).toBe('Tout le monde est prêt !');
    expect(guestNote({ ...crowd(2, { isReady: true }) })).toContain('Aki lance le combat');
    expect(mateText({ ...mate, isHere: false }, false)).toBe('Absent');
    expect(mateText({ ...mate, isReady: true }, false)).toBe('Prêt, 3 dragons');
  });

  it('shares the damage between the players', () => {
    expect(sharesOf({ energy: [1, 1, 1], stats: { dealt: { okibi: 500, 'okibi-1': 1200, 'hibana-1': 300 } } as unknown as Battle['stats'] })).toEqual([5, 15, 0]);
  });
});
