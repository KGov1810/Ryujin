import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { careful, CREW_RULES, describeCard, levelOf, questIds, recordPlan, RULES, skilled, starterIds, teamOf } from '@ryujin/sim';
import type { EventId, Hex, Recording } from '@ryujin/sim';
import { afterAll, beforeAll, beforeEach, vi } from 'vitest';
import { createTestHarness } from 'wrangler';
import type { Friend, Outcome, Player, Ticket, Welcome } from '../src/protocol.ts';

export const INVITE = 'dragons-du-soir-2026';
export const FIRST: Hex = { q: 1, r: 0 };
export const OLD_RULES = 'DEADBEEF';
export const LIVE_RULES = `${RULES}-${CREW_RULES}`;
const REALM = { name: 'ryujin' };
const root = fileURLToPath(new URL('..', import.meta.url));
const BRISK = 20;
const server = createTestHarness();

type Cell = string | number | null;

interface Answer<T> {
  status: number;
  body: T & { error?: string };
  cookie: string;
  setCookie: string;
}

interface Call {
  method?: string;
  body?: unknown;
  cookie?: string;
  headers?: Record<string, string>;
  isTimed?: boolean;
}

export function startServer(tempo = BRISK): void {
  vi.setConfig({ testTimeout: 30_000 });
  beforeAll(async () => {
    mkdirSync(new URL('../../client/dist', import.meta.url), { recursive: true });
    await server.update({ root, workers: [{ configPath: './wrangler.jsonc', secrets: { INVITE_CODE: INVITE }, vars: { TEMPO: String(tempo) } }] });
    await server.listen();
  }, 60_000);
  beforeEach(forgetEverything, 60_000);
  afterAll(() => server.close());
}

async function forgetEverything(): Promise<void> {
  const tables = await query<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT GLOB '_cf_*' AND name NOT GLOB 'sqlite_*'");
  if (tables.length > 0) await query(['PRAGMA defer_foreign_keys = ON', ...tables.map(({ name }) => `DROP TABLE ${name}`)].join('; '));
  await restartRealm();
  server.clearLogs();
}

const stopClock = (key: string, value: unknown): unknown => (key === 'eventsEndIn' ? 0 : value);

export async function call<T = object>(path: string, { method = 'POST', body, cookie = '', headers = {}, isTimed = false }: Call = {}): Promise<Answer<T>> {
  const response = await server.fetch(path, {
    method,
    headers: { ...(method === 'POST' ? { 'content-type': 'application/json' } : {}), ...(cookie ? { cookie } : {}), ...headers },
    ...(method === 'POST' ? { body: typeof body === 'string' ? body : JSON.stringify(body ?? {}) } : {}),
  });
  const setCookie = response.headers.get('set-cookie') ?? '';
  const text = await response.text();
  return { status: response.status, body: (text ? JSON.parse(text, isTimed ? undefined : stopClock) : {}) as T & { error?: string }, cookie: setCookie.split(';')[0]!, setCookie };
}

export async function callSlowly(path: string, cookie: string, body: unknown, meanwhile: () => Promise<unknown>): Promise<{ status: number; body: unknown }> {
  async function* send(): AsyncGenerator<Uint8Array> {
    const bytes = new TextEncoder().encode(JSON.stringify(body));
    yield bytes.slice(0, 1);
    await meanwhile();
    yield bytes.slice(1);
  }
  const response = await server.fetch(path, { method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: send(), duplex: 'half' });
  return { status: response.status, body: await response.json() };
}

export const signUp = (name: string, invite = INVITE, id?: string) => call<Welcome>('/api/join', { body: { name, invite, id } });

export const finishLessons = () =>
  query(
    `INSERT INTO dragons (player, dragon) SELECT players.id, value FROM players, json_each('${JSON.stringify(starterIds)}') WHERE lesson = 0;
     UPDATE players SET lesson = NULL, team = NULL, tips = NULL WHERE lesson = 0`,
  );

export async function join(name: string, invite = INVITE, id?: string): Promise<Answer<Welcome>> {
  const answer = await signUp(name, invite, id);
  if (answer.status !== 201) return answer;
  await finishLessons();
  await query('INSERT OR IGNORE INTO done_quests SELECT players.id, value, 0 FROM players, json_each(?)', JSON.stringify(questIds));
  await me(answer.cookie);
  await query('DELETE FROM events; DELETE FROM daily_quests');
  return answer;
}

export const me = (cookie: string) => call<Player>('/api/me', { method: 'GET', cookie });
export const friends = (cookie: string) => call<Friend[]>('/api/friends', { method: 'GET', cookie });
export const startBattle = (cookie: string, hex: unknown = FIRST, { team = starterIds, rules = RULES, event }: { team?: unknown; rules?: string; event?: unknown } = {}) => call<Ticket>('/api/battles', { cookie, body: { rules, hex, team, event } });
export const finishBattle = (cookie: string, id: string, recording: unknown, rules: string = RULES) => call<Outcome>(`/api/battles/${id}/finish`, { cookie, body: { rules, recording } });

export function winningRecording({ seed, ranks, fusions, souls, hex, event }: Ticket, isGood: (recording: Recording) => boolean = () => true): Recording {
  const level = levelOf(describeCard(hex, event));
  for (let attempt = 0; attempt < 200; attempt++) {
    const plan = attempt === 0 ? careful(level, seed, teamOf(ranks)) : skilled(level, attempt, teamOf(ranks));
    const { battle, recording } = recordPlan(level, seed, plan, { powers: true, ranks, fusions, souls });
    if (battle.status === 'won' && isGood(recording)) return recording;
  }
  throw new Error(`No victory found on ${hex.q},${hex.r}`);
}

export async function win(cookie: string, hex: Hex = FIRST, team: unknown = starterIds, event: EventId | null = null): Promise<Outcome> {
  const { body: ticket } = await startBattle(cookie, hex, { team, event });
  return (await finishBattle(cookie, ticket.id, winningRecording(ticket))).body;
}

export async function query<T extends Record<string, Cell>>(sql: string, ...values: Cell[]): Promise<T[]> {
  const storage = await server.getWorker().getDurableObjectStorage('Realm', REALM);
  return storage.exec<T>(sql, ...values);
}

export async function queryRoom(code: string, sql: string, ...values: Cell[]): Promise<void> {
  const storage = await server.getWorker().getDurableObjectStorage('Room', { name: code });
  await storage.exec(sql, ...values);
}

export const discover = (cells: readonly Hex[]) => query(`INSERT INTO victories (player, q, r, won_at) SELECT players.id, value ->> 'q', value ->> 'r', 1 FROM players, json_each(?)`, JSON.stringify(cells));

export async function strengthenAll(): Promise<void> {
  await query('UPDATE players SET rank = 30');
  await query('UPDATE dragons SET rank = 30');
}

const logs = (wanted: string) => (): string[] => server.getLogs().filter(({ level }) => level === wanted).map(({ message }) => message);
export const warnings = logs('warn');
export const errors = logs('error');
export const addressOfServer = async (): Promise<URL> => (await server.listen()).url;
export const restartRoom = (code: string, webSockets: 'close' | 'hibernate' = 'close'): Promise<void> => server.getWorker().evictDurableObject('Room', { name: code, webSockets });
export const restartRealm = (): Promise<void> => server.getWorker().evictDurableObject('Realm', REALM);
