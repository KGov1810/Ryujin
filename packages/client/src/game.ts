import { attackOf, attackRangeOf, breedOf, buildableCells, canCall, canPlace, canUnleash, CELL_LENGTH, createBattle, definitionOf, dragonOf, enemies, enemyPosition, hexKey, powerRangeOf, progressAt, rangeOf, roadCells, routeLength, squaredDistance, squaredReach, step, TICKS_PER_SECOND, toPlane } from '@ryujin/sim';
import type { Battle, BattleEvent, Command, DragonId, Fighter, Hex, Level, PlacedDragon, PlacementCheck, PowerCheck, Recording, Roster, Seat, SoulId } from '@ryujin/sim';
import * as THREE from 'three';
import { Board } from './board.ts';
import { Score } from './live/score.ts';
import { biomeOf } from './scene/biomes.ts';
import type { Weather } from './scene/biomes.ts';
import { breakCage } from './scene/cager.ts';
import type { Insets } from './scene/camera.ts';
import { mendShrine, parry } from './scene/casts/ibuki.ts';
import { burstFire } from './scene/casts/kitsunebi.ts';
import { OPENING } from './scene/casts/iai.ts';
import { spin } from './scene/casts/kumo.ts';
import { beat } from './scene/casts/taiko.ts';
import { STRIKE } from './scene/casts/toki.ts';
import { Charms } from './scene/charms.ts';
import { DragonView, prepareDragon, uploadDragon } from './scene/dragons.ts';
import { Effects } from './scene/effects.ts';
import { EnemyCrowd, girthOf } from './scene/enemies.ts';
import { Foxfires } from './scene/foxfires.ts';
import { Glows } from './scene/glows.ts';
import { Growths, sizeOf } from './scene/growths.ts';
import { HexHighlight, looks } from './scene/highlight.ts';
import { modelOf, releaseDragonModels } from './scene/models.ts';
import { isCalm } from './scene/motion.ts';
import { Nets } from './scene/nets.ts';
import { MAW, reactions } from './scene/reactions.ts';
import type { Reaction } from './scene/reactions.ts';
import type { Cast, Road } from './scene/casts/spell.ts';
import { SeatRings } from './scene/seat-rings.ts';
import { attacks, powers } from './scene/spells.ts';
import { Stage } from './scene/stage.ts';
import { shotsAhead, WINDUP } from './scene/strikes.ts';
import type { Shot } from './scene/strikes.ts';
import { discard } from './scene/decor.ts';
import { createTerrain, heightAt } from './scene/terrain.ts';
import type { Terrain } from './scene/terrain.ts';
import { impacts, relight, rewind, swallow } from './scene/tricks.ts';
import { hexToWorld, toWorld, worldToHex } from './scene/units.ts';
import { Vials } from './scene/vials.ts';
import { walkOf } from './scene/walk.ts';
import { Ward } from './scene/ward.ts';
import { Webs } from './scene/webs.ts';
import { WorldMap } from './scene/worldmap.ts';
import { Zones } from './scene/zones.ts';

const TICK = 1 / TICKS_PER_SECOND;
const MAX_CATCH_UP = 0.25;
const CELL = 1.732;
const FOG_DISTANCE = 0.74;
const HUNTER_HAND = 1.6;
const FULL_HEAT = 200;
const STRUCK_HEIGHT = 0.8;
const BUSY_TEAM = 4;
const PROMISE = 1.5;
const MARK_EVERY = 100;
const ROLL = 12;
const DRYING = 0.5;
const HALF_CELL = CELL_LENGTH / 2;
const radiusOf = (cells: number): number => (cells + 0.5) * CELL;

export interface GameListener {
  changed(battle: Battle): void;
  event(event: BattleEvent): void;
  mark?(tick: number, fingerprint: number): void;
}

