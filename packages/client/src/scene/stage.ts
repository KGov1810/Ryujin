import * as THREE from 'three';

const SKY = '#bfe0dc';
const SLOW_FRAME = 1 / 40;

export class Stage {
  readonly scene = new THREE.Scene();
  readonly renderer: THREE.WebGLRenderer;
  private readonly fog = new THREE.Fog(SKY, 40, 80);
  private pixelRatio = Math.min(window.devicePixelRatio, 2);
  private averageFrame = 1 / 60;
  private settling = 90;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(this.pixelRatio);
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
    this.adaptQuality(elapsed);
  }

  get framesPerSecond(): number {
    return Math.round(1 / this.averageFrame);
  }

  private adaptQuality(elapsed: number): void {
    if (elapsed > 0.25) return;
    this.averageFrame += (elapsed - this.averageFrame) * 0.03;
    if (this.settling > 0) {
      this.settling -= 1;
      return;
    }
    if (this.averageFrame > SLOW_FRAME && this.pixelRatio > 1) {
      this.pixelRatio = Math.max(1, this.pixelRatio - 0.35);
      this.renderer.setPixelRatio(this.pixelRatio);
      this.settling = 90;
    }
  }
}
