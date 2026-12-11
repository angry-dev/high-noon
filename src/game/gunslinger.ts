// The opponent: a low-poly gunslinger with spring-driven procedural animation.
import * as THREE from "three";
import { box } from "./world";
import { easeIn, easeInOut, easeOut, seg, Spring } from "./spring";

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
  body = new THREE.Group(); // everything above the boots; crouches and twists
  hitbox: THREE.Mesh;
  muzzle: THREE.Object3D;
  private baseZ: number;
  private head = new THREE.Group();
  private rArm = new THREE.Group();
  private lArm = new THREE.Group();
  private rFore = new THREE.Group();
  private hand = new THREE.Group();
  private handGun: THREE.Group;
  private holsterGun: THREE.Group;
  private hat = new THREE.Group();
  private coat: THREE.Mesh;
  private legs: THREE.Group[] = [];
  private t = 0;

  // targets set by the game (0..1)
  tell = 0;
  aim = 0;
  crouch = 0;
  sidestep = 0;
  /** >0 once he is hit: seconds since the shot */
  dead = 0;

  private sAim = new Spring(520, 26);
  private sCrouch = new Spring(320, 26);
  private sTell = new Spring(70, 14);
  private sSide = new Spring(160, 20);
  private sRecoil = new Spring(260, 18);
  private sFlinch = new Spring(220, 16);
  private loadT = 1; // 0..1 while loading
  private twirlT = 1; // 0..1 while spinning the gun back into the holster

  constructor(scene: THREE.Scene, z: number) {
    this.baseZ = z;
    const skin = mat(0xd09a70);
    const shirt = mat(0x7d6b5a);
    const pants = mat(0x3b3232);
    const coatMat = new THREE.MeshStandardMaterial({ color: 0x3d2a1f, flatShading: true, roughness: 0.95, side: THREE.DoubleSide });
    const hatMat = mat(0x221a16);
    const bandana = mat(0x8e2a22);
    const leather = mat(0x4b2d1b);
    const brass = mat(0xc9a24a);

    for (const x of [-0.12, 0.12]) this.root.add(box(0.2, 0.18, 0.3, leather, x, 0.09, 0.04)); // boots
    this.root.add(this.body);
    for (const x of [-0.12, 0.12]) {
      const leg = new THREE.Group();
      leg.position.set(x, 0.96, 0);
      leg.add(box(0.17, 0.78, 0.2, pants, 0, -0.39, 0));
      this.body.add(leg);
      this.legs.push(leg);
    }
    this.body.add(box(0.48, 0.1, 0.24, leather, 0, 0.98, 0)); // belt
    for (let i = 0; i < 5; i++) this.body.add(box(0.025, 0.06, 0.02, brass, 0.08 + i * 0.035, 0.98, 0.125)); // cartridges
    this.body.add(box(0.06, 0.06, 0.02, brass, -0.02, 0.98, 0.125)); // buckle
    this.body.add(box(0.46, 0.55, 0.26, shirt, 0, 1.27, 0));
    this.coat = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.42, 1.05, 8, 1, true, 0.5, Math.PI * 2 - 1.0), coatMat);
    this.coat.position.y = 1.0;
    this.coat.rotation.y = Math.PI; // opening faces the camera
    this.body.add(this.coat);
    this.body.add(box(0.62, 0.16, 0.3, coatMat, 0, 1.48, 0)); // shoulders
    this.body.add(box(0.12, 0.08, 0.12, skin, 0, 1.58, 0)); // neck

    // Head pivots at the neck so it can glance down, flinch and follow.
    this.head.position.y = 1.6;
    const face = new THREE.Mesh(new THREE.IcosahedronGeometry(0.13, 1), skin);
    face.position.y = 0.12;
    face.scale.set(1, 1.15, 1);
    const scarf = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 0.12, 8), bandana);
    this.head.add(face, scarf);
    for (const x of [-0.045, 0.045]) this.head.add(box(0.03, 0.015, 0.01, mat(0x1a1210), x, 0.14, 0.12));
    this.head.add(box(0.08, 0.025, 0.03, mat(0x3a2418), 0, 0.075, 0.115)); // moustache
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.34, 0.025, 14), hatMat);
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.17, 10), hatMat);
    crown.position.y = 0.09;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.172, 0.172, 0.03, 10), mat(0x6b3a22));
    band.position.y = 0.02;
    this.hat.add(brim, crown, band);
    this.head.add(this.hat);
    this.body.add(this.head);

    // Holster on his right hip (our left, since he faces us).
    this.body.add(box(0.1, 0.24, 0.12, mat(0x9a6a3a), -0.4, 0.86, 0.04));
    this.holsterGun = revolver(1.3).group;
    this.holsterGun.position.set(-0.4, 0.97, 0.04);
    this.holsterGun.rotation.x = 0.15;
    this.body.add(this.holsterGun);

    // Gun arm: shoulder -> elbow -> hand, so the draw reads as a motion, not a lever.
    this.rArm.position.set(-0.38, 1.46, 0);
    this.rArm.add(box(0.13, 0.34, 0.14, coatMat, 0, -0.17, 0));
    this.rFore.position.y = -0.33;
    this.rFore.add(box(0.12, 0.32, 0.13, coatMat, 0, -0.16, 0));
    this.hand.position.y = -0.34;
    this.hand.add(box(0.11, 0.12, 0.12, skin, 0, 0, 0));
    this.rFore.add(this.hand);
    this.rArm.add(this.rFore);
    this.body.add(this.rArm);
    const g = revolver(1.3);
    this.handGun = g.group;
    this.handGun.position.set(0, -0.06, 0.02);
    this.handGun.visible = false;
    this.hand.add(this.handGun);
    this.muzzle = g.tip;

    this.lArm.position.set(0.38, 1.46, 0);
    this.lArm.add(box(0.13, 0.62, 0.14, coatMat, 0, -0.31, 0));
    this.lArm.add(box(0.11, 0.12, 0.12, skin, 0, -0.68, 0));
    this.body.add(this.lArm);

    // Generous invisible hitbox for quickdraw aiming.
    this.hitbox = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.95, 0.5), new THREE.MeshBasicMaterial({ visible: false }));
    this.hitbox.position.y = 0.98;
    this.body.add(this.hitbox);

    this.root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh && o !== this.hitbox) o.castShadow = true;
    });
    this.root.position.set(0, 0, z);
    scene.add(this.root);
    this.reset();
  }

  reset() {
    this.tell = this.aim = this.crouch = this.dead = this.sidestep = 0;
    for (const s of [this.sAim, this.sCrouch, this.sTell, this.sSide, this.sRecoil, this.sFlinch]) s.set(0);
    this.loadT = this.twirlT = 1;
    this.root.rotation.set(0, 0, 0);
    this.root.position.z = this.baseZ;
    this.hat.position.set(0, 0.24, 0);
    this.hat.rotation.set(0.08, 0, 0);
  }

  playLoad() {
    this.loadT = 0;
  }
  fire() {
    this.sRecoil.kick(14);
  }
  /** A shot whistles past or thumps into his cover. */
  flinch() {
    this.sFlinch.kick(10);
  }
  /** Spin the gun and drop it back in the holster (he won). */
  holster() {
    this.twirlT = 0;
    this.aim = 0;
  }

  /** dt in game time (slow-mo aware). */
  update(dt: number) {
    this.t += dt;
    const tell = this.sTell.step(this.tell, dt);
    const aim = this.sAim.step(this.aim, dt);
    const crouch = this.sCrouch.step(this.crouch, dt);
    const side = this.sSide.step(this.sidestep, dt);
    const recoil = this.sRecoil.step(0, dt);
    const flinch = this.sFlinch.step(0, dt);
    if (this.loadT < 1) this.loadT = Math.min(1, this.loadT + dt / 0.75);
    if (this.twirlT < 1) this.twirlT = Math.min(1, this.twirlT + dt / 0.9);

    // Idle: breathing, weight shifting from leg to leg, coat in the wind.
    const breathe = Math.sin(this.t * 1.7) * 0.012;
    const shift = Math.sin(this.t * 0.55) * 0.03;
    this.body.position.set(shift * 0.5, -crouch * 1.7 + breathe, 0);
    this.body.rotation.set(crouch * 0.3 - recoil * 0.04 - flinch * 0.05, aim * 0.3, shift * 0.25 - this.sSide.v * 0.03);
    this.legs[0].rotation.x = crouch * 0.9;
    this.legs[1].rotation.x = -crouch * 0.6;
    this.coat.rotation.z = Math.sin(this.t * 2.3) * 0.03 + Math.sin(this.t * 5.1) * 0.01;
    this.root.position.x = side;
    this.root.position.z = this.baseZ;
    this.root.rotation.set(0, 0, 0);

    // Head: steady stare, glances down to load, ducks on a flinch.
    const l = Math.sin(this.loadT * Math.PI);
    this.head.rotation.set(l * 0.35 + flinch * 0.15 - aim * 0.05, -aim * 0.2 + Math.sin(this.t * 0.4) * 0.03, 0);

    // Gun arm: rest -> fingers hovering (tell) -> drawn and levelled (aim).
    const twitch = tell > 0.3 ? Math.sin(this.t * 23) * 0.05 * tell : 0;
    this.rArm.rotation.x = THREE.MathUtils.lerp(-tell * 0.25 + twitch, -Math.PI / 2 + 0.08, aim) - recoil * 0.06;
    this.rArm.rotation.z = THREE.MathUtils.lerp(-0.08 - tell * 0.16, 0.05, aim);
    // Elbow bends mid-draw (pulling up out of the holster), straightens when levelled, kicks with recoil.
    this.rFore.rotation.x = -Math.sin(Math.min(1, Math.max(0, aim)) * Math.PI) * 0.9 - recoil * 0.09;
    this.hand.rotation.x = -tell * 0.3 * (1 - aim);
    const twirl = this.twirlT < 1 ? Math.sin(this.twirlT * Math.PI) : 0;
    this.handGun.rotation.x = this.twirlT < 1 ? this.twirlT * Math.PI * 4 : 0;
    this.handGun.visible = aim > 0.22 || twirl > 0.05;
    this.holsterGun.visible = !this.handGun.visible;
    if (twirl > 0.05) this.rArm.rotation.x = -0.9 * twirl;

    // Off hand: to the belt for a cartridge, up to the cylinder, back down.
    const reach = Math.sin(seg(this.loadT, 0, 0.45) * Math.PI);
    const feed = Math.sin(seg(this.loadT, 0.4, 1) * Math.PI);
    this.lArm.rotation.set(-reach * 0.45 - feed * 1.1, 0, 0.08 - reach * 0.3 - feed * 0.55);

    // Hit: jolt back, knees buckle, then fall flat. `dead` counts seconds since the shot.
    if (this.dead > 0) {
      this.dead += dt;
      const d = this.dead;
      const jolt = easeOut(seg(d, 0, 0.16));
      const buckle = easeInOut(seg(d, 0.16, 0.6));
      const fall = easeIn(seg(d, 0.45, 1.15));
      const bounce = Math.sin(seg(d, 1.15, 1.45) * Math.PI) * 0.05;
      this.root.position.z = this.baseZ - jolt * 0.3 - fall * 0.2;
      this.body.position.y -= buckle * 0.3;
      this.body.rotation.x += -jolt * 0.35 + buckle * 0.25;
      this.rArm.rotation.set(-1.5 * jolt + 0.9 * fall, 0, -0.3 * jolt);
      this.lArm.rotation.set(-1.2 * jolt + 0.8 * fall, 0, 0.3 * jolt);
      this.rFore.rotation.x = -0.4 * jolt;
      this.head.rotation.x = -0.5 * jolt + 0.3 * buckle;
      this.root.rotation.x = -fall * 0.485 * Math.PI + bounce;
      this.root.rotation.z = fall * 0.15;
      this.handGun.visible = false;
      this.holsterGun.visible = false;
      const h = seg(d, 0, 0.9);
      this.hat.position.set(0, 0.24 + Math.sin(h * Math.PI) * 0.7, -h * 0.6);
      this.hat.rotation.x = h * 4;
    }
  }

  muzzleWorld(out: THREE.Vector3) {
    return this.muzzle.getWorldPosition(out);
  }

  chestWorld(out: THREE.Vector3) {
    return this.hitbox.getWorldPosition(out).add(new THREE.Vector3(0, 0.35, 0));
  }
}
