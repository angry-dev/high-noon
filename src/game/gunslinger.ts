// The opponent: a low-poly gunslinger with simple procedural animation.
import * as THREE from "three";
import { box } from "./world";

const mat = (c: number) => new THREE.MeshStandardMaterial({ color: c, flatShading: true, roughness: 0.85 });

export function revolver(scale = 1) {
  const g = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: 0x6b6460, metalness: 0.6, roughness: 0.35, flatShading: true });
  const grip = mat(0x5a3220);
  // Built pointing along -y; the tip marker sits at the barrel end.
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.2, 8), metal);
  barrel.position.y = -0.14;
  g.add(barrel);
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.07, 6), metal);
  drum.position.set(0, -0.02, 0.0);
  g.add(drum);
  g.add(box(0.03, 0.09, 0.05, metal, 0, 0.03, 0.01));
  const handle = box(0.03, 0.1, 0.035, grip, 0, 0.07, 0.05);
  handle.rotation.x = 0.5;
  g.add(handle);
  const tip = new THREE.Object3D();
  tip.position.y = -0.25;
  g.add(tip);
  g.scale.setScalar(scale);
  g.traverse((o) => ((o as THREE.Mesh).castShadow = true));
  return { group: g, tip, drum };
}

export class Gunslinger {
  root = new THREE.Group(); // at the feet, faces +z
  body = new THREE.Group(); // everything above the boots, moves for crouch
  hitbox: THREE.Mesh;
  muzzle: THREE.Object3D;
  private rArm = new THREE.Group();
  private lArm = new THREE.Group();
  private hand = new THREE.Group();
  private handGun: THREE.Group;
  private holsterGun: THREE.Group;
  private hat = new THREE.Group();
  private coat: THREE.Mesh;
  private t = 0;

  // animation targets (0..1)
  tell = 0;
  aim = 0;
  crouch = 0;
  dead = 0;
  sidestep = 0;
  private cur = { tell: 0, aim: 0, crouch: 0, sidestep: 0 };
  private loadT = 1;
  private recoil = 0;

