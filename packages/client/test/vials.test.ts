import { createBattle, dragonIds, forestEdge, sameRank, step, VIAL } from '@ryujin/sim';
import type { Battle, DragonId, Hex } from '@ryujin/sim';
import * as THREE from 'three';
import { beforeEach, expect, it, vi } from 'vitest';
import { openStage } from './casts.ts';

vi.mock('../src/scene/models.ts', () => ({ modelOf: () => null, readyModel: () => null }));

const FRAME = 1 / 30;
const hand = new THREE.Vector3(0, 3, 0);
let calm = false;

beforeEach(() => {
  vi.resetModules();
  calm = false;
  vi.stubGlobal('window', { matchMedia: () => ({ get matches() { return calm; } }) });
});

const team: [DragonId, Hex][] = [['okibi', { q: 2, r: 3 }], ['shizuku', { q: 3, r: 3 }], ['hibana', { q: 1, r: 5 }]];

function battleOf(dulled: number[] = []): Battle {
  const battle = createBattle(forestEdge, 1, sameRank(team.map(([id]) => id), 1));
  battle.dragons = team.map(([id, hex], i) => ({ id, hex, cooldown: 0, held: 0, dulled: dulled[i] ?? 0, attacks: 0, fury: 0, focus: 0, since: 0, lead: 0, arrived: 0, felled: 0, molting: 0, trick: 0, beats: 0, rolling: 0 }));
  return battle;
}

async function createVials(rise = 0) {
  const { effects, trace } = await openStage();
  const { Vials } = await import('../src/scene/vials.ts');
  const { hexToWorld } = await import('../src/scene/units.ts');
  const vials = new Vials(effects);
  const [flask, puddles] = vials.object.children as [THREE.Mesh, THREE.InstancedMesh];
  const show = (battle: Battle, seconds = FRAME): void => {
    for (let t = 0; t < seconds; t += FRAME) vials.update(battle, 0, FRAME, t, () => rise);
  };
  const marked = (): DragonId[] => team.map(([id]) => id).filter((id) => vials.has(id));
  const shareOf = (slot: number): number => puddles.geometry.getAttribute('aState').getX(slot);
  const cells = [hexToWorld(team[0]![1]), hexToWorld(team[1]![1])];
  return { vials, effects, trace, flask, puddles, show, marked, shareOf, cells };
}

it('flies from the hand in an arc, and breaks on its target', async () => {
  const { vials, effects, flask, show, cells } = await createVials();
  const cover = vi.spyOn(effects.spreads, 'cover');
  const emit = vi.spyOn(effects.sparks, 'emit');
  const shards = (): number => emit.mock.calls.filter(([{ look }]) => look === 'shard').length;
  const battle = battleOf([VIAL.ticks, VIAL.ticks]);
  vials.cast(['okibi', 'shizuku'], hand, cells[0]!);
  show(battle, 0.01);
  expect(flask.visible).toBe(true);
  expect(flask.position.distanceTo(hand)).toBeLessThan(0.8);
  show(battle, 0.2);
  expect(flask.position.y).toBeGreaterThan(hand.y + 0.5);
  expect(shards()).toBe(0);
  show(battle, 0.5);
  expect(flask.visible).toBe(false);
  expect(shards()).toBeGreaterThan(0);
  expect(cover).not.toHaveBeenCalled();
});

it('lights the hand that throws, the flask all along its way, and the splash', async () => {
  const { vials, effects, flask, show, cells } = await createVials();
  const emit = vi.spyOn(effects.sparks, 'emit');
  const lights = (): THREE.Vector3[] => emit.mock.calls.splice(0).filter(([{ look }]) => look === 'sun').map(([{ at }]) => at.clone());
  const battle = battleOf([VIAL.ticks]);
  vials.cast(['okibi'], hand, cells[0]!);
  expect(lights().map((at) => at.distanceTo(hand))).toEqual([0]);
  for (show(battle, 0.01); flask.visible; show(battle, 0.01)) expect(lights().map((at) => at.distanceTo(flask.position))).toEqual([0]);
  const [splash] = lights();
  expect(Math.hypot(splash!.x - cells[0]!.x, splash!.z - cells[0]!.z)).toBeCloseTo(0);
});

it('marks the splashed dragons once the vial breaks, and them only', async () => {
  const { vials, puddles, show, marked, cells } = await createVials();
  const battle = battleOf([VIAL.ticks, VIAL.ticks]);
  vials.cast(['okibi', 'shizuku'], hand, cells[0]!);
  show(battle, 0.3);
  expect([marked(), puddles.count]).toEqual([[], 0]);
  show(battle, 0.4);
  expect([marked(), puddles.count]).toEqual([['okibi', 'shizuku'], 2]);
});

it('keeps the mark of a dragon that a second vial is about to hit', async () => {
  const { vials, show, marked, cells } = await createVials();
  const battle = battleOf([5, VIAL.ticks]);
  show(battle, 0.1);
  vials.cast(['okibi', 'shizuku', 'hibana'], hand, cells[0]!);
  battle.dragons[2]!.dulled = VIAL.ticks;
  show(battle, 0.1);
  expect(marked()).toEqual(['okibi', 'shizuku']);
  show(battle, 0.6);
  expect(marked()).toEqual(['okibi', 'shizuku', 'hibana']);
});

