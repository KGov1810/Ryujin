import { isLessonStep, LESSON_DRAWS, RULES } from '@ryujin/sim';
import type { Card, DragonId, LessonStep, Recording, TipId } from '@ryujin/sim';
import type { Chronicle, ErrorCode, FinishRequest, Friend, FusionRequest, JoinRequest, LessonRequest, Opening, OpenRequest, Outcome, Player, RecycleRequest, RenameRequest, RoomListing, RoomRequest, StartRequest, Summoning, SummonRequest, Ticket, TipRequest, WearRequest, Welcome } from '@ryujin/server/protocol';
import { KeptRequest } from './kept-request.ts';
import type { CountedRequest } from './kept-request.ts';
import { isOwn, KeptVictories } from './kept-victories.ts';
import type { KeptVictory } from './kept-victories.ts';
import { LIVE_RULES } from './live/link.ts';

const PATIENCE = 12_000;
const LONGEST_DELAY = 5 * 60 * 1000;
const NOBODY = '';
const MIDNIGHT_MARGIN = 2000;
const LESSON = 'lesson';
const TAUGHT: Pick<Player, 'lesson' | 'tips'> = { lesson: null, tips: [] };
export const RECONNECTION_DELAY = 6000;

export type Status = 'loading' | 'guest' | 'member' | 'offline';

export class ServerError extends Error {
  readonly code: ErrorCode | 'offline';

  constructor(code: ErrorCode | 'offline') {
    super(code);
    this.code = code;
  }
}

async function call<T>(method: 'GET' | 'POST' | 'DELETE', path: string, body: object = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`./api/${path}`, {
      method,
      credentials: 'same-origin',
      signal: AbortSignal.timeout(PATIENCE),
      ...(method === 'POST' ? { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}),
    });
  } catch {
    throw new ServerError('offline');
  }
  if (response.status === 204) return undefined as T;
  const answer: unknown = await response.json().catch(() => null);
  if (response.ok && answer) return answer as T;
  throw new ServerError((answer as { error?: ErrorCode } | null)?.error ?? (response.status >= 500 ? 'internal' : 'offline'));
}

export type Verdict = Outcome | ServerError;

const isFinal = (error: unknown): boolean => error instanceof ServerError && !['offline', 'signed-out', 'internal'].includes(error.code);

const isInterrupted = (verdict: Verdict): verdict is ServerError => verdict instanceof ServerError && (verdict.code === 'offline' || verdict.code === 'signed-out');

export class Account {
  status: Status = 'loading';
  player: Player | null = null;
  private readonly changed: () => void;
  private readonly judged: (battle: string, verdict: Verdict) => void;
  private readonly victories = new KeptVictories();
  private readonly fighters = new Map<string, string>();
  private flushing: Promise<void> | null = null;
  private reconnection = 0;
  private delay = RECONNECTION_DELAY;
  private midnight = Infinity;
  private readonly keptJoin = new KeptRequest('ryujin.join');
  private readonly keptSummon = new KeptRequest('ryujin.summon');
  private readonly keptOpening = new KeptRequest('ryujin.opening');
  private readonly keptLesson = new KeptRequest('ryujin.lesson');

  constructor(changed: () => void, judged: (battle: string, verdict: Verdict) => void) {
    this.changed = changed;
    this.judged = judged;
  }

  async load(): Promise<void> {
    const known = this.player;
    try {
      this.welcome(await call<Player>('GET', 'me'));
      await this.flush();
    } catch (error) {
      if (!(error instanceof ServerError)) console.error(error);
      else if (this.player === known) this.lose(error);
    }
  }

  reconnect(): Promise<void> {
    return this.status === 'member' ? this.flush() : this.load();
  }

  async join({ invite, name }: Omit<JoinRequest, 'id'>): Promise<string> {
    const kept = this.keptJoin.of(NOBODY) ?? { id: crypto.randomUUID(), count: 1 };
    this.keptJoin.keep(kept, NOBODY);
    const request: JoinRequest = { id: kept.id, invite, name };
    const { player, recovery } = await call<Welcome>('POST', 'join', request);
    this.keptJoin.forget();
    this.welcome(player);
    return recovery;
  }

