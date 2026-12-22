import * as THREE from 'three';
import { Quality } from './quality.ts';

const SKY = '#bfe0dc';

export class Stage {
  readonly scene = new THREE.Scene();
  readonly renderer: THREE.WebGLRenderer;
  private readonly fog = new THREE.Fog(SKY, 40, 80);
  private readonly quality = new Quality(Math.min(window.devicePixelRatio, 2));

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(this.quality.ratio);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.scene.background = new THREE.Color(SKY);
    this.scene.fog = this.fog;
    this.scene.add(new THREE.HemisphereLight('#f2fbff', '#7d8f6a', 1.7));
    const sun = new THREE.DirectionalLight('#fff0d4', 2.4);
    sun.position.set(-3, 16, 1);
    sun.target.position.set(6, 0, 8);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0008;
    sun.shadow.normalBias = 0.04;
    Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 15, bottom: -15, near: 1, far: 45 });
    this.scene.add(sun, sun.target);
  }

  refreshShadows(): void {
    this.renderer.shadowMap.needsUpdate = true;
  }

  resize(width: number, height: number): void {
    this.renderer.setSize(width, height, false);
  }

  setFog(distance: number): void {
    this.fog.near = distance * 1.18;
    this.fog.far = distance * 1.9;
  }

  render(camera: THREE.Camera, elapsed: number): void {
    this.renderer.render(this.scene, camera);
    if (this.quality.update(elapsed)) this.renderer.setPixelRatio(this.quality.ratio);
  }

  get framesPerSecond(): number {
    return this.quality.framesPerSecond;
  }

  get sharpness(): number {
    return this.quality.ratio;
  }
}
