import * as THREE from 'three';
import { afterEach, expect, it, vi } from 'vitest';
import { Stage } from '../src/scene/stage.ts';

vi.mock('three', async (load) => {
  class WebGLRenderer {
    readonly shadowMap = {};
    private ratio = 1;
    getContext = () => ({ getExtension: () => null });
    getPixelRatio = () => this.ratio;
    setPixelRatio = (ratio: number) => void (this.ratio = ratio);
    render = () => {};
  }
  return { ...(await load<typeof THREE>()), WebGLRenderer };
});

afterEach(() => void vi.unstubAllGlobals());

it('keeps the terrain sharp after a slow scene was drawn aside', () => {
  vi.stubGlobal('window', { devicePixelRatio: 2 });
  const stage = new Stage(new EventTarget() as HTMLCanvasElement);
  const camera = new THREE.PerspectiveCamera();
  for (let frame = 0; frame < 150; frame++) stage.renderAside(new THREE.Scene(), camera, 1 / 20);
  expect(stage.sharpness).toBeLessThan(2);
  expect(stage.renderer.getPixelRatio()).toBe(stage.sharpness);
  stage.render(camera, 1 / 60);
  expect(stage.sharpness).toBe(2);
  expect(stage.renderer.getPixelRatio()).toBe(2);
});
