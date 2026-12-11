// High Noon prototype: scene, match flow, input and HUD. Player = side 0, bot = side 1.
import * as THREE from "three";
import { Sfx } from "./audio";
import { botDecide, botQuickdrawMs, botTell, botThinkFraction } from "./bot";
import { Gunslinger } from "./gunslinger";
import {
  Action,
  awardDuel,
  decisionTimeMs,
  matchWinner,
  MatchState,
  MAX_AMMO,
  MIN_HUMAN_REACTION_MS,
  newMatch,
  QUICKDRAW_WINDOW_MS,
  resolveQuickdraw,
  resolveRound,
  RoundResult,
} from "./rules";
import { Dict, initialLang, Lang, saveLang, STRINGS } from "./i18n";
import { ViewModel } from "./viewmodel";
import { buildWorld, Dust, Tumbleweed } from "./world";

type Phase = "title" | "intro" | "choose" | "reveal" | "qdWait" | "qd" | "duelEnd" | "matchEnd";

const EYE = 1.62;
const COVER_EYE = 0.82;
const OPP_Z = -7.5;


function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent: HTMLElement, html = "") {
  const e = document.createElement(tag);
  e.className = cls;
  if (html) e.innerHTML = html;
  parent.appendChild(e);
  return e;
}

class Flash {
  sprite: THREE.Sprite;
  light: THREE.PointLight;
  private life = 0;
  constructor(scene: THREE.Scene, color = 0xffd08a) {
    const cv = document.createElement("canvas");
    cv.width = cv.height = 64;
    const c = cv.getContext("2d")!;
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, "rgba(255,255,230,1)");
    g.addColorStop(0.3, "rgba(255,190,90,0.9)");
    g.addColorStop(1, "rgba(255,120,30,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
    this.sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }),
    );
    this.sprite.visible = false;
    this.light = new THREE.PointLight(color, 0, 8, 2);
    scene.add(this.sprite, this.light);
  }
  at(p: THREE.Vector3, size: number) {
    this.sprite.position.copy(p);
    this.light.position.copy(p);
    this.sprite.scale.setScalar(size);
    this.sprite.visible = true;
    this.life = 0.09;
  }
  update(dt: number) {
    this.life -= dt;
    this.sprite.visible = this.life > 0;
    this.light.intensity = this.life > 0 ? 40 : 0;
  }
}

export class Game {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(55, 1, 0.05, 600);
  private sfx = new Sfx();
  private opp: Gunslinger;
  private vm: ViewModel;
  private tumble: Tumbleweed;
  private dust: Dust;
  private flashA: Flash;
  private flashB: Flash;
  private spark: Flash;
  private ray = new THREE.Raycaster();
  private mouse = new THREE.Vector2();
  private raf = 0;
  private last = 0;
  private ro: ResizeObserver;
  private disposed = false;
  private manual = false;
  private lang: Lang = "en";
  private lastSay: [(t: Dict) => [string, string?], string] = [() => [""], ""];

  // flow
  private phase: Phase = "title";
  private pt = 0; // real seconds in phase
  private m: MatchState = newMatch();
  private choice: (Action | null)[] = [null, null];
  private botPlan: Action = "none";
  private botAt = 0;
  private decision = 3000;
  private lastTick = 0;
  private lastBeat = 0;
  private result: RoundResult | null = null;
  private fired = false;
  private shotsDone = false;
  private playerHistory: Action[] = [];
  private qdDelay = 0;
  private qdBotMs: number | null = null;
  private qdPlayerMs: number | null = null;
  private qdOver = false;
  private duelWinner: 0 | 1 = 0;
  private timeScale = 1;

  // camera state
  private eye = EYE;
  private eyeTarget = EYE;
  private fov = 55;
  private fovTarget = 55;
  private fall = 0; // 0..1 when I'm hit

  // HUD
  private hud: HTMLElement;
  private ui: Record<string, HTMLElement> = {};

