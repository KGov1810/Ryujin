import { buildableCells, canCall, canPlace, canUnleash, CELL_LENGTH, createBattle, dragons, enemies, enemyPosition, hexKey, PACE, powerRangeOf, progressAt, rangeOf, roadCells, routeLength, ruleOf, squaredDistance, squaredReach, step, teamOf, TICKS_PER_SECOND, toPlane } from '@ryujin/sim';
import type { Battle, BattleEvent, Command, DragonId, Fusions, Hex, Level, PlacementCheck, PowerCheck, Ranks, Recording, Souls } from '@ryujin/sim';
import * as THREE from 'three';
import { biomeOf } from './scene/biomes.ts';
import { CameraRig } from './scene/camera.ts';
import type { Insets } from './scene/camera.ts';
import { DragonView, prepareDragon, uploadDragon } from './scene/dragons.ts';
import { Effects } from './scene/effects.ts';
import { EnemyCrowd } from './scene/enemies.ts';
import { HexHighlight } from './scene/highlight.ts';
import { modelOf } from './scene/models.ts';
import { Nets } from './scene/nets.ts';
import { reactions } from './scene/reactions.ts';
import type { Reaction } from './scene/reactions.ts';
import type { Road, Walk } from './scene/casts/spell.ts';
import { attacks, powers } from './scene/spells.ts';
import { Stage } from './scene/stage.ts';
import { shotsAhead, WINDUP } from './scene/strikes.ts';
import type { Shot } from './scene/strikes.ts';
import { discard } from './scene/decor.ts';
import { createTerrain, heightAt } from './scene/terrain.ts';
import type { Terrain } from './scene/terrain.ts';
import { hexToWorld, toWorld, worldToHex } from './scene/units.ts';
import { WorldMap } from './scene/worldmap.ts';
import { Zones } from './scene/zones.ts';

const TICK = 1 / TICKS_PER_SECOND;
const MAX_CATCH_UP = 0.25;
const CELL = 1.732;
const FOG_DISTANCE = 0.74;
const HUNTER_HAND = 1.6;
const BODY_HEIGHT = 0.8;
const FULL_HEAT = 200;
const STRUCK_HEIGHT = 0.8;
const BUSY_TEAM = 4;
const radiusOf = (cells: number): number => (cells + 0.5) * CELL;
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

export interface GameListener {
  changed(battle: Battle): void;
  event(event: BattleEvent): void;
}

export class Game {
  readonly stage: Stage;
  readonly rig: CameraRig;
  readonly map: WorldMap;
  battle: Battle;
  recording: Recording = [];
  speed = 1;
  paused = true;
  private level: Level;
  private readonly listener: GameListener;
  private readonly arena = new THREE.Group();
  private terrain: Terrain;
  private readonly crowd = new EnemyCrowd();
  private readonly effects = new Effects();
  private readonly nets = new Nets();
  private readonly zones = new Zones();
  private readonly views = new Map<DragonId, DragonView>();
  private readonly free = new HexHighlight('#ffffff', 0.62, 0.86, 0.03);
  private readonly reach = new HexHighlight('#ffd84a', 0.8, 0.92, 0.045);
  private readonly cursor = new HexHighlight('#ffffff', 1, 0.95, 0.06);
  private readonly commands: Command[] = [];
  private readonly ghosts = new Map<DragonId, DragonView>();
  private ghost: DragonView | null = null;
  private unprepared: DragonId[] = [];
  private unuploaded: DragonId[] = [];
  private isBusy = false;
  private pending = 0;
  private foreseen = { tick: -1, shots: new Map<DragonId, Shot>() };
  private time = 0;
  private previousFrame = 0;

  constructor(canvas: HTMLCanvasElement, level: Level, listener: GameListener) {
    this.level = level;
    this.listener = listener;
    this.stage = new Stage(canvas);
    this.map = new WorldMap(biomeOf(level));
    this.rig = new CameraRig(level);
    this.battle = createBattle(level, 1);
    this.effects.onPieces = (geometries) => this.zones.fill(geometries);
    this.zones.onCrumble = (at) => this.effects.dust(at, 1, 3, '#d8ccb4');
    this.effects.onQuake = (at, reach, seconds) => {
      this.rig.jolt(seconds);
      this.crowd.quake(at, reach);
    };
    this.effects.onDim = (level, seconds) => this.stage.dim(level, seconds);
    void this.effects.load();
    this.terrain = this.build(level);
    this.arena.add(this.free.object, this.reach.object, this.cursor.object, this.crowd.object, this.effects.object, this.nets.object, this.zones.object);
    this.stage.scene.add(this.arena, this.map.object);
    this.stage.refreshShadows();
    this.stage.renderer.compile(this.stage.scene, this.rig.camera);
  }

