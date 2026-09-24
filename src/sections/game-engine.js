// Engine hry „Test disciplíny“: čistá logika bez DOM (dá sa ladiť aj simuláciou mimo prehliadača).
// Kým hráč drží zlatý bod (cenu trhu), je investovaný. Trh sa ho snaží striasť – najviac počas kríz.

export const MONTHS = 240;
export const START = 10000;
export const GRACE = 0.22; // s: ako dlho môže prst „ujsť“ z bodu, kým to znamená predaj
const CASH_RATE = 0.02;
const COUNTDOWN = 3;
const GAP = 0.15; // podiel mesiaca, počas ktorého prebehne skok v krízovom mesiaci

// fázy trhu: 0 pokoj, 1 prepad, 2 odraz, 3 falošný poplach
// rýchlosť času (mesiace za sekundu) – krízy aj odrazy bežia spomalene
const SPEED = [7.2, 2.4, 2.1, 3.2];
// otrasy: interval v sekundách a sila (násobok polomeru úchopu – rovnako ťažké na mobile aj desktope).
// Najsilnejšie sú pri odraze – ako v skutočnosti, najlepšie dni prichádzajú hneď po najhorších.
const JOLT = [
  { every: [2.0, 3.4], mag: [1.1, 1.6] },
  { every: [1.0, 1.6], mag: [1.4, 2.0] },
  { every: [0.42, 0.7], mag: [2.3, 3.2] },
  { every: [0.8, 1.3], mag: [1.5, 2.1] },
];

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gauss(r) {
  let u = 0;
  let v = 0;
  while (u === 0) u = r();
  while (v === 0) v = r();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/* Trh na 20 rokov: rast s náhodnými výkyvmi, bleskový prepad s prudkým odrazom (V),
   medvedí trh s „pascami“ a niekoľko falošných poplachov. Veľké pohyby prichádzajú náhle
   (skok na začiatku mesiaca) – kto reaguje až po poklese, predá na dne a zmešká odraz.
   Preto sa predaj po poklese a návrat po odraze v priemere nevypláca. */
export function makeMarket(seed) {
  for (let attempt = 0; attempt < 800; attempt++) {
    const r = rng((seed + attempt * 7919) >>> 0);
    const ri = (a, b) => a + Math.floor(r() * (b - a + 1));
    const kind = new Uint8Array(MONTHS + 1);
    const drift = new Float64Array(MONTHS + 1).fill(0.0072);
    const vol = new Float64Array(MONTHS + 1).fill(0.036);
    const free = (start, len) => {
      for (let m = start - 5; m < start + len + 5; m++) if (m >= 1 && m <= MONTHS && kind[m]) return false;
      return true;
    };
    const s = 0.9 + r() * 0.4; // sila kríz
    // bleskový prepad a prudký odraz (V)
    const flash = [[1, -0.1 * s, 0.05], [1, -0.14 * s, 0.055], [1, -0.06 * s, 0.05], [2, 0.13 * s, 0.05], [2, 0.08 * s, 0.045], [2, 0.05, 0.04], [2, 0.03, 0.04]];
    // medvedí trh s „pascami“ (krátke odrazy, ktoré nalákajú späť tesne pred ďalším pádom)
    const bear = [
      [1, -0.06 * s, 0.05], [1, -0.07 * s, 0.055], [1, 0.1, 0.05], [1, -0.1 * s, 0.06], [1, -0.06 * s, 0.055],
      [1, 0.09, 0.05], [1, -0.09 * s, 0.055], [1, -0.06 * s, 0.05],
      [2, 0.13, 0.05], [2, 0.07, 0.045], [2, 0.05, 0.04], [2, 0.04, 0.04], [2, 0.03, 0.038],
    ];
    // falošný poplach: pokles hlboký tak akurát na to, aby vystrašil, a hneď späť
    const scare = () => {
      const d = 0.085 + r() * 0.045;
      return [[3, -d * 0.6, 0.04], [3, -d * 0.4, 0.04], [3, d * 0.55, 0.04], [3, d * 0.5, 0.04]];
    };
    let ok = true;
    for (const seq of [bear, flash, scare(), scare(), scare(), scare(), scare()]) {
      let placed = false;
      for (let k = 0; k < 40 && !placed; k++) {
        const st = ri(14, MONTHS - seq.length - 6);
        if (!free(st, seq.length)) continue;
        seq.forEach(([kd, d, v], i) => {
          kind[st + i] = kd;
          drift[st + i] = d;
          vol[st + i] = v;
        });
        placed = true;
      }
      if (!placed) {
        ok = false;
        break;
      }
    }
    if (!ok) continue;
    const lv = new Float64Array(MONTHS + 1);
    lv[0] = 1;
    for (let m = 1; m <= MONTHS; m++) {
      const noise = vol[m] * gauss(r) * (kind[m] ? 0.6 : 1); // v krízach prevažuje zámerný tvar
      lv[m] = lv[m - 1] * Math.exp(drift[m] - (vol[m] * vol[m]) / 2 + noise);
    }
    let peak = 1;
    let maxDd = 0;
    for (let m = 1; m <= MONTHS; m++) {
      peak = Math.max(peak, lv[m]);
      maxDd = Math.max(maxDd, 1 - lv[m] / peak);
    }
    if (lv[MONTHS] < 2.4 || lv[MONTHS] > 6 || maxDd < 0.3 || maxDd > 0.55) continue;
    return { lv, kind, vol };
  }
  return makeMarket(20260924);
}

export class DisciplineGame {
  constructor({ seed = (Math.random() * 2 ** 32) >>> 0, W = 800, H = 400, coarse = false } = {}) {
    this.seed = seed >>> 0;
    this.market = makeMarket(this.seed);
    this.logLv = Array.from(this.market.lv, Math.log);
    // časová os: kedy (v sekundách hry) sa končí každý mesiac
    this.T = new Float64Array(MONTHS + 1);
    for (let m = 1; m <= MONTHS; m++) this.T[m] = this.T[m - 1] + 1 / SPEED[this.market.kind[m]];
    this.duration = this.T[MONTHS];
    this.coarse = coarse;
    this.events = [];
    this.resize(W, H);
    this.reset();
  }

  resize(W, H) {
    this.W = W;
    this.H = H;
    this.minDim = Math.min(W, H);
    this.R = (this.coarse ? 40 : 30) * clamp(this.minDim / 440, 0.85, 1.3);
  }

  reset() {
    this.r = rng(this.seed ^ 0x51ed27);
    this.ph = [this.r() * 6.283, this.r() * 6.283];
    this.phase = 'idle'; // idle | countdown | run | paused | done
    this.t = 0;
    this.m = 0;
    this.clock = 0;
    this.countdown = COUNTDOWN;
    this.holding = false;
    this.slip = 0;
    this.pointer = { x: -1e4, y: -1e4, down: false };
    this.you = START;
    this.hold = START;
    this.monthsIn = 0;
    this.base = this.logLv[0];
    this.view = this.base;
    this.baseY = this.H * 0.5;
    this.spring = { x: 0, y: 0, vx: 0, vy: 0 };
    this.nextJolt = 1.4;
    this.orb = { x: this.W * 0.7, y: this.H * 0.5 };
    this.trail = [];
    this.peak = 1;
    this.dd = 0;
    this.maxDd = 0;
    this.flags = {};
    this.drops = 0;
    this.events.length = 0;
  }

  start() {
    this.reset();
    this.phase = 'countdown';
  }

  pause() {
    if (this.phase !== 'run' && this.phase !== 'countdown') return;
    this.phase = 'paused';
    this.holding = false; // prestávka sa nepočíta ako predaj
    this.slip = 0;
    this.pointer.down = false;
  }

  resume() {
    if (this.phase !== 'paused') return;
    this.phase = 'countdown';
    this.countdown = 2;
  }

  get kind() {
    return this.market.kind[Math.min(MONTHS, Math.floor(this.m) + 1)];
  }

  monthAt(t) {
    const T = this.T;
    let lo = 0;
    let hi = MONTHS;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (T[mid] <= t) lo = mid;
      else hi = mid;
    }
    return Math.min(MONTHS, lo + clamp((t - T[lo]) / (T[lo + 1] - T[lo]), 0, 1));
  }

  logAt(m) {
    const i = Math.min(MONTHS - 1, Math.floor(m));
    let f = m - i;
    // v krízach sa celý mesačný pohyb odohrá hneď na začiatku mesiaca (náhly skok)
    if (this.market.kind[i + 1]) f = Math.min(1, f / GAP);
    return lerp(this.logLv[i], this.logLv[i + 1], f);
  }

  pointerDown(x, y) {
    this.pointer.x = x;
    this.pointer.y = y;
    this.pointer.down = true;
    this.updateGrip(0);
  }

  pointerMove(x, y) {
    this.pointer.x = x;
    this.pointer.y = y;
  }

  pointerUp() {
    this.pointer.down = false;
    this.updateGrip(0);
  }

  // investovaný = stlačené a na bode; krátke „ujdenie“ (GRACE) sa toleruje
  updateGrip(dt) {
    const active = this.phase === 'run' || this.phase === 'countdown';
    if (!active) return;
    const p = this.pointer;
    const d = Math.hypot(p.x - this.orb.x, p.y - this.orb.y);
    if (!this.holding) {
      if (p.down && d <= this.R * 1.15) {
        this.holding = true;
        this.slip = 0;
        this.events.push({ type: 'grab' });
      }
      return;
    }
    if (!p.down) return this.drop('up');
    if (d > this.R) {
      this.slip += dt;
      if (this.slip > GRACE) this.drop('slip');
    } else {
      this.slip = Math.max(0, this.slip - dt * 2);
    }
  }

  drop(reason) {
    this.holding = false;
    this.slip = 0;
    if (this.phase === 'run') {
      this.drops++;
      this.events.push({ type: 'drop', reason });
    }
  }

  tick(dt) {
    dt = Math.min(dt, 0.05);
    if (this.phase === 'idle' || this.phase === 'paused' || this.phase === 'done') return;
    this.clock += dt;
    if (this.phase === 'countdown') {
      this.countdown -= dt;
      if (this.countdown <= 0) {
        this.phase = 'run';
        this.events.push({ type: 'go' });
      }
    } else {
      const t = Math.min(this.duration, this.t + dt);
      const m = this.monthAt(t);
      const dm = m - this.m;
      const base = this.logAt(m);
      this.you *= this.holding ? Math.exp(base - this.base) : Math.exp((CASH_RATE / 12) * dm);
      if (this.holding) this.monthsIn += dm;
      this.t = t;
      this.m = m;
      this.base = base;
      this.hold = START * Math.exp(base - this.logLv[0]);
      this.trackDrawdown();
    }
    this.moveOrb(dt);
    this.updateGrip(dt);
    if (this.phase === 'run') {
      this.trail.push({ t: this.clock, y: this.baseY, held: this.holding });
      if (this.trail.length > 1500) this.trail.splice(0, this.trail.length - 1500);
      if (this.t >= this.duration) this.finish();
    }
  }

  trackDrawdown() {
    const v = Math.exp(this.base - this.logLv[0]);
    if (v > this.peak) this.peak = v;
    const dd = 1 - v / this.peak;
    this.dd = dd;
    this.maxDd = Math.max(this.maxDd, dd);
    const f = this.flags;
    for (const level of [10, 20, 30]) {
      if (dd >= level / 100 && !f[level]) {
        f[level] = true;
        this.events.push({ type: 'dd', level });
      }
    }
    if (f[20] && !f.bottom && dd < this.maxDd - 0.1) {
      f.bottom = true;
      this.events.push({ type: 'bottom' });
    }
    if (dd === 0 && f[10]) {
      this.events.push({ type: 'ath' });
      this.flags = {};
      this.maxDd = 0;
    }
  }

  moveOrb(dt) {
    const { W, H } = this;
    const sp = this.spring;
    // otrasy: trh sa hráča snaží striasť, najviac počas kríz
    if (this.phase === 'run') {
      this.nextJolt -= dt;
      if (this.nextJolt <= 0) {
        const J = JOLT[this.kind];
        const mag = this.R * lerp(J.mag[0], J.mag[1], this.r());
        const ang = this.r() * Math.PI * 2;
        sp.vx += Math.cos(ang) * mag * 17.8; // impulz pružiny: bod odskočí ~o „mag“ a vráti sa
        sp.vy += Math.sin(ang) * mag * 17.8;
        this.nextJolt = lerp(J.every[0], J.every[1], this.r());
        this.events.push({ type: 'jolt', kind: this.kind });
      }
    }
    const steps = Math.max(1, Math.ceil(dt / 0.004));
    const h = dt / steps;
    for (let i = 0; i < steps; i++) {
      sp.vx += (-70 * sp.x - 11 * sp.vx) * h;
      sp.vy += (-70 * sp.y - 11 * sp.vy) * h;
      sp.x += sp.vx * h;
      sp.y += sp.vy * h;
    }
    // cena na ploche: „kamera“ ju dobieha pomaly, takže prudké pohyby sú dobre vidieť
    this.view += (this.base - this.view) * (1 - Math.exp(-dt / 0.55));
    const target = H * 0.5 - (this.base - this.view) * H * 1.45;
    this.baseY += (target - this.baseY) * (1 - Math.exp(-dt / 0.3)); // skoky ceny sa dajú sledovať
    this.baseY = clamp(this.baseY, this.R + 8, H - this.R - 8);
    const volN = this.market.vol[Math.min(MONTHS, Math.floor(this.m) + 1)] / 0.036;
    const wob = 4 * volN * volN * (this.minDim / 440);
    const c = this.clock;
    this.orb.x = clamp(W * 0.7 + sp.x + wob * Math.sin(c * 2.3 + this.ph[0]), this.R, W - this.R);
    this.orb.y = clamp(this.baseY + sp.y + wob * Math.sin(c * 3.1 + this.ph[1]), this.R, H - this.R);
  }

  finish() {
    this.phase = 'done';
    this.holding = false;
    this.events.push({ type: 'end', result: this.result() });
  }

  // hodnotí sa disciplína (čas na trhu); peniaze sú jej dôsledok, v ktorom hrá rolu aj náhoda
  result() {
    const ratio = this.you / this.hold;
    const share = this.monthsIn / Math.max(1e-6, this.m);
    let grade = 'shaken';
    if (share < 0.05) grade = 'aside';
    else if (share >= 0.985 && ratio >= 0.97) grade = 'master';
    else if (share >= 0.92) grade = 'close';
    return { you: this.you, hold: this.hold, ratio, share, grade, drops: this.drops, lucky: ratio > 1.02 };
  }
}
