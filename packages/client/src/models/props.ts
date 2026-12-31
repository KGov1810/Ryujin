import * as THREE from 'three';
import { V, curvedCone, glow, mesh, orient } from './parts.ts';
import type { Key, Paint } from './parts.ts';
import { onSpine, skin } from './anatomy.ts';
import type { Palette, SkinOptions } from './anatomy.ts';

export type Point = [x: number, y: number, z: number];

export const turns = <T>(count: number, make: (angle: number, i: number) => T): T[] => Array.from({ length: count }, (_, i) => make((i / count) * Math.PI * 2, i));

export function rollOf(keys: Key[], share = 0.6): number {
  const { side, up } = onSpine(keys, share);
  return Math.atan2(side.y, up.y);
}

export function rolled(p: Palette, rollAt: (share: number) => number, options: SkinOptions = {}, segs = 10): Paint {
  const paint = skin(p, options);
  return (share, _up, ring, segment) => paint(share, Math.cos(((segment + 1) / segs) * Math.PI * 2 + rollAt(share)), ring);
}

export function bead(at: THREE.Vector3, size: number, material: THREE.Material, detail = 1): THREE.Mesh {
  const shape = mesh(new THREE.IcosahedronGeometry(size, detail), material);
  shape.position.copy(at);
  return shape;
}

export function rod(from: THREE.Vector3, to: THREE.Vector3, thickness: number, material: THREE.Material, sides = 3): THREE.Mesh {
  const way = to.clone().sub(from);
  const shape = new THREE.CylinderGeometry(thickness, thickness, way.length(), sides, 1, true);
  return orient(mesh(shape, material), from.clone().addScaledVector(way, 0.5), way);
}

export function slab(at: THREE.Vector3, facing: THREE.Vector3, size: Point, material: THREE.Material, roll = 0): THREE.Mesh {
  const shape = mesh(new THREE.BoxGeometry(...size), material);
  shape.position.copy(at);
  shape.lookAt(at.clone().add(facing));
  shape.rotateZ(roll);
  return shape;
}

export function cog(radius: number, teeth: number, depth: number, material: THREE.Material): THREE.Mesh {
  const outline = turns(teeth * 4, (angle, i) => {
    const reach = i % 4 < 2 ? radius : radius * 0.78;
    return new THREE.Vector2(Math.cos(angle) * reach, Math.sin(angle) * reach);
  });
  const shape = new THREE.Shape(outline);
  shape.holes.push(new THREE.Path().absarc(0, 0, radius * 0.4, 0, Math.PI * 2, true));
  return mesh(new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 5 }).translate(0, 0, -depth / 2), material);
}

export function fire(at: THREE.Vector3, size: number, outer: string, inner: string, dir = V(0, 1, 0)): THREE.Group {
  const tongues = [[0, 0, 1, 0.3], [0.2, 0.06, 0.66, 0.2], [-0.19, -0.06, 0.72, 0.2]] as const;
  const flames = tongues.map(([x, z, height, wide], i) => curvedCone(V(x, 0, z), V(x * 0.7, 1, z), V(i % 2 ? 0.16 : -0.16, 0, 0), height, wide, outer, { rings: 4, segs: 5, material: glow(outer) }));
  const heart = curvedCone(V(0, 0, 0.14), V(0, 1, 0.14), V(-0.1, 0, 0), 0.6, 0.2, inner, { rings: 3, segs: 5, material: glow(inner) });
  const group = new THREE.Group().add(...flames, heart);
  group.scale.setScalar(size);
  return orient(group, at, dir);
}