  constructor(private host: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.domElement.className = "hn-canvas";
    host.appendChild(this.renderer.domElement);

    buildWorld(this.scene);
    this.scene.add(this.camera);
    this.opp = new Gunslinger(this.scene, OPP_Z);
    this.vm = new ViewModel(this.camera);
    this.tumble = new Tumbleweed(this.scene);
    this.dust = new Dust(this.scene);
    this.flashA = new Flash(this.scene);
    this.flashB = new Flash(this.scene);
    this.spark = new Flash(this.scene, 0xfff0b0);

    this.lang = initialLang();
    this.hud = el("div", "hn-hud", host);
    this.buildHud();

    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.resize();
    window.addEventListener("keydown", this.onKey);
    this.renderer.domElement.addEventListener("pointerdown", this.onPointerDown);
    host.addEventListener("pointermove", this.onPointerMove);

    this.camera.position.set(0, EYE, 0);
    this.camera.lookAt(0, 1.3, OPP_Z);
    this.setPhase("title");
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.loop);
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    window.removeEventListener("keydown", this.onKey);
    this.renderer.dispose();
    this.host.innerHTML = "";
  }

  // ---------- HUD ----------
  private buildHud() {
    const h = this.hud;
    const top = el("div", "hn-top", h);
    this.ui.youPips = el("div", "hn-side", top);
    const mid = el("div", "hn-mid", top);
    this.ui.round = el("div", "hn-round", mid);
    const bar = el("div", "hn-timer", mid);
    this.ui.timer = el("div", "hn-timer-fill", bar);
    this.ui.botPips = el("div", "hn-side hn-right", top);

    this.ui.oppStatus = el("div", "hn-opp", h);
    this.ui.center = el("div", "hn-center", h);
    this.ui.sub = el("div", "hn-sub", h);

    const bottom = el("div", "hn-bottom", h);
    this.ui.ammo = el("div", "hn-ammo", bottom);
    const acts = el("div", "hn-actions", bottom);
    for (const a of ["load", "shoot", "cover"] as Action[]) {
      const b = el("button", "hn-act", acts, `<span class="hn-act-name"></span><kbd></kbd>`);
      b.dataset.a = a;
      b.addEventListener("pointerdown", (e) => {
        e.stopPropagation();
        this.choose(a);
      });
      this.ui["act_" + a] = b;
    }

    this.ui.cross = el("div", "hn-cross", h);
    this.ui.bars = el("div", "hn-bars", h, "<i></i><i></i>");
    this.ui.red = el("div", "hn-red", h);
    el("div", "hn-vignette", h);

    const title = el("div", "hn-screen", h);
    title.innerHTML = `
      <h1>High Noon</h1>
      <p class="hn-tag"></p>
      <div class="hn-rules"></div>
      <p class="hn-note"></p>
      <button class="hn-go"></button>
      <p class="hn-small"></p>`;
    this.ui.title = title;
    title.querySelector(".hn-go")!.addEventListener("click", () => this.startMatch());

    const end = el("div", "hn-screen hn-end", h);
    end.innerHTML = `<h1 class="hn-end-title"></h1><p class="hn-end-sub"></p><button class="hn-go"></button>`;
    this.ui.end = end;
    end.querySelector(".hn-go")!.addEventListener("click", () => this.startMatch());

    // Language switch, always reachable.
    const lang = el("div", "hn-lang", h);
    for (const [code, name] of [["ko", "한국어"], ["en", "EN"]] as [Lang, string][]) {
      const b = el("button", "", lang, name);
      b.dataset.lang = code;
      b.setAttribute("aria-label", code === "ko" ? "한국어로 보기" : "Show in English");
      b.addEventListener("pointerdown", (e) => e.stopPropagation());
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        (e.currentTarget as HTMLElement).blur();
        this.setLang(code);
      });
    }
    this.ui.lang = lang;
    this.applyLang();
  }

  private get t() {
    return STRINGS[this.lang];
  }

  private setLang(l: Lang) {
    this.lang = l;
    saveLang(l);
    this.applyLang();
  }

  /** Re-write every piece of static text in the current language. */
  private applyLang() {
    const t = this.t;
    document.documentElement.lang = this.lang;
    for (const b of this.ui.lang.querySelectorAll("button")) b.classList.toggle("on", b.dataset.lang === this.lang);
    const keys: Record<string, [string, string]> = {
      load: [t.load, "R"],
      shoot: [t.fire, t.keyFire],
      cover: [t.cover, "Space"],
    };
    for (const [a, [name, key]] of Object.entries(keys)) {
      const b = this.ui["act_" + a];
      b.querySelector(".hn-act-name")!.textContent = name;
      b.querySelector("kbd")!.textContent = key;
    }
    const title = this.ui.title;
    title.querySelector(".hn-tag")!.textContent = t.tag;
    title.querySelector(".hn-rules")!.innerHTML = t.rules.map(([b, s]) => `<div><b>${b}</b><span>${s}</span></div>`).join("");
    title.querySelector(".hn-note")!.innerHTML = t.note;
    title.querySelector(".hn-go")!.textContent = t.start;
    title.querySelector(".hn-small")!.textContent = t.small;
    this.ui.end.querySelector(".hn-go")!.textContent = t.again;
    this.renderEnd();
    this.say(...this.lastSay);
    if (this.phase === "choose") this.ui.oppStatus.textContent = this.choice[1] ? t.decided : t.thinking;
    this.renderHud();
  }

  private renderEnd() {
    const w = matchWinner(this.m);
    if (w === null) return;
    const t = this.t;
    this.ui.end.querySelector(".hn-end-title")!.textContent = w === 0 ? t.victory : t.defeat;
    this.ui.end.querySelector(".hn-end-sub")!.textContent =
      w === 0 ? t.wonBy(this.m.wins[0], this.m.wins[1]) : t.lostBy(this.m.wins[1], this.m.wins[0]);
  }

  private renderHud() {
    const t = this.t;
    const pips = (n: number) => [0, 1].map((i) => `<i class="${i < n ? "on" : ""}"></i>`).join("");
    this.ui.youPips.innerHTML = `<span>${t.you}</span><div class="hn-pips">${pips(this.m.wins[0])}</div>`;
    this.ui.botPips.innerHTML = `<div class="hn-pips">${pips(this.m.wins[1])}</div><span>${t.bot}</span>`;
    this.ui.round.textContent = t.duelRound(this.m.duel + 1, this.m.round + 1);
    this.ui.ammo.innerHTML =
      Array.from({ length: MAX_AMMO }, (_, i) => `<i class="${i < this.m.ammo[0] ? "on" : ""}"></i>`).join("") +
      `<span>${this.m.ammo[0]}/${MAX_AMMO}</span>`;
    for (const a of ["load", "shoot", "cover"] as Action[]) {
      const b = this.ui["act_" + a];
      b.classList.toggle("sel", this.choice[0] === a);
      b.classList.toggle("dim", (a === "shoot" && this.m.ammo[0] === 0) || (a === "load" && this.m.ammo[0] === MAX_AMMO));
    }
  }

  /** Show a centre message. Text is built from the language table so a language switch can redraw it. */
  private say(make: (t: Dict) => [string, string?] = () => [""], cls = "") {
    this.lastSay = [make, cls];
    const [text, sub = ""] = make(this.t);
    this.ui.center.textContent = text;
    this.ui.center.className = "hn-center " + cls + (text ? " show" : "");
    this.ui.sub.textContent = sub;
    this.ui.sub.classList.toggle("show", !!sub);
  }

  // ---------- flow ----------
  private setPhase(p: Phase) {
    this.phase = p;
    this.pt = 0;
    this.hud.dataset.phase = p;
  }

  private startMatch() {
    this.sfx.start();
    this.sfx.setWind(0.05);
    this.m = newMatch();
    this.ui.title.classList.add("gone");
    this.ui.end.classList.remove("show");
    this.startDuel();
  }

  private startDuel() {
    this.opp.reset();
    this.fall = 0;
    this.eyeTarget = EYE;
    this.playerHistory = [];
    this.renderer.domElement.style.filter = "";
    const duel = this.m.duel;
    this.say((t) => [t.duel(duel + 1), duel === 2 ? t.finalDuel : ""], "big");
    this.renderHud();
    this.setPhase("intro");
  }

  private startRound(note?: (t: Dict) => string) {
    this.choice = [null, null];
    this.result = null;
    this.fired = false;
    this.shotsDone = false;
    this.decision = decisionTimeMs(this.m.round);
    this.botPlan = botDecide({ myAmmo: this.m.ammo[1], theirAmmo: this.m.ammo[0], theirHistory: this.playerHistory }, Math.random);
    this.botAt = (this.decision / 1000) * botThinkFraction(Math.random);
    this.opp.tell = botTell(this.botPlan, Math.random) * 0.4; // starts subtle, grows while he thinks
    this.opp.aim = 0;
    this.opp.crouch = 0;
    this.vm.raise = 0;
    this.eyeTarget = EYE;
    this.fovTarget = 52;
    this.lastTick = 0;
    this.lastBeat = 0;
    this.ui.oppStatus.textContent = this.t.thinking;
    this.ui.oppStatus.className = "hn-opp show";
    const first = this.m.round === 0 && this.m.duel === 0;
    this.say((t) => ["", note ? note(t) : first ? t.hint : ""]);
    this.renderHud();
    this.setPhase("choose");
  }

  private choose(a: Action) {
    if (this.phase !== "choose" || this.choice[0]) return;
    this.choice[0] = a;
    this.sfx.tick();
    this.renderHud();
  }

  private beginReveal() {
    const c: [Action, Action] = [this.choice[0] ?? "none", this.choice[1] ?? "none"];
    this.result = resolveRound(c, this.m.ammo);
    this.playerHistory.push(this.result.effective[0]);
    this.ui.oppStatus.className = "hn-opp";
    this.say();
    this.ui.timer.style.width = "0%";
    this.fovTarget = 44;
    if (Math.random() < 0.35) this.tumble.roll();
    this.setPhase("reveal");
  }

  private applyActions() {
    const r = this.result!;
    const [me, him] = r.effective;
    // his body language
    this.opp.tell = 0;
    if (him === "load") { this.opp.playLoad(); this.sfx.load(); }
    if (him === "cover") { this.opp.crouch = 1; this.sfx.cover(); }
    if (him === "shoot") this.opp.aim = 1;
    if (me === "load") { this.vm.playLoad(); this.sfx.load(); }
    if (me === "cover") { this.eyeTarget = COVER_EYE; this.sfx.cover(); }
    if (me === "shoot") this.vm.raise = 0.6;
    if (this.choice[0] === "shoot" && me === "none") this.sfx.dryFire();
    this.say((t) => [`${t.act[me]}  ${t.vs}  ${t.act[him]}`], "duo");
  }

  private shots() {
    const r = this.result!;
    const [me, him] = r.effective;
    if (r.outcome.kind === "standoff") return;
    const p = new THREE.Vector3();
    if (him === "shoot") {
      this.opp.fire();
      this.flashB.at(this.opp.muzzleWorld(p), 0.9);
      this.sfx.gunshot(true);
    }
    if (me === "shoot") {
      this.vm.fire();
      this.flashA.at(this.vm.muzzleWorld(p), 0.35);
      this.sfx.gunshot();
    }
    if (r.blocked[0]) { this.spark.at(new THREE.Vector3(0.3, 0.6, OPP_Z + 1.4), 0.5); this.sfx.ricochet(); }
    if (r.blocked[1]) { this.spark.at(new THREE.Vector3(-0.2, 0.8, -0.7), 0.4); this.sfx.ricochet(); }
  }

  private endDuel(winner: 0 | 1, sub: (t: Dict) => string = () => "") {
    this.duelWinner = winner;
    this.timeScale = 0.35;
    if (winner === 0) {
      this.opp.dead = 0.001;
      this.say((t) => [t.hesDown, sub(t)], "win");
    } else {
      this.fall = 0.001;
      this.opp.aim = 1;
      this.ui.red.classList.remove("hit");
      void this.ui.red.offsetWidth;
      this.ui.red.classList.add("hit");
      this.renderer.domElement.style.filter = "grayscale(0.85) contrast(1.1)";
      this.say((t) => [t.youreHit, sub(t)], "lose");
    }
    this.sfx.sting(winner === 0);
    this.setPhase("duelEnd");
  }

  private startQuickdraw() {
    this.qdDelay = 1.2 + Math.random() * 1.8;
    this.qdBotMs = botQuickdrawMs(Math.random);
    this.qdPlayerMs = null;
    this.qdOver = false;
    this.opp.aim = 0;
    this.opp.tell = 1;
    this.vm.raise = 0;
    this.fovTarget = 40;
    this.say((t) => [t.standoff, t.waitForIt], "big");
    this.setPhase("qdWait");
  }

  private quickdrawShot() {
    const elapsed = this.pt * 1000;
    this.vm.fire();
    const p = new THREE.Vector3();
    this.flashA.at(this.vm.muzzleWorld(p), 0.35);
    this.sfx.gunshot();
    this.ray.setFromCamera(this.mouse, this.camera);
    // Anything faster than a human can react counts as a miss, not a hit.
    if (elapsed >= MIN_HUMAN_REACTION_MS && this.qdPlayerMs === null && this.ray.intersectObject(this.opp.hitbox, false).length)
      this.qdPlayerMs = elapsed;
  }

  private finishQuickdraw(falseStart: boolean) {
    if (this.qdOver) return;
    this.qdOver = true;
    this.ui.cross.classList.remove("show");
    const res = resolveQuickdraw(
      { falseStart, hitMs: this.qdPlayerMs },
      { falseStart: false, hitMs: this.qdBotMs },
    );
    if (res.winner === null) {
      this.say((t) => [t.bothMissed, t.backToIt], "big");
      this.opp.aim = 0;
      this.opp.sidestep = 0;
      this.vm.raise = 0;
      this.setPhase("intro");
      this.pt = 1.2; // shorter pause
      return;
    }
    if (res.winner === 1) {
      this.opp.aim = 1;
      this.opp.fire();
      const p = new THREE.Vector3();
      this.flashB.at(this.opp.muzzleWorld(p), 0.9);
      this.sfx.gunshot(true);
    }
    const ms = this.qdPlayerMs;
    const sub = (t: Dict) => (falseStart ? t.tooEarly : ms !== null ? t.yourDraw(Math.round(ms)) : t.tooSlow);
    this.endDuel(res.winner, sub);
  }

  // ---------- input ----------
  private onKey = (e: KeyboardEvent) => {
    if (e.repeat) return;
    const k = e.key.toLowerCase();
    if (this.phase === "title" && (k === "enter" || k === " ")) return void (e.preventDefault(), this.startMatch());
    if (k === "r") this.choose("load");
    else if (k === "f") this.choose("shoot");
    else if (k === " ") { e.preventDefault(); this.choose("cover"); }
  };

  private onPointerMove = (e: PointerEvent) => {
    const r = this.renderer.domElement.getBoundingClientRect();
    this.mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.ui.cross.style.transform = `translate(${e.clientX - r.left}px, ${e.clientY - r.top}px)`;
  };

  private onPointerDown = (e: PointerEvent) => {
    this.onPointerMove(e);
    if (this.phase === "choose") this.choose("shoot");
    else if (this.phase === "qdWait") {
      this.vm.fire();
      this.sfx.gunshot();
      this.finishQuickdraw(true);
    } else if (this.phase === "qd" && !this.qdOver) this.quickdrawShot();
  };

  // ---------- loop ----------
  private resize() {
    const w = this.host.clientWidth || 1;
    const h = this.host.clientHeight || 1;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private loop = (now: number) => {
    if (this.disposed) return;
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    if (!this.manual) this.step(dt);
    this.renderer.render(this.scene, this.camera);
    this.raf = requestAnimationFrame(this.loop);
  };

  /** Test hook: stop the real-time clock and advance in fixed steps. */
  debugAdvance(seconds: number) {
    this.manual = true;
    for (let t = 0; t < seconds; t += 1 / 60) this.step(1 / 60);
    this.renderer.render(this.scene, this.camera);
    return this.phase;
  }

  /** Advance the game. */
  step(dt: number) {
    this.pt += dt;
    this.flow(dt);
    const gdt = dt * this.timeScale;
    this.opp.update(gdt);
    this.vm.update(dt);
    this.tumble.update(gdt);
    this.dust.update(gdt);
    this.flashA.update(dt);
    this.flashB.update(dt);
    this.spark.update(dt);
    this.updateCamera(dt);
  }

  private flow(dt: number) {
    const t = this.pt;
    switch (this.phase) {
      case "title":
        this.timeScale = 1;
        break;
      case "intro":
        this.timeScale = 1;
        if (t > 1.8) this.startRound();
        break;
      case "choose": {
        const total = this.decision / 1000;
        const left = Math.max(0, total - t);
        this.ui.timer.style.width = `${(left / total) * 100}%`;
        this.ui.timer.classList.toggle("low", left < 1);
        // his hand creeps as he decides
        if (!this.choice[1]) this.opp.tell = Math.min(1, this.opp.tell + dt * 0.5 * (this.botPlan === "shoot" ? 1 : 0.6));
        if (!this.choice[1] && t >= this.botAt) {
          this.choice[1] = this.botPlan;
          this.ui.oppStatus.textContent = this.t.decided;
          this.ui.oppStatus.className = "hn-opp show ready";
        }
        const sec = Math.floor(t);
        if (sec > this.lastTick) { this.lastTick = sec; this.sfx.tick(); }
        const beatGap = 0.45 + (left / total) * 0.5;
        if (t - this.lastBeat > beatGap) { this.lastBeat = t; this.sfx.heartbeat(0.6 + (1 - left / total) * 0.6); }
        this.fovTarget = 52 - (1 - left / total) * 6;
        const both = this.choice[0] && this.choice[1];
        if ((both && t > Math.min(this.botAt, total) + 0.25) || left <= 0) this.beginReveal();
        break;
      }
      case "reveal": {
        this.timeScale = t < 0.9 ? 0.25 : 1;
        if (t < 0.9 && t - this.lastBeat > 0.42) { this.lastBeat = t; this.sfx.heartbeat(1.2); }
        if (t >= 0.9 && !this.fired) {
          this.fired = true;
          this.applyActions();
        }
        if (t >= 1.15 && this.fired && !this.shotsDone) {
          this.shotsDone = true; // fire once the draw animation is under way
          this.shots();
        }
        if (t > 2.1) {
          const r = this.result!;
          this.m = { ...this.m, ammo: r.ammo, round: this.m.round + 1 };
          this.renderHud();
          if (r.outcome.kind === "hit") return this.endDuel(r.outcome.winner);
          if (r.outcome.kind === "standoff") return this.startQuickdraw();
          const blocked = r.blocked[0] ? (t: Dict) => t.heDucked : r.blocked[1] ? (t: Dict) => t.coverHeld : undefined;
          this.startRound(blocked);
        }
        break;
      }
      case "qdWait":
        this.timeScale = 1;
        if (t - this.lastBeat > 0.38) { this.lastBeat = t; this.sfx.heartbeat(1.3); }
        if (t >= this.qdDelay) {
          this.sfx.bell();
          this.say((t) => [t.draw], "draw");
          this.opp.sidestep = (Math.random() < 0.5 ? -1 : 1) * (0.5 + Math.random() * 0.9);
          this.vm.raise = 1;
          this.ui.cross.classList.add("show");
          this.setPhase("qd");
        }
        break;
      case "qd": {
        const ms = t * 1000;
        if (this.qdBotMs !== null && ms > this.qdBotMs - 150) this.opp.aim = 1;
        this.vm.aimOffset.set(this.mouse.x, this.mouse.y);
        const playerFirst = this.qdPlayerMs !== null && (this.qdBotMs === null || this.qdPlayerMs <= this.qdBotMs);
        const botFirst = this.qdBotMs !== null && ms >= this.qdBotMs && this.qdPlayerMs === null;
        if (playerFirst || botFirst || ms > QUICKDRAW_WINDOW_MS) this.finishQuickdraw(false);
        break;
      }
      case "duelEnd":
        if (this.duelWinner === 0) this.opp.dead = Math.min(1, this.opp.dead + dt * 1.2);
        else this.fall = Math.min(1, this.fall + dt * 1.1);
        if (t > 3.2) {
          this.timeScale = 1;
          this.m = awardDuel(this.m, this.duelWinner);
          this.renderHud();
          const w = matchWinner(this.m);
          if (w === null) this.startDuel();
          else {
            this.setPhase("matchEnd");
            this.say();
            this.renderEnd();
            this.ui.end.classList.add("show");
          }
        }
        break;
      case "matchEnd":
        break;
    }
  }

  private updateCamera(dt: number) {
    const k = 1 - Math.exp(-10 * dt);
    this.eye += (this.eyeTarget - this.eye) * k;
    this.fov += (this.fovTarget - this.fov) * (1 - Math.exp(-4 * dt));
    this.camera.fov = this.fov;
    this.camera.updateProjectionMatrix();
    const f = 1 - Math.pow(1 - this.fall, 2);
    const sway = Math.sin(performance.now() / 1300) * 0.01;
    this.camera.position.set(sway, this.eye - f * 1.1, 0);
    this.camera.lookAt(this.opp.root.position.x * 0.15 + sway, 1.2 - f * 1.5 + (this.eye - EYE) * 0.5, OPP_Z);
    this.camera.rotateZ(f * 0.6);
    this.vm.group.visible = this.fall < 0.3;
  }
}
