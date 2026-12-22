import * as THREE from 'three';

const PARTICLES = 420;
const BOLTS = 96;

interface Particle {
  life: number;
  span: number;
  size: number;
  gravity: number;
  position: THREE.Vector3;
  velocity: THREE.Vector3;
}

interface Bubble {
  mesh: THREE.Mesh;
  from: THREE.Vector3;
  to: THREE.Vector3;
  progress: number;
}

const spread = (amount: number) => (Math.random() - 0.5) * 2 * amount;
const pick = <T>(list: readonly T[]): T => list[Math.trunc(Math.random() * list.length)]!;

export class Effects {
  readonly object = new THREE.Group();
  private readonly particles: Particle[];
  private readonly cloud: THREE.InstancedMesh;
  private readonly bolts: THREE.InstancedMesh;
  private readonly boltLife = new Float32Array(BOLTS);
  private readonly bubbles: Bubble[] = [];
  private readonly bubbleShape = new THREE.IcosahedronGeometry(0.2, 2);
  private readonly bubbleSkin = new THREE.MeshLambertMaterial({ color: '#bff0ff', emissive: '#4ab8e0', emissiveIntensity: 0.6, transparent: true, opacity: 0.85 });
  private nextParticle = 0;
  private nextBolt = 0;

  constructor() {
    this.cloud = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshBasicMaterial(), PARTICLES);
    this.particles = Array.from({ length: PARTICLES }, () => ({ life: 0, span: 1, size: 0, gravity: 0, position: new THREE.Vector3(), velocity: new THREE.Vector3() }));
    this.bolts = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: '#8ff4ff' }), BOLTS);
    const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < PARTICLES; i++) {
      this.cloud.setMatrixAt(i, hidden);
      this.cloud.setColorAt(i, new THREE.Color('#ffffff'));
    }
    for (let i = 0; i < BOLTS; i++) this.bolts.setMatrixAt(i, hidden);
    this.cloud.frustumCulled = false;
    this.bolts.frustumCulled = false;
    this.object.add(this.cloud, this.bolts);
  }

  breathe(from: THREE.Vector3, to: THREE.Vector3): void {
    const reach = to.clone().sub(from);
    const length = Math.max(reach.length(), 1.4);
    const aim = reach.normalize();
    for (let i = 0; i < 46; i++) {
      const push = 0.55 + Math.random() * 0.75;
      const velocity = aim.clone().multiplyScalar((length * push) / 0.42).add(new THREE.Vector3(spread(1.7), spread(0.7) + 0.5, spread(1.7)));
      this.emit(from, velocity, pick(['#ff6a1a', '#ff8f2a', '#ffc53d', '#fff0a8']), 0.09 + Math.random() * 0.13, 0.3 + Math.random() * 0.26, -1.5);
    }
  }

  throwBubble(from: THREE.Vector3, to: THREE.Vector3): void {
    const mesh = new THREE.Mesh(this.bubbleShape, this.bubbleSkin);
    mesh.position.copy(from);
    this.object.add(mesh);
    this.bubbles.push({ mesh, from: from.clone(), to: to.clone().setY(0.45), progress: 0 });
  }

  strike(points: THREE.Vector3[]): void {
    points.slice(1).forEach((end, i) => {
      const start = points[i]!;
      const steps = Math.max(4, Math.round(start.distanceTo(end) * 3));
      let previous = start.clone();
      for (let s = 1; s <= steps; s++) {
        const next = start.clone().lerp(end, s / steps);
        if (s < steps) next.add(new THREE.Vector3(spread(0.2), spread(0.2), spread(0.2)));
        this.addBolt(previous, next, 0.075 - i * 0.02);
        previous = next;
      }
      for (let s = 0; s < 7; s++) this.emit(end, new THREE.Vector3(spread(2.4), 1 + Math.random() * 2, spread(2.4)), pick(['#8ff4ff', '#e6fdff']), 0.05, 0.3, 6);
    });
  }

  puff(at: THREE.Vector3, energy: number): void {
    for (let i = 0; i < 9; i++) this.emit(at.clone().setY(0.35), new THREE.Vector3(spread(1.5), Math.random() * 1.6, spread(1.5)), pick(['#efe6d6', '#d9ccb8', '#c9b8a2']), 0.09 + Math.random() * 0.08, 0.42, 0);
    for (let i = 0; i < energy * 3; i++) this.emit(at.clone().setY(0.5), new THREE.Vector3(spread(0.35), 2.6 + Math.random(), spread(0.35)), '#ffd84a', 0.09, 0.7, 1);
  }

  land(at: THREE.Vector3): void {
    for (let i = 0; i < 18; i++) {
      const angle = (i / 18) * Math.PI * 2;
      this.emit(at.clone().setY(0.1), new THREE.Vector3(Math.cos(angle) * 2.6, 0.5, Math.sin(angle) * 2.6), pick(['#efe6d6', '#cfe0a8']), 0.1, 0.4, 0);
    }
  }

  alarm(at: THREE.Vector3): void {
    for (let i = 0; i < 16; i++) this.emit(at.clone().setY(0.8), new THREE.Vector3(spread(2.4), Math.random() * 2.6, spread(2.4)), pick(['#ff5a4a', '#ff9a7a']), 0.11, 0.5, 4);
  }

  update(elapsed: number): void {
    const matrix = new THREE.Matrix4();
    const still = new THREE.Quaternion();
    this.particles.forEach((p, i) => {
      if (p.life <= 0) return;
      p.life -= elapsed;
      p.velocity.y -= p.gravity * elapsed;
      p.position.addScaledVector(p.velocity, elapsed);
      const size = p.life > 0 ? p.size * Math.min(1, (p.life / p.span) * 1.8) : 0;
      this.cloud.setMatrixAt(i, matrix.compose(p.position, still, new THREE.Vector3(size, size, size)));
    });
    this.cloud.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < BOLTS; i++) {
      if (this.boltLife[i]! <= 0) continue;
      this.boltLife[i]! -= elapsed;
      if (this.boltLife[i]! <= 0) this.bolts.setMatrixAt(i, matrix.makeScale(0, 0, 0));
    }
    this.bolts.instanceMatrix.needsUpdate = true;
    for (const bubble of [...this.bubbles]) {
      bubble.progress += elapsed / 0.24;
      const t = Math.min(1, bubble.progress);
      bubble.mesh.position.lerpVectors(bubble.from, bubble.to, t);
      bubble.mesh.position.y += Math.sin(t * Math.PI) * 0.5;
      if (t < 1) continue;
      bubble.mesh.removeFromParent();
      this.bubbles.splice(this.bubbles.indexOf(bubble), 1);
      for (let i = 0; i < 14; i++) this.emit(bubble.to, new THREE.Vector3(spread(2.2), 1 + Math.random() * 2, spread(2.2)), pick(['#bff0ff', '#6fd3f2', '#ffffff']), 0.07, 0.4, 7);
    }
  }

  private emit(at: THREE.Vector3, velocity: THREE.Vector3, color: string, size: number, span: number, gravity: number): void {
    const index = this.nextParticle;
    this.nextParticle = (index + 1) % PARTICLES;
    const particle = this.particles[index]!;
    particle.position.copy(at);
    particle.velocity.copy(velocity);
    particle.life = span;
    particle.span = span;
    particle.size = size;
    particle.gravity = gravity;
    this.cloud.setColorAt(index, new THREE.Color(color));
    this.cloud.instanceColor!.needsUpdate = true;
  }

  private addBolt(from: THREE.Vector3, to: THREE.Vector3, width: number): void {
    const index = this.nextBolt;
    this.nextBolt = (index + 1) % BOLTS;
    const middle = from.clone().lerp(to, 0.5);
    const direction = to.clone().sub(from);
    const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), direction.clone().normalize());
    this.bolts.setMatrixAt(index, new THREE.Matrix4().compose(middle, turn, new THREE.Vector3(width, width, direction.length() * 1.1)));
    this.boltLife[index] = 0.16;
  }
}
