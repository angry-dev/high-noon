// The western street at golden hour, built from low-poly primitives.
import * as THREE from "three";

export const PAL = {
  skyTop: 0x2b2547,
  skyMid: 0xc4573a,
  horizon: 0xffb25e,
  sand: 0xc98a52,
  sandDark: 0x8f5a33,
  wood: 0x7a4a2b,
  woodDark: 0x4a2c1a,
  woodLight: 0xa86f42,
  paint: [0x9b4b34, 0x6f7f6a, 0xb98a4e, 0x5d4a6b, 0x8a6a45],
  window: 0x1d1418,
  windowLit: 0xffb760,
  cactus: 0x5f7a3e,
  mesa: 0xa1523a,
  metal: 0x3a3634,
  water: 0x4b6a74,
};

const flat = (color: number, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
  new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.9, metalness: 0, ...extra });

export function box(w: number, h: number, d: number, mat: THREE.Material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function canvasTex(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  draw(cv.getContext("2d")!);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function signTex(text: string, bg: string, fg: string) {
  return canvasTex(512, 128, (c) => {
    c.fillStyle = bg;
    c.fillRect(0, 0, 512, 128);
    c.strokeStyle = fg;
    c.lineWidth = 6;
    c.strokeRect(10, 10, 492, 108);
    c.fillStyle = fg;
    c.font = "bold 74px Rye, Georgia, serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(text, 256, 68);
    // weathering
    for (let i = 0; i < 400; i++) {
      c.fillStyle = `rgba(40,20,10,${Math.random() * 0.25})`;
      c.fillRect(Math.random() * 512, Math.random() * 128, 2 + Math.random() * 6, 1 + Math.random() * 2);
    }
  });
}

function sky(scene: THREE.Scene) {
  const geo = new THREE.SphereGeometry(400, 32, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      top: { value: new THREE.Color(PAL.skyTop) },
      mid: { value: new THREE.Color(PAL.skyMid) },
      hor: { value: new THREE.Color(PAL.horizon) },
      sunDir: { value: new THREE.Vector3(-0.25, 0.07, -1).normalize() },
    },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);} `,
    fragmentShader: `
      uniform vec3 top; uniform vec3 mid; uniform vec3 hor; uniform vec3 sunDir; varying vec3 vDir;
      void main(){
        float h = vDir.y;
        vec3 c = mix(hor, mid, smoothstep(-0.02, 0.18, h));
        c = mix(c, top, smoothstep(0.15, 0.7, h));
        float s = max(dot(normalize(vDir), sunDir), 0.0);
        c += vec3(1.0,0.75,0.4) * pow(s, 40.0) * 0.9;
        c += vec3(1.0,0.95,0.8) * smoothstep(0.9985, 0.9992, s);
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  scene.add(new THREE.Mesh(geo, mat));
}

function ground(scene: THREE.Scene) {
  const tex = canvasTex(256, 256, (c) => {
    c.fillStyle = "#c98a52";
    c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 3000; i++) {
      const v = Math.random();
      c.fillStyle = v < 0.5 ? `rgba(120,70,35,${v * 0.25})` : `rgba(240,190,130,${(v - 0.5) * 0.25})`;
      c.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 3, 1 + Math.random() * 2);
    }
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(40, 40);
  const g = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({ map: tex, roughness: 1 }));
  g.rotation.x = -Math.PI / 2;
  g.receiveShadow = true;
  scene.add(g);

  // wheel ruts down the street
  const rut = new THREE.MeshStandardMaterial({ color: PAL.sandDark, roughness: 1, transparent: true, opacity: 0.35 });
  for (const x of [-1.6, -0.9, 0.9, 1.6]) {
    const r = new THREE.Mesh(new THREE.PlaneGeometry(0.25, 120), rut);
    r.rotation.x = -Math.PI / 2;
    r.position.set(x, 0.01, -40);
    scene.add(r);
  }
}