export class Game extends Board {
  readonly stage: Stage;
  readonly map: WorldMap;
  speed = 1;
  paused = true;
  private readonly listener: GameListener;
  private readonly arena = new THREE.Group();
  private terrain: Terrain;
  private weather: Weather | undefined;
  private readonly crowd = new EnemyCrowd();
  private readonly effects = new Effects();
  private readonly nets = new Nets();
  private readonly vials = new Vials(this.effects);
  private readonly zones = new Zones();
  private readonly foxfires = new Foxfires();
  private readonly webs = new Webs();
  private readonly growths = new Growths();
  private readonly ward = new Ward();
  private readonly charms = new Charms();
  private readonly rolls = new Set<Fighter>();
  private readonly views = new Map<Fighter, DragonView>();
  private readonly glows = new Glows();
  private readonly rings = new SeatRings();
  private readonly free = new HexHighlight(...looks.free);
  private readonly reach = new HexHighlight(...looks.reach);
  private readonly cursor = new HexHighlight(...looks.cursor);
  private readonly commands: Command[] = [];
  private readonly ghosts = new Map<DragonId, DragonView>();
  private ghost: DragonView | null = null;
  private inspected: Fighter | null = null;
  private shownRange = 0;
  private unprepared: DragonId[] = [];
  private unuploaded: DragonId[] = [];
  private isBusy = false;
  private seat: Seat = 0;
  private score: Score | null = null;
  private promised: { dragon: Fighter; view: DragonView; until: number } | null = null;
  private pending = 0;
  private foreseen = { tick: -1, shots: new Map<Fighter, Shot>() };
  private time = 0;
  private previousFrame = 0;

  constructor(canvas: HTMLCanvasElement, density: number, level: Level, listener: GameListener) {
    super(level);
    this.listener = listener;
    this.stage = new Stage(canvas, density);
    this.map = new WorldMap(biomeOf(level));
    this.effects.onPieces = (geometries) => {
      this.zones.fill(geometries);
      this.crowd.dress(geometries);
      this.foxfires.dress(geometries);
      const talisman = geometries.get('talisman');
      if (talisman) this.charms.dress(talisman);
    };
    this.zones.onCrumble = (at) => this.effects.dust(at, 1, 3, '#d8ccb4');
    this.webs.onSpin = (spider, at) => {
      const view = this.views.get(spider);
      if (view) spin(this.effects, view.mouth(), at);
    };
    this.effects.onQuake = (at, reach, seconds) => {
      this.rig.jolt(seconds);
      this.crowd.quake(at, reach);
    };
    this.effects.onDim = (level, seconds) => this.stage.dim(level, seconds);
    void this.effects.load();
    this.terrain = this.build(level);
    this.arena.add(this.glows.object, this.rings.object, this.free.object, this.reach.object, this.cursor.object, this.crowd.object, this.effects.object, this.nets.object, this.vials.object, this.zones.object, this.foxfires.object, this.webs.object, this.ward.object, this.charms.object);
    this.stage.scene.add(this.arena, this.map.object);
    this.stage.refreshShadows();
    this.stage.renderer.compile(this.stage.scene, this.rig.camera);
  }

  open(level: Level): void {
    if (level.id === this.level.id) return;
    this.level = level;
    const [old, before] = [this.terrain, this.weather];
    this.terrain = this.build(level);
    discard(old.object);
    if (before) discard(before.object);
    this.rig.frame(level);
    this.stage.refreshShadows();
  }

  showMap(shown: boolean): void {
    this.map.object.visible = shown;
    this.arena.visible = !shown;
    if (shown) this.stage.settle();
    else this.stage.refreshShadows();
    this.setFog();
  }

