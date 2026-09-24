// Generatívny zvuk (Web Audio API): ambientný podklad a zvukové efekty. Bez zvukových súborov.
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

// D mol: Dm9 – B♭maj9 – Fmaj9 – C6/9 (bas, potom hlasy)
const CHORDS = [
  [38, 57, 60, 64, 65],
  [34, 53, 57, 60, 62],
  [41, 57, 60, 64, 67],
  [36, 55, 62, 64, 69],
];
const BELLS = [74, 77, 79, 81, 84, 86];
const CHORD_LEN = 8;

function impulse(ctx, seconds, decay) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
  }
  return buf;
}

function noiseBuffer(ctx) {
  const len = ctx.sampleRate * 2;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return buf;
}

export class Sound {
  constructor() {
    this.on = false;
    this.ctx = null;
    this.depth = 0;
    this.nextChord = 0;
    this.chordIndex = 0;
    this.nextBell = 0;
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden) this.ctx.suspend();
      else if (this.on) this.ctx.resume();
    });
  }

  build(ctx = new (window.AudioContext || window.webkitAudioContext)()) {
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.ratio.value = 3;
    comp.attack.value = 0.01;
    comp.release.value = 0.3;
    this.master.connect(comp).connect(ctx.destination);

    this.reverb = ctx.createConvolver();
    this.reverb.buffer = impulse(ctx, 4.5, 2.6);
    const rev = ctx.createGain();
    rev.gain.value = 0.5;
    this.reverb.connect(rev).connect(this.master);

    this.music = ctx.createGain();
    this.music.gain.value = 0.78;
    this.filter = ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = 800;
    this.filter.Q.value = 0.5;
    this.music.connect(this.filter);
    this.filter.connect(this.master);
    this.filter.connect(this.reverb);

    this.delay = ctx.createDelay(1.5);
    this.delay.delayTime.value = 0.42;
    const fb = ctx.createGain();
    fb.gain.value = 0.36;
    const dl = ctx.createBiquadFilter();
    dl.type = 'lowpass';
    dl.frequency.value = 2600;
    this.delay.connect(dl).connect(fb).connect(this.delay);
    dl.connect(this.reverb);
    dl.connect(this.master);
    this.bells = ctx.createGain();
    this.bells.gain.value = 0.26;
    this.bells.connect(this.master);
    this.bells.connect(this.delay);

    this.fx = ctx.createGain();
    this.fx.gain.value = 0.85;
    this.fx.connect(this.master);
    const send = ctx.createGain();
    send.gain.value = 0.45;
    this.fx.connect(send).connect(this.reverb);
    this.noise = noiseBuffer(ctx);
  }

  async toggle() {
    if (this.on) this.disable();
    else await this.enable();
    return this.on;
  }

  async enable() {
    if (!this.ctx) this.build();
    await this.ctx.resume();
    this.on = true;
    const t = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(t);
    this.master.gain.setValueAtTime(this.master.gain.value, t);
    this.master.gain.linearRampToValueAtTime(0.9, t + 1.8);
    this.nextChord = t + 0.05;
    this.nextBell = t + 2.5;
    if (!this.timer) this.timer = setInterval(() => this.schedule(), 400);
    this.schedule();
  }

  disable() {
    this.on = false;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(t);
    this.master.gain.setValueAtTime(this.master.gain.value, t);
    this.master.gain.linearRampToValueAtTime(0, t + 0.6);
    clearInterval(this.timer);
    this.timer = null;
    setTimeout(() => {
      if (!this.on && this.ctx) this.ctx.suspend();
    }, 900);
  }

  setDepth(d) {
    this.depth = d;
    if (!this.on || !this.ctx) return;
    this.filter.frequency.setTargetAtTime(650 + d * 1900, this.ctx.currentTime, 0.4);
  }

  /* plánovač hudby s predstihom */
  schedule() {
    if (!this.on) return;
    const ctx = this.ctx;
    const ahead = ctx.currentTime + 1.2;
    while (this.nextChord < ahead) {
      this.playChord(CHORDS[this.chordIndex % CHORDS.length], this.nextChord);
      this.chordIndex++;
      this.nextChord += CHORD_LEN;
    }
    while (this.nextBell < ahead) {
      this.playBell(BELLS[Math.floor(Math.random() * BELLS.length)], this.nextBell, 0.05 + Math.random() * 0.03);
      this.nextBell += 2.2 + Math.random() * 3.4;
    }
  }

  playChord(notes, t) {
    const ctx = this.ctx;
    const dur = CHORD_LEN + 4;
    notes.forEach((m, i) => {
      const bass = i === 0;
      const peak = bass ? 0.07 : 0.032;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(peak, t + 3);
      g.gain.setValueAtTime(peak, t + CHORD_LEN - 1);
      g.gain.linearRampToValueAtTime(0, t + dur);
      g.connect(this.music);
      const types = bass ? ['sine'] : ['triangle', 'sine'];
      types.forEach((type, k) => {
        const o = ctx.createOscillator();
        o.type = type;
        o.frequency.value = hz(m);
        o.detune.value = k ? 7 : -4;
        o.connect(g);
        o.start(t);
        o.stop(t + dur + 0.1);
      });
    });
  }

  playBell(m, t, peak = 0.06) {
    const ctx = this.ctx;
    [1, 2, 3.01].forEach((mult, k) => {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = hz(m) * mult;
      const g = ctx.createGain();
      const p = peak * [1, 0.22, 0.07][k];
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(p, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 2.8 / (k + 1));
      o.connect(g).connect(this.bells);
      o.start(t);
      o.stop(t + 3);
    });
  }

  tone({ f0, f1 = f0, dur = 0.2, type = 'sine', peak = 0.2, attack = 0.005, dest = this.fx, at = 0 }) {
    const ctx = this.ctx;
    const t = ctx.currentTime + at;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  noiseBurst({ dur = 0.8, f0 = 400, f1 = 2400, q = 1.2, peak = 0.16, type = 'bandpass', at = 0 }) {
    const ctx = this.ctx;
    const t = ctx.currentTime + at;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.8);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + dur * 0.35);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.fx);
    src.start(t);
    src.stop(t + dur + 0.05);
  }

  cue(name) {
    if (!this.on || !this.ctx) return;
    switch (name) {
      case 'whoosh':
        this.noiseBurst({ dur: 1.1, f0: 300, f1: 2800, q: 1.4, peak: 0.12 });
        break;
      case 'snap':
        [81, 86, 89].forEach((m, i) => this.playBell(m, this.ctx.currentTime + i * 0.05, 0.07));
        this.tone({ f0: 73, f1: 55, dur: 0.9, peak: 0.25 });
        break;
      case 'boom':
        this.tone({ f0: 72, f1: 30, dur: 1.8, peak: 0.55, attack: 0.01 });
        this.noiseBurst({ dur: 1.2, f0: 900, f1: 120, q: 0.7, peak: 0.22, type: 'lowpass' });
        break;
      case 'tick':
        this.tone({ f0: 2100, dur: 0.03, peak: 0.03 });
        break;
      case 'heartbeat':
        this.tone({ f0: 58, f1: 44, dur: 0.16, peak: 0.45, attack: 0.004 });
        this.tone({ f0: 55, f1: 42, dur: 0.14, peak: 0.32, attack: 0.004, at: 0.22 });
        break;
      case 'crash':
        this.noiseBurst({ dur: 1.0, f0: 1800, f1: 160, q: 0.8, peak: 0.2, type: 'lowpass' });
        this.tone({ f0: 220, f1: 70, dur: 1.0, type: 'sawtooth', peak: 0.06 });
        break;
      case 'sell':
        this.tone({ f0: 660, f1: 392, dur: 0.22, type: 'triangle', peak: 0.12 });
        break;
      case 'buy':
        this.tone({ f0: 392, f1: 660, dur: 0.22, type: 'triangle', peak: 0.12 });
        break;
      case 'start':
        [62, 69, 74].forEach((m, i) => this.playBell(m, this.ctx.currentTime + i * 0.08, 0.06));
        break;
      case 'chime':
        [74, 77, 81, 86].forEach((m, i) => this.playBell(m, this.ctx.currentTime + i * 0.11, 0.08));
        break;
      default:
    }
  }
}

export function initSoundToggle(sound) {
  const buttons = Array.from(document.querySelectorAll('.sound-toggle'));
  buttons.forEach((btn) =>
    btn.addEventListener('click', async () => {
      const on = await sound.toggle();
      buttons.forEach((b) => {
        b.setAttribute('aria-pressed', String(on));
        b.setAttribute('aria-label', on ? 'Vypnúť zvuk' : 'Zapnúť zvuk');
      });
      if (on) sound.cue('snap');
    }),
  );
}