function building(side: 1 | -1, z: number, w: number, h: number, color: number, sign?: string, lit = false) {
  const g = new THREE.Group();
  const d = 6;
  const wallMat = flat(color);
  const trim = flat(PAL.woodDark);
  // body
  g.add(box(d, h, w, wallMat, 0, h / 2, 0));
  // false front, taller than the roof
  g.add(box(0.25, h + 1.4, w, wallMat, -d / 2 - 0.1, (h + 1.4) / 2, 0));
  g.add(box(0.35, 0.25, w + 0.2, trim, -d / 2 - 0.15, h + 1.4, 0));
  // porch: deck, posts, roof
  g.add(box(2.2, 0.3, w, flat(PAL.woodLight), -d / 2 - 1.2, 0.15, 0));
  g.add(box(2.4, 0.12, w + 0.2, flat(PAL.wood), -d / 2 - 1.2, 3.0, 0));
  for (const pz of [-w / 2 + 0.3, w / 2 - 0.3]) g.add(box(0.18, 2.9, 0.18, trim, -d / 2 - 2.2, 1.5, pz));
  // door + windows
  g.add(box(0.1, 2.2, 1.1, flat(PAL.window), -d / 2 - 0.16, 1.4, 0));
  const winMat = lit ? new THREE.MeshBasicMaterial({ color: PAL.windowLit }) : flat(PAL.window);
  for (const pz of [-w / 4 - 0.3, w / 4 + 0.3]) {
    g.add(box(0.1, 1.1, 1.0, winMat, -d / 2 - 0.16, 1.7, pz));
    g.add(box(0.12, 0.12, 1.2, trim, -d / 2 - 0.17, 2.3, pz));
  }
  if (h > 5) for (const pz of [-w / 4, w / 4]) g.add(box(0.1, 1.0, 0.8, flat(PAL.window), -d / 2 - 0.16, h - 0.9, pz));
  if (sign) {
    const s = new THREE.Mesh(
      new THREE.PlaneGeometry(Math.min(w - 0.6, 5), 1.2),
      new THREE.MeshStandardMaterial({ map: signTex(sign, "#e8d3a5", "#3a1e10"), roughness: 1 }),
    );
    s.position.set(-d / 2 - 0.25, h + 0.55, 0);
    s.rotation.y = -Math.PI / 2;
    g.add(s);
  }
  g.position.set(side * (7 + d / 2), 0, z);
  if (side === -1) g.rotation.y = Math.PI;
  return g;
}

function cactus(x: number, z: number, s = 1) {
  const g = new THREE.Group();
  const m = flat(PAL.cactus);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.35, 3, 7), m);
  trunk.position.y = 1.5;
  g.add(trunk);
  for (const [ax, ay, h] of [[0.55, 1.4, 1.1], [-0.55, 1.9, 0.9]] as const) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, h, 6), m);
    arm.position.set(ax, ay + h / 2, 0);
    g.add(arm);
    const joint = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, Math.abs(ax), 6), m);
    joint.rotation.z = Math.PI / 2;
    joint.position.set(ax / 2, ay, 0);
    g.add(joint);
  }
  g.traverse((o) => ((o as THREE.Mesh).castShadow = true));
  g.position.set(x, 0, z);
  g.scale.setScalar(s);
  return g;
}

export function trough(z: number, height = 1) {
  const g = new THREE.Group();
  const w = flat(PAL.wood);
  g.add(box(2.4, 0.12, 0.9, w, 0, 0.12, 0));
  g.add(box(2.4, 0.7, 0.1, w, 0, 0.45, 0.4));
  g.add(box(2.4, 0.7, 0.1, w, 0, 0.45, -0.4));
  g.add(box(0.1, 0.7, 0.9, w, 1.15, 0.45, 0));
  g.add(box(0.1, 0.7, 0.9, w, -1.15, 0.45, 0));
  const water = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.75), flat(PAL.water, { roughness: 0.2, metalness: 0.2 }));
  water.rotation.x = -Math.PI / 2;
  water.position.y = 0.66;
  g.add(water);
  for (const x of [-1.0, 1.0]) g.add(box(0.14, 0.14, 0.95, flat(PAL.metal), x, 0.75, 0));
  g.position.set(0, 0, z);
  g.scale.y = height;
  return g;
}

export class Tumbleweed {
  mesh: THREE.Mesh;
  private t = 99;
  constructor(scene: THREE.Scene) {
    this.mesh = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.45, 1),
      new THREE.MeshStandardMaterial({ color: 0x8a6a3e, wireframe: true }),
    );
    this.mesh.visible = false;
    scene.add(this.mesh);
  }
  roll() {
    this.t = 0;
    this.mesh.visible = true;
  }
  update(dt: number) {
    if (!this.mesh.visible) return;
    this.t += dt;
    const x = -9 + this.t * 3.2;
    this.mesh.position.set(x, 0.45 + Math.abs(Math.sin(this.t * 4)) * 0.35, -6.5);
    this.mesh.rotation.z -= dt * 7;
    if (x > 10) this.mesh.visible = false;
  }
}

