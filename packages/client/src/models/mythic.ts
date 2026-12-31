import * as THREE from 'three';
import { V, crystal, curvedCone, glow, leaf, loft, mesh, plate, seeded, solid } from './parts.ts';
import type { Key } from './parts.ts';
import { buildHead, leg, onSpine, placeHead, ridge, wingPair } from './anatomy.ts';
import type { Palette } from './anatomy.ts';
import { hoop } from './fabled.ts';
import { bead, cog, fire, rolled, rollOf, slab, turns } from './props.ts';
import type { Point } from './props.ts';
import { body, group, horn, legs4 } from './roster.ts';
import { ball, SIDES, tube } from './young.ts';

type Breath = 'fire' | 'ice' | 'storm' | 'venom' | 'wind';

const hues: Record<Breath, readonly [deep: string, light: string]> = {
  fire: ['#ff5a2e', '#ffc34d'],
  ice: ['#4fb9ff', '#d8f4ff'],
  storm: ['#ffcf2e', '#fffbd0'],
  venom: ['#7ac943', '#d9ff9c'],
  wind: ['#a06bff', '#e6d6ff'],
};

const breaths: Record<Breath, (at: THREE.Vector3, dir: THREE.Vector3) => THREE.Object3D[]> = {
  fire: (at, dir) => [fire(at, 0.62, ...hues.fire, dir)],
  ice: (at, dir) => [-1, 0, 1].map((i) => crystal(at, dir.clone().add(V(i * 0.45, 0, 0.1)), 0.56 - Math.abs(i) * 0.14, 0.09, glow(hues.ice[i === 0 ? 0 : 1]))),
  storm: (at, dir) => {
    const bolt = [[-0.05, 0], [-0.2, 0.32], [-0.03, 0.3], [-0.12, 0.66], [0.2, 0.22], [0.04, 0.24], [0.1, 0]] as const;
    const shape = new THREE.ExtrudeGeometry(new THREE.Shape(bolt.map(([x, y]) => new THREE.Vector2(x, y))), { depth: 0.08, bevelEnabled: false });
    const flash = mesh(shape, glow(hues.storm[0]));
    flash.position.copy(at);
    flash.rotation.z = -Math.atan2(dir.x, dir.y);
    return [flash];
  },
  venom: (at, dir) => [bead(at.clone().addScaledVector(dir, 0.16), 0.2, glow(hues.venom[0])), bead(at.clone().add(V(0.2, 0.36, 0)), 0.1, glow(hues.venom[1]), 0), bead(at.clone().add(V(-0.1, 0.46, 0.05)), 0.07, glow(hues.venom[1]), 0)],
  wind: (at, dir) => [0, 1].map((turn) => {
    const keys = Array.from({ length: 8 }, (_, i): Key => {
      const angle = i * 0.85 + turn * Math.PI;
      const reach = 0.05 + i * 0.036;
      return [at.x + Math.cos(angle) * reach + dir.x * 0.2, at.y + 0.2 + Math.sin(angle) * reach, at.z + 0.02 * i, 0.036, 0.036];
    });
    return loft(keys, { rings: 16, segs: 4, color: hues.wind[turn]!, side: V(0, 0, 1), material: glow(hues.wind[turn]!) });
  }),
};

