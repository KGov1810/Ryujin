import { setTimeout as sleep } from 'node:timers/promises';
import { neighbors, RULES, sameHex, SANCTUARY } from '@ryujin/sim';
import type { Player, Ticket } from '@ryujin/server/protocol';
import { answers, waitUntil } from './cloud.ts';

const MARGIN = 30_000;
const LISTENING = 5000;
const paris = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris', dateStyle: 'short', timeStyle: 'medium' });

export interface Copy {
  invitation: string;
  publish(rescue?: string): Promise<string>;
  logs(): string;
}

export async function rehearse({ invitation, publish, logs }: Copy, margin = MARGIN): Promise<void> {
  const address = await publish();
  await waitUntil(() => answers(address), `${address} does not answer as expected`);

  const ask = async <T>(path: string, { method = 'POST', cookie = '', body = {} }: { method?: string; cookie?: string; body?: object } = {}) => {
    const response = await fetch(new URL(`/api/${path}`, address), { method, headers: { cookie, ...(method === 'POST' ? { 'content-type': 'application/json' } : {}) }, ...(method === 'POST' ? { body: JSON.stringify(body) } : {}) });
    const text = await response.text();
    return { status: response.status, body: (text ? JSON.parse(text) : {}) as T, cookie: response.headers.get('set-cookie')?.split(';')[0] ?? '' };
  };
  const join = async (name: string): Promise<string> => {
    const { status, cookie } = await ask('join', { body: { name, invite: invitation, id: crypto.randomUUID() } });
    if (status !== 201) throw new Error(`${name} could not join: ${status}`);
    return cookie;
  };
  const nameOf = async (cookie: string): Promise<string | undefined> => (await ask<Partial<Player>>('me', { method: 'GET', cookie })).body.name;
  const expectPlayers = (present: string, absent: string, step: string) => waitUntil(async () => (await nameOf(present)) !== undefined && (await nameOf(absent)) === undefined, `Failed: ${step}`).then(() => console.log(`Checked: ${step}`));

  const run = String(Date.now() % 10_000);
  const early = await join(`Avant ${run}`);
  await sleep(margin);
  const safe = paris.format(Date.now());
  await sleep(margin);
  await ask('me', { method: 'DELETE', cookie: early });
  const late = await join(`Apres ${run}`);
  await expectPlayers(late, early, 'the accident erased the first player');
  await sleep(margin);
  const wrecked = paris.format(Date.now());
  await sleep(margin);

  await publish(safe);
  await expectPlayers(early, late, `the games went back to ${safe}`);
  const next = await join(`Suite ${run}`);
  await publish(safe);
  await sleep(margin);
  await expectPlayers(next, late, 'a second deployment with the same moment kept the new games');

  for (const step of [0, 1, 2]) await ask('lesson', { cookie: next, body: { step } });
  const { events } = (await ask<Player>('me', { method: 'GET', cookie: next })).body;
  const hex = neighbors(SANCTUARY).find((place) => !events.some((event) => sameHex(event.hex, place)));
  await waitUntil(async () => {
    const { body: ticket } = await ask<Ticket>('battles', { cookie: next, body: { rules: RULES, hex, team: ['okibi'], event: null } });
    await ask(`battles/${ticket.id}/finish`, { cookie: next, body: { rules: RULES, recording: [] } });
    await sleep(LISTENING);
    return logs().includes(`Battle ${ticket.id} was sent as a victory`);
  }, 'Failed: the server log did not reach Cloudflare');
  console.log('Checked: a problem of the server reaches the logs of Cloudflare');

  const undo = /set RESCUE to ([\w-]+)/.exec(logs())?.[1];
  await publish(undo ?? wrecked);
  await expectPlayers(late, early, `the rescue was cancelled with ${undo ? 'the code of the log' : `the moment ${wrecked}`}`);
  if (!undo) throw new Error('Failed: the log does not give the code that cancels the rescue');
}
