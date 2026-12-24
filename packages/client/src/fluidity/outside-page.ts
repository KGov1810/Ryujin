import * as THREE from 'three';

const page = new URL(self.name);
const mute = (): void => {};

Object.assign(globalThis, {
  window: Object.assign(Object.create(globalThis) as object, {
    devicePixelRatio: Number(page.searchParams.get('ratio')),
    matchMedia: () => ({ matches: false, addEventListener: mute }),
  }),
  document: {
    readyState: 'complete',
    createElement: () => new OffscreenCanvas(1, 1),
  },
});

THREE.DefaultLoadingManager.setURLModifier((url) => new URL(url, page).href);

THREE.TextureLoader.prototype.loadAsync = async function loadAsync(url) {
  const picture = await new THREE.ImageBitmapLoader(this.manager).setOptions({ premultiplyAlpha: 'none' }).loadAsync(url);
  const texture = new THREE.Texture(picture as unknown as HTMLImageElement);
  texture.needsUpdate = true;
  return texture;
};
