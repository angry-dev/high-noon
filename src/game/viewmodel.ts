// First-person hand + revolver, parented to the camera, spring-animated.
import * as THREE from "three";
import { box } from "./world";
import { revolver } from "./gunslinger";
import { seg, Spring } from "./spring";

export class ViewModel {
  group = new THREE.Group();
  muzzle: THREE.Object3D;
  private gun: THREE.Group;
  private drum: THREE.Mesh;
  private t = 0;
  private loadT = 1;
  /** 0 = low ready, 1 = levelled at the centre (quickdraw) */
  raise = 0;
  /** 1 while crouched behind cover */
  lowered = 0;
  /** 1 once I'm hit: the gun falls away */
  drop = 0;
  aimOffset = new THREE.Vector2(); // -1..1 screen aim during quickdraw
  private sRaise = new Spring(420, 30);
  private sLow = new Spring(200, 24);
  private sDrop = new Spring(60, 10);
  private sKick = new Spring(300, 16);
  private sAimX = new Spring(500, 40);
  private sAimY = new Spring(500, 40);

  constructor(camera: THREE.Camera) {
    const skin = new THREE.MeshStandardMaterial({ color: 0xb98563, flatShading: true });
    const sleeve = new THREE.MeshStandardMaterial({ color: 0x4a3326, flatShading: true });
    const r = revolver(1);
    this.gun = r.group;
    this.drum = r.drum as THREE.Mesh;
    this.muzzle = r.tip;
    this.gun.rotation.x = Math.PI / 2; // barrel forward (-z)
    this.group.add(this.gun, box(0.07, 0.08, 0.1, skin, 0, -0.05, 0.06), box(0.1, 0.1, 0.3, sleeve, 0.02, -0.08, 0.24));
    this.group.traverse((o) => ((o as THREE.Mesh).castShadow = false));
    this.group.scale.setScalar(1.15);
    camera.add(this.group);
  }

  fire() {
    this.sKick.kick(16);
  }
  playLoad() {
    this.loadT = 0;
  }
  reset() {
    this.raise = this.lowered = this.drop = 0;
    this.sDrop.set(0);
    this.loadT = 1;
  }

  update(dt: number) {
    this.t += dt;
    const r = this.sRaise.step(this.raise, dt);
    const low = this.sLow.step(this.lowered, dt);
    const drop = this.sDrop.step(this.drop, dt);
    const kick = this.sKick.step(0, dt);
    const ax = this.sAimX.step(this.aimOffset.x * r, dt);
    const ay = this.sAimY.step(this.aimOffset.y * r, dt);
    if (this.loadT < 1) this.loadT = Math.min(1, this.loadT + dt / 0.8);

    // Reload: tip the gun left, swing the cylinder out, thumb a round in, spin, flick it shut.
    const L = this.loadT;
    const tilt = Math.sin(seg(L, 0, 1) * Math.PI);
    const open = Math.sin(seg(L, 0.15, 0.85) * Math.PI);
    const flick = Math.sin(seg(L, 0.8, 1) * Math.PI);

    const pos = new THREE.Vector3(0.24, -0.22, -0.45).lerp(new THREE.Vector3(0.16 + ax * 0.08, -0.17 + ay * 0.05, -0.5), r);
    pos.y += Math.sin(this.t * 1.7) * 0.004 + Math.sin(this.t * 0.9) * 0.003 - tilt * 0.06 - low * 0.08 - drop * 0.5;
    pos.x += -tilt * 0.06 + drop * 0.1;
    pos.z += kick * 0.012;
    this.group.position.copy(pos);
    this.group.rotation.set(
      kick * 0.06 + tilt * 0.35 + ay * 0.25 - drop * 0.8,
      (1 - r) * 0.12 - ax * 0.3,
      tilt * 1.1 - flick * 0.3 + low * 0.2,
    );
    this.drum.position.x = open * 0.05;
    this.drum.rotation.y += (open * 14 + flick * 30) * dt;
  }

  muzzleWorld(out: THREE.Vector3) {
    return this.muzzle.getWorldPosition(out);
  }
}
