import * as THREE from 'three';
import { Backdrop, SCENERY } from './backdrop.ts';
import type { Biome } from './biomes.ts';
import { Dimmer } from './dimmer.ts';
import { Quality } from './quality.ts';

export class Stage {
  readonly scene = new THREE.Scene();
  readonly renderer: THREE.WebGLRenderer;
  private readonly fog = new THREE.Fog('#ffffff', 40, 80);
  private readonly sky = new THREE.Color();
  private readonly shade = new THREE.HemisphereLight();
  private readonly sun = new THREE.DirectionalLight();
  private readonly backdrop = new Backdrop();
  private readonly dimmer = new Dimmer([this.shade, this.sun]);
  readonly size = { width: 1, height: 1 };
  isStill = false;
  isBlank = true;
  private readonly quality: Quality;
  private readonly asideQuality: Quality;
  private current: Quality;

  constructor(canvas: HTMLCanvasElement, density: number) {
    this.quality = new Quality(Math.min(density, 2));
    this.asideQuality = new Quality(this.quality.ratio);
    this.current = this.quality;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, stencil: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(this.quality.ratio);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.speedUpFlat();
    canvas.addEventListener('webglcontextrestored', () => {
      this.speedUpFlat();
      this.isBlank = true;
      this.refreshShadows();
    });
    this.scene.background = this.sky;
    this.scene.fog = this.fog;
    const { sun } = this;
    sun.position.set(13, 16, 1);
    sun.target.position.set(6, 0, 8);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0008;
    sun.shadow.normalBias = 0.04;
    Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 45 });
    for (const light of [this.shade, sun]) light.layers.enable(SCENERY);
    this.scene.add(this.shade, sun, sun.target, this.backdrop.object);
  }

  private speedUpFlat(): void {
    const vertex = this.renderer.getContext().getExtension('WEBGL_provoking_vertex') as { FIRST_VERTEX_CONVENTION_WEBGL: number; provokingVertexWEBGL(mode: number): void } | null;
    vertex?.provokingVertexWEBGL(vertex.FIRST_VERTEX_CONVENTION_WEBGL);
  }

  applyBiome({ sky, mist, sun, shade }: Biome): void {
    this.sky.set(sky);
    this.fog.color.set(mist);
    this.sun.color.set(sun.color);
    this.sun.intensity = sun.intensity;
    this.shade.color.set(shade.sky);
    this.shade.groundColor.set(shade.ground);
    this.shade.intensity = shade.intensity;
    this.dimmer.keep();
  }

  dim(level: number, seconds: number): void {
    this.dimmer.dim(level, seconds);
  }

  settle(): void {
    this.dimmer.clear();
    this.quality.renew();
  }

  refreshShadows(): void {
    this.backdrop.expire();
    this.renderer.shadowMap.needsUpdate = true;
  }

  resize(width: number, height: number): void {
    Object.assign(this.size, { width, height });
    this.renderer.setSize(width, height, false);
    this.isBlank = true;
  }

  setFog(distance: number): void {
    this.fog.near = distance * 1.18;
    this.fog.far = distance * 1.9;
  }

  render(camera: THREE.PerspectiveCamera, elapsed: number, isBusy = false): void {
    const isHeld = this.follow(this.quality, elapsed);
    this.dimmer.update(elapsed);
    if (isHeld) return;
    this.isStill = (isBusy || this.quality.isStill) && camera.layers.isEnabled(SCENERY);
    if (this.isStill) this.backdrop.render(this.renderer, this.scene, camera, this.dimmer.light);
    else this.renderer.render(this.scene, camera);
  }

  renderAside(scene: THREE.Scene, camera: THREE.PerspectiveCamera, elapsed: number): void {
    if (this.follow(this.asideQuality, elapsed)) return;
    this.isStill = false;
    this.renderer.render(scene, camera);
  }

  private follow(quality: Quality, elapsed: number): boolean {
    quality.update(elapsed);
    const isHeld = quality.isProbing && !this.isBlank && this.current === quality;
    this.isBlank = false;
    this.current = quality;
    if (this.renderer.getPixelRatio() !== quality.ratio) this.renderer.setPixelRatio(quality.ratio);
    return isHeld;
  }

  get isLost(): boolean {
    return this.renderer.getContext().isContextLost();
  }

  get framesPerSecond(): number {
    return this.current.framesPerSecond;
  }

  get isCapped(): boolean {
    return this.current.isCapped;
  }

  get sharpness(): number {
    return this.current.ratio;
  }
}
