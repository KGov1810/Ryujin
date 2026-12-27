import { beatOf, CELL_WIDTH, enemies, enemyPosition, FORGE, ticksUntilSkill } from '@ryujin/sim';
import type { Battle, BattleEvent } from '@ryujin/sim';
import * as THREE from 'three';
import { around, between, FULL_TURN, pick, spread } from './casts/chance.ts';
import type { Effects } from './effects.ts';
import type { EnemyCrowd } from './enemies.ts';
import { isCalm } from './motion.ts';
import { tone } from './pool.ts';
import { toWorld } from './units.ts';

const REACH = ((FORGE.range + 0.5) * CELL_WIDTH) / 1000;
const FALLING = 3;
const WINDUP = 24;
const SPREADING = 0.55;
const RINGING = 1.1;
const RING_HEIGHT = 0.09;
const CHEST = 0.7;
const WIDEST = 2.6;
const DUSK = { level: 0.3, seconds: 0.9 };
const SPARKS = ['#fff0b0', '#ffc83c', '#ff8e14', '#ff5a10'] as const;
const CRACKS = ['#ffb02e', '#c22c04'] as const;
const SOOT = '#5a4b47';

type Blow = Extract<BattleEvent, { type: 'forge' }>;

const vertexShader = `
  uniform float uRadius;
  uniform float uWidth;
  varying vec2 vSpot;
  void main() {
    float out01 = length(position.xz) > 0.9 ? 1.0 : 0.0;
    vSpot = vec2(atan(position.z, position.x), out01);
    vec2 way = normalize(position.xz);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(way.x * (uRadius - uWidth * (1.0 - out01)), 0.0, way.y * (uRadius - uWidth * (1.0 - out01)), 1.0);
  }
`;

const fragmentShader = `
  uniform float uLight;
  uniform float uCharge;
  uniform vec3 uDeep;
  uniform vec3 uBright;
  varying vec2 vSpot;
  void main() {
    float teeth = 0.5 + 0.5 * sin(vSpot.x * 34.0) * sin(vSpot.x * 13.0 + 1.0);
    float front = smoothstep(1.0, 0.94, vSpot.y) * pow(vSpot.y, mix(2.4, 1.2, uCharge) + teeth * 2.0 * (1.0 - uCharge));
    float core = smoothstep(0.72, 0.9, vSpot.y) * smoothstep(1.0, 0.94, vSpot.y);
    float light = front * uLight;
    gl_FragColor = vec4(mix(uDeep, uBright, core) * light, light * 0.35);
  }
`;

export class Forge {
  readonly object: THREE.Mesh<THREE.RingGeometry, THREE.ShaderMaterial>;
  private readonly effects: Effects;
  private readonly crowd: EnemyCrowd;
  private readonly look = { uRadius: { value: 1 }, uWidth: { value: 1 }, uLight: { value: 0 }, uCharge: { value: 0 }, uDeep: { value: new THREE.Vector3(...tone('#ff5a10')) }, uBright: { value: new THREE.Vector3(...tone('#fff0b0')) } };
  private blow: { event: Blow; tick: number } | null = null;
  private ringing = Infinity;

  constructor(effects: Effects, crowd: EnemyCrowd) {
    this.effects = effects;
    this.crowd = crowd;
    const material = new THREE.ShaderMaterial({ uniforms: this.look, vertexShader, fragmentShader, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
    this.object = Object.assign(new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 72, 1).rotateX(-Math.PI / 2), material), { frustumCulled: false, renderOrder: 2 });
    this.clear();
  }

  clear(): void {
    this.blow = null;
    this.ringing = Infinity;
    this.object.scale.setScalar(0);
  }

  play(event: Blow, { tick }: Battle): void {
    this.blow = { event, tick };
  }

