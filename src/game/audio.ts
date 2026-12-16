// Fully synthesised sound — no audio files, so the game works offline from a
// single HTML file. Shots from other players are panned and muffled by distance.
export class SoundBank {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  volume = .85;

  init() {
    if (this.ctx) { this.ctx.resume().catch(() => {}); return; }
    try {
      this.ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    } catch { return; }
    const c = this.ctx;
    this.master = c.createGain(); this.master.gain.value = this.volume;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 6;
    this.master.connect(comp); comp.connect(c.destination);
    const len = c.sampleRate * 2;
    this.noise = c.createBuffer(1, len, c.sampleRate);
    const d = this.noise.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + .02 * w) / 1.02; d[i] = w * .72 + last * 1.4; }
    this.wind();
  }
  setVolume(v: number) { this.volume = v; if (this.master && this.ctx) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, .05); }
  close() { this.ctx?.close().catch(() => {}); this.ctx = null; }

  private out(pan = 0) {
    const c = this.ctx!;
    if (!pan || !c.createStereoPanner) return this.master!;
    const p = c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); p.connect(this.master!); return p;
  }
  private burst(dur: number, freq: number, gain: number, type: BiquadFilterType = 'lowpass', at = 0, pan = 0, q = .7) {
    if (!this.ctx || !this.noise) return;
    const c = this.ctx, t = c.currentTime + at;
    const src = c.createBufferSource(); src.buffer = this.noise;
    src.playbackRate.value = .85 + Math.random() * .3;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = c.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.out(pan));
    src.start(t, Math.random() * 1.2, dur + .05);
  }
  private tone(freq: number, end: number, dur: number, gain: number, type: OscillatorType = 'sine', at = 0, pan = 0) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime + at;
    const o = c.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, end), t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(g); g.connect(this.out(pan)); o.start(t); o.stop(t + dur + .05);
  }
  private wind() {
    if (!this.ctx || !this.noise) return;
    const c = this.ctx;
    const src = c.createBufferSource(); src.buffer = this.noise; src.loop = true;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 320;
    const g = c.createGain(); g.gain.value = .016;
    const lfo = c.createOscillator(); lfo.frequency.value = .07;
    const lg = c.createGain(); lg.gain.value = .009;
    lfo.connect(lg); lg.connect(g.gain);
    src.connect(f); f.connect(g); g.connect(this.master!);
    src.start(); lfo.start();
  }

  /** dist 0 = your own gun. */
  shot(caliber: number, suppressed = false, dist = 0, pan = 0) {
    if (!this.ctx) return;
    const att = dist === 0 ? 1 : Math.max(0, 1 - dist / 62) ** 1.6;
    if (att < .02) return;
    const muffle = dist === 0 ? 1 : Math.max(.22, 1 - dist / 70);
    if (suppressed) {
      this.burst(.10, 1400 * muffle, .5 * att, 'lowpass', 0, pan, 1.4);
      this.tone(190, 70, .10, .28 * att, 'triangle', 0, pan);
      this.burst(.035, 5000 * muffle, .12 * att, 'bandpass', .012, pan, 2);
      return;
    }
    this.burst(.05, 7500 * muffle, .9 * att, 'highpass', 0, pan);                       // crack
    this.burst(.16 + caliber * .22, (900 + caliber * 700) * muffle, (0.7 + caliber * .6) * att, 'lowpass', 0, pan);
    this.tone(130 - caliber * 45, 42, .18 + caliber * .16, (.5 + caliber * .5) * att, 'sine', 0, pan); // body
    if (dist > 8) this.burst(.5, 500, .16 * att, 'lowpass', .06, pan);                // echo off the walls
    if (dist === 0) this.burst(.03, 3200, .10, 'bandpass', .035, 0, 4);               // action cycling
  }
  dry() { this.burst(.04, 2600, .2, 'bandpass', 0, 0, 6); }
  reload(dur: number) {
    this.burst(.05, 1800, .25, 'bandpass', .05, 0, 3);
    this.burst(.08, 700, .2, 'lowpass', .18);
    this.burst(.05, 2200, .3, 'bandpass', dur * .55, 0, 3);
    this.burst(.06, 1200, .35, 'bandpass', dur * .82, 0, 2);
    this.tone(180, 90, .08, .18, 'triangle', dur * .82);
    this.burst(.05, 3000, .28, 'bandpass', dur * .95, 0, 5);
  }
  draw() { this.burst(.06, 1500, .16, 'bandpass', .02, 0, 2); this.burst(.05, 2600, .14, 'bandpass', .14, 0, 4); }
  step(run = true) { this.burst(.07, 420, run ? .10 : .05, 'lowpass'); }
  land() { this.burst(.12, 300, .22, 'lowpass'); this.tone(80, 45, .12, .15); }
  jump() { this.burst(.06, 600, .07, 'lowpass'); }
  hit(head = false) { this.tone(head ? 1900 : 1250, head ? 1500 : 1000, .07, .16, 'square'); }
  kill(head = false) {
    this.tone(880, 880, .09, .13, 'triangle');
    this.tone(head ? 1760 : 1318, head ? 1760 : 1318, .16, .13, 'triangle', .06);
  }
  hurt() { this.tone(150, 70, .14, .25, 'sawtooth'); this.burst(.08, 500, .18, 'lowpass'); }
  explosion(dist = 0, pan = 0) {
    const att = Math.max(.12, 1 - dist / 70);
    this.burst(1.1, 260, 1.2 * att, 'lowpass', 0, pan);
    this.burst(.3, 2400, .5 * att, 'lowpass', 0, pan);
    this.tone(90, 28, 1.0, .9 * att, 'sine', 0, pan);
    this.burst(1.6, 140, .3 * att, 'lowpass', .15, pan);
  }
  smokePop() { this.burst(.18, 900, .3, 'lowpass'); this.burst(1.2, 2400, .05, 'highpass', .05); }
  beep(fast = false) { this.tone(fast ? 2100 : 1560, fast ? 2100 : 1560, .07, .14, 'square'); }
  plant() { [0, .12, .24].forEach((t, i) => this.tone(1200 + i * 300, 1200 + i * 300, .09, .14, 'square', t)); }
  roundWin() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, f, .34, .12, 'triangle', i * .1)); }
  roundLose() { [392, 330, 262].forEach((f, i) => this.tone(f, f, .4, .12, 'triangle', i * .13)); }
  click() { this.tone(1400, 1100, .05, .08, 'square'); }
}
