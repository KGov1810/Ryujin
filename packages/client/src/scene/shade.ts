import * as THREE from 'three';

const DARKNESS = 0.3;
const ORDER = 2.5;

/** What every flat shadow shares: the stencil darkens each pixel once, however many shadows fall on it. */
export const shadeLook = {
  transparent: true,
  depthWrite: false,
  side: THREE.DoubleSide,
  stencilWrite: true,
  stencilRef: 1,
  stencilFunc: THREE.NotEqualStencilFunc,
  stencilZPass: THREE.ReplaceStencilOp,
} as const satisfies THREE.MaterialParameters;

/** Lays a point of a shape on the ground, along the light of the sun; nudged towards the camera so that uneven ground does not swallow it. */
export const shadeShader = `
  vec4 shaded(vec3 at, float ground) {
    float high = max(0.0, at.y - ground);
    vec4 seen = viewMatrix * vec4(at.x - high * 0.44, ground + 0.06, at.z + high * 0.44, 1.0);
    vec4 spot = projectionMatrix * seen;
    vec4 near = projectionMatrix * (seen + vec4(0.0, 0.0, 0.18, 0.0));
    spot.z = near.z / near.w * spot.w;
    return spot;
  }
`;

export const shadeFragment = `void main() { gl_FragColor = vec4(0.02, 0.05, 0.08, ${DARKNESS}); }`;

export function shadeMaterial(vertexShader: string, uniforms: Record<string, THREE.IUniform> = {}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({ ...shadeLook, uniforms, vertexShader: shadeShader + vertexShader, fragmentShader: shadeFragment });
}

/** Adds the shadow of all the copies of a mesh, in one more drawing. */
export function castFrom(mesh: THREE.InstancedMesh, material: THREE.Material): void {
  const shadow = new THREE.InstancedMesh(mesh.geometry, material, 0);
  shadow.instanceMatrix = mesh.instanceMatrix;
  Object.assign(shadow, { frustumCulled: false, renderOrder: ORDER });
  shadow.onBeforeRender = () => {
    shadow.geometry = mesh.geometry;
    shadow.count = mesh.count;
  };
  mesh.add(shadow);
}

export function shadeOf(geometry: THREE.BufferGeometry, material: THREE.Material): THREE.Mesh {
  return Object.assign(new THREE.Mesh(geometry, material), { frustumCulled: false, renderOrder: ORDER });
}