  async recover(code: string): Promise<void> {
    this.welcome(await call<Player>('POST', 'recover', { code }));
    void this.flush();
  }

  async renewRecoveryCode(): Promise<string> {
    return (await call<{ recovery: string }>('POST', 'recovery-code')).recovery;
  }

  async rename(name: string): Promise<string> {
    const owner = this.player?.name;
    const request: RenameRequest = { name };
    const player = await call<Player>('POST', 'name', request);
    if (owner !== undefined) for (const kept of [this.keptSummon, this.keptOpening, this.keptLesson, this.victories]) kept.hand(owner, player.name);
    this.welcome(player);
    return player.name;
  }

  async erase(): Promise<void> {
    await call('DELETE', 'me');
    window.clearTimeout(this.reconnection);
    this.victories.forget(this.player?.name);
    this.keptSummon.forget();
    this.keptOpening.forget();
    this.keptLesson.forget();
    this.player = null;
    this.status = 'guest';
    this.changed();
  }

  friends(): Promise<Friend[] | null> {
    return call<Friend[]>('GET', 'friends').catch(() => null);
  }

  rooms(): Promise<RoomListing[]> {
    return call<RoomListing[]>('GET', 'rooms');
  }

  openRoom(floor: number): Promise<RoomListing> {
    const request: RoomRequest = { rules: LIVE_RULES, floor };
    return call<RoomListing>('POST', 'rooms', request);
  }

  hearGains(player: Player): void {
    if (this.player?.name === player.name) this.welcome(player);
  }

  async refresh(): Promise<void> {
    const known = this.player;
    if (!known) return;
    try {
      const player = await call<Player>('GET', 'me');
      if (this.player === known) this.welcome(player);
    } catch (error) {
      if (this.player !== known) return;
      if (error instanceof ServerError && error.code === 'signed-out') this.lose(error);
      else this.midnight = Date.now() + RECONNECTION_DELAY;
    }
  }

  get pendingSummon(): SummonRequest | null {
    return this.keptSummon.of(this.player?.name);
  }

  summon(request: SummonRequest): Promise<Summoning> {
    return this.sendKept<Summoning>(this.keptSummon, 'summons', request);
  }

  confirmSummon(): void {
    this.keptSummon.forget();
  }

  get pendingLesson(): LessonStep | null {
    const step = this.keptLesson.of(this.player?.name)?.count;
    const next = this.player?.lesson ?? LESSON_DRAWS.length;
    return isLessonStep(step) && (step === next || step === next - 1) ? step : null;
  }

  learn(step: LessonStep): Promise<Summoning> {
    const body: LessonRequest = { step };
    return this.sendKept<Summoning>(this.keptLesson, 'lesson', { id: LESSON, count: step }, body);
  }

  confirmLesson(): void {
    this.keptLesson.forget();
  }

  async skipLesson(step: LessonStep): Promise<void> {
    const body: LessonRequest = { step };
    this.welcome((await call<Summoning>('POST', 'lesson', body)).player);
  }

  async hideTip(tip: TipId): Promise<void> {
    if (!this.player) return;
    this.player = { ...this.player, tips: this.player.tips.filter((id) => id !== tip) };
    const known = this.player;
    const body: TipRequest = { tip };
    const player = await call<Player>('POST', 'tips', body).catch(() => null);
    if (player && this.player === known) this.welcome(player);
  }

  get pendingOpening(): OpenRequest | null {
    return this.keptOpening.of(this.player?.name);
  }

  openSouls(request: OpenRequest): Promise<Opening> {
    return this.sendKept<Opening>(this.keptOpening, 'souls/open', request);
  }

  confirmOpening(): void {
    this.keptOpening.forget();
  }

  async wearSoul(request: WearRequest): Promise<void> {
    this.welcome(await call<Player>('POST', 'souls/wear', request));
  }

  async recycleSoul(request: RecycleRequest): Promise<void> {
    this.welcome(await call<Player>('POST', 'souls/recycle', request));
  }

  async seeQuests(): Promise<void> {
    const known = this.player;
    const player = await call<Player>('POST', 'quests/seen').catch(() => null);
    if (player && this.player === known) this.welcome(player);
  }