  update(battle: Battle, alpha: number, elapsed: number): void {
    this.ringing += elapsed;
    if (this.blow && battle.tick + alpha - 1 >= this.blow.tick + (isCalm() ? 0 : FALLING)) {
      this.strike(this.blow.event, battle);
      this.blow = null;
    }
    const smith = battle.enemies.find(({ kind }) => enemies[kind].forge);
    const until = smith ? ticksUntilSkill(beatOf(enemies[smith.kind])!, battle.tick + alpha - 1 - smith.born) : Infinity;
    if (this.ringing < RINGING) return this.ring();
    this.object.scale.setScalar(0);
    if (!smith || until >= WINDUP) return;
    const share = 1 - until / WINDUP;
    this.object.position.copy(this.placeOf(smith.id, toWorld(enemyPosition(battle.level, smith.progress, smith.route))));
    this.draw(THREE.MathUtils.lerp(WIDEST, 0.9, share), 0.5, 0.25 + 0.75 * share, 1);
  }

  private draw(radius: number, width: number, light: number, charge: number): void {
    this.object.scale.setScalar(1);
    this.look.uRadius.value = radius;
    this.look.uWidth.value = width;
    this.look.uLight.value = light;
    this.look.uCharge.value = charge;
  }

  private ring(): void {
    const share = this.ringing / RINGING;
    const spreading = isCalm() ? 1 : 1 - (1 - Math.min(1, this.ringing / SPREADING)) ** 3;
    this.draw(REACH * spreading, REACH * spreading * 0.5, 1 - share ** 2, 0);
  }

  private placeOf(id: number, otherwise: THREE.Vector3): THREE.Vector3 {
    return (this.crowd.originOf(id) ?? otherwise).clone().setY(RING_HEIGHT);
  }

  private strike({ enemies: armed, from }: Blow, battle: Battle): void {
    const { effects } = this;
    const smith = battle.enemies.find(({ kind }) => enemies[kind].forge);
    const at = smith ? this.placeOf(smith.id, toWorld(from)) : toWorld(from, RING_HEIGHT);
    const spark = at.clone().setY(0.25);
    this.ringing = 0;
    this.object.position.copy(at);
    this.ring();
    effects.quake(at, REACH, 0.4);
    effects.dim(DUSK.level, DUSK.seconds);
    effects.rings.mark('rupture', at, { radius: 1.5, span: 1.7, fill: CRACKS });
    effects.rings.burst('dust', at, REACH * 0.8, 0.7);
    effects.sparks.emit({ look: 'sun', at: spark.clone().setY(0.5), color: '#ffb030', size: 2.1, span: 0.5 });
    effects.several(44, (share) => effects.sparks.emit({ look: 'shard', at: spark, velocity: around((share + spread(0.02)) * FULL_TURN, between(4.6, 7), between(1.6, 4)), color: pick(SPARKS), size: between(0.1, 0.2), span: between(0.45, 0.8), gravity: 7 }));
    effects.several(16, () => effects.sparks.emit({ look: 'drop', at: spark, velocity: around(between(0, FULL_TURN), between(0.8, 2.4), between(4, 6.4)), color: pick(SPARKS), size: between(0.1, 0.17), span: between(0.7, 1), gravity: 10 }));
    effects.debris('obsidian', at, 10, 2.2, 0.12);
    effects.dust(at, 1.4, 7, SOOT);
    for (const enemy of battle.enemies) if (armed.includes(enemy.id)) this.arm(spark, toWorld(enemyPosition(battle.level, enemy.progress, enemy.route), CHEST + this.crowd.heightOf(enemy.id)));
  }

  private arm(from: THREE.Vector3, to: THREE.Vector3): void {
    const { effects } = this;
    effects.ribbons.trail('magma', from, to, 0.16, between(0, FULL_TURN), 0.45);
    effects.later(0.3, () => {
      effects.sparks.emit({ look: 'sun', at: to, color: '#ffa52a', size: 0.8, span: 0.35 });
      effects.several(5, (share) => effects.sparks.emit({ look: 'shard', at: to, velocity: around(share * FULL_TURN, between(1.2, 2), between(1, 2)), color: pick(SPARKS), size: 0.09, span: 0.4, gravity: 5 }));
    });
  }
}
