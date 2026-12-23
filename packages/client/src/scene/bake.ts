import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export interface BakedModel {
  lit: THREE.BufferGeometry;
  glow: THREE.BufferGeometry | null;
}

function paint(count: number, color: THREE.Color): THREE.BufferAttribute {
  const values = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) color.toArray(values, i * 3);
  return new THREE.BufferAttribute(values, 3);
}

type Source = THREE.MeshStandardMaterial | THREE.MeshBasicMaterial;

function lightOf(material: Source): THREE.Color | null {
  if (material.vertexColors) return null;
  if (material instanceof THREE.MeshBasicMaterial) return material.color;
  return material.emissive.getHex() === 0 ? null : material.emissive;
}

function flatten(source: THREE.Mesh, material: Source, light: THREE.Color | null): THREE.BufferGeometry {
  const plain = source.geometry.index ? source.geometry.toNonIndexed() : source.geometry.clone();
  const position = plain.getAttribute('position');
  const color = material.vertexColors ? plain.getAttribute('color') : paint(position.count, light ?? material.color);
  const result = new THREE.BufferGeometry();
  result.setAttribute('position', position);
  result.setAttribute('color', color);
  return result.applyMatrix4(source.matrixWorld);
}

export function bake(root: THREE.Object3D): BakedModel {
  root.updateMatrixWorld(true);
  const lit: THREE.BufferGeometry[] = [];
  const glow: THREE.BufferGeometry[] = [];
  root.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    const material = node.material as Source;
    const light = lightOf(material);
    (light ? glow : lit).push(flatten(node, material, light));
    node.geometry.dispose();
    material.dispose();
  });
  return { lit: mergeGeometries(lit), glow: glow.length > 0 ? mergeGeometries(glow) : null };
}

export const litMaterial = (): THREE.MeshLambertMaterial => new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide });

export const glowMaterial = (): THREE.MeshBasicMaterial => new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
