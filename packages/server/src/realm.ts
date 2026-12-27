import { DurableObject } from 'cloudflare:workers';
import { Accounts } from './accounts.ts';
import { Battles } from './battles.ts';
import { readBody, refuse, Refusal, reply } from './http.ts';
import { Lessons } from './lessons.ts';
import { Players } from './players.ts';
import { prepareSchema } from './schema.ts';
import { offerFirstSouls, SoulVault } from './souls.ts';
import { Summons } from './summons.ts';

export class Realm extends DurableObject<Env> {
  private readonly players = new Players(this.ctx.storage);
  private readonly souls = new SoulVault(this.ctx.storage, this.players);
  private readonly accounts = new Accounts(this.ctx.storage, this.players, this.env.INVITE_CODE ?? '');
  private readonly battles = new Battles(this.ctx.storage, this.players);
  private readonly summons = new Summons(this.ctx.storage, this.players);
  private readonly lessons = new Lessons(this.ctx.storage, this.players, this.summons);

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    prepareSchema(ctx.storage.sql);
    offerFirstSouls(ctx.storage.sql);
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

  private async route(request: Request): Promise<Response> {
    const path = new URL(request.url).pathname;
    const battle = /^\/api\/battles\/([\w-]{1,64})\/finish$/.exec(path)?.[1];
    if (request.method === 'POST' && battle) return reply(await this.receive(request, (player, body) => this.battles.finish(player, battle, body)));
    switch (`${request.method} ${path}`) {
      case 'POST /api/join':
        return this.accounts.join(request);
      case 'POST /api/recover':
        return this.accounts.recover(request);
      case 'POST /api/recovery-code':
        return this.accounts.renewRecoveryCode(request);
      case 'GET /api/me':
        return this.accounts.describe(request);
      case 'DELETE /api/me':
        return this.accounts.erase(request);
      case 'GET /api/friends':
        return reply(this.players.friendsOf(await this.signIn(request)));
      case 'POST /api/battles':
        return reply(await this.receive(request, (player, body) => this.battles.start(player, body)), 201);
      case 'GET /api/summons':
        return reply(this.summons.chronicle(await this.signIn(request)));
      case 'POST /api/summons':
        return reply(await this.receive(request, (player, body) => this.summons.summon(player, body)));
      case 'POST /api/fusions':
        return reply(await this.receive(request, (player, body) => this.summons.fuse(player, body)));
      case 'POST /api/lesson':
        return reply(await this.receive(request, (player, body) => this.lessons.take(player, body)));
      case 'POST /api/tips':
        return reply(await this.receive(request, (player, body) => this.lessons.hideTip(player, body)));
      case 'POST /api/quests/seen':
        return reply(this.players.seeQuests(await this.signIn(request)));
      case 'POST /api/souls/open':
        return reply(await this.receive(request, (player, body) => this.souls.open(player, body)));
      case 'POST /api/souls/wear':
        return reply(await this.receive(request, (player, body) => this.souls.wear(player, body)));
      case 'POST /api/souls/recycle':
        return reply(await this.receive(request, (player, body) => this.souls.recycle(player, body)));
      default:
        throw new Refusal(404, 'unknown');
    }
  }

  private async receive<T>(request: Request, answer: (player: string, body: Record<string, unknown>) => T): Promise<T> {
    const body = await readBody(request);
    return answer(await this.signIn(request), body);
  }

  private async signIn(request: Request): Promise<string> {
    return (await this.accounts.authenticate(request)).player;
  }
}