  restart(seed: number, ranks: Roster<number>, fusions: Roster<number> = {}, souls: Roster<SoulId> = {}, seat: Seat = 0): void {
    this.seat = seat;
    this.score = null;
    this.forgetPromise();
    for (const view of this.views.values()) view.dispose();
    this.views.clear();
    this.nets.clear();
    this.vials.clear();
    this.webs.clear();
    this.weather?.clear?.();
    this.effects.clear();
    void this.effects.load();
    this.crowd.clear();
    this.rig.settle();
    this.stage.settle();
    this.commands.length = 0;
    this.pending = 0;
    this.recording = [];
    this.foreseen.tick = -1;
    this.battle = createBattle(this.level, seed, ranks, fusions, souls);
    this.glows.show(this.battle, this.rise);
    this.rings.show(this.battle, this.rise);
    this.unprepared = [...new Set(this.battle.fighters.map(breedOf))];
    this.dropGhostsOutside(this.unprepared);
    releaseDragonModels(this.unprepared);
    this.isBusy = this.battle.fighters.length >= BUSY_TEAM;
    this.unuploaded = [...this.unprepared];
    for (const id of this.unprepared) modelOf(id);
    this.crowd.remember(this.battle);
    this.clearAim();
    this.listener.changed(this.battle);
  }

  resize(width: number, height: number, insets: Insets): void {
    this.stage.resize(width, height);
    this.rig.fit(width, height, insets);
    this.map.resize(width, height, insets.bottom, insets.right);
    this.setFog();
  }

  aim(dragon: Fighter, hex: Hex | null): PlacementCheck {
    this.inspected = null;
    this.free.show(this.openCells(dragon), this.rise);
    if (!hex) {
      this.reach.show([]);
      this.cursor.show([]);
      if (this.ghost) this.ghost.object.visible = false;
      return 'blocked';
    }
    const check = canPlace(this.battle, dragon, hex);
    if (this.ghost?.id !== breedOf(dragon)) {
      if (this.ghost) this.ghost.object.visible = false;
      this.ghost = this.ghostOf(breedOf(dragon));
    }
    this.ghost.object.visible = true;
    this.stand(this.ghost, hex);
    this.ghost.ghost(check === 'ok');
    this.cursor.tint(check === 'ok' ? '#ffffff' : '#ff5a4a');
    this.cursor.show([hex], this.rise);
    this.reach.show(check === 'blocked' ? [] : this.cellsInReach(dragon, hex), this.rise);
    return check;
  }

  private ghostOf(dragon: DragonId): DragonView {
    const known = this.ghosts.get(dragon);
    if (known && !known.isOutdated) return known;
    known?.dispose();
    const ghost = new DragonView(dragon);
    if (dragonOf(dragon).molts) ghost.grow(sizeOf(0));
    this.ghosts.set(dragon, ghost);
    this.arena.add(ghost.object);
    return ghost;
  }

  private dropGhostsOutside(team: readonly DragonId[]): void {
    for (const [id, ghost] of this.ghosts) {
      if (team.includes(id)) continue;
      ghost.dispose();
      this.ghosts.delete(id);
    }
  }

  inspect(dragon: Fighter | null): void {
    const placed = this.battle.dragons.find((d) => d.id === dragon);
    this.clearAim();
    if (!placed) return;
    this.inspected = placed.id;
    this.showReach(placed);
  }

  private showReach({ id, hex }: PlacedDragon): void {
    this.shownRange = rangeOf(this.battle, id, hex);
    this.reach.show(this.cellsInReach(id, hex), this.rise);
  }

  follow(orders: Recording, until: number, speed: number): void {
    this.score ??= new Score();
    this.score.hear(orders, until, speed);
    this.speed = speed;
  }

  promise(dragon: Fighter, hex: Hex): void {
    this.forgetPromise();
    const view = this.ghostOf(breedOf(dragon));
    view.object.visible = true;
    this.stand(view, hex);
    view.ghost(true);
    this.promised = { dragon, view, until: this.time + PROMISE };
  }

  private forgetPromise(): void {
    if (this.promised && this.promised.view !== this.ghost) this.promised.view.object.visible = false;
    this.promised = null;
  }

  clearAim(): void {
    if (this.ghost && this.ghost !== this.promised?.view) this.ghost.object.visible = false;
    this.ghost = null;
    this.inspected = null;
    for (const layer of [this.free, this.reach, this.cursor]) layer.show([]);
  }