export class Dust {
  points: THREE.Points;
  private v: Float32Array;
  constructor(scene: THREE.Scene) {
    const n = 220;
    const pos = new Float32Array(n * 3);
    this.v = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 16;
      pos[i * 3 + 1] = Math.random() * 4;
      pos[i * 3 + 2] = -Math.random() * 16;
      this.v[i] = 0.3 + Math.random() * 0.8;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    this.points = new THREE.Points(
      geo,
      new THREE.PointsMaterial({ color: 0xffd9a0, size: 0.04, transparent: true, opacity: 0.6, depthWrite: false }),
    );
    scene.add(this.points);
  }
  update(dt: number) {
    const a = this.points.geometry.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < this.v.length; i++) {
      let x = a.getX(i) + this.v[i] * dt;
      if (x > 8) x = -8;
      a.setX(i, x);
      a.setY(i, a.getY(i) + Math.sin(x * 2 + i) * dt * 0.1);
    }
    a.needsUpdate = true;
  }
}

export function buildWorld(scene: THREE.Scene) {
  scene.background = new THREE.Color(PAL.horizon);
  scene.fog = new THREE.Fog(0xe0905a, 30, 150);
  sky(scene);
  ground(scene);

  // Low sun behind the opponent: long shadows, rim light.
  const sun = new THREE.DirectionalLight(0xffc48a, 2.6);
  sun.position.set(-12, 10, -40);
  sun.target.position.set(0, 0, -6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = -20;
  sc.right = 20;
  sc.top = 20;
  sc.bottom = -20;
  sc.near = 1;
  sc.far = 90;
  sun.shadow.bias = -0.0005;
  scene.add(sun, sun.target);
  scene.add(new THREE.HemisphereLight(0xffb98a, 0x5a3a2a, 1.1));
  // Warm key from behind the player so the opponent's face and hands read.
  const fill = new THREE.DirectionalLight(0xffcfa0, 1.4);
  fill.position.set(3, 4, 10);
  scene.add(fill);

  const names = ["SALOON", "BANK", "SHERIFF", "HOTEL", "GENERAL STORE", "BARBER", "STABLES", "ASSAY"];
  let i = 0;
  for (const side of [1, -1] as const) {
    let z = 6;
    while (z > -60) {
      const w = 5 + ((i * 7) % 4);
      const h = 4 + ((i * 5) % 3) * 1.4;
      z -= w / 2;
      scene.add(building(side, z, w, h, PAL.paint[i % PAL.paint.length], i % 3 === 2 ? undefined : names[i % names.length], i % 4 === 1));
      z -= w / 2 + 0.4;
      i++;
    }
  }

  // far end of the street: church, water tower, mesas
  const church = new THREE.Group();
  church.add(box(6, 5, 5, flat(0xd9c4a0), 0, 2.5, 0));
  church.add(box(2, 4, 2, flat(0xd9c4a0), 0, 7, 0));
  const roof = new THREE.Mesh(new THREE.ConeGeometry(1.6, 2.2, 4), flat(PAL.woodDark));
  roof.position.y = 10.1;
  roof.rotation.y = Math.PI / 4;
  church.add(roof);
  church.position.set(0, 0, -78);
  scene.add(church);

  const tower = new THREE.Group();
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) tower.add(box(0.2, 8, 0.2, flat(PAL.woodDark), x, 4, z));
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(2, 2, 3, 10), flat(PAL.wood));
  tank.position.y = 9.5;
  tower.add(tank);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(2.2, 1.2, 10), flat(PAL.woodDark));
  cap.position.y = 11.6;
  tower.add(cap);
  tower.position.set(18, 0, -55);
  scene.add(tower);

  const mesaMat = flat(PAL.mesa);
  for (const [x, z, w, h] of [[-60, -170, 50, 26], [10, -200, 70, 18], [80, -160, 40, 32], [-120, -120, 40, 20]]) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.45, w * 0.55, h, 7), mesaMat);
    m.position.set(x, h / 2, z);
    scene.add(m);
  }
  for (const [x, z, s] of [[-12, -30, 1], [13, -24, 0.8], [-16, 4, 1.2], [20, -70, 1.4], [-24, -90, 1.5]]) scene.add(cactus(x, z, s));

  // props near the duelists
  scene.add(trough(-1.0)); // mine (only visible when I take cover)
  scene.add(trough(-5.7, 0.75)); // theirs: low, so his gun hand stays readable
  const barrelMat = flat(PAL.wood);
  for (const [x, z] of [[-4.2, -9], [4.6, -6], [-5, -2]]) {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 1.0, 10), barrelMat);
    b.position.set(x, 0.5, z);
    b.castShadow = true;
    scene.add(b);
  }
  // hitching rail
  const rail = new THREE.Group();
  rail.add(box(4, 0.1, 0.1, flat(PAL.woodDark), 0, 1.0, 0));
  for (const x of [-1.9, 1.9]) rail.add(box(0.14, 1.0, 0.14, flat(PAL.woodDark), x, 0.5, 0));
  rail.position.set(-5.2, 0, -6);
  rail.rotation.y = Math.PI / 2;
  scene.add(rail);

  return { sun };
}
