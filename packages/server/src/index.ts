import { turnAway } from './door.ts';
import { assertOwnPage, readSession, refuse, Refusal } from './http.ts';
import { GUEST, LIVE_RULES } from './room.ts';

export { Realm } from './realm.ts';
export { Room } from './room.ts';

async function enterRoom(request: Request, env: Env, code: string): Promise<Response> {
  if (request.headers.get('upgrade')?.toLowerCase() !== 'websocket') throw new Refusal(426, 'request');
  if (new URL(request.url).searchParams.get('rules') !== LIVE_RULES) return turnAway('outdated');
  const guest = await env.REALM.getByName('ryujin').admit(readSession(request), code);
  if (!guest) return turnAway(guest === null ? 'signed-out' : 'room');
  const headers = new Headers(request.headers);
  headers.set(GUEST, encodeURIComponent(JSON.stringify(guest)));
  return env.ROOMS.getByName(code).fetch(new Request(request, { headers }));
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (!pathname.startsWith('/api/')) return new Response('Not found', { status: 404 });
    try {
      assertOwnPage(request);
      const code = /^\/api\/rooms\/([A-Z]{4})$/.exec(pathname)?.[1];
      if (code) return await enterRoom(request, env, code);
    } catch (error) {
      if (error instanceof Refusal) return refuse(error);
      throw error;
    }
    return env.REALM.getByName('ryujin').fetch(request);
  },
} satisfies ExportedHandler<Env>;