  place(dragon: Fighter, hex: Hex): PlacementCheck {
    const check = canPlace(this.battle, dragon, hex);
    if (check !== 'ok') return check;
    this.commands.push({ type: 'place', dragon, hex });
    this.advance();
    return check;
  }

  retreat(dragon: Fighter): void {
    this.commands.push({ type: 'retreat', dragon });
    this.advance();
  }

  unleash(dragon: Fighter): PowerCheck {
    const check = canUnleash(this.battle, dragon);
    if (check !== 'ok') return check;
    this.commands.push({ type: 'power', dragon });
    this.advance();
    return check;
  }

  freeDragon(dragon: Fighter): boolean {
    if (!this.isHeld(dragon)) return false;
    this.commands.push({ type: 'free', dragon });
    this.advance();
    return true;
  }

  callWave(): boolean {
    if (!canCall(this.battle)) return false;
    this.commands.push({ type: 'call' });
    this.advance();
    return true;
  }

  skip(ticks: number): void {
    for (let i = 0; i < ticks && this.battle.status === 'running'; i++) this.advance();
  }

  frame(now: number): void {
    const elapsed = Math.min((now - this.previousFrame) / 1000, 1);
    this.previousFrame = now;
    const visible = Math.min(elapsed, 0.05);
    this.time += visible;
    if (this.map.object.visible) {
      this.map.update(visible, this.time, isCalm());
      this.stage.render(this.map.camera, elapsed);
      return;
    }
    this.play(elapsed);
    if (this.promised && (this.time > this.promised.until || this.battle.dragons.some(({ id }) => id === this.promised!.dragon))) this.forgetPromise();
    const next = this.unprepared.pop();
    if (next) prepareDragon(next);
    const uploaded = this.unuploaded.findIndex((id) => uploadDragon(id, this.stage.renderer));
    if (uploaded >= 0) this.unuploaded.splice(uploaded, 1);
    const alpha = this.paused || this.battle.status !== 'running' ? 1 : this.pending / TICK;
    this.rig.update(visible);
    if (!isCalm()) this.terrain.update(this.time);
    this.crowd.pace = this.speed;
    this.crowd.update(this.battle, alpha, this.paused ? 0 : visible, this.time, this.rig.camera);
    for (const [id, view] of this.views) this.views.set(id, view.renewed());
    this.vials.update(this.battle, alpha, this.paused ? 0 : visible, this.time, this.rise);
    this.weather?.update(this.battle, alpha, this.paused ? 0 : visible, this.time);
    for (const [id, view] of this.views) view.dull(this.vials.has(id));
    for (const view of this.views.values()) view.standBack(this.rig.isFar);
    if (!isCalm()) this.aimDragons();
    for (const [id, view] of this.views) if (view.isBusy || !this.nets.has(id)) view.update(visible, this.time);
    this.nets.update(this.paused ? 0 : visible, this.time);
    this.zones.update(this.battle, alpha, this.time);
    this.foxfires.update(this.battle, this.time, this.rise);
    this.webs.update(this.battle, this.time, this.rise, this.way);
    this.growths.update(this.battle, this.views, this.paused ? 0 : visible, this.effects);
    this.ward.update(this.battle, this.paused ? 0 : visible, this.time, this.rise);
    this.charms.update(this.battle, this.views, this.paused ? 0 : visible, this.time);
    this.ghost?.update(visible, this.time);
    if (!this.paused || this.battle.tick === 0) this.effects.update(visible);
    this.stage.render(this.rig.camera, elapsed, this.isBusy);
  }

