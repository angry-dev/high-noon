// First-person hand + revolver, parented to the camera.
import * as THREE from "three";
import { box } from "./world";
import { revolver } from "./gunslinger";

export class ViewModel {
  group = new THREE.Group();
  muzzle: THREE.Object3D;
  private gun: THREE.Group;
  private drum: THREE.Mesh;
  private t = 0;
  private recoil = 0;
  private loadT = 1;
  raise = 0; // 0 = low ready, 1 = aimed at centre (quickdraw)
  private curRaise = 0;
  aimOffset = new THREE.Vector2(); // -1..1 screen aim during quickdraw

  constructor(camera: THREE.Camera) {
    const skin = new THREE.MeshStandardMaterial({ color: 0xb98563, flatShading: true });
    const sleeve = new THREE.MeshStandardMaterial({ color: 0x4a3326, flatShading: true });
    const r = revolver(1);
    this.gun = r.group;
    this.drum = r.drum as THREE.Mesh;
    this.muzzle = r.tip;
    this.gun.rotation.x = Math.PI / 2; // barrel forward (-z)
    const hand = box(0.07, 0.08, 0.1, skin, 0, -0.05, 0.06);
    const arm = box(0.1, 0.1, 0.3, sleeve, 0.02, -0.08, 0.24);
    this.group.add(this.gun, hand, arm);
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.castShadow = false;
        // always draw on top of the world so the gun never clips into the trough
        (m.material as THREE.Material).depthTest = true;
      }
    });
    this.group.scale.setScalar(1.15);
    camera.add(this.group);
  }

  fire() {
    this.recoil = 1;
  }
  playLoad() {
    this.loadT = 0;
  }

  update(dt: number) {
    this.t += dt;
    const k = 1 - Math.exp(-14 * dt);
    this.curRaise += (this.raise - this.curRaise) * k;
    this.recoil = Math.max(0, this.recoil - dt * 6);
    if (this.loadT < 1) this.loadT = Math.min(1, this.loadT + dt / 0.6);
    const l = Math.sin(this.loadT * Math.PI);
    const r = this.curRaise;

    const low = new THREE.Vector3(0.24, -0.22, -0.45);
    const high = new THREE.Vector3(0.16 + this.aimOffset.x * 0.08, -0.17 + this.aimOffset.y * 0.05, -0.5);
    this.group.position.lerpVectors(low, high, r);
    this.group.position.y += Math.sin(this.t * 1.7) * 0.004 - l * 0.08;
    this.group.position.z += this.recoil * 0.06;
    this.group.rotation.set(
      this.recoil * 0.35 + l * 0.4 + this.aimOffset.y * 0.25 * r,
      (1 - r) * 0.12 - this.aimOffset.x * 0.3 * r,
      l * 0.9,
    );
    this.drum.rotation.y += l * dt * 25;
  }

  muzzleWorld(out: THREE.Vector3) {
    return this.muzzle.getWorldPosition(out);
  }
}
