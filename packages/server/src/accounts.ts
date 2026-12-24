import { starterIds } from '@ryujin/sim';
import { addressOf, readBody, readSession, Refusal, reply, sessionCookie } from './http.ts';
import type { Players } from './players.ts';
import type { Welcome } from './protocol.ts';
import { digest, digestRecoveryCode, randomRecoveryCode, randomToken, sameInvitation } from './secrets.ts';
import { offerFirstSouls } from './souls.ts';

const MAX_PLAYERS = 10;
const MAX_FAILURES = 10;
const FAILURE_WINDOW = 15 * 60 * 1000;
const MIN_INVITE_LENGTH = 12;
const SESSION_SECONDS = 365 * 24 * 60 * 60;
const SESSION_RENEWAL = 24 * 60 * 60 * 1000;
const NAME = /^[\p{L}\p{N}][\p{L}\p{N} _-]{0,14}[\p{L}\p{N}]$/u;

interface Session {
  player: string;
  hash: string;
  expiresAt: number;
}

export class Accounts {
  private readonly storage: DurableObjectStorage;
  private readonly sql: SqlStorage;
  private readonly players: Players;
  private readonly invitation: string;

  constructor(storage: DurableObjectStorage, players: Players, invitation: string) {
    this.storage = storage;
    this.sql = storage.sql;
    this.players = players;
    this.invitation = invitation;
  }

  async join(request: Request): Promise<Response> {
    const { invite, name } = await readBody(request);
    if (await this.findSession(request)) throw new Refusal(409, 'member');
    const address = addressOf(request);
    this.assertPatience(address);
    if (this.invitation.trim().length < MIN_INVITE_LENGTH) throw new Refusal(503, 'closed');
    const cleanName = typeof name === 'string' ? name.normalize('NFC').trim().replace(/\s+/g, ' ') : '';
    if (!NAME.test(cleanName)) throw new Refusal(422, 'name');
    if (typeof invite !== 'string' || !(await sameInvitation(invite, this.invitation))) this.fail(address, 'invite');
    const recovery = randomRecoveryCode();
    const [recoveryHash, session] = await Promise.all([digestRecoveryCode(recovery), this.prepareSession()]);
    const id = crypto.randomUUID();
    const nameKey = cleanName.toLocaleLowerCase('fr');
    this.storage.transactionSync(() => {
      if (this.count('SELECT count(*) AS total FROM players') >= MAX_PLAYERS) throw new Refusal(409, 'full');
      if (this.count('SELECT count(*) AS total FROM players WHERE name_key = ?', nameKey) > 0) throw new Refusal(409, 'taken');
      this.sql.exec('INSERT INTO players (id, name, name_key, recovery_hash, created_at) VALUES (?, ?, ?, ?, ?)', id, cleanName, nameKey, recoveryHash, Date.now());
      for (const dragon of starterIds) this.sql.exec('INSERT INTO dragons (player, dragon) VALUES (?, ?)', id, dragon);
      offerFirstSouls(this.sql);
      session.save(id);
    });
    return reply({ player: this.players.find(id), recovery } satisfies Welcome, 201, session.cookie);
  }

  async recover(request: Request): Promise<Response> {
    const { code } = await readBody(request);
    const address = addressOf(request);
    this.assertPatience(address);
    const [hash, session] = await Promise.all([digestRecoveryCode(typeof code === 'string' ? code : ''), this.prepareSession()]);
    const [player] = this.sql.exec<{ id: string }>('SELECT id FROM players WHERE recovery_hash = ?', hash);
    if (!player) return this.fail(address, 'code');
    session.save(player.id);
    return reply(this.players.find(player.id), 200, session.cookie);
  }

  async renewRecoveryCode(request: Request): Promise<Response> {
    const { player } = await this.authenticate(request);
    const recovery = randomRecoveryCode();
    this.sql.exec('UPDATE players SET recovery_hash = ? WHERE id = ?', await digestRecoveryCode(recovery), player);
    return reply({ recovery });
  }

  async describe(request: Request): Promise<Response> {
    const { player, hash, expiresAt } = await this.authenticate(request);
    const renewed = Date.now() + SESSION_SECONDS * 1000;
    if (renewed - expiresAt < SESSION_RENEWAL) return reply(this.players.find(player));
    this.sql.exec('UPDATE sessions SET expires_at = ? WHERE hash = ?', renewed, hash);
    return reply(this.players.find(player), 200, sessionCookie(readSession(request), SESSION_SECONDS));
  }

  async erase(request: Request): Promise<Response> {
    const { player } = await this.authenticate(request);
    this.sql.exec('DELETE FROM players WHERE id = ?', player);
    return reply(null, 204, sessionCookie('', 0));
  }

  async authenticate(request: Request): Promise<Session> {
    const session = await this.findSession(request);
    if (!session) throw new Refusal(401, 'signed-out');
    return session;
  }

  private async findSession(request: Request): Promise<Session | null> {
    const hash = await digest(readSession(request));
    const [session] = this.sql.exec<{ player: string; expires_at: number }>('SELECT player, expires_at FROM sessions WHERE hash = ? AND expires_at > ?', hash, Date.now());
    return session ? { player: session.player, hash, expiresAt: session.expires_at } : null;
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

  private assertPatience(address: string): void {
    this.sql.exec('DELETE FROM failures WHERE at < ?', Date.now() - FAILURE_WINDOW);
    if (this.count('SELECT count(*) AS total FROM failures WHERE address = ?', address) >= MAX_FAILURES) throw new Refusal(429, 'wait');
  }

  private fail(address: string, code: 'code' | 'invite'): never {
    this.sql.exec('INSERT INTO failures (address, at) VALUES (?, ?)', address, Date.now());
    throw new Refusal(403, code);
  }

  private count(query: string, ...values: SqlStorageValue[]): number {
    return this.sql.exec<{ total: number }>(query, ...values).one().total;
  }
}