  private play(elapsed: number): void {
    const { score } = this;
    if (this.battle.status !== 'running' || (this.paused && !score)) return;
    const landing = score?.landing(this.battle.tick);
    if (landing) this.leap(landing);
    this.pending += Math.min(elapsed, MAX_CATCH_UP) * (score?.paceAt(this.battle.tick) ?? this.speed);
    while (this.pending >= TICK && this.battle.status === 'running' && (!score || score.isKnown(this.battle.tick))) {
      this.pending -= TICK;
      this.advance();
    }
    if (score) this.pending = Math.min(this.pending, TICK);
  }

  private leap(landing: number): void {
    while (this.battle.tick < landing && this.battle.status === 'running') {
      for (const event of this.advanceBattle()) if (event.type === 'end') this.listener.event(event);
    }
    this.crowd.clear();
    this.vials.clear();
    this.crowd.remember(this.battle);
    for (const placed of this.battle.dragons) this.relocate(placed);
    this.syncDragons();
    for (const { id, held } of this.battle.dragons) if (held > 0 && !this.nets.has(id)) this.nets.cast(id, this.views.get(id)!.object.position, this.views.get(id)!.object.position);
    this.listener.changed(this.battle);
  }

  private aimDragons(): void {
    const { tick } = this.battle;
    if (this.foreseen.tick !== tick) this.foreseen = { tick, shots: shotsAhead(this.battle, Math.ceil((WINDUP * this.speed) / TICK) + 1) };
    for (const [id, view] of this.views) {
      const shot = this.foreseen.shots.get(id);
      const delay = shot ? Math.max(0, (shot.tick - tick) * TICK - this.pending) / this.speed : Infinity;
      view.aim(shot && delay < WINDUP ? toWorld(shot.at) : null, delay);
    }
  }

  private build(level: Level): Terrain {
    const biome = biomeOf(level);
    const terrain = createTerrain(level, biome);
    this.stage.applyBiome(biome);
    this.arena.add(terrain.object);
    this.weather = biome.weather?.({ level, effects: this.effects, crowd: this.crowd, rise: (hex) => heightAt(level, hex) });
    if (this.weather) this.arena.add(this.weather.object);
    this.crowd.land = this.zones.land = this.effects.spreads.land = this.effects.streams.land = terrain.height;
    this.effects.relief = Math.max(0, ...buildableCells(level).map((hex) => heightAt(level, hex)));
    return terrain;
  }

  private advanceBattle(): BattleEvent[] {
    const { battle } = this;
    const commands = this.score?.commandsAt(battle.tick) ?? this.commands.splice(0);
    for (const command of commands) this.recording.push({ tick: battle.tick, command });
    const events = step(battle, commands);
    if (this.score && battle.tick % MARK_EVERY === 0) this.listener.mark?.(battle.tick, battle.fingerprint);
    return events;
  }

  private advance(): void {
    this.crowd.remember(this.battle);
    this.rolls.clear();
    for (const { id, rolling } of this.battle.dragons) if (rolling > 0) this.rolls.add(id);
    const events = this.advanceBattle();
    this.crowd.follow(this.battle, events);
    this.syncDragons();
    for (const event of events) {
      this.show(event);
      this.listener.event(event);
    }
    this.listener.changed(this.battle);
  }

  private relocate(placed: PlacedDragon): void {
    const view = this.views.get(placed.id);
    if (!view || hexKey(worldToHex(view.object.position.x, view.object.position.z)) === hexKey(placed.hex)) return;
    this.stand(view, placed.hex);
    this.nets.remove(placed.id);
    if (placed.id === this.inspected) this.showReach(placed);
  }

  private syncDragons(): void {
    this.glows.show(this.battle, this.rise);
    this.rings.show(this.battle, this.rise);
    for (const placed of this.battle.dragons) {
      if (this.views.has(placed.id)) continue;
      const view = new DragonView(breedOf(placed.id));
      this.stand(view, placed.hex);
      this.views.set(placed.id, view);
      this.arena.add(view.object);
      this.effects.land(view.object.position.clone());
    }
    for (const [id, view] of this.views) {
      if (this.battle.dragons.some((d) => d.id === id)) continue;
      if (id === this.inspected) this.reach.show([]);
      this.effects.puff(view.object.position, 0);
      view.dispose();
      this.views.delete(id);
      this.nets.remove(id);
    }
    for (const id of this.views.keys()) if (!this.isHeld(id) && this.nets.remove(id)) this.effects.puff(this.views.get(id)!.object.position, 0);
    const inspected = this.battle.dragons.find(({ id }) => id === this.inspected);
    if (inspected && rangeOf(this.battle, inspected.id, inspected.hex) !== this.shownRange) this.showReach(inspected);
  }