  async spinWheel(): Promise<void> {
    this.welcome(await call<Player>('POST', 'wheel'));
  }

  chronicle(): Promise<Chronicle> {
    return call<Chronicle>('GET', 'summons');
  }

  async fuse(dragon: DragonId): Promise<void> {
    const request: FusionRequest = { dragon };
    this.welcome(await call<Player>('POST', 'fusions', request));
  }

  async startBattle({ hex, event }: Card, team: DragonId[]): Promise<Ticket> {
    const owner = this.player?.name;
    const request: StartRequest = { rules: RULES, hex, event, team };
    const ticket = await call<Ticket>('POST', 'battles', request);
    if (owner !== undefined) this.fighters.set(ticket.id, owner);
    return ticket;
  }

  finishBattle(battle: string, recording: Recording): Promise<void> {
    const owner = this.fighters.get(battle) ?? this.player?.name;
    this.victories.add({ id: battle, rules: RULES, recording, ...(owner !== undefined && { owner }) });
    return this.flush();
  }

  flush(): Promise<void> {
    this.flushing ??= this.sendVictories().finally(() => {
      this.flushing = null;
    });
    return this.flushing;
  }

  private get ownVictories(): KeptVictory[] {
    return this.victories.list().filter((victory) => isOwn(victory, this.player?.name));
  }

  private async sendVictories(): Promise<void> {
    const sent = new Set<string>();
    const next = (): KeptVictory | undefined => this.victories.list().find(({ id }) => !sent.has(id));
    for (let victory = next(); victory; victory = next()) {
      const verdict = await this.send(victory);
      if (isInterrupted(verdict)) return this.interrupt(verdict);
      sent.add(victory.id);
      if (isOwn(victory, this.player?.name) || !(verdict instanceof ServerError)) this.settle(victory.id, verdict);
    }
    if (this.ownVictories.length === 0) return;
    this.delay = Math.min(this.delay * 2, LONGEST_DELAY);
    this.reconnectAfter(this.delay);
  }

  private async send({ id, rules, recording }: KeptVictory): Promise<Verdict> {
    const request: FinishRequest = { rules, recording };
    try {
      return await call<Outcome>('POST', `battles/${id}/finish`, request);
    } catch (error) {
      if (error instanceof ServerError) return error;
      throw error;
    }
  }

  private settle(battle: string, verdict: Verdict): void {
    if (!(verdict instanceof ServerError) || isFinal(verdict)) this.victories.remove(battle);
    if (!(verdict instanceof ServerError)) {
      this.delay = RECONNECTION_DELAY;
      this.welcome(verdict.player);
    }
    this.judged(battle, verdict);
  }

  private interrupt(verdict: ServerError): void {
    for (const { id } of this.ownVictories) this.judged(id, verdict);
    if (verdict.code === 'signed-out') this.lose(verdict);
    else this.reconnectAfter(RECONNECTION_DELAY);
  }

  private async sendKept<T extends { player: Player }>(kept: KeptRequest, path: string, request: CountedRequest, body: object = request): Promise<T> {
    if (this.player) kept.keep(request, this.player.name);
    try {
      const answer = await call<T>('POST', path, body);
      this.welcome(answer.player);
      return answer;
    } catch (error) {
      if (isFinal(error)) kept.forget();
      throw error;
    }
  }

  watchMidnight(): void {
    if (this.status !== 'member' || Date.now() < this.midnight) return;
    this.midnight = Infinity;
    void this.refresh();
  }

  private welcome(player: Player): void {
    this.player = { ...TAUGHT, ...player };
    this.status = 'member';
    this.midnight = Date.now() + player.eventsEndIn + MIDNIGHT_MARGIN;
    this.changed();
  }

  private lose({ code }: ServerError): void {
    this.player = null;
    this.status = code === 'signed-out' ? 'guest' : 'offline';
    if (this.status === 'offline') this.reconnectAfter(RECONNECTION_DELAY);
    this.changed();
  }

  private reconnectAfter(delay: number): void {
    window.clearTimeout(this.reconnection);
    this.reconnection = window.setTimeout(() => void this.reconnect(), delay);
  }
}
