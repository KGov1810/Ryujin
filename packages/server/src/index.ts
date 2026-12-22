import { assertOwnPage, refuse, Refusal } from './http.ts';

export { Realm } from './realm.ts';

export default {
  async fetch(request, env) {
    if (!new URL(request.url).pathname.startsWith('/api/')) return new Response('Not found', { status: 404 });
    try {
      assertOwnPage(request);
    } catch (error) {
      if (error instanceof Refusal) return refuse(error);
      throw error;
    }
    return env.REALM.getByName('ryujin').fetch(request);
  },
} satisfies ExportedHandler<Env>;