  private show(event: BattleEvent): void {
    this.weather?.play?.(event, this.battle);
    if (event.type === 'attack') this.playAttack(event);
    if (event.type === 'power') this.playPower(event);
    if (event.type === 'impact') this.playImpact(event);
    if (event.type === 'death') this.playDeath(event);
    if (event.type === 'net') this.nets.cast(event.dragon, toWorld(event.from, HUNTER_HAND), this.views.get(event.dragon)!.object.position);
    if (event.type === 'vial') this.playVial(event);
    if (event.type === 'mend' && dragonOf(event.dragon).mends && this.views.has(event.dragon)) mendShrine(this.effects, this.views.get(event.dragon)!.mouth(), this.shrine);
    if (event.type === 'drum') this.playDrum(event);
    if (event.type === 'swallow') swallow(this.effects, toWorld(event.from), walkOf(this.battle, event.enemy, toWorld(event.at), this.speed)(MAW.out));
    if (event.type === 'rewind') this.playRewind(event);
    if (event.type === 'revive') {
      relight(this.effects, this.shrine);
      this.rig.jolt();
    }
    if (event.type === 'leak' && event.isWarded) {
      parry(this.effects, this.shrine);
      this.ward.stir();
    }
    if (event.type === 'leak' && !event.isWarded) {
      this.effects.alarm(this.shrine);
      this.rig.jolt();
    }
  }

  private get shrine(): THREE.Vector3 {
    return hexToWorld(this.level.path[this.level.path.length - 1]!);
  }

  private playDrum({ dragon, targets, at }: Extract<BattleEvent, { type: 'drum' }>): void {
    const drummer = this.battle.dragons.find(({ id }) => id === dragon);
    const view = this.views.get(dragon);
    if (!drummer || !view) return;
    const center = view.object.position.clone();
    const isRolled = drummer.rolling % ROLL === 0 && this.rolls.delete(dragon);
    for (const id of targets) this.crowd.hurt(id);
    this.react(targets, 'shake', center);
    this.react(targets, 'lacquer', center);
    beat(this.effects, center, radiusOf(rangeOf(this.battle, dragon, drummer.hex)), at.map((point, i) => toWorld(point, this.crowd.heightOf(targets[i]!))), isRolled ? { left: drummer.rolling / ROLL, seconds: (drummer.rolling * TICK) / this.speed + DRYING } : undefined, this.road());
  }

  private playRewind({ dragon, targets, from, at }: Extract<BattleEvent, { type: 'rewind' }>): void {
    const placesOf = (points: typeof at): THREE.Vector3[] => points.map((point, i) => toWorld(point, this.crowd.heightOf(targets[i]!)));
    const view = this.views.get(dragon);
    if (view) rewind(this.effects, view.object.position.clone(), placesOf(from), placesOf(at), this.road());
  }

  private playDeath({ enemy, kind, at, energy }: Extract<BattleEvent, { type: 'death' }>): void {
    this.effects.puff(toWorld(at, this.crowd.heightOf(enemy)), energy[this.seat] ?? 0);
    if (enemies[kind].brood) breakCage(this.effects, this.crowd.originOf(enemy) ?? toWorld(at, HUNTER_HAND), this.terrain.height);
  }

