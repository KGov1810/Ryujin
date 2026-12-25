import * as THREE from 'three';

export const isPage = !('WorkerGlobalScope' in globalThis);

export async function loadPicture(url: string): Promise<THREE.Texture> {
  if (isPage) return new THREE.TextureLoader().loadAsync(url);
  const picture = await new THREE.ImageBitmapLoader().setOptions({ premultiplyAlpha: 'none' }).loadAsync(url);
  const texture = new THREE.Texture(picture);
  texture.needsUpdate = true;
  return texture;
}

export function createBoard(width: number, height: number): HTMLCanvasElement {
  if (!isPage) return new OffscreenCanvas(width, height) as unknown as HTMLCanvasElement;
  return Object.assign(document.createElement('canvas'), { width, height });
}