  constructor(scene: THREE.Scene, z: number) {
    const skin = mat(0xd09a70);
    const shirt = mat(0x7d6b5a);
    const pants = mat(0x3b3232);
    const coatMat = new THREE.MeshStandardMaterial({ color: 0x3d2a1f, flatShading: true, roughness: 0.95, side: THREE.DoubleSide });
    const hatMat = mat(0x221a16);
    const bandana = mat(0x8e2a22);
    const leather = mat(0x4b2d1b);

    for (const x of [-0.12, 0.12]) {
      this.root.add(box(0.2, 0.18, 0.3, leather, x, 0.09, 0.04)); // boots
    }
    this.root.add(this.body);
    for (const x of [-0.12, 0.12]) this.body.add(box(0.17, 0.78, 0.2, pants, x, 0.57, 0));
    this.body.add(box(0.48, 0.1, 0.24, leather, 0, 0.98, 0)); // belt
    this.body.add(box(0.06, 0.06, 0.02, mat(0xc9a24a), 0, 0.98, 0.125)); // buckle
    this.body.add(box(0.46, 0.55, 0.26, shirt, 0, 1.27, 0));
    this.coat = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.42, 1.05, 8, 1, true, 0.5, Math.PI * 2 - 1.0), coatMat);
    this.coat.position.y = 1.0;
    this.coat.rotation.y = Math.PI; // opening faces the camera
    this.coat.castShadow = true;
    this.body.add(this.coat);
    this.body.add(box(0.62, 0.16, 0.3, coatMat, 0, 1.48, 0)); // shoulders
    const neck = box(0.12, 0.08, 0.12, skin, 0, 1.58, 0);
    this.body.add(neck);
    const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.13, 1), skin);
    head.position.y = 1.72;
    head.scale.set(1, 1.15, 1);
    head.castShadow = true;
    this.body.add(head);
    const scarf = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 0.12, 8), bandana);
    scarf.position.y = 1.6;
    this.body.add(scarf);
    // eyes under the brim
    for (const x of [-0.045, 0.045]) this.body.add(box(0.03, 0.015, 0.01, mat(0x1a1210), x, 1.74, 0.12));
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.34, 0.025, 14), hatMat);
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.17, 10), hatMat);
    crown.position.y = 0.09;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.172, 0.172, 0.03, 10), mat(0x6b3a22));
    band.position.y = 0.02;
    this.hat.add(brim, crown, band);
    this.hat.position.y = 1.84;
    this.hat.rotation.x = 0.08;
    this.hat.traverse((o) => ((o as THREE.Mesh).castShadow = true));
    this.body.add(this.hat);

    // Holster on his right hip (our left, since he faces us).
    const holster = box(0.1, 0.24, 0.12, mat(0x9a6a3a), -0.4, 0.86, 0.04);
    this.body.add(holster);
    const hg = revolver(1.3);
    this.holsterGun = hg.group;
    this.holsterGun.position.set(-0.4, 0.97, 0.04);
    this.holsterGun.rotation.x = 0.15;
    this.body.add(this.holsterGun);

    // Arms hang along -y from the shoulder pivot.
    const arm = (g: THREE.Group, x: number) => {
      g.position.set(x, 1.46, 0);
      g.add(box(0.13, 0.62, 0.14, coatMat, 0, -0.31, 0));
      this.body.add(g);
    };
    arm(this.rArm, -0.38);
    arm(this.lArm, 0.38);
    this.hand.position.y = -0.66;
    this.hand.add(box(0.11, 0.12, 0.12, skin, 0, 0, 0));
    this.rArm.add(this.hand);
    this.lArm.add(box(0.09, 0.1, 0.1, skin, 0, -0.66, 0));
    const gg = revolver(1.3);
    this.handGun = gg.group;
    this.handGun.position.set(0, -0.06, 0.02);
    this.handGun.visible = false;
    this.hand.add(this.handGun);
    this.muzzle = gg.tip;

    // Generous invisible hitbox for quickdraw aiming.
    this.hitbox = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.95, 0.5), new THREE.MeshBasicMaterial({ visible: false }));
    this.hitbox.position.y = 0.98;
    this.body.add(this.hitbox);

    this.root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh && o !== this.hitbox) o.castShadow = true;
    });
    this.root.position.set(0, 0, z);
    scene.add(this.root);
  }

  reset() {
    this.tell = this.aim = this.crouch = this.dead = this.sidestep = 0;
    this.cur = { tell: 0, aim: 0, crouch: 0, sidestep: 0 };
    this.loadT = 1;
    this.root.rotation.set(0, 0, 0);
    this.hat.position.set(0, 1.84, 0);
    this.hat.rotation.set(0.08, 0, 0);
  }

  playLoad() {
    this.loadT = 0;
  }

  fire() {
    this.recoil = 1;
  }

  /** dt in game time (slow-mo aware). */
  update(dt: number) {
    this.t += dt;
    const k = (speed: number) => 1 - Math.exp(-speed * dt);
    this.cur.tell += (this.tell - this.cur.tell) * k(4);
    this.cur.aim += (this.aim - this.cur.aim) * k(this.aim > this.cur.aim ? 22 : 6);
    this.cur.crouch += (this.crouch - this.cur.crouch) * k(16);
    this.cur.sidestep += (this.sidestep - this.cur.sidestep) * k(10);
    this.recoil = Math.max(0, this.recoil - dt * 5);
    if (this.loadT < 1) this.loadT = Math.min(1, this.loadT + dt / 0.7);

    const { tell, aim, crouch, sidestep } = this.cur;
    // breathing + nervous sway
    const breathe = Math.sin(this.t * 1.7) * 0.012;
    this.body.position.y = -crouch * 1.7 + breathe;
    this.body.rotation.x = crouch * 0.25;
    this.body.rotation.z = Math.sin(this.t * 0.6) * 0.012;
    this.coat.rotation.z = Math.sin(this.t * 2.3) * 0.03;
    this.root.position.x = sidestep;

    // Right (gun) arm: hover toward the holster = tell; full raise = aim.
    const twitch = tell > 0.3 ? Math.sin(this.t * 23) * 0.04 * tell : 0;
    this.rArm.rotation.x = THREE.MathUtils.lerp(-tell * 0.22 + twitch, -Math.PI / 2 + 0.05, aim) - this.recoil * 0.5;
    this.rArm.rotation.z = THREE.MathUtils.lerp(-0.08 - tell * 0.14, 0.02, aim);
    this.hand.rotation.x = aim * -0.05;
    this.handGun.visible = aim > 0.25;
    this.holsterGun.visible = !this.handGun.visible;

    // Left arm reaches to the belt to load.
    const l = Math.sin(this.loadT * Math.PI);
    this.lArm.rotation.x = -l * 0.9;
    this.lArm.rotation.z = 0.08 + l * 0.55;

    // Death: fall backwards, hat tumbles.
    if (this.dead > 0) {
      const e = 1 - Math.pow(1 - Math.min(1, this.dead), 3);
      this.root.rotation.x = -e * Math.PI * 0.48;
      this.hat.position.y = 1.84 + Math.sin(e * Math.PI) * 0.6;
      this.hat.position.z = e * 0.5;
      this.hat.rotation.x = e * 3;
    }
  }

  muzzleWorld(out: THREE.Vector3) {
    return this.muzzle.getWorldPosition(out);
  }
}