  private playVial({ dragons: splashed, from, at }: Extract<BattleEvent, { type: 'vial' }>): void {
    const thrower = this.battle.enemies.find(({ kind }) => enemies[kind].vial);
    const target = toWorld(at);
    const center = worldToHex(target.x, target.z);
    this.vials.cast(splashed, (thrower && this.crowd.originOf(thrower.id)) ?? toWorld(from, HUNTER_HAND), hexToWorld(center, this.rise(center)));
  }

  private playAttack({ dragon, targets, at, fierce, model, breath }: Extract<BattleEvent, { type: 'attack' }>): void {
    const view = this.views.get(dragon);
    const points = at.map((point, i) => toWorld(point, 0.4 + this.crowd.heightOf(targets[i]!)));
    const first = points[0];
    if (!view || !first) return;
    view.attack(first);
    for (const id of targets) this.crowd.hurt(id);
    const placed = this.battle.dragons.find((d) => d.id === dragon)!;
    const breed = breedOf(model ?? dragon);
    const definition = model ? attackOf(this.battle, placed) : definitionOf(this.battle, dragon);
    const { rhythm, beam } = definition;
    const special = rhythm !== undefined && placed.attacks % rhythm.every === 0;
    if (special && rhythm.stun) for (const id of targets) this.crowd.ice(id);
    this.react(targets, reactions[breed]?.attack, view.object.position);
    attacks[breed](this.effects, { from: view.mouth(), center: view.object.position.clone(), radius: radiusOf(attackRangeOf(this.battle, placed, special ? rhythm : definition)), points: [first, ...points.slice(1)], walks: points.map((point, i) => walkOf(this.battle, targets[i]!, point, this.speed)), girth: this.widthOf(targets[0]!), special, heat: beam ? Math.min(1, (this.battle.tick - placed.since) / FULL_HEAT) : 0, road: this.road(), ...(breath !== undefined && { breath, mixed: definition.breaths?.mixed ?? 1 }), ...(breed !== breedOf(dragon) && { copied: true as const }) });
    if (fierce) this.effects.rage(view.mouth(), points);
  }

  private playImpact({ kind, targets, at }: Extract<BattleEvent, { type: 'impact' }>): void {
    for (const id of targets) this.crowd.hurt(id);
    const points = at.map((point, i) => toWorld(point, this.crowd.heightOf(targets[i]!)));
    if (kind === 'snare') for (const id of targets) this.crowd.seize(id, 'net');
    const burst = impacts[kind];
    if (burst) for (const point of points) burst(this.effects, point);
    else if (kind === 'wisp') for (const point of points) {
      burstFire(this.effects, point);
      this.react(targets, 'char', point);
    }
    else for (const point of points) this.effects.debris('stone', point.setY(point.y + STRUCK_HEIGHT), 3, 1.2, 0.08);
  }

  private playPower({ dragon, source, targets, at, rocks, strays }: Extract<BattleEvent, { type: 'power' }>): void {
    const view = this.views.get(dragon);
    if (!view) return;
    if (at[0]) view.face(toWorld(at[0]));
    view.unleash();
    for (const id of targets) this.crowd.hurt(id);
    const breed = breedOf(source);
    const { rhythm, power } = dragonOf(source);
    if (rhythm?.stun || power.halts) for (const id of targets) this.crowd.ice(id);
    if (breed === 'toki') for (const id of targets) this.crowd.seize(id, 'clockhand', STRIKE);
    if (breed === 'iai') this.crowd.cleave(targets, OPENING);
    this.react(targets, reactions[breed]?.power, this.meetingOf(targets) ?? view.object.position);
    const placed = this.battle.dragons.find((d) => d.id === dragon)!;
    const range = power.range === undefined ? 0 : powerRangeOf(this.level, source, placed.hex);
    const stage = power.fury || power.molt || power.rolls ? (this.views.get(source) ?? view) : view;
    const standing = [...this.views.keys()];
    const cast: Cast = {
      center: stage.object.position.clone(),
      radius: radiusOf(range),
      points: at.map((point, i) => toWorld(point, this.crowd.heightOf(targets[i]!))),
      walks: at.map((point, i) => walkOf(this.battle, targets[i]!, toWorld(point, this.crowd.heightOf(targets[i]!)), this.speed)),
      rocks: rocks.map(({ enemy, at: spot }) => toWorld(spot, this.crowd.heightOf(enemy))),
      strays,
      fall: ((power.rocks?.delay ?? 0) * TICK) / this.speed,
      place: this.meetingOf(targets) ?? view.object.position.clone(),
      dragons: [...this.views.values()].map(({ object }) => object.position.clone()),
      road: this.road(),
      shrine: this.shrine,
      ids: targets,
      girths: targets.map((id) => this.widthOf(id)),
      stands: (i) => this.views.has(standing[i]!),
    };
    if (source !== dragon) powers[breedOf(dragon)](this.effects, { ...cast, center: view.object.position.clone() });
    powers[breed](this.effects, { ...cast, ...(breed !== breedOf(dragon) && { copied: true as const }) });
    this.rig.jolt();
  }

