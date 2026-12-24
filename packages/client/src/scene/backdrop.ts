import * as THREE from 'three';

export const SCENERY = 1;

const MOVING = 0;
const SAMPLES = 4;
const GAMMA = 2.2;

const fragmentShader = `
  uniform float uLight;
  uniform sampler2D uColor;
  uniform highp sampler2D uDepth;
  uniform vec2 uShift;
  void main() {
    ivec2 spot = clamp(ivec2(gl_FragCoord.xy + uShift), ivec2(0), textureSize(uColor, 0) - 1);
    gl_FragColor = texelFetch(uColor, spot, 0);
    gl_FragColor.rgb *= uLight;
    gl_FragDepth = texelFetch(uDepth, spot, 0).r;
  }
`;

function pictureOf({ x: width, y: height }: THREE.Vector2): THREE.WebGLRenderTarget {
  const target = new THREE.WebGLRenderTarget(width, height, { samples: SAMPLES, internalFormat: 'RGBA8', colorSpace: THREE.SRGBColorSpace, depthTexture: new THREE.DepthTexture(width, height, THREE.UnsignedIntType) });
  return Object.assign(target, { isXRRenderTarget: true });
}

export class Backdrop {
  readonly object = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({ uniforms: { uColor: { value: null }, uDepth: { value: null }, uShift: { value: new THREE.Vector2() }, uLight: { value: 1 } }, vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader, depthFunc: THREE.AlwaysDepth }),
  );
  private picture: THREE.WebGLRenderTarget | null = null;
  private expired = true;
  private pictureLight = 1;
  private readonly size = new THREE.Vector2();
  private readonly view = new THREE.Matrix4();
  private readonly lastView = new THREE.Matrix4();
  private readonly pictured = new THREE.Matrix4();

  constructor() {
    Object.assign(this.object, { visible: false, frustumCulled: false, renderOrder: -1 });
  }

  expire(): void {
    this.expired = true;
  }

  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, light = 1): void {
    const shift = camera.view?.enabled ? { ...camera.view } : null;
    if (shift) camera.clearViewOffset();
    const isReady = this.prepare(renderer, scene, camera, light);
    if (shift) camera.setViewOffset(shift.fullWidth, shift.fullHeight, shift.offsetX, shift.offsetY, shift.width, shift.height);
    if (!isReady) {
      renderer.render(scene, camera);
      return;
    }
    const ratio = renderer.getPixelRatio();
    (this.object.material.uniforms['uShift']!.value as THREE.Vector2).set(shift?.offsetX ?? 0, -(shift?.offsetY ?? 0)).multiplyScalar(ratio).round();
    this.object.material.uniforms['uLight']!.value = (light / this.pictureLight) ** (1 / GAMMA);
    camera.layers.set(MOVING);
    this.object.visible = true;
    renderer.render(scene, camera);
    this.object.visible = false;
    camera.layers.enable(SCENERY);
  }

  private prepare(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, light: number): boolean {
    this.view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    renderer.getDrawingBufferSize(this.size);
    const isResting = this.view.equals(this.lastView);
    this.lastView.copy(this.view);
    const isCurrent = !this.expired && this.view.equals(this.pictured) && this.picture?.width === this.size.x && this.picture.height === this.size.y && (this.pictureLight === 1 || light < 1);
    if (!isCurrent && isResting) this.take(renderer, scene, camera, light);
    return isCurrent || isResting;
  }

  private take(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, light: number): void {
    if (this.picture?.width !== this.size.x || this.picture.height !== this.size.y) {
      this.picture?.depthTexture?.dispose();
      this.picture?.dispose();
      this.picture = pictureOf(this.size);
      const { uColor, uDepth } = this.object.material.uniforms;
      uColor!.value = this.picture.texture;
      uDepth!.value = this.picture.depthTexture;
    }
    camera.layers.set(SCENERY);
    renderer.setRenderTarget(this.picture);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    camera.layers.enable(MOVING);
    this.pictured.copy(this.view);
    this.pictureLight = light;
    this.expired = false;
  }
}
