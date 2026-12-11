// All sound is synthesized with WebAudio: no audio files to load.

export class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private wind: GainNode | null = null;
  private noise: AudioBuffer | null = null;

  /** Must be called from a user gesture. */
  start() {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0.8;
    this.master.connect(ctx.destination);

    const len = ctx.sampleRate * 2;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

    // Desert wind: looping filtered noise with a slow swell.
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 500;
    bp.Q.value = 0.6;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.08;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 250;
    lfo.connect(lfoGain).connect(bp.frequency);
    this.wind = ctx.createGain();
    this.wind.gain.value = 0.05;
    src.connect(bp).connect(this.wind).connect(this.master);
    src.start();
    lfo.start();
  }

  private get ok() {
    return this.ctx && this.master && this.noise;
  }

  setWind(v: number) {
    if (this.ctx && this.wind) this.wind.gain.setTargetAtTime(v, this.ctx.currentTime, 0.4);
  }

  private burst(dur: number, freq: number, gain: number, type: BiquadFilterType = "lowpass", sweepTo?: number, delay = 0) {
    if (!this.ok) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime + delay;
    const s = ctx.createBufferSource();
    s.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.master!);
    s.start(t, Math.random());
    s.stop(t + dur + 0.05);
  }

  private tone(freq: number, dur: number, gain: number, type: OscillatorType = "sine", delay = 0, slideTo?: number) {
    if (!this.ok) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master!);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  heartbeat(intensity = 1) {
    this.tone(55, 0.18, 0.55 * intensity, "sine", 0, 38);
    this.tone(50, 0.2, 0.4 * intensity, "sine", 0.22, 34);
  }

  gunshot(distant = false) {
    const k = distant ? 0.55 : 1;
    this.burst(0.05, 6000, 0.9 * k, "highpass");
    this.burst(0.5, 2500, 0.8 * k, "lowpass", 120);
    this.tone(90, 0.35, 0.6 * k, "triangle", 0, 40);
    // echo off the buildings
    this.burst(0.6, 900, 0.18 * k, "lowpass", 100, 0.18);
    this.burst(0.7, 600, 0.09 * k, "lowpass", 80, 0.42);
  }

  dryFire() {
    this.burst(0.03, 3500, 0.4, "bandpass");
  }

  load() {
    this.burst(0.03, 4000, 0.35, "bandpass", undefined, 0);
    this.burst(0.03, 3000, 0.3, "bandpass", undefined, 0.09);
    this.tone(1800, 0.04, 0.05, "square", 0.16);
    this.burst(0.05, 2200, 0.35, "bandpass", undefined, 0.2);
  }

  cover() {
    this.burst(0.25, 500, 0.35, "lowpass", 120);
  }

  ricochet() {
    this.tone(2400, 0.35, 0.12, "sine", 0.02, 900);
    this.burst(0.15, 1500, 0.4, "bandpass");
  }

  /** Hammer cocked: a choice is locked in. */
  lock() {
    this.burst(0.04, 2500, 0.45, "bandpass");
    this.tone(320, 0.06, 0.12, "square", 0.04);
  }

  tick() {
    this.tone(1200, 0.03, 0.06, "square");
  }

  bell() {
    for (const [f, g] of [[660, 0.4], [1320, 0.15], [1990, 0.08]] as const) this.tone(f, 1.6, g, "sine");
  }

  sting(win: boolean) {
    const notes = win ? [392, 494, 587, 784] : [392, 370, 311, 262];
    notes.forEach((f, i) => this.tone(f, 0.7, 0.12, "triangle", i * 0.16));
  }
}