export const mythicModels = {
  mamori() {
    const p: Palette = { back: '#f4eee2', side: '#fffaf0', belly: '#ffffff', bellyDark: '#e4dccb', horn: '#d8352a', eye: '#d8352a', mouth: '#b0322a', claw: '#d8352a' };
    const k: Key[] = [
      [0.1, 1.25, -1.35, 0.05, 0.05],
      [0.06, 0.85, -1.2, 0.16, 0.16],
      [0, 0.78, -0.85, 0.38, 0.38],
      [0, 0.92, -0.35, 0.48, 0.48],
      [0, 1.1, 0.15, 0.54, 0.56],
      [0, 1.45, 0.48, 0.42, 0.44],
      [0, 1.75, 0.66, 0.32, 0.33],
    ];
    const curl = (i: number): THREE.Material => solid(i % 3 ? '#d8352a' : '#ff7a5c');
    const head = placeHead(buildHead(p, { eye: 0.12, brow: 0.7, snout: 0.62, width: 1.28, jaw: 0.34, horns: [horn([0.12, 0.31, -0.04], [0.18, 1, -0.35], [0, 0.3, 0.1], 0.5, 0.075)] }), k, { scale: 1.32, pitch: 0.04, forward: 0.16, lift: 0.02 });
    const mane = [0, 1, 2].flatMap((row) => Array.from({ length: 9 }, (_, i) => {
      const o = onSpine(k, 0.95 - row * 0.085, (i / 8 - 0.5) * 4.5);
      return bead(o.p.clone().addScaledVector(o.dir, 0.05 + row * 0.02), 0.2 - row * 0.012, curl(i + row));
    }));
    const tail = ([[0, 1.4, -1.38, 0.24], [0.16, 1.68, -1.42, 0.22], [-0.14, 1.72, -1.36, 0.2], [0.02, 1.98, -1.4, 0.19], [0.2, 1.4, -1.45, 0.17], [-0.2, 1.42, -1.42, 0.17]] as const).map(([x, y, z, size], i) => bead(V(x, y, z), size, curl(i)));
    const tufts = SIDES.flatMap((s) => [-0.62, 0.5].flatMap((z) => [-1, 0, 1].map((i) => bead(V(s * (0.47 + i * 0.06), 0.36 + (i ? 0 : 0.1), z - 0.12 - Math.abs(i) * 0.05), 0.11, curl(1), 0))));
    const neck = onSpine(k, 0.7);
    const rope = turns(18, (angle) => bead(neck.c.clone().addScaledVector(neck.side, Math.cos(angle) * neck.rx * 1.16).addScaledVector(neck.up, Math.sin(angle) * neck.ry * 1.16), 0.12, solid('#e9cf93'), 0));
    const paper = [-0.95, -0.4, 0.4, 0.95].flatMap((angle) => {
      const at = neck.c.clone().addScaledVector(neck.side, Math.sin(angle) * neck.rx * 1.22).addScaledVector(neck.up, -Math.cos(angle) * neck.ry * 1.22);
      return [0, 1, 2].map((i) => slab(at.clone().add(V(i % 2 ? 0.06 : -0.02, -0.1 - i * 0.15, 0.06)), V(Math.sin(angle) * 0.8, 0, 1), [0.17, 0.17, 0.012], solid('#ffffff'), 0.28));
    });
    const bell = group(ball(V(0, 0, 0), 0.19, solid('#f1c04c')), hoop(V(0, -0.01, 0), V(0, 1, 0), 0.19, 0.022, '#b57e22', Math.PI * 2, 12), slab(V(0, -0.09, 0.16), V(0, -0.4, 1), [0.04, 0.13, 0.03], solid('#5b3a12')));
    bell.position.copy(neck.c).addScaledVector(neck.up, -neck.ry * 1.2).add(V(0, -0.12, 0.2));
    const marks = [[0, 0.21, 0.22, 0.045], [0, 0.01, 0.05, 0.3], [0, 0.07, 0.18, 0.045], [0, -0.21, 0.13, 0.08]] as const;
    const tags = ([[1, 0.42, 1.4], [-1, 0.42, 1.4], [0.82, -0.95, 1.55], [-0.82, -0.95, 1.55]] as const).map(([x, z, height]) => {
      const tag = group(slab(V(0, 0, 0), V(0, 0, 1), [0.3, 0.6, 0.025], solid('#fff8e6')), marks.map(([left, up, wide, tall]) => slab(V(left, up, 0.018), V(0, 0, 1), [wide, tall, 0.012], solid('#d8352a'))));
      tag.position.set(x, height, z);
      tag.lookAt(x * 2, height + 0.5, z + 0.6);
      return tag;
    });
    return group(body(k, p, { stripes: 0.04 }), head, mane, tail, tufts, rope, paper, bell, tags, legs4(p, { x: 0.42, y: 0.92, zb: -0.62, zf: 0.42, r: 0.24, paw: 1.3, claw: 0.13 }));
  },
  goshiki() {
    const p: Palette = { back: '#fbf7ff', side: '#ffffff', belly: '#ffe9c2', bellyDark: '#f3cf8a', horn: '#e6b84c', eye: '#6a3fd0', mouth: '#a2456e', claw: '#e6b84c' };
    const k: Key[] = [
      [0, 0.72, -1.15, 0.2, 0.2],
      [0, 0.82, -0.8, 0.34, 0.34],
      [0, 0.98, -0.3, 0.4, 0.41],
      [0, 1.08, 0.18, 0.4, 0.42],
      [0, 1.4, 0.52, 0.29, 0.31],
      [0, 1.82, 0.62, 0.21, 0.22],
      [0, 2.18, 0.72, 0.18, 0.19],
    ];
    const names = Object.keys(hues) as Breath[];
    const head = placeHead(buildHead(p, { eye: 0.11, brow: 0.4, jaw: 0.14, width: 1, horns: [horn([0.14, 0.27, -0.16], [0.35, 0.7, -0.8], [0, 0.5, 0.3], 0.78, 0.065), horn([0.24, 0.16, -0.2], [0.8, 0.25, -0.8], [0, 0.4, 0.1], 0.42, 0.05)] }), k, { scale: 1.16, pitch: 0.1, forward: 0.16, lift: 0.04 });
    head.add(
      ...names.map((name, i) => leaf(V((i - 2) * 0.1, 0.32, -0.02), V((i - 2) * 0.32, 1, -0.35), V(0, 0.3, 1), 0.46 - Math.abs(i - 2) * 0.05, 0.17, ...hues[name])),
      ...SIDES.map((s) => tube([[s * 0.17, -0.02, 0.68], [s * 0.45, -0.12, 0.82], [s * 0.68, 0.08, 0.68], [s * 0.84, -0.02, 0.45]], 0.018, solid('#e6b84c'))),
    );
    const tails = names.flatMap((name, i) => {
      const lean = (i - 2) * 0.5;
      const away = V(Math.sin(lean), Math.cos(lean), 0);
      const at = (reach: number, z: number): THREE.Vector3 => away.clone().multiplyScalar(reach).add(V(0, 0.8, z));
      const [root, middle, high, tip] = [V(0, 0.75, -1.05), at(0.62, -1.62), at(1.25, -1.72), at(1.75, -1.55)];
      const curve = new THREE.CatmullRomCurve3([root, middle, high, tip]);
      const plumes = [0, 1, 2, 3, 4, 5].flatMap((j) => {
        const share = 0.3 + j * 0.125;
        const way = curve.getTangent(share);
        const side = V(way.y, -way.x, 0).normalize();
        return SIDES.map((s) => leaf(curve.getPoint(share), side.clone().multiplyScalar(s).addScaledVector(way, 0.75), V(0, 0, 1), 0.36 + j * 0.015, 0.25, ...hues[name]));
      });
      const stem = curve.getPoints(6).map(({ x, y, z }): Key => [x, y, z, 0.085, 0.085]);
      return [loft(stem, { rings: 12, segs: 5, color: hues[name][0] }), ...plumes, ...breaths[name](tip, away)];
    });
    const spots = names.flatMap((name, i) => SIDES.map((s) => {
      const o = onSpine(k, 0.28 + i * 0.1, s * 0.95);
      return bead(o.p.clone().addScaledVector(o.dir, 0.01), 0.085, glow(hues[name][0]), 0);
    }));
    return group(tails, body(k, p, { belly: -0.4, stripes: 0.03 }), head, spots, ridge(k, { from: 0.1, to: 0.94, count: 13, size: 0.24, style: 'leaf', color: '#e6b84c', tip: '#fff3c4', lean: 0.8 }), legs4(p, { x: 0.34, y: 0.86, zb: -0.62, zf: 0.42, r: 0.19, claw: 0.13 }));
  },
  iai() {
    const p: Palette = { back: '#2b2f3f', side: '#3f455c', belly: '#c9ccd8', bellyDark: '#9da1b3', horn: '#e6e2d8', eye: '#ff4a3a', mouth: '#7c2431', claw: '#e6e2d8' };
    const k: Key[] = [
      [0.35, 0.5, -1.85, 0.03, 0.03],
      [0.32, 0.32, -1.45, 0.09, 0.09],
      [0.12, 0.45, -1, 0.17, 0.17],
      [0, 0.85, -0.55, 0.3, 0.3],
      [0, 1.3, -0.2, 0.36, 0.36],
      [0, 1.78, 0.08, 0.36, 0.37],
      [0, 2.14, 0.3, 0.24, 0.25],
      [0, 2.38, 0.52, 0.19, 0.2],
    ];
    const reds = ['#c9302c', '#dd4a42'] as const;
    const head = placeHead(buildHead(p, { eye: 0.09, eyeGlow: true, noPupil: true, brow: 0.8, snout: 1.15, width: 0.98, jaw: 0.06, teeth: false, horns: [horn([0.3, 0, -0.2], [0.75, -0.3, -1], [0, 0.25, 0.1], 0.5, 0.065)] }), k, { scale: 1.14, pitch: 0.14, forward: 0.14, lift: 0.02 });
    const hat = group(
      loft([[0, 0.52, 0, 0.03, 0.03], [0, 0.26, 0, 0.42, 0.42], [0, 0, 0, 0.78, 0.78]], { rings: 5, segs: 18, color: (_share, _up, ring, segment) => (ring === 2 || ring > 4 ? '#a67c3a' : segment % 2 ? '#d9b36a' : '#cba257') }),
      hoop(V(0, 0, 0), V(0, 1, 0), 0.78, 0.025, '#a67c3a', Math.PI * 2, 18),
      bead(V(0, 0.52, 0), 0.07, solid('#a67c3a'), 0),
    );
    hat.position.set(0, 0.26, -0.26);
    hat.rotation.x = -0.66;
    head.add(hat);
    const neck = onSpine(k, 0.84);
    const scarf = turns(12, (angle, i) => bead(neck.c.clone().addScaledVector(neck.side, Math.cos(angle) * neck.rx * 1.2).addScaledVector(neck.up, Math.sin(angle) * neck.ry * 1.2), 0.16, solid(reds[i % 2]!), 0));
    const ends = [0, 1].map((end) => {
      const keys = Array.from({ length: 6 }, (_, i): Key => [-0.12 - end * 0.16 + Math.sin(i * 1.1 + end) * 0.09, neck.c.y + 0.02 - i * 0.05 + Math.sin(i * 0.9 + end) * 0.14, neck.c.z - 0.2 - i * 0.24, 0.14 - i * 0.008, 0.02]);
      return loft(keys, { rings: 8, segs: 4, color: (_share, _up, ring) => reds[(ring + end) % 2]! });
    });
    const shoulders = SIDES.flatMap((s) => [0, 1, 2].flatMap((i) => [
      slab(V(s * (0.42 + i * 0.07), 1.86 - i * 0.16, 0.06), V(s, 0.35, 0.1), [0.52, 0.2, 0.05], solid('#7a1f24')),
      slab(V(s * (0.435 + i * 0.07), 1.79 - i * 0.16, 0.06), V(s, 0.35, 0.1), [0.52, 0.035, 0.055], solid('#d9b36a')),
    ]));
    const waist = onSpine(k, 0.5);
    const hilt = V(-0.42, 1.36, 0.62);
    const from = (x: number, y: number, z: number): THREE.Vector3 => hilt.clone().add(V(x, y, z));
    const grip = from(-0.06, 0.14, 0.36);
    const blade = [
      hoop(waist.c, waist.t, waist.rx * 1.06, 0.1, '#7a1f24', Math.PI * 2, 14),
      tube([[hilt.x, hilt.y, hilt.z], from(0.06, -0.24, -0.85).toArray(), from(0.07, -0.38, -1.5).toArray(), from(0.06, -0.42, -1.95).toArray()], 0.065, solid('#16131c')),
      hoop(from(0.004, -0.009, -0.03), V(0.14, -0.3, -1), 0.09, 0.05, '#e6b84c', Math.PI * 2, 10),
      loft([[hilt.x, hilt.y, hilt.z, 0.055, 0.055], [...from(-0.05, 0.1, 0.3).toArray(), 0.055, 0.055], [...from(-0.1, 0.22, 0.6).toArray(), 0.055, 0.055]], { rings: 8, segs: 5, color: (_share, _up, ring) => (ring % 2 ? '#2b2f3f' : '#f0ead9') }),
      turns(4, (angle, i) => curvedCone(from(0, 0, 0.02), V(Math.cos(angle + 0.4), Math.sin(angle + 0.4), 0.2), V(0, 0, 0), i % 2 ? 0.22 : 0.42, 0.035, '#ffffff', { material: glow('#ffffff'), rings: 2, segs: 4 })),
    ];
    const arms = [
      tube([[-0.34, 1.78, 0.12], [-0.72, 1.45, 0.3], [grip.x, grip.y, grip.z]], 0.1, solid('#3f455c')),
      tube([[0.34, 1.78, 0.12], [0.58, 1.38, 0.42], [0.1, 1.3, 0.62], from(0.12, -0.02, -0.12).toArray()], 0.095, solid('#3f455c')),
      bead(grip, 0.14, solid('#2b2f3f')),
      bead(from(0.08, -0.04, -0.12), 0.13, solid('#2b2f3f')),
    ];
    const chance = seeded(6);
    const petals = ([[-0.95, 2.5, 0.3], [0.95, 2.1, -0.2], [0.9, 0.9, 0.6], [-0.85, 0.7, -0.5]] as Point[]).map((at) => leaf(V(...at), V(chance() - 0.5, chance() - 0.5, chance() - 0.5), V(0, 0.3, 1), 0.2, 0.15, '#ff9fb8', '#ffe3ea'));
    const legs = SIDES.map((s) => leg(p, { hip: [s * 0.3, 0.95, -0.42], foot: [s * (s < 0 ? 0.42 : 0.5), 0, s < 0 ? 0.42 : -0.32], r: 0.22, claw: 0.14, paw: 1.2 }));
    return group(body(k, p, { stripes: 0.08 }), head, scarf, ends, shoulders, blade, arms, petals, legs, ridge(k, { from: 0.05, to: 0.5, count: 9, size: 0.2, style: 'leaf', color: '#c9302c', tip: '#ff8a7a', lean: 0.8 }));
  },
  kogane() {
    const p: Palette = { back: '#e2a21f', side: '#f3c03e', belly: '#fff3c0', bellyDark: '#f0d487', horn: '#c9302c', eye: '#1f8f6a', mouth: '#b0382c', claw: '#fff3c0' };
    const k: Key[] = [
      [1.02, 0.95, 0.35, 0.03, 0.03],
      [1.05, 0.66, 0, 0.1, 0.1],
      [0.8, 0.62, -0.5, 0.2, 0.2],
      [0.2, 0.75, -0.72, 0.44, 0.42],
      [0, 1, -0.35, 0.6, 0.57],
      [0, 1.42, 0, 0.55, 0.53],
      [0, 1.9, 0.16, 0.36, 0.36],
      [0, 2.18, 0.3, 0.26, 0.27],
    ];
    const roll = rollOf(k);
    const [gold, dark, skin] = [solid('#ffcf3a'), solid('#d9951a'), solid('#f3c03e')];
    const head = placeHead(buildHead(p, { eye: 0.13, round: true, brow: 0.15, snout: 0.7, width: 1.22, jaw: 0.28, horns: [horn([0.18, 0.27, -0.14], [0.45, 0.85, -0.5], [0, 0.3, 0.1], 0.5, 0.075, { color: '#c9302c', tip: '#ff8a6a' })] }), k, { scale: 1.26, pitch: 0.08, forward: 0.16, lift: 0.02 });
    for (const s of SIDES) {
      head.add(
        leaf(V(s * 0.36, 0, -0.1), V(s, 0.25, -0.5), V(0, 0.3, 1), 0.46, 0.26, '#c9302c', '#ff9a7a'),
        tube([[s * 0.18, -0.03, 0.52], [s * 0.5, -0.12, 0.62], [s * 0.74, 0.08, 0.5], [s * 0.88, -0.02, 0.28]], 0.024, solid('#c9302c')),
      );
    }
    const coin = (at: THREE.Vector3, up: THREE.Vector3, size: number): THREE.Group => {
      const piece = group(mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.05, 9), gold), mesh(new THREE.BoxGeometry(0.1, 0.06, 0.1), dark));
      piece.scale.set(size * 0.85, size, size * 1.15);
      piece.position.copy(at);
      piece.quaternion.setFromUnitVectors(V(0, 1, 0), up.normalize());
      return piece;
    };
    const chance = seeded(23);
    const hoard = Array.from({ length: 34 }, (_, i) => {
      const angle = i * 2.4;
      const reach = 0.5 + 0.62 * Math.sqrt((i + 0.5) / 34);
      const slope = V(Math.cos(angle) * reach, 0, Math.sin(angle) * reach);
      const lean = V((chance() - 0.5) * 0.6, 1, (chance() - 0.5) * 0.6).addScaledVector(slope, 0.4);
      return coin(slope.setY(0.42 * (1 - (reach / 1.22) ** 2) + 0.05), lean, 0.95 + chance() * 0.3);
    });
    const heap = mesh(new THREE.SphereGeometry(1.2, 18, 4, 0, Math.PI * 2, 0, Math.PI / 2), dark);
    heap.scale.y = 0.34;
    const jewels = ([[0.92, 0.3, 0.55, '#e0344a'], [-0.98, 0.3, 0.4, '#2fb58a'], [0.05, 0.3, 1.08, '#3f8fe8']] as const).map(([x, y, z, color]) => {
      const jewel = mesh(new THREE.OctahedronGeometry(0.17, 0), glow(color));
      jewel.position.set(x, y, z);
      jewel.rotation.set(0.4, 0.6, 0.2);
      return jewel;
    });
    const raised = group(tube([[-0.42, 1.55, 0.1], [-0.86, 1.6, 0.3], [-0.92, 2.1, 0.46], [-0.78, 2.4, 0.56]], 0.135, skin), bead(V(-0.76, 2.44, 0.58), 0.21, skin), [-1, 0, 1].map((i) => curvedCone(V(-0.76 + i * 0.09, 2.5, 0.72), V(i * 0.2, 0.15, 1), V(0, -0.9, 0), 0.17, 0.045, '#fff3c0', { rings: 3, segs: 5 })));
    const held = group(tube([[0.42, 1.5, 0.1], [0.72, 1.2, 0.4], [0.38, 1.12, 0.72]], 0.125, skin), bead(V(0.34, 1.12, 0.74), 0.17, skin));
    const koban = mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.08, 16), gold);
    koban.scale.set(0.78, 1, 1.2);
    koban.position.set(0.05, 1.18, 0.82);
    koban.rotation.x = Math.PI / 2 - 0.25;
    const lines = [0.24, 0.08, -0.08, -0.24].map((y) => slab(V(0.05, 1.19 + y, 0.875 - y * 0.25), V(0, 0.25, 1), [0.36 - Math.abs(y) * 0.5, 0.035, 0.02], dark));
    const tossed = ([[-1, 2.85, 0.35], [-0.6, 3.05, 0.1], [0.95, 2.2, 0.35]] as Point[]).map((at) => coin(V(...at), V(chance() - 0.5, chance() * 0.8, 1), 0.85));
    const feet = SIDES.map((s) => leg(p, { hip: [s * 0.44, 0.85, 0.05], foot: [s * 0.56, 0.3, 0.6], r: 0.24, claw: 0.1, paw: 1.25 }));
    return group(heap, hoard, jewels, tossed, body(k, p, { segs: 12, color: rolled(p, () => roll, { stripes: 0.05, belly: -0.35 }, 12) }), head, raised, held, koban, lines, feet, ridge(k, { from: 0.08, to: 0.94, count: 12, size: 0.26, style: 'leaf', color: '#c9302c', tip: '#ffb08a', lean: 0.8, angle: roll }));
  },
  toki() {
    const p: Palette = { back: '#2a2f78', side: '#3d47a8', belly: '#f0dca6', bellyDark: '#c9ab66', horn: '#e6b84c', eye: '#8ff0ff', mouth: '#6a2f6a', claw: '#e6b84c' };
    const hub = V(0, 1.5, -0.1);
    const tilt = -0.3;
    const reach = 1.22;
    const coil = Array.from({ length: 15 }, (_, i): Key => {
      const share = i / 14;
      const angle = -0.35 - share * Math.PI * 1.86;
      const wide = 0.03 + 0.24 * Math.min(1, share * 3.2) * (1 - Math.max(0, share - 0.86) * 1.6);
      const at = V(Math.sin(angle) * reach, Math.cos(angle) * reach, Math.sin(share * 7) * 0.1).applyAxisAngle(V(1, 0, 0), tilt).add(hub);
      return [at.x, at.y, at.z, wide, wide];
    });
    const k: Key[] = [...coil, [0.5, 2.82, -0.16, 0.2, 0.2], [0.26, 2.84, 0.24, 0.18, 0.18]];
    const [brass, bronze] = [solid('#e6b84c'), solid('#a87a22')];
    const head = placeHead(buildHead(p, { eye: 0.12, eyeGlow: true, noPupil: true, brow: 0.45, snout: 1.05, jaw: 0.18, horns: [horn([0.15, 0.27, -0.16], [0.4, 0.75, -0.8], [0, 0.55, 0.3], 0.8, 0.07), horn([0.27, 0.14, -0.2], [0.9, 0.1, -0.7], [0, 0.4, 0], 0.4, 0.05)] }), k, { scale: 1.22, pitch: 0.12, forward: 0.14, lift: 0.02, yaw: -0.2 });
    const onFace = (angle: number, away: number, z = 0): THREE.Vector3 => V(Math.sin(angle) * away, Math.cos(angle) * away, z);
    const face = mesh(new THREE.CircleGeometry(0.96, 28), solid('#141845'));
    face.position.z = -0.05;
    const marks = turns(12, (angle, i) => slab(onFace(angle, 0.74), V(0, 0, 1), i % 3 ? [0.045, 0.13, 0.03] : [0.075, 0.23, 0.03], glow('#ffe9a8'), -angle));
    const hands = ([[-0.95, 0.66, 0.13, '#ffffff'], [0.62, 0.84, 0.095, '#8ff0ff']] as const).map(([angle, length, wide, color]) => plate(onFace(angle, -0.12, 0.06), V(Math.sin(angle), Math.cos(angle), 0), V(0, 0, 1), length, wide, 0.03, glow(color)));
    const gears = ([[0.31, 9, -0.36, -0.35], [0.22, 7, 0.1, -0.56]] as const).map(([radius, teeth, x, y]) => {
      const gear = cog(radius, teeth, 0.05, bronze);
      gear.position.set(x, y, 0.02);
      return gear;
    });
    const sand = turns(6, (angle) => bead(V(Math.cos(angle) * 0.68, Math.sin(angle) * 0.68, 0.35), 0.045, glow('#ffe9a8'), 0));
    const clock = group(face, hoop(V(0, 0, 0), V(0, 0, 1), 0.98, 0.06, '#e6b84c', Math.PI * 2, 28), marks, hands, gears, sand, bead(V(0, 0, 0.09), 0.09, brass));
    clock.position.copy(hub);
    clock.rotation.x = tilt;
    const wheels = ([[0.36, 10, 1, 0.34, 0.62], [0.27, 8, -1, 0.26, 0.6]] as const).map(([radius, teeth, x, y, z]) => {
      const wheel = cog(radius, teeth, 0.1, brass);
      wheel.position.set(x, y, z);
      wheel.rotation.set(-0.35, x * 0.35, 0);
      return wheel;
    });
    const claws = [0.6, 0.28].flatMap((share) => SIDES.map((s) => {
      const o = onSpine(k, share, s * 1.4);
      const foot = o.p.clone().addScaledVector(o.dir, 0.26).addScaledVector(o.up, -0.12);
      const limb = loft([[...o.c.toArray(), 0.1, 0.1], [...o.c.clone().lerp(foot, 0.5).setZ(foot.z).toArray(), 0.09, 0.09], [...foot.toArray(), 0.08, 0.08]], { rings: 4, segs: 5, color: '#3d47a8', side: o.t });
      return group(limb, [-1, 0, 1].map((i) => curvedCone(foot, o.dir.clone().addScaledVector(o.t, i * 0.6), o.up.clone().multiplyScalar(-0.5), 0.2, 0.045, '#e6b84c', { rings: 3, segs: 5 })));
    }));
    return group(clock, body(k, p, { belly: -0.45, rings: 72 }), head, ridge(k, { from: 0.06, to: 0.95, count: 28, size: 0.24, style: 'leaf', color: '#e6b84c', tip: '#fff0b8', lean: 0.8 }), claws, wheels);
  },
  suzaku() {
    const p: Palette = { back: '#c8261f', side: '#e8432c', belly: '#ffc552', bellyDark: '#f09a2e', horn: '#ffce4a', eye: '#ffe14a', wing: '#d42a20', wingEdge: '#ff8a2e', feather: '#ffc93f', bone: '#a81d1a', mouth: '#7c1a1a', claw: '#ffce4a' };
    const k: Key[] = [
      [0, 1.05, -1, 0.14, 0.14],
      [0, 1.15, -0.72, 0.3, 0.3],
      [0, 1.36, -0.3, 0.42, 0.43],
      [0, 1.6, 0.08, 0.44, 0.46],
      [0, 2, 0.36, 0.3, 0.32],
      [0, 2.42, 0.42, 0.21, 0.22],
      [0, 2.74, 0.52, 0.18, 0.19],
    ];
    const reds = ['#e8432c', '#c8261f'] as const;
    const head = placeHead(buildHead(p, { eye: 0.11, brow: 0.75, snout: 0.78, width: 0.96, jaw: 0.24, teeth: false, horns: [horn([0.2, 0.2, -0.2], [0.55, 0.45, -1], [0, 0.5, 0.2], 0.55, 0.055)] }), k, { scale: 1.2, pitch: 0.06, forward: 0.15, lift: 0.04 });
    head.add(
      curvedCone(V(0, 0.03, 0.56), V(0, -0.1, 1), V(0, -0.75, 0), 0.34, 0.14, '#ffce4a', { segs: 7 }),
      ...[-3, -2, -1, 0, 1, 2, 3].map((i) => leaf(V(i * 0.05, 0.3, -0.05 - Math.abs(i) * 0.03), V(i * 0.2, 1, -0.75), V(0, 0.5, 1), 0.78 - Math.abs(i) * 0.1, 0.17, '#e8432c', '#ffe07a')),
    );
    const chance = seeded(31);
    const down = Array.from({ length: 36 }, () => {
      const o = onSpine(k, 0.3 + chance() * 0.58, (chance() - 0.5) * 5.6);
      return leaf(o.p, o.dir.clone().multiplyScalar(0.45).addScaledVector(o.t, -1), o.dir, 0.34 + chance() * 0.14, 0.22, reds[Math.trunc(chance() * 2)]!, '#ff9a3a');
    });
    const plumes = [-2, -1, 0, 1, 2].map((i) => {
      const spread = Math.sin(i * 0.33);
      const curve = new THREE.CatmullRomCurve3([V(0, 1.1, -0.9), V(spread * 0.6, 0.95, -1.4), V(spread * 1.35, 0.75 + Math.abs(i) * 0.12, -1.85), V(spread * 2.1, 0.75 + Math.abs(i) * 0.3, -2.1)]);
      const stem = curve.getPoints(5).map(({ x, y, z }): Key => [x, y, z, 0.05, 0.05]);
      const vanes = [0, 1, 2, 3, 4, 5, 6].flatMap((j) => {
        const share = 0.2 + j * 0.115;
        const way = curve.getTangent(share);
        const side = way.clone().cross(V(0, 1, 0)).normalize();
        return SIDES.map((s) => leaf(curve.getPoint(share), side.clone().multiplyScalar(s * 0.75).add(way), V(0, 1, 0.3), 0.36, 0.22, reds[Math.abs(i) % 2]!, '#ffb23a'));
      });
      const eye = group(([[0.26, 12, '#ffce4a'], [0.17, 10, '#c8261f'], [0.085, 8, '#7ff0ff']] as const).map(([radius, sides, color], j) => {
        const disc = mesh(new THREE.CircleGeometry(radius, sides), glow(color));
        disc.position.z = 0.02 + j * 0.02;
        disc.scale.y = 1.25;
        return disc;
      }));
      eye.position.copy(curve.getPoint(1));
      eye.rotation.x = -0.8;
      return group(loft(stem, { rings: 10, segs: 5, color: '#a81d1a' }), vanes, eye);
    });
    const talons = SIDES.map((s) => group(
      tube([[s * 0.2, 1.2, -0.1], [s * 0.32, 0.8, 0.1], [s * 0.3, 0.38, 0], [s * 0.34, 0.08, 0.12]], 0.08, solid('#ffce4a')),
      leaf(V(s * 0.24, 1.18, -0.08), V(s * 0.25, -1, 0.35), V(s, 0, 0.6), 0.6, 0.36, '#c8261f', '#ff9a3a'),
      [-0.5, 0, 0.5].map((x) => curvedCone(V(s * 0.34, 0.07, 0.14), V(x, 0.05, 1), V(0, -0.2, 0), 0.34, 0.055, '#ffce4a', { rings: 3, segs: 5 })),
      curvedCone(V(s * 0.34, 0.07, 0.1), V(0, 0.02, -1), V(0, -0.1, 0), 0.22, 0.05, '#ffce4a', { rings: 3, segs: 5 }),
    ));
    const fires = ([[-0.8, 0.02, 0.25, 0.55], [0.82, 0.02, 0.2, 0.5], [0.02, 0.02, 0.85, 0.4]] as const).map(([x, y, z, size]) => fire(V(x, y, z), size, '#ff6a1f', '#ffe07a'));
    const sparks = ([[-0.9, 1.1, 0.6], [0.95, 0.95, 0.5], [0.7, 3, 0.4], [-0.75, 2.8, 0.2]] as Point[]).map((at, i) => bead(V(...at), 0.045 + (i % 2) * 0.015, glow('#ffb23a'), 0));
    return group(plumes, body(k, p, { belly: -0.4 }), head, down, wingPair(p, { style: 'feather', scale: 1.05, count: 15, yaw: 0.05, roll: -0.2 }, [0.32, 1.86, -0.02]), talons, fires, sparks);
  },
};
