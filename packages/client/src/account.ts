import { RULES } from '@ryujin/sim';
import type { DragonId, Hex, Recording } from '@ryujin/sim';
import type { Chronicle, ErrorCode, FinishRequest, Friend, FusionRequest, JoinRequest, Outcome, Player, StartRequest, Summoning, SummonRequest, Ticket, Welcome } from '@ryujin/server/protocol';

const PENDING_KEY = 'ryujin.pending';
const SUMMON_KEY = 'ryujin.summon';
const MAX_PENDING = 20;
const PATIENCE = 12_000;
export const RECONNECTION_DELAY = 6000;

export type Status = 'loading' | 'guest' | 'member' | 'offline';

interface PendingResult extends FinishRequest {
  id: string;
}

interface PendingSummon extends SummonRequest {
  owner: string;
}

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
  throw new ServerError((answer as { error?: ErrorCode } | null)?.error ?? 'offline');
}

function readPending(): PendingResult[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(PENDING_KEY) ?? '[]');
    return Array.isArray(stored) ? (stored as PendingResult[]) : [];
  } catch {
    return [];
  }
}

function writePending(results: PendingResult[]): void {
  try {
    localStorage.setItem(PENDING_KEY, JSON.stringify(results.slice(-MAX_PENDING)));
  } catch {
    console.warn('Pending results could not be stored');
  }
}

function readSummon(): PendingSummon | null {
  try {
    const { id, count, owner } = JSON.parse(localStorage.getItem(SUMMON_KEY) ?? '{}') as Partial<PendingSummon>;
    return typeof id === 'string' && Number.isInteger(count) && typeof owner === 'string' ? { id, count: count!, owner } : null;
  } catch {
    return null;
  }
}

function writeSummon(request: PendingSummon | null): void {
  try {
    if (request) localStorage.setItem(SUMMON_KEY, JSON.stringify(request));
    else localStorage.removeItem(SUMMON_KEY);
  } catch {
    console.warn('The pending summon could not be stored');
  }
}

export class Account {
  status: Status = 'loading';
  player: Player | null = null;
  private readonly changed: () => void;
  private readonly dropped: (error: ServerError) => void;
  private flushing: Promise<void> | null = null;
  private reconnection = 0;
  private keptSummon: PendingSummon | null = null;

  constructor(changed: () => void, dropped: (error: ServerError) => void) {
    this.changed = changed;
    this.dropped = dropped;
  }

  async load(): Promise<void> {
    window.clearTimeout(this.reconnection);
    const known = this.player;
    try {
      this.welcome(await call<Player>('GET', 'me'));
      await this.flush();
    } catch (error) {
      if (this.player === known) this.lose(error);
    }
  }

  async join(request: JoinRequest): Promise<string> {
    const { player, recovery } = await call<Welcome>('POST', 'join', request);
    this.welcome(player);
    return recovery;
  }

  async recover(code: string): Promise<void> {
    this.welcome(await call<Player>('POST', 'recover', { code }));
  }

  async renewRecoveryCode(): Promise<string> {
    return (await call<{ recovery: string }>('POST', 'recovery-code')).recovery;
  }

  async erase(): Promise<void> {
    await call('DELETE', 'me');
    writePending([]);
    this.keepSummon(null);
    this.player = null;
    this.status = 'guest';
    this.changed();
  }

  async friends(): Promise<Friend[]> {
    try {
      return await call<Friend[]>('GET', 'friends');
    } catch {
      return [];
    }
  }

  get pendingSummon(): SummonRequest | null {
    const kept = this.keptSummon ?? readSummon();
    return kept && kept.owner === this.player?.name ? { id: kept.id, count: kept.count } : null;
  }

  async summon(request: SummonRequest): Promise<Summoning> {
    if (this.player) this.keepSummon({ ...request, owner: this.player.name });
    try {
      const summoning = await call<Summoning>('POST', 'summons', request);
      this.welcome(summoning.player);
      return summoning;
    } catch (error) {
      if (error instanceof ServerError && !['offline', 'signed-out', 'internal'].includes(error.code)) this.keepSummon(null);
      throw error;
    }
  }

  confirmSummon(): void {
    this.keepSummon(null);
  }

  chronicle(): Promise<Chronicle> {
    return call<Chronicle>('GET', 'summons');
  }

  async fuse(dragon: DragonId): Promise<void> {
    const request: FusionRequest = { dragon };
    this.welcome(await call<Player>('POST', 'fusions', request));
  }

  startBattle(hex: Hex, team: DragonId[]): Promise<Ticket> {
    const request: StartRequest = { rules: RULES, hex, team };
    return call<Ticket>('POST', 'battles', request);
  }

  async finishBattle({ id }: Ticket, recording: Recording): Promise<Outcome | null> {
    const result: PendingResult = { id, rules: RULES, recording };
    writePending([...readPending(), result]);
    try {
      return await this.send(result);
    } catch (error) {
      if (error instanceof ServerError && error.code === 'offline') return null;
      throw error;
    }
  }

  flush(): Promise<void> {
    this.flushing ??= this.sendPending().finally(() => {
      this.flushing = null;
    });
    return this.flushing;
  }

  private async sendPending(): Promise<void> {
    for (const result of readPending()) {
      try {
        await this.send(result);
      } catch (error) {
        if (error instanceof ServerError && error.code === 'offline') return;
        if (error instanceof ServerError && error.code === 'outdated') this.dropped(error);
      }
    }
  }

  private async send(result: PendingResult): Promise<Outcome> {
    try {
      const outcome = await call<Outcome>('POST', `battles/${result.id}/finish`, { rules: result.rules, recording: result.recording });
      this.forget(result.id);
      this.welcome(outcome.player);
      return outcome;
    } catch (error) {
      if (error instanceof ServerError && !['offline', 'signed-out', 'internal'].includes(error.code)) this.forget(result.id);
      throw error;
    }
  }

  private keepSummon(request: PendingSummon | null): void {
    this.keptSummon = request;
    writeSummon(request);
  }

  private forget(id: string): void {
    writePending(readPending().filter((result) => result.id !== id));
  }

  private welcome(player: Player): void {
    this.player = player;
    this.status = 'member';
    this.changed();
  }

  private lose(error: unknown): void {
    this.player = null;
    this.status = error instanceof ServerError && error.code === 'signed-out' ? 'guest' : 'offline';
    if (this.status === 'offline') this.reconnection = window.setTimeout(() => void this.load(), RECONNECTION_DELAY);
    this.changed();
  }
}
