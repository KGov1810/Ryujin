import { DurableObject } from 'cloudflare:workers';
import type { DragonId, Lineup } from '@ryujin/sim';
import { Accounts } from './accounts.ts';
import { Battles } from './battles.ts';
import { Climbs } from './climbs.ts';
import type { Climb } from './climbs.ts';
import { readBody, refuse, Refusal, reply } from './http.ts';
import { Lessons } from './lessons.ts';
import type { Guest } from './lobby.ts';
import { Players } from './players.ts';
import type { FloorOutcome, RoomListing } from './protocol.ts';
import { rescue } from './rescue.ts';
import { RoomBook } from './rooms.ts';
import { claimChore, prepareSchema } from './schema.ts';
import { offerFirstSouls, SoulVault } from './souls.ts';
import { Summons } from './summons.ts';
import { FortuneWheel } from './wheel.ts';

export class Realm extends DurableObject<Env> {
  private readonly players = new Players(this.ctx.storage);
  private readonly souls = new SoulVault(this.ctx.storage, this.players);
  private readonly accounts = new Accounts(this.ctx.storage, this.players, this.env.INVITE_CODE ?? '');
  private readonly battles = new Battles(this.ctx.storage, this.players);
  private readonly climbs = new Climbs(this.ctx.storage, this.players);
  private readonly summons = new Summons(this.ctx.storage, this.players);
  private readonly lessons = new Lessons(this.ctx.storage, this.players, this.summons);
  private readonly wheel = new FortuneWheel(this.ctx.storage, this.players, this.summons);
  private readonly rooms = new RoomBook(this.ctx.storage.sql, this.players, this.env.ROOMS);

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    prepareSchema(ctx.storage.sql);
    offerFirstSouls(ctx.storage.sql);
    const { RESCUE } = env as { RESCUE?: string };
    if (RESCUE && env.REALM.idFromName('ryujin').equals(ctx.id)) void ctx.blockConcurrencyWhile(() => rescue(ctx, RESCUE, async (to) => env.REALM.getByName('ledger').claim(`rescue ${to}`)));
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

  async admit(token: string, code: string): Promise<Guest | null | undefined> {
    const player = await this.accounts.playerWith(token);
    if (!player) return null;
    return this.rooms.knows(code) ? this.players.nameplateOf(player) : undefined;
  }

  lineUp(player: string, team: DragonId[]): Lineup | null {
    try {
      return this.players.lineUp(player, team);
    } catch (error) {
      if (error instanceof Refusal) return null;
      throw error;
    }
  }

  claim(chore: string): boolean {
    return claimChore(this.ctx.storage.sql, chore);
  }

  payClimb(climb: Climb): Record<string, FloorOutcome> {
    return this.climbs.pay(climb);
  }

  announce(listing: RoomListing, host: string): void {
    this.rooms.announce(listing, host);
  }

  retire(code: string): void {
    this.rooms.retire(code);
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
      case 'POST /api/name':
        return reply(await this.receive(request, (player, body) => this.accounts.rename(player, body)));
      case 'GET /api/me':
        return this.accounts.describe(request);
      case 'DELETE /api/me':
        return this.accounts.erase(request);
      case 'GET /api/friends':
        return reply(this.players.friendsOf(await this.signIn(request)));
      case 'GET /api/rooms':
        await this.signIn(request);
        return reply(this.rooms.list());
      case 'POST /api/rooms':
        return reply(await this.receive(request, (player, body) => this.rooms.open(player, body)), 201);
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
      case 'POST /api/wheel':
        return reply(this.wheel.spin(await this.signIn(request)));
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
