import * as THREE from 'three';

interface Particle {
  active: boolean;
  kind: 'orb' | 'confetti';
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rot: THREE.Euler;
  rotVel: THREE.Vector3;
  life: number;
  maxLife: number;
  sizeStart: number;
  sizeEnd: number;
  gravity: number;
  color: THREE.Color;
}

const MAX_ORBS = 180;
const MAX_CONFETTI = 220;

const RAINBOW_HEX = [
  0xff4d6d,
  0xffbe0b,
  0x4ade80,
  0x38bdf8,
  0xc084fc,
  0xfb923c,
  0xfef08a,
];

export class ParticleSystem {
  public readonly group = new THREE.Group();
  private orbMesh: THREE.InstancedMesh;
  private confettiMesh: THREE.InstancedMesh;
  private orbParticles: Particle[] = [];
  private confettiParticles: Particle[] = [];
  private dummy = new THREE.Object3D();
  private orbCursor = 0;
  private confettiCursor = 0;
  private orbGeo: THREE.BufferGeometry;
  private orbMat: THREE.Material;
  private confettiGeo: THREE.BufferGeometry;
  private confettiMat: THREE.Material;

  constructor() {
    this.orbGeo = new THREE.IcosahedronGeometry(0.32, 1);
    this.orbMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.4,
      metalness: 0.05,
      emissive: 0xffffff,
      emissiveIntensity: 0.25,
    });
    this.orbMesh = new THREE.InstancedMesh(this.orbGeo, this.orbMat, MAX_ORBS);
    this.orbMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.orbMesh.frustumCulled = false;

    this.confettiGeo = new THREE.BoxGeometry(0.28, 0.04, 0.42);
    this.confettiMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.3,
      metalness: 0.15,
    });
    this.confettiMesh = new THREE.InstancedMesh(this.confettiGeo, this.confettiMat, MAX_CONFETTI);
    this.confettiMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.confettiMesh.frustumCulled = false;

    const zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
    const white = new THREE.Color(0xffffff);
    for (let i = 0; i < MAX_ORBS; i++) {
      this.orbMesh.setMatrixAt(i, zeroMat);
      this.orbMesh.setColorAt(i, white);
      this.orbParticles.push(this.makeEmpty('orb'));
    }
    for (let i = 0; i < MAX_CONFETTI; i++) {
      this.confettiMesh.setMatrixAt(i, zeroMat);
      this.confettiMesh.setColorAt(i, white);
      this.confettiParticles.push(this.makeEmpty('confetti'));
    }

    this.group.add(this.orbMesh, this.confettiMesh);
  }

  private makeEmpty(kind: 'orb' | 'confetti'): Particle {
    return {
      active: false,
      kind,
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      rot: new THREE.Euler(),
      rotVel: new THREE.Vector3(),
      life: 0,
      maxLife: 1,
      sizeStart: 1,
      sizeEnd: 0,
      gravity: 0,
      color: new THREE.Color(0xffffff),
    };
  }

  private spawnOrb(
    pos: THREE.Vector3,
    vel: THREE.Vector3,
    colorHex: number,
    sizeStart: number,
    sizeEnd: number,
    maxLife: number,
    gravity = 0
  ): void {
    const p = this.orbParticles[this.orbCursor];
    const idx = this.orbCursor;
    this.orbCursor = (this.orbCursor + 1) % MAX_ORBS;

    p.active = true;
    p.pos.copy(pos);
    p.vel.copy(vel);
    p.rot.set(Math.random() * 6, Math.random() * 6, 0);
    p.rotVel.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    p.life = 0;
    p.maxLife = maxLife;
    p.sizeStart = sizeStart;
    p.sizeEnd = sizeEnd;
    p.gravity = gravity;
    p.color.setHex(colorHex);
    this.orbMesh.setColorAt(idx, p.color);
    if (this.orbMesh.instanceColor) this.orbMesh.instanceColor.needsUpdate = true;
  }

  public emitDust(pos: THREE.Vector3, count = 1, tint = 0xf8fafc): void {
    for (let i = 0; i < count; i++) {
      const v = new THREE.Vector3(
        (Math.random() - 0.5) * 2.5,
        1.1 + Math.random() * 1.4,
        (Math.random() - 0.5) * 2.5
      );
      this.spawnOrb(
        pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.5, 0.25, (Math.random() - 0.5) * 0.5)),
        v,
        tint,
        0.55,
        1.55,
        0.48 + Math.random() * 0.2,
        -0.5
      );
    }
  }

  public emitTurboSparkle(pos: THREE.Vector3, backwardDir: THREE.Vector3): void {
    const colorHex = RAINBOW_HEX[Math.floor(Math.random() * RAINBOW_HEX.length)];
    const v = backwardDir
      .clone()
      .multiplyScalar(7 + Math.random() * 7)
      .add(
        new THREE.Vector3(
          (Math.random() - 0.5) * 3.5,
          0.6 + Math.random() * 2.2,
          (Math.random() - 0.5) * 3.5
        )
      );
    this.spawnOrb(pos, v, colorHex, 0.72, 0.05, 0.36 + Math.random() * 0.16, 1.5);
  }

  public emitStarBurst(pos: THREE.Vector3): void {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + Math.random() * 0.3;
      const spd = 4.5 + Math.random() * 5.5;
      const v = new THREE.Vector3(Math.cos(a) * spd, 3.2 + Math.random() * 4.2, Math.sin(a) * spd);
      const col = i % 3 === 0 ? 0xffffff : i % 2 === 0 ? 0xfef08a : 0xfbbf24;
      this.spawnOrb(pos, v, col, 0.85, 0.05, 0.55 + Math.random() * 0.2, 8.5);
    }
  }

  public emitBoingSparks(pos: THREE.Vector3): void {
    for (let i = 0; i < 7; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = new THREE.Vector3(Math.cos(a) * 5, 3 + Math.random() * 3.5, Math.sin(a) * 5);
      this.spawnOrb(pos, v, i % 2 === 0 ? 0xfef08a : 0x38bdf8, 0.65, 0.05, 0.42, 9);
    }
  }

  public emitConfettiBurst(origin: THREE.Vector3, count = 48, spread = 12): void {
    for (let i = 0; i < count; i++) {
      const p = this.confettiParticles[this.confettiCursor];
      const idx = this.confettiCursor;
      this.confettiCursor = (this.confettiCursor + 1) % MAX_CONFETTI;

      p.active = true;
      p.pos.set(
        origin.x + (Math.random() - 0.5) * spread * 0.6,
        origin.y + Math.random() * 2.5,
        origin.z + (Math.random() - 0.5) * spread * 0.6
      );
      p.vel.set(
        (Math.random() - 0.5) * spread * 1.15,
        7 + Math.random() * 11,
        (Math.random() - 0.5) * spread * 1.15
      );
      p.rot.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      p.rotVel.set(
        (Math.random() - 0.5) * 14,
        (Math.random() - 0.5) * 14,
        (Math.random() - 0.5) * 14
      );
      p.life = 0;
      p.maxLife = 2.1 + Math.random() * 1.4;
      p.sizeStart = 0.85 + Math.random() * 0.7;
      p.sizeEnd = 0.45;
      p.gravity = 7.2;
      p.color.setHex(RAINBOW_HEX[Math.floor(Math.random() * RAINBOW_HEX.length)]);
      this.confettiMesh.setColorAt(idx, p.color);
    }
    if (this.confettiMesh.instanceColor) this.confettiMesh.instanceColor.needsUpdate = true;
  }

  public update(dt: number): void {
    let orbDirty = false;
    for (let i = 0; i < MAX_ORBS; i++) {
      const p = this.orbParticles[i];
      if (!p.active) continue;
      orbDirty = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        this.dummy.scale.set(0, 0, 0);
        this.dummy.updateMatrix();
        this.orbMesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }
      const t = p.life / p.maxLife;
      p.vel.y -= p.gravity * dt;
      p.pos.addScaledVector(p.vel, dt);
      p.rot.x += p.rotVel.x * dt;
      p.rot.y += p.rotVel.y * dt;

      const s = THREE.MathUtils.lerp(p.sizeStart, p.sizeEnd, t);
      const fade = t > 0.7 ? 1 - (t - 0.7) / 0.3 : 1;
      const fs = Math.max(0.001, s * fade);
      this.dummy.position.copy(p.pos);
      this.dummy.rotation.copy(p.rot);
      this.dummy.scale.set(fs, fs, fs);
      this.dummy.updateMatrix();
      this.orbMesh.setMatrixAt(i, this.dummy.matrix);
    }
    if (orbDirty) this.orbMesh.instanceMatrix.needsUpdate = true;

    let confDirty = false;
    for (let i = 0; i < MAX_CONFETTI; i++) {
      const p = this.confettiParticles[i];
      if (!p.active) continue;
      confDirty = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        this.dummy.scale.set(0, 0, 0);
        this.dummy.updateMatrix();
        this.confettiMesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }
      const t = p.life / p.maxLife;
      p.vel.y -= p.gravity * dt;
      // Gentle flutter drag
      p.vel.x *= 1 - Math.min(0.4, dt * 1.1);
      p.vel.z *= 1 - Math.min(0.4, dt * 1.1);
      p.pos.addScaledVector(p.vel, dt);
      p.pos.x += Math.sin(p.life * 8 + i) * dt * 1.4;
      p.rot.x += p.rotVel.x * dt;
      p.rot.y += p.rotVel.y * dt;
      p.rot.z += p.rotVel.z * dt;

      const fade = t > 0.75 ? 1 - (t - 0.75) / 0.25 : 1;
      const fs = Math.max(0.001, THREE.MathUtils.lerp(p.sizeStart, p.sizeEnd, t) * fade);
      this.dummy.position.copy(p.pos);
      this.dummy.rotation.copy(p.rot);
      this.dummy.scale.set(fs, fs, fs);
      this.dummy.updateMatrix();
      this.confettiMesh.setMatrixAt(i, this.dummy.matrix);
    }
    if (confDirty) this.confettiMesh.instanceMatrix.needsUpdate = true;
  }

  public clear(): void {
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < MAX_ORBS; i++) {
      this.orbParticles[i].active = false;
      this.orbMesh.setMatrixAt(i, zero);
    }
    for (let i = 0; i < MAX_CONFETTI; i++) {
      this.confettiParticles[i].active = false;
      this.confettiMesh.setMatrixAt(i, zero);
    }
    this.orbMesh.instanceMatrix.needsUpdate = true;
    this.confettiMesh.instanceMatrix.needsUpdate = true;
  }

  public dispose(): void {
    this.orbGeo.dispose();
    this.orbMat.dispose();
    this.confettiGeo.dispose();
    this.confettiMat.dispose();
  }
}