it('spreads the puddle, dries it at the very end, and stops with the effect', async () => {
  const { puddles, show, marked, shareOf } = await createVials();
  const battle = battleOf([VIAL.ticks]);
  show(battle);
  expect(shareOf(0)).toBeLessThan(0.2);
  show(battle, 0.5);
  expect(shareOf(0)).toBe(1);
  battle.dragons[0]!.dulled = 5;
  show(battle);
  expect(shareOf(0)).toBeCloseTo(0.5);
  battle.dragons[0]!.dulled = 0;
  show(battle);
  expect([marked(), puddles.count]).toEqual([[], 0]);
});

it('lasts exactly as long as the rules slow the dragon', async () => {
  const { show, marked } = await createVials();
  const battle = battleOf([VIAL.ticks]);
  let ticks = 0;
  for (show(battle); marked().length > 0; show(battle)) {
    step(battle, []);
    ticks += 1;
  }
  expect(ticks).toBe(VIAL.ticks);
});

it('forgets a dragon that is taken back, even when it returns', async () => {
  const { puddles, show, marked } = await createVials();
  const battle = battleOf([VIAL.ticks]);
  show(battle, 0.5);
  const [okibi] = battle.dragons.splice(0, 1);
  show(battle);
  expect([marked(), puddles.count]).toEqual([[], 0]);
  battle.dragons.push({ ...okibi!, dulled: 0 });
  show(battle);
  expect(marked()).toEqual([]);
});

it('leaves nothing behind when the battle restarts', async () => {
  const { vials, effects, flask, puddles, show, marked, cells } = await createVials();
  const emit = vi.spyOn(effects.sparks, 'emit');
  const battle = battleOf([VIAL.ticks, VIAL.ticks]);
  show(battle, 0.5);
  vials.cast(['hibana'], hand, cells[0]!);
  show(battle, 0.1);
  vials.clear();
  expect([marked(), puddles.count, flask.visible]).toEqual([[], 0, false]);
  show(battleOf(), 1);
  expect(emit.mock.calls.map(([{ look }]) => look)).not.toContain('shard');
});

it('breaks at once and leaves still puddles when animations are reduced', async () => {
  calm = true;
  const { vials, effects, flask, puddles, show, marked, shareOf, cells } = await createVials();
  const cover = vi.spyOn(effects.spreads, 'cover');
  const battle = battleOf([VIAL.ticks]);
  vials.cast(['okibi'], hand, cells[0]!);
  expect([flask.visible, cover.mock.calls.length]).toEqual([false, 0]);
  show(battle);
  expect([marked(), shareOf(0)]).toEqual([['okibi'], 1]);
  const { uTime } = (puddles.material as THREE.ShaderMaterial).uniforms;
  show(battle, 0.5);
  expect(uTime!.value).toBe(0);
});

it('leaves a gap between the puddles of two neighbours', async () => {
  const { puddles, show, cells } = await createVials();
  show(battleOf([VIAL.ticks, VIAL.ticks]), 1);
  const matrix = new THREE.Matrix4();
  const widths = [0, 1].map((slot) => (puddles.getMatrixAt(slot, matrix), matrix.elements[0]!));
  expect(widths[0]! + widths[1]!).toBeLessThan(cells[0]!.distanceTo(cells[1]!));
});

it('is ready to be drawn before the first throw, and costs nothing until then', async () => {
  const { vials, flask, puddles } = await createVials();
  expect(vials.object.children).toEqual([flask, puddles]);
  expect([flask.visible, puddles.count]).toEqual([false, 0]);
});

it('lays its puddle on the top of a high rock, without spilling over', async () => {
  const [flat, high] = [await createVials(), await createVials(0.34)];
  const matrix = new THREE.Matrix4();
  const [ground, rock] = [flat, high].map(({ puddles, show }) => {
    show(battleOf([VIAL.ticks]));
    puddles.getMatrixAt(0, matrix);
    return { width: matrix.elements[0]!, height: matrix.elements[13]! };
  });
  expect(rock!.height - ground!.height).toBeCloseTo(0.34);
  expect(rock!.width).toBeLessThan(ground!.width);
});

it('slows and tints the dragon, then gives it back its colour and its pace', async () => {
  const { DragonView } = await import('../src/scene/dragons.ts');
  const view = new DragonView('okibi');
  view.update(1, 0);
  const colour = (): string => {
    const colours: string[] = [];
    view.object.traverse((node) => node instanceof THREE.Mesh && node.material instanceof THREE.MeshLambertMaterial && colours.push(node.material.color.getHexString()));
    return colours.join();
  };
  const strike = (): number => {
    view.attack(new THREE.Vector3(3, 0, 3));
    let frames = 0;
    for (; view.isBusy; frames++) view.update(FRAME, 0);
    return frames;
  };
  const [plain, usual] = [colour(), strike()];
  view.dull(true);
  expect(colour()).not.toBe(plain);
  expect(strike()).toBeGreaterThan(usual * 2);
  view.dull(false);
  expect([colour(), strike()]).toEqual([plain, usual]);
});

it('tells the player which dragons are slowed, and counts them above two', async () => {
  const { warnOf, warnOfVial } = await import('../src/ui/messages.ts');
  expect(warnOfVial(['okibi'])).toBe('La fiole ralentit Okibi !');
  expect(warnOf({ type: 'harpoon', dragon: 'okibi', from: { x: 0, z: 0 }, hex: { q: 0, r: 0 } })).toBe('Le harpon te renvoie Okibi : repose-le, c’est gratuit !');
  expect(warnOfVial(['okibi', 'hibana'])).toBe('La fiole ralentit Okibi et Hibana : écarte tes dragons !');
  expect(warnOfVial(dragonIds.slice(0, 9))).toBe('La fiole ralentit 9 dragons : écarte-les !');
});
