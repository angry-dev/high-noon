/** Damped spring for snappy, slightly overshooting motion. Sub-steps keep it stable at low frame rates. */
export class Spring {
  x: number;
  v = 0;
  constructor(
    public k = 300,
    public d = 24,
    x = 0,
  ) {
    this.x = x;
  }
  step(target: number, dt: number) {
    const n = Math.max(1, Math.ceil(dt / (1 / 120)));
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      this.v += ((target - this.x) * this.k - this.v * this.d) * h;
      this.x += this.v * h;
    }
    return this.x;
  }
  kick(v: number) {
    this.v += v;
  }
  set(x: number) {
    this.x = x;
    this.v = 0;
  }
}

export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
/** 0..1 progress of t inside [a, b] */
export const seg = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
export const easeOut = (x: number) => 1 - Math.pow(1 - x, 3);
export const easeIn = (x: number) => x * x * x;
export const easeInOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
