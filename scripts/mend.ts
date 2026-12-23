import * as THREE from 'three';

type Point = [number, number, number];

export interface Mend {
  near: Point;
  move: Point;
}

function partsOf(geometry: THREE.BufferGeometry): number[][] {
  const [position, index] = [geometry.getAttribute('position').array, geometry.getIndex()!.array];
  const spots = new Map<string, number>();
  const spot = Array.from({ length: position.length / 3 }, (_, vertex) => {
    const key = [0, 1, 2].map((axis) => position[vertex * 3 + axis]!).join();
    if (!spots.has(key)) spots.set(key, spots.size);
    return spots.get(key)!;
  });
  const links = Array.from({ length: spots.size }, (_, i) => i);
  const root = (i: number): number => {
    let at = i;
    while (links[at] !== at) at = links[at] = links[links[at]!]!;
    return at;
  };
  for (let i = 0; i < index.length; i += 3) for (const n of [1, 2]) links[root(spot[index[i + n]!]!)] = root(spot[index[i]!]!);
  const parts = new Map<number, number[]>();
  spot.forEach((i, vertex) => {
    const known = parts.get(root(i));
    if (known) known.push(vertex);
    else parts.set(root(i), [vertex]);
  });
  return [...parts.values()];
}

export function mend(geometry: THREE.BufferGeometry, mends: Mend[]): void {
  if (mends.length === 0) return;
  const position = geometry.getAttribute('position');
  const parts = partsOf(geometry).map((vertices) => ({ vertices, middle: new THREE.Box3().setFromPoints(vertices.map((i) => new THREE.Vector3().fromBufferAttribute(position, i))).getCenter(new THREE.Vector3()) }));
  for (const { near, move } of mends) {
    const target = new THREE.Vector3(...near);
    const { vertices } = parts.reduce((best, part) => (part.middle.distanceTo(target) < best.middle.distanceTo(target) ? part : best));
    for (const i of vertices) position.setXYZ(i, position.getX(i) + move[0], position.getY(i) + move[1], position.getZ(i) + move[2]);
  }
}
