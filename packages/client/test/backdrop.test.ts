import * as THREE from 'three';
import { expect, it } from 'vitest';
import { Backdrop } from '../src/scene/backdrop.ts';

it('takes the picture again, once, when the light is back after a dim', () => {
  let pictures = 0;
  const renderer = {
    getDrawingBufferSize: (size: THREE.Vector2) => size.set(200, 100),
    getPixelRatio: () => 1,
    setRenderTarget: (target: THREE.WebGLRenderTarget | null) => void (target && pictures++),
    render: () => {},
  } as unknown as THREE.WebGLRenderer;
  const backdrop = new Backdrop();
  const camera = new THREE.PerspectiveCamera();
  const show = (light: number) => backdrop.render(renderer, new THREE.Scene(), camera, light);
  [0.67, 0.67, 0.67, 0.8].forEach(show);
  expect(pictures).toBe(1);
  [1, 1, 1, 1].forEach(show);
  expect(pictures).toBe(2);
  expect(backdrop.object.material.uniforms['uLight']!.value).toBe(1);
  [0.67, 1].forEach(show);
  expect(pictures).toBe(2);
});
