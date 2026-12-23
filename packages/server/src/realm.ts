import { DurableObject } from 'cloudflare:workers';
import { describeCard, gainExperience, hexKey, isReachable, levelOf, parseHex, parseRecording, replay, rewardOf, RULES, starterIds } from '@ryujin/sim';
import type { Hex, Ranks, Recording, Reward } from '@ryujin/sim';
import { addressOf, readBody, readSession, refuse, Refusal, reply, sessionCookie } from './http.ts';
import type { DragonProgress, Friend, Outcome, Player, Ticket, Welcome } from './protocol.ts';
import { digest, digestRecoveryCode, randomRecoveryCode, randomSeed, randomToken, sameInvitation } from './secrets.ts';

const MAX_PLAYERS = 10;
const MAX_FAILURES = 10;
const FAILURE_WINDOW = 15 * 60 * 1000;
const MIN_INVITE_LENGTH = 12;
const SESSION_SECONDS = 365 * 24 * 60 * 60;
const SESSION_RENEWAL = 24 * 60 * 60 * 1000;
const KEPT_BATTLES = 20;
const NAME = /^[\p{L}\p{N}][\p{L}\p{N} _-]{0,14}[\p{L}\p{N}]$/u;

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS players (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    name_key TEXT NOT NULL UNIQUE,
    recovery_hash TEXT NOT NULL UNIQUE,
    rank INTEGER NOT NULL DEFAULT 1,
    experience INTEGER NOT NULL DEFAULT 0,
    shards INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS dragons (
    player TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    dragon TEXT NOT NULL,
    rank INTEGER NOT NULL DEFAULT 1,
    experience INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (player, dragon)
  );
  CREATE TABLE IF NOT EXISTS sessions (
    hash TEXT PRIMARY KEY,
    player TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL
  );
  DROP TABLE IF EXISTS battles;
  CREATE TABLE IF NOT EXISTS expeditions (
    id TEXT PRIMARY KEY,
    player TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    q INTEGER NOT NULL,
    r INTEGER NOT NULL,
    seed INTEGER NOT NULL,
    ranks TEXT NOT NULL,
    started_at INTEGER NOT NULL,
    outcome TEXT
  );
  CREATE INDEX IF NOT EXISTS expeditions_by_player ON expeditions (player, started_at);
  CREATE TABLE IF NOT EXISTS victories (
    player TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    q INTEGER NOT NULL,
    r INTEGER NOT NULL,
    won_at INTEGER NOT NULL,
    PRIMARY KEY (player, q, r)
  );
  CREATE INDEX IF NOT EXISTS victories_by_date ON victories (player, won_at);
  CREATE TABLE IF NOT EXISTS failures (
    address TEXT NOT NULL,
    at INTEGER NOT NULL
  );
`;

type Row = Record<string, SqlStorageValue>;

interface PlayerRow extends Row {
  id: string;
  name: string;
  rank: number;
  experience: number;
  shards: number;
}

interface DragonRow extends Row {
  dragon: DragonProgress['id'];
  rank: number;
  experience: number;
}

interface BattleRow extends Row {
  id: string;
  q: number;
  r: number;
  seed: number;
  ranks: string;
  outcome: string | null;
}

interface FriendRow extends Row {
  name: string;
  rank: number;
  q: number | null;
  r: number | null;
}

interface Result extends Reward {
  won: boolean;
}

export class Realm extends DurableObject<Env> {
  private readonly sql = this.ctx.storage.sql;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql.exec(SCHEMA);
  }

  override async fetch(request: Request): Promise<Response> {
    try {
      return await this.route(request);
    } catch (error) {
      if (error instanceof Refusal) return refuse(error);
      console.error(error);
      return refuse(new Refusal(500, 'internal'));
    }
  }

  private route(request: Request): Promise<Response> {
    const path = new URL(request.url).pathname;
    const battle = /^\/api\/battles\/([\w-]{1,64})\/finish$/.exec(path)?.[1];
    if (request.method === 'POST' && battle) return this.finishBattle(request, battle);
    switch (`${request.method} ${path}`) {
      case 'POST /api/join':
        return this.join(request);
      case 'POST /api/recover':
        return this.recover(request);
      case 'POST /api/recovery-code':
        return this.renewRecoveryCode(request);
      case 'GET /api/me':
        return this.describe(request);
      case 'DELETE /api/me':
        return this.erase(request);
      case 'GET /api/friends':
        return this.listFriends(request);
      case 'POST /api/battles':
        return this.startBattle(request);
      default:
        throw new Refusal(404, 'unknown');
    }
  }

  private async join(request: Request): Promise<Response> {
    const { invite, name } = await readBody(request);
    if (await this.findPlayer(request)) throw new Refusal(409, 'member');
    const address = addressOf(request);
    this.assertPatience(address);
    if ((this.env.INVITE_CODE ?? '').trim().length < MIN_INVITE_LENGTH) throw new Refusal(503, 'closed');
    const cleanName = typeof name === 'string' ? name.normalize('NFC').trim().replace(/\s+/g, ' ') : '';
    if (!NAME.test(cleanName)) throw new Refusal(422, 'name');
    if (typeof invite !== 'string' || !(await sameInvitation(invite, this.env.INVITE_CODE))) this.fail(address, 'invite');
    const recovery = randomRecoveryCode();
    const [recoveryHash, session] = await Promise.all([digestRecoveryCode(recovery), this.prepareSession()]);
    const id = crypto.randomUUID();
    const nameKey = cleanName.toLocaleLowerCase('fr');
    this.ctx.storage.transactionSync(() => {
      if (this.count('SELECT count(*) AS total FROM players') >= MAX_PLAYERS) throw new Refusal(409, 'full');
      if (this.count('SELECT count(*) AS total FROM players WHERE name_key = ?', nameKey) > 0) throw new Refusal(409, 'taken');
      this.sql.exec('INSERT INTO players (id, name, name_key, recovery_hash, created_at) VALUES (?, ?, ?, ?, ?)', id, cleanName, nameKey, recoveryHash, Date.now());
      for (const dragon of starterIds) this.sql.exec('INSERT INTO dragons (player, dragon) VALUES (?, ?)', id, dragon);
      session.save(id);
    });
    return reply({ player: this.playerOf(id), recovery } satisfies Welcome, 201, session.cookie);
  }

  private async recover(request: Request): Promise<Response> {
    const { code } = await readBody(request);
    const address = addressOf(request);
    this.assertPatience(address);
    const [hash, session] = await Promise.all([digestRecoveryCode(typeof code === 'string' ? code : ''), this.prepareSession()]);
    const [player] = this.sql.exec<PlayerRow>('SELECT * FROM players WHERE recovery_hash = ?', hash);
    if (!player) return this.fail(address, 'code');
    session.save(player.id);
    return reply(this.playerOf(player.id), 200, session.cookie);
  }

  private async renewRecoveryCode(request: Request): Promise<Response> {
    const { player } = await this.authenticate(request);
    const recovery = randomRecoveryCode();
    this.sql.exec('UPDATE players SET recovery_hash = ? WHERE id = ?', await digestRecoveryCode(recovery), player);
    return reply({ recovery });
  }

  private async describe(request: Request): Promise<Response> {
    const { player, hash, expiresAt } = await this.authenticate(request);
    const renewed = Date.now() + SESSION_SECONDS * 1000;
    if (renewed - expiresAt < SESSION_RENEWAL) return reply(this.playerOf(player));
    this.sql.exec('UPDATE sessions SET expires_at = ? WHERE hash = ?', renewed, hash);
    return reply(this.playerOf(player), 200, sessionCookie(readSession(request), SESSION_SECONDS));
  }

  private async erase(request: Request): Promise<Response> {
    const { player } = await this.authenticate(request);
    this.sql.exec('DELETE FROM players WHERE id = ?', player);
    return reply(null, 204, sessionCookie('', 0));
  }

  private async listFriends(request: Request): Promise<Response> {
    const { player } = await this.authenticate(request);
    const rows = this.sql.exec<FriendRow>(
      `SELECT name, rank, victories.q, victories.r FROM players
       LEFT JOIN victories ON victories.rowid = (SELECT rowid FROM victories WHERE player = players.id ORDER BY won_at DESC, rowid DESC LIMIT 1)
       WHERE players.id <> ? ORDER BY rank DESC, name_key`,
      player,
    );
    return reply(rows.toArray().map(({ name, rank, q, r }): Friend => ({ name, rank, hex: q === null || r === null ? null : { q, r } })));
  }

  private async startBattle(request: Request): Promise<Response> {
    const { player } = await this.authenticate(request);
    const body = await readBody(request);
    this.assertRules(body['rules']);
    const hex = parseHex(body['hex']);
    if (!hex) throw new Refusal(422, 'request');
    if (!this.canExplore(player, hex)) throw new Refusal(409, 'unreachable');
    const ranks: Ranks = Object.fromEntries(this.dragonsOf(player).map(({ id, rank }) => [id, rank]));
    const ticket: Ticket = { id: crypto.randomUUID(), seed: randomSeed(), ranks, hex };
    this.sql.exec('INSERT INTO expeditions (id, player, q, r, seed, ranks, started_at) VALUES (?, ?, ?, ?, ?, ?, ?)', ticket.id, player, hex.q, hex.r, ticket.seed, JSON.stringify(ranks), Date.now());
    this.sql.exec('DELETE FROM expeditions WHERE player = ?1 AND id NOT IN (SELECT id FROM expeditions WHERE player = ?1 ORDER BY started_at DESC, rowid DESC LIMIT ?2)', player, KEPT_BATTLES);
    return reply(ticket, 201);
  }

  private async finishBattle(request: Request, id: string): Promise<Response> {
    const { player } = await this.authenticate(request);
    const body = await readBody(request);
    const [battle] = this.sql.exec<BattleRow>('SELECT * FROM expeditions WHERE id = ? AND player = ?', id, player);
    if (!battle) throw new Refusal(404, 'battle');
    if (battle.outcome) return reply(this.describeOutcome(player, JSON.parse(battle.outcome) as Result));
    this.assertRules(body['rules']);
    const recording = parseRecording(body['recording']);
    if (!recording) throw new Refusal(422, 'request');
    return reply(this.settle(player, battle, recording));
  }

  private settle(player: string, row: BattleRow, recording: Recording): Outcome {
    const card = describeCard({ q: row.q, r: row.r });
    const battle = replay(levelOf(card), row.seed, JSON.parse(row.ranks) as Ranks, recording);
    const won = battle.status === 'won';
    return this.ctx.storage.transactionSync(() => {
      const fresh = won && this.canExplore(player, card.hex);
      const result: Result = { won, ...(fresh ? rewardOf(card, battle) : { experience: 0, shards: 0, challenge: false }) };
      if (fresh) {
        this.sql.exec('INSERT INTO victories (player, q, r, won_at) VALUES (?, ?, ?, ?)', player, row.q, row.r, Date.now());
        this.reward(player, result);
      }
      this.sql.exec('UPDATE expeditions SET outcome = ? WHERE id = ?', JSON.stringify(result), row.id);
      return this.describeOutcome(player, result);
    });
  }

  private describeOutcome(player: string, result: Result): Outcome {
    return { ...result, player: this.playerOf(player) };
  }

  private canExplore(player: string, hex: Hex): boolean {
    const won = new Set(this.victoriesOf(player).map(([q, r]) => hexKey({ q, r })));
    return isReachable(hex, (cell) => won.has(hexKey(cell)));
  }

  private victoriesOf(player: string): [number, number][] {
    const rows = this.sql.exec<{ q: number; r: number }>('SELECT q, r FROM victories WHERE player = ? ORDER BY won_at, rowid', player).toArray();
    return rows.map(({ q, r }) => [q, r]);
  }

  private reward(player: string, { experience, shards }: Reward): void {
    const progress = gainExperience(this.playerOf(player), experience);
    this.sql.exec('UPDATE players SET rank = ?, experience = ?, shards = shards + ? WHERE id = ?', progress.rank, progress.experience, shards, player);
    for (const dragon of this.dragonsOf(player)) {
      const next = gainExperience(dragon, experience, progress.rank);
      this.sql.exec('UPDATE dragons SET rank = ?, experience = ? WHERE player = ? AND dragon = ?', next.rank, next.experience, player, dragon.id);
    }
  }

  private playerOf(id: string): Player {
    const { name, rank, experience, shards } = this.sql.exec<PlayerRow>('SELECT * FROM players WHERE id = ?', id).one();
    return { name, rank, experience, shards, dragons: this.dragonsOf(id), won: this.victoriesOf(id) };
  }

  private dragonsOf(player: string): DragonProgress[] {
    const rows = this.sql.exec<DragonRow>('SELECT dragon, rank, experience FROM dragons WHERE player = ? ORDER BY rowid', player).toArray();
    return rows.map(({ dragon, rank, experience }) => ({ id: dragon, rank, experience }));
  }

  private count(query: string, ...values: SqlStorageValue[]): number {
    return this.sql.exec<{ total: number }>(query, ...values).one().total;
  }

  private assertRules(rules: unknown): void {
    if (rules !== RULES) throw new Refusal(409, 'outdated');
  }

  private assertPatience(address: string): void {
    this.sql.exec('DELETE FROM failures WHERE at < ?', Date.now() - FAILURE_WINDOW);
    if (this.count('SELECT count(*) AS total FROM failures WHERE address = ?', address) >= MAX_FAILURES) throw new Refusal(429, 'wait');
  }

  private fail(address: string, code: 'code' | 'invite'): never {
    this.sql.exec('INSERT INTO failures (address, at) VALUES (?, ?)', address, Date.now());
    throw new Refusal(403, code);
  }

  private async prepareSession(): Promise<{ cookie: string; save(player: string): void }> {
    const token = randomToken();
    const hash = await digest(token);
    return {
      cookie: sessionCookie(token, SESSION_SECONDS),
      save: (player) => {
        this.sql.exec('DELETE FROM sessions WHERE expires_at < ?', Date.now());
        this.sql.exec('INSERT INTO sessions (hash, player, expires_at) VALUES (?, ?, ?)', hash, player, Date.now() + SESSION_SECONDS * 1000);
      },
    };
  }

  private async findPlayer(request: Request): Promise<{ player: string; hash: string; expiresAt: number } | null> {
    const hash = await digest(readSession(request));
    const [session] = this.sql.exec<{ player: string; expires_at: number }>('SELECT player, expires_at FROM sessions WHERE hash = ? AND expires_at > ?', hash, Date.now());
    return session ? { player: session.player, hash, expiresAt: session.expires_at } : null;
  }

  private async authenticate(request: Request): Promise<{ player: string; hash: string; expiresAt: number }> {
    const session = await this.findPlayer(request);
    if (!session) throw new Refusal(401, 'signed-out');
    return session;
  }
}