  open(level: Level): void {
    if (level.id === this.level.id) return;
    this.level = level;
    const old = this.terrain;
    this.terrain = this.build(level);
    discard(old.object);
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

  restart(seed: number, ranks: Ranks, fusions: Fusions = {}, souls: Souls = {}): void {
    for (const view of this.views.values()) view.dispose();
    this.views.clear();
    this.nets.clear();
    this.effects.clear();
    this.crowd.clear();
    this.rig.settle();
    this.stage.settle();
    this.commands.length = 0;
    this.pending = 0;
    this.recording = [];
    this.foreseen.tick = -1;
    this.battle = createBattle(this.level, seed, ranks, fusions, souls);
    this.unprepared = teamOf(ranks);
    this.isBusy = this.unprepared.length >= BUSY_TEAM;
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

  hexAt(clientX: number, clientY: number): Hex | null {
    const point = this.rig.groundPoint(clientX, clientY);
    return point && worldToHex(point.x, point.z);
  }

  dragonAt(hex: Hex): DragonId | null {
    return this.battle.dragons.find((d) => d.hex.q === hex.q && d.hex.r === hex.r)?.id ?? null;
  }

  aim(dragon: DragonId, hex: Hex | null): PlacementCheck {
    this.free.show(this.openCells(dragon), this.rise);
    if (!hex) {
      this.reach.show([]);
      this.cursor.show([]);
      if (this.ghost) this.ghost.object.visible = false;
      return 'blocked';
    }
    const check = canPlace(this.battle, dragon, hex);
    if (this.ghost?.id !== dragon) {
      if (this.ghost) this.ghost.object.visible = false;
      this.ghost = this.ghostOf(dragon);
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
    this.ghosts.set(dragon, ghost);
    this.arena.add(ghost.object);
    return ghost;
  }

  inspect(dragon: DragonId | null): void {
    const placed = this.battle.dragons.find((d) => d.id === dragon);
    this.clearAim();
    if (placed) this.reach.show(this.cellsInReach(placed.id, placed.hex), this.rise);
  }

  clearAim(): void {
    if (this.ghost) this.ghost.object.visible = false;
    this.ghost = null;
    for (const layer of [this.free, this.reach, this.cursor]) layer.show([]);
  }

  place(dragon: DragonId, hex: Hex): PlacementCheck {
    const check = canPlace(this.battle, dragon, hex);
    if (check !== 'ok') return check;
    this.commands.push({ type: 'place', dragon, hex });
    this.advance();
    return check;
  }

  retreat(dragon: DragonId): void {
    this.commands.push({ type: 'retreat', dragon });
    this.advance();
  }

  unleash(dragon: DragonId): PowerCheck {
    const check = canUnleash(this.battle, dragon);
    if (check !== 'ok') return check;
    this.commands.push({ type: 'power', dragon });
    this.advance();
    return check;
  }

  isHeld(dragon: DragonId): boolean {
    return this.battle.dragons.some((d) => d.id === dragon && d.held > 0);
  }

  heldNear(clientX: number, clientY: number, reach: number): DragonId | null {
    let best: { dragon: DragonId; away: number } | null = null;
    for (const { id, hex, held } of this.battle.dragons) {
      if (held === 0) continue;
      const { x, y } = this.rig.toScreen(hexToWorld(hex, this.rise(hex) + BODY_HEIGHT));
      const away = Math.hypot(x - clientX, y - clientY);
      if (away <= reach && (!best || away < best.away)) best = { dragon: id, away };
    }
    return best?.dragon ?? null;
  }

  freeDragon(dragon: DragonId): boolean {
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

  screenOf(hex: Hex): { x: number; y: number } {
    return this.rig.toScreen(hexToWorld(hex));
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
      this.map.update(visible, this.time, calm.matches);
      this.stage.render(this.map.camera, elapsed);
      return;
    }
    if (!this.paused && this.battle.status === 'running') {
      this.pending += Math.min(elapsed, MAX_CATCH_UP) * this.speed;
      while (this.pending >= TICK && this.battle.status === 'running') {
        this.pending -= TICK;
        this.advance();
      }
    }
    const next = this.unprepared.pop();
    if (next) prepareDragon(next);
    const uploaded = this.unuploaded.findIndex((id) => uploadDragon(id, this.stage.renderer));
    if (uploaded >= 0) this.unuploaded.splice(uploaded, 1);
    const alpha = this.paused || this.battle.status !== 'running' ? 1 : this.pending / TICK;
    this.rig.update(visible);
    if (!calm.matches) this.terrain.update(this.time);
    this.crowd.update(this.battle, alpha, visible, this.time, this.rig.camera);
    for (const [id, view] of this.views) this.views.set(id, view.renewed());
    if (!calm.matches) this.aimDragons();
    for (const [id, view] of this.views) if (view.isBusy || !this.nets.has(id)) view.update(visible, this.time);
    this.nets.update(this.paused ? 0 : visible, this.time);
    this.zones.update(this.battle, alpha, this.time);
    this.ghost?.update(visible, this.time);
    this.effects.update(visible * (this.paused ? 0.5 : 1));
    this.stage.render(this.rig.camera, elapsed, this.isBusy);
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
    this.crowd.land = this.zones.land = this.effects.spreads.land = this.effects.streams.land = terrain.height;
    this.effects.relief = Math.max(0, ...buildableCells(level).map((hex) => heightAt(level, hex)));
    return terrain;
  }

  private advance(): void {
    this.crowd.remember(this.battle);
    const commands = this.commands.splice(0);
    for (const command of commands) this.recording.push({ tick: this.battle.tick, command });
    const events = step(this.battle, commands);
    this.crowd.follow(this.battle);
    this.syncDragons();
    for (const event of events) {
      this.play(event);
      this.listener.event(event);
    }
    this.listener.changed(this.battle);
  }

  private syncDragons(): void {
    for (const placed of this.battle.dragons) {
      if (this.views.has(placed.id)) continue;
      const view = new DragonView(placed.id);
      this.stand(view, placed.hex);
      this.views.set(placed.id, view);
      this.arena.add(view.object);
      this.effects.land(view.object.position.clone());
    }
    for (const [id, view] of this.views) {
      if (this.battle.dragons.some((d) => d.id === id)) continue;
      this.effects.puff(view.object.position, 0);
      view.dispose();
      this.views.delete(id);
      this.nets.remove(id);
    }
    for (const id of this.views.keys()) if (!this.isHeld(id) && this.nets.remove(id)) this.effects.puff(this.views.get(id)!.object.position, 0);
  }

  private play(event: BattleEvent): void {
    if (event.type === 'attack') this.playAttack(event);
    if (event.type === 'power') this.playPower(event);
    if (event.type === 'impact') this.playImpact(event.targets, event.at.map((point, i) => toWorld(point, this.crowd.heightOf(event.targets[i]!))));
    if (event.type === 'death') this.effects.puff(toWorld(event.at, this.crowd.heightOf(event.enemy)), event.energy);
    if (event.type === 'net') this.nets.cast(event.dragon, toWorld(event.from, HUNTER_HAND), this.views.get(event.dragon)!.object.position);
    if (event.type === 'leak') {
      this.effects.alarm(hexToWorld(this.level.path[this.level.path.length - 1]!));
      this.rig.jolt();
    }
  }

  private playAttack({ dragon, targets, at, fierce }: Extract<BattleEvent, { type: 'attack' }>): void {
    const view = this.views.get(dragon);
    const points = at.map((point, i) => toWorld(point, 0.4 + this.crowd.heightOf(targets[i]!)));
    const first = points[0];
    if (!view || !first) return;
    view.attack(first);
    for (const id of targets) this.crowd.hurt(id);
    const placed = this.battle.dragons.find((d) => d.id === dragon)!;
    const { rhythm, beam } = dragons[dragon];
    const special = rhythm !== undefined && placed.attacks % rhythm.every === 0;
    if (special && rhythm.stun) for (const id of targets) this.crowd.ice(id);
    this.react(targets, reactions[dragon]?.attack, view.object.position);
    attacks[dragon](this.effects, { from: view.mouth(), center: view.object.position.clone(), radius: radiusOf(rangeOf(this.battle, dragon, placed.hex)), points: [first, ...points.slice(1)], walks: points.map((point, i) => this.walkOf(targets[i]!, point)), special, heat: beam ? Math.min(1, (this.battle.tick - placed.since) / FULL_HEAT) : 0, road: this.road() });
    if (fierce) this.effects.rage(view.mouth(), points);
  }

  private playImpact(targets: number[], points: THREE.Vector3[]): void {
    for (const id of targets) this.crowd.hurt(id);
    for (const point of points) this.effects.debris('stone', point.setY(point.y + STRUCK_HEIGHT), 3, 1.2, 0.08);
  }

  private playPower({ dragon, targets, at, rocks, strays }: Extract<BattleEvent, { type: 'power' }>): void {
    const view = this.views.get(dragon);
    if (!view) return;
    if (at[0]) view.face(toWorld(at[0]));
    view.unleash();
    for (const id of targets) this.crowd.hurt(id);
    if (dragons[dragon].rhythm?.stun) for (const id of targets) this.crowd.ice(id);
    this.react(targets, reactions[dragon]?.power, this.meetingOf(targets) ?? view.object.position);
    const placed = this.battle.dragons.find((d) => d.id === dragon)!;
    const range = dragons[dragon].power.range === undefined ? 0 : powerRangeOf(this.level, dragon, placed.hex);
    powers[dragon](this.effects, {
      center: view.object.position.clone(),
      radius: radiusOf(range),
      points: at.map((point, i) => toWorld(point, this.crowd.heightOf(targets[i]!))),
      walks: at.map((point, i) => this.walkOf(targets[i]!, toWorld(point, this.crowd.heightOf(targets[i]!)))),
      rocks: rocks.map(({ enemy, at: spot }) => toWorld(spot, this.crowd.heightOf(enemy))),
      strays,
      fall: ((dragons[dragon].power.rocks?.delay ?? 0) * TICK) / this.speed,
      place: this.meetingOf(targets) ?? view.object.position.clone(),
      dragons: [...this.views.values()].map(({ object }) => object.position.clone()),
      road: this.road(),
    });
    this.rig.jolt();
  }

  private react(targets: readonly number[], reaction: Reaction | undefined, toward: THREE.Vector3): void {
    if (reaction) for (const id of targets) this.crowd.react(id, reaction, toward);
  }

  private walkOf(id: number, at: THREE.Vector3): Walk {
    const enemy = this.battle.enemies.find((other) => other.id === id);
    if (!enemy || enemy.stunTicks > 0 || enemy.heldBy) return () => at.clone();
    const { progress, route, kind, slowTicks, slowPercent } = enemy;
    const pace = ((enemies[kind].speed * ruleOf(this.level.rule).speed * this.speed) / PACE / TICK) * (slowTicks > 0 ? 1 - slowPercent / 100 : 1);
    return (seconds) => toWorld(enemyPosition(this.level, Math.trunc(progress + pace * seconds), route), at.y);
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

  private stand(view: DragonView, hex: Hex): void {
    view.moveTo(hex);
    view.object.position.y = this.rise(hex);
  }

  private setFog(): void {
    if (this.map.object.visible) this.stage.setFog(this.map.reach * 1.1);
    else this.stage.setFog(this.rig.reach * (this.level.rule === 'fog' ? FOG_DISTANCE : 1));
  }

  private openCells(dragon: DragonId): Hex[] {
    return (dragons[dragon].holds ? roadCells(this.level) : buildableCells(this.level)).filter((hex) => !this.dragonAt(hex));
  }

  private cellsInReach(dragon: DragonId, hex: Hex): Hex[] {
    const range = rangeOf(this.battle, dragon, hex);
    if (range === Infinity) return [];
    const reach = squaredReach(range);
    const origin = toPlane(hex);
    const cells = new Map([...buildableCells(this.level), ...this.level.path, ...(this.level.detour ?? []), ...this.level.obstacles].map((cell) => [hexKey(cell), cell]));
    return [...cells.values()].filter((cell) => squaredDistance(origin, toPlane(cell)) <= reach);
  }
}
