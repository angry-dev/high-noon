// Gunfight effects: muzzle smoke, tracers, dust and splinters, camera shake.
import * as THREE from "three";

function softTex(inner: string, outer: string) {
  const cv = document.createElement("canvas");
  cv.width = cv.height = 64;
  const c = cv.getContext("2d")!;
  const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, inner);
  g.addColorStop(1, outer);
  c.fillStyle = g;
  c.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(cv);
}

interface Puff {
  s: THREE.Sprite;
  life: number;
  max: number;
  vel: THREE.Vector3;
  grow: number;
  fade: number;
}

/** Pooled billboard particles: smoke, dust, sparks. */
class Puffs {
  private pool: Puff[] = [];
  private i = 0;
  constructor(scene: THREE.Scene, n: number, tex: THREE.Texture, blending: THREE.Blending, color: number) {
    for (let k = 0; k < n; k++) {
      const s = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: tex, color, transparent: true, depthWrite: false, blending, opacity: 0 }),
      );
      s.visible = false;
      scene.add(s);
      this.pool.push({ s, life: 0, max: 1, vel: new THREE.Vector3(), grow: 1, fade: 1 });
    }
  }
  emit(p: THREE.Vector3, vel: THREE.Vector3, size: number, life: number, grow: number, alpha: number) {
    const q = this.pool[this.i++ % this.pool.length];
    q.s.position.copy(p);
    q.s.scale.setScalar(size);
    q.s.visible = true;
    q.vel.copy(vel);
    q.life = q.max = life;
    q.grow = grow;
    q.fade = alpha;
    (q.s.material as THREE.SpriteMaterial).opacity = alpha;
  }
  update(dt: number) {
    for (const q of this.pool) {
      if (!q.s.visible) continue;
      q.life -= dt;
      if (q.life <= 0) {
        q.s.visible = false;
        continue;
      }
      q.vel.multiplyScalar(1 - Math.min(1, dt * 2.5));
      q.vel.y -= q.grow < 1 ? dt * 6 : 0; // heavy bits fall, smoke drifts
      q.s.position.addScaledVector(q.vel, dt);
      q.s.scale.multiplyScalar(1 + (q.grow - 1) * dt);
      (q.s.material as THREE.SpriteMaterial).opacity = q.fade * (q.life / q.max);
    }
  }
}

export class Effects {
  private smoke: Puffs;
  private dust: Puffs;
  private sparks: Puffs;
  private tracers: { line: THREE.Line; life: number }[] = [];
  private trauma = 0;
  private seed = Math.random() * 100;
  shake = new THREE.Vector3();

  constructor(private scene: THREE.Scene) {
    this.smoke = new Puffs(scene, 40, softTex("rgba(235,225,210,0.9)", "rgba(235,225,210,0)"), THREE.NormalBlending, 0xffffff);
    this.dust = new Puffs(scene, 50, softTex("rgba(200,150,100,0.9)", "rgba(200,150,100,0)"), THREE.NormalBlending, 0xffffff);
    this.sparks = new Puffs(scene, 40, softTex("rgba(255,240,180,1)", "rgba(255,160,40,0)"), THREE.AdditiveBlending, 0xffffff);
    for (let k = 0; k < 4; k++) {
      const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
      const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xfff0c0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending }));
      line.frustumCulled = false;
      scene.add(line);
      this.tracers.push({ line, life: 0 });
    }
  }

  /** Lingering gunsmoke at a muzzle, drifting with the wind. */
  muzzleSmoke(p: THREE.Vector3, dir: THREE.Vector3, size = 0.25) {
    for (let k = 0; k < 6; k++) {
      const v = dir.clone().multiplyScalar(1.5 + Math.random() * 2).add(new THREE.Vector3(0.4 + Math.random() * 0.3, 0.2 + Math.random() * 0.4, (Math.random() - 0.5) * 0.3));
      this.smoke.emit(p, v, size * (0.6 + Math.random() * 0.6), 1.4 + Math.random() * 0.8, 2.2, 0.45);
    }
  }

  tracer(a: THREE.Vector3, b: THREE.Vector3) {
    const t = this.tracers.find((x) => x.life <= 0) ?? this.tracers[0];
    const pos = t.line.geometry.getAttribute("position") as THREE.BufferAttribute;
    // a short streak near the target end reads better than a full beam
    const start = a.clone().lerp(b, 0.35);
    pos.setXYZ(0, start.x, start.y, start.z);
    pos.setXYZ(1, b.x, b.y, b.z);
    pos.needsUpdate = true;
    t.life = 0.07;
  }

  /** Bullet into wood or dirt: splinters, a puff of dust, a few sparks. */
  impact(p: THREE.Vector3, sparks = true) {
    for (let k = 0; k < 8; k++) {
      const v = new THREE.Vector3((Math.random() - 0.5) * 3, 1 + Math.random() * 2.5, (Math.random() - 0.2) * 2);
      this.dust.emit(p, v, 0.12 + Math.random() * 0.2, 0.6 + Math.random() * 0.5, 2.5, 0.7);
    }
    if (sparks)
      for (let k = 0; k < 6; k++) {
        const v = new THREE.Vector3((Math.random() - 0.5) * 6, Math.random() * 5, (Math.random() - 0.5) * 4);
        this.sparks.emit(p, v, 0.05, 0.25, 0.6, 1);
      }
  }

  /** A body hit: a kick of dust off the coat. */
  thud(p: THREE.Vector3) {
    for (let k = 0; k < 10; k++) {
      const v = new THREE.Vector3((Math.random() - 0.5) * 2, Math.random() * 1.5, -1 - Math.random() * 2);
      this.dust.emit(p, v, 0.15 + Math.random() * 0.2, 0.8, 2, 0.55);
    }
  }

  /** Dust thrown up by a fall. */
  groundPuff(p: THREE.Vector3) {
    for (let k = 0; k < 14; k++) {
      const a = Math.random() * Math.PI * 2;
      const v = new THREE.Vector3(Math.cos(a) * 2, 0.4 + Math.random() * 0.6, Math.sin(a) * 2);
      this.dust.emit(p, v, 0.3 + Math.random() * 0.3, 1.2, 1.8, 0.5);
    }
  }

  addTrauma(x: number) {
    this.trauma = Math.min(1, this.trauma + x);
  }

  update(dt: number, realDt: number) {
    this.smoke.update(dt);
    this.dust.update(dt);
    this.sparks.update(dt);
    for (const t of this.tracers) {
      t.life -= realDt;
      (t.line.material as THREE.LineBasicMaterial).opacity = t.life > 0 ? 1 : 0;
    }
    // Trauma-based shake: strong, short, never seasick.
    this.trauma = Math.max(0, this.trauma - realDt * 1.6);
    const s = this.trauma * this.trauma;
    this.seed += realDt * 40;
    const n = (o: number) => Math.sin(this.seed * 1.3 + o) * 0.6 + Math.sin(this.seed * 2.7 + o * 3) * 0.4;
    this.shake.set(n(1) * 0.05 * s, n(2) * 0.05 * s, n(3) * 0.06 * s); // x, y offset; z = roll
  }
}