  private widthOf(enemy: number): number {
    return girthOf(this.battle.enemies.find(({ id }) => id === enemy)?.kind);
  }

  private react(targets: readonly number[], reaction: Reaction | undefined, toward: THREE.Vector3): void {
    if (reaction) for (const id of targets) this.crowd.react(id, reaction, toward);
  }

  private meetingOf(targets: readonly number[]): THREE.Vector3 | null {
    const met = this.battle.enemies.filter(({ id }) => targets.includes(id));
    if (met.length === 0) return null;
    const places = met.map(({ id, progress, route }) => toWorld(enemyPosition(this.level, progress, route), this.crowd.heightOf(id)));
    return places.reduce((sum, place) => sum.add(place), new THREE.Vector3()).divideScalar(places.length);
  }

  private road(): Road {
    return roadCells(this.level).map((hex) => ({ at: hexToWorld(hex, this.rise(hex)), order: this.cellsToSanctuary(hex) }));
  }

  private cellsToSanctuary(hex: Hex): number {
    const route = progressAt(this.level, 'path', hex) === null ? 'detour' : 'path';
    return (routeLength(this.level, route) - progressAt(this.level, route, hex)!) / CELL_LENGTH;
  }

  private readonly rise = (hex: Hex): number => heightAt(this.level, hex);

  private readonly way = (hex: Hex): number => {
    const route = progressAt(this.level, 'path', hex) === null ? 'detour' : 'path';
    const progress = progressAt(this.level, route, hex) ?? 0;
    const [before, after] = [-HALF_CELL, HALF_CELL].map((step) => toWorld(enemyPosition(this.level, Math.max(0, progress + step), route)));
    return Math.atan2(after!.z - before!.z, after!.x - before!.x);
  };

  private stand(view: DragonView, hex: Hex): void {
    view.moveTo(hex);
    view.object.position.y = this.rise(hex);
  }

  private setFog(): void {
    if (this.map.object.visible) this.stage.setFog(this.map.reach * 1.1);
    else this.stage.setFog(this.rig.reach * (this.level.rule === 'fog' ? FOG_DISTANCE : 1));
  }

  private openCells(dragon: Fighter): Hex[] {
    return (dragonOf(dragon).holds ? roadCells(this.level) : buildableCells(this.level)).filter((hex) => !this.dragonAt(hex));
  }

  private cellsInReach(dragon: Fighter, hex: Hex): Hex[] {
    const range = rangeOf(this.battle, dragon, hex);
    if (range === Infinity) return [];
    const reach = squaredReach(range);
    const origin = toPlane(hex);
    const cells = new Map([...buildableCells(this.level), ...this.level.path, ...(this.level.detour ?? []), ...(this.level.water ?? []), ...this.level.obstacles].map((cell) => [hexKey(cell), cell]));
    return [...cells.values()].filter((cell) => squaredDistance(origin, toPlane(cell)) <= reach);
  }
}
