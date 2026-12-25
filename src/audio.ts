/** Everything you hear is synthesised live, so it can follow the run. */
export class Sound {
  private c?: AudioContext; private out!: GainNode; private music!: GainNode; private lp!: BiquadFilterNode; private fx!: GainNode; private noise!: AudioBuffer;
  private rainG!: GainNode; private windG!: GainNode; private next = 0; private i = 0; private rev!: ConvolverNode;
  heat = 0; day = false; rush = false; playing = false;
  muted = false;

  start() {
    if (this.c) { void this.c.resume(); return; }
    const c = (this.c = new AudioContext()); const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; comp.connect(c.destination);
    this.out = c.createGain(); this.out.gain.value = this.muted ? 0 : 0.8; this.out.connect(comp);
    this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 900; this.music = c.createGain(); this.music.gain.value = 0.55; this.music.connect(this.lp).connect(this.out);
    this.fx = c.createGain(); this.fx.gain.value = 0.9; this.fx.connect(this.out);
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const ir = c.createBuffer(2, c.sampleRate * 1.6, c.sampleRate); for (let k = 0; k < 2; k++) { const a = ir.getChannelData(k); for (let i = 0; i < a.length; i++) a[i] = (Math.random() * 2 - 1) * (1 - i / a.length) ** 3; }
    this.rev = c.createConvolver(); this.rev.buffer = ir; const rg = c.createGain(); rg.gain.value = 0.28; this.rev.connect(rg).connect(this.lp);
    this.rainG = this.bed('highpass', 2500); this.windG = this.bed('bandpass', 500);
    this.next = c.currentTime + 0.05;
  }
  private bed(t: BiquadFilterType, f: number) { const c = this.c!, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; s.loop = true; b.type = t; b.frequency.value = f; g.gain.value = 0; s.connect(b).connect(g).connect(this.out); s.start(); return g; }
  mute(m: boolean) { this.muted = m; if (this.c) this.out.gain.setTargetAtTime(m ? 0 : 0.8, this.c.currentTime, 0.03); }
  suspend(p: boolean) { if (this.c) void (p ? this.c.suspend() : this.c.resume()); }

  private env(t: number, a: number, dur: number, to: AudioNode = this.fx) { const g = this.c!.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(a, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); g.connect(to); return g; }
  private osc(t: number, type: OscillatorType, f0: number, f1: number, a: number, dur: number, to?: AudioNode) { const o = this.c!.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur); o.connect(this.env(t, a, dur, to)); o.start(t); o.stop(t + dur + 0.02); }
  private hiss(t: number, type: BiquadFilterType, f0: number, f1: number, a: number, dur: number, to?: AudioNode, pan = 0) {
    const c = this.c!, s = c.createBufferSource(), b = c.createBiquadFilter(), p = c.createStereoPanner(); s.buffer = this.noise; b.type = type; b.Q.value = 1.2; b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(f1, t + dur); p.pan.value = pan;
    s.connect(b).connect(p).connect(this.env(t, a, dur, to)); s.start(t, Math.random()); s.stop(t + dur + 0.02);
  }
  /** Struck-metal pluck: the gamelan colour in the synthwave. */
  private bell(t: number, f: number, a: number) { this.osc(t, 'sine', f, f, a, 0.5, this.music); this.osc(t, 'sine', f * 2.76, f * 2.76, a * 0.4, 0.22, this.music); this.osc(t, 'triangle', f, f, a * 0.5, 0.6, this.rev); }

  tick(o: { slow: number; rain: number; speed: number }) {
    const c = this.c; if (!c || c.state !== 'running') return; const t = c.currentTime;
    this.lp.frequency.setTargetAtTime(!this.playing ? 750 : o.slow > 0.1 ? 420 : this.rush ? 18000 : 5200 + this.heat * 9000, t, 0.07);
    this.rainG.gain.setTargetAtTime(o.rain * 0.13, t, 0.4); this.windG.gain.setTargetAtTime(this.playing ? 0.02 + o.speed * 0.13 : 0.015, t, 0.2);
    if (this.next < t - 0.3) this.next = t + 0.05;
    while (this.next < t + 0.14) { this.beat(this.next, this.i++); this.next += 60 / (this.playing ? 142 + this.heat * 14 : 96) / 4; }
  }
  private beat(t: number, i: number) {
    const s = i % 16, bar = Math.floor(i / 16), root = (this.day ? [38, 43, 35, 45] : [38, 38, 34, 36])[Math.floor(bar / 2) % 4], hz = (n: number) => 440 * 2 ** ((n - 69) / 12), on = this.playing, h = this.heat, m = this.music;
    if (on ? s % 4 === 0 : s === 0) { this.osc(t, 'sine', 165, 42, 0.95, 0.2, m); this.hiss(t, 'highpass', 3000, 2000, 0.12, 0.02, m); }
    if (on && s % 8 === 4) { this.hiss(t, 'bandpass', 1900, 1300, 0.6, 0.15, m); this.hiss(t, 'highpass', 5000, 4000, 0.14, 0.2, this.rev); }
    if (on && (s % 4 === 2 || h > 0.25)) this.hiss(t, 'highpass', 8500, 8000, s % 4 === 2 ? 0.2 : 0.075, s % 4 === 2 ? 0.07 : 0.03, m);
    const off = [0, 0, 12, 0, 0, 12, 0, 7, 0, 0, 12, 0, 10, 0, 7, 12][s];
    if (on ? s % 4 !== 0 : s % 8 === 0) { const c = this.c!, o = c.createOscillator(), b = c.createBiquadFilter(); o.type = 'sawtooth'; o.frequency.value = hz(root + (on ? off : 0)); b.type = 'lowpass'; b.Q.value = 7; b.frequency.setValueAtTime(on ? 700 + h * 1500 : 260, t); b.frequency.exponentialRampToValueAtTime(130, t + 0.16); o.connect(b).connect(this.env(t, 0.42, on ? 0.17 : 0.8, m)); o.start(t); o.stop(t + 1); }
    const scale = this.day ? [0, 2, 4, 7, 9, 12, 14, 16] : [0, 1, 3, 7, 8, 12, 13, 15]; // sunny pentatonic, or pelog after dark
    const mel = [[7, -1, 5, -1, 4, -1, 3, 5, -1, 4, -1, 3, 1, -1, 0, -1], [5, -1, 5, 7, -1, 5, -1, 4, 3, -1, 4, -1, 5, -1, -1, -1]][bar % 2][s];
    if (mel >= 0 && (!on ? s % 4 === 0 : bar % 8 > 1 || h > 0.4)) this.bell(t, hz(62 + scale[mel]), on ? 0.16 : 0.1);
    if (this.rush) this.osc(t, 'square', hz(root + 24 + (this.day ? [0, 7, 12, 16] : [0, 7, 12, 15])[i % 4]), hz(root + 24 + (this.day ? [0, 7, 12, 16] : [0, 7, 12, 15])[i % 4]), 0.1, 0.1, m);
    if (s === 0 && bar % 2 === 0) for (const n of this.day ? [0, 7, 12, 16] : [0, 7, 12, 15]) for (const dt of [-5, 6]) { const o = this.c!.createOscillator(); o.type = 'sawtooth'; o.detune.value = dt; o.frequency.value = hz(root + 12 + n); const g = this.c!.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.022, t + 0.4); g.gain.linearRampToValueAtTime(0, t + (on ? 3.3 : 4.8)); o.connect(g); g.connect(m); g.connect(this.rev); o.start(t); o.stop(t + 5); }
  }

  play(n: 'step' | 'chip' | 'egg' | 'sniff' | 'finish' | 'jump' | 'land' | 'slide' | 'lane' | 'bump' | 'near' | 'rush' | 'smash' | 'crash' | 'power' | 'thunder' | 'ui' | 'district', pan = 0, k = 1) {
    if (!this.c || this.c.state !== 'running') return; const t = this.c.currentTime;
    switch (n) {
      case 'step': this.hiss(t, 'lowpass', 900 + Math.random() * 300, 200, 0.2 * k, 0.07, this.fx, pan * 0.4); break;
      case 'chip': { const f = 988 * 2 ** (([0, 2, 4, 7, 9][k % 5] + 12 * Math.floor(k / 5)) / 12); this.osc(t, 'triangle', f, f, 0.15, 0.1); this.osc(t, 'sine', f * 2, f * 2, 0.05, 0.07); break; } // each chip in a line rings a step higher
      case 'egg': [0, 4, 7, 12, 16, 19, 24].forEach((n, i) => { const f = 587 * 2 ** (n / 12); this.osc(t + i * 0.055, 'triangle', f, f, 0.24, 0.3); this.osc(t + i * 0.055, 'sine', f * 2.76, f * 2.76, 0.07, 0.2); }); break;
      case 'sniff': [19, 24, 21].forEach((n, i) => { const f = 587 * 2 ** (n / 12); this.osc(t + i * 0.09, 'sine', f, f, 0.11, 0.35); }); break;
      case 'finish': [0, 4, 7, 12, 7, 12, 16].forEach((n, i) => { const f = 294 * 2 ** (n / 12); for (const [m, a] of [[1, 0.16], [2, 0.12]]) this.osc(t + i * 0.13, 'sawtooth', f * m, f * m, a, i > 5 ? 1.3 : 0.22); }); this.hiss(t, 'bandpass', 900, 1400, 0.9, 3.6); break;
      case 'jump': this.hiss(t, 'bandpass', 500, 1700, 0.3, 0.2); this.osc(t, 'sine', 210, 420, 0.1, 0.12); break;
      case 'land': this.osc(t, 'sine', 120, 45, 0.5, 0.12); this.hiss(t, 'lowpass', 1200, 200, 0.35, 0.1); break;
      case 'slide': this.hiss(t, 'bandpass', 2600, 700, 0.42, 0.5); break;
      case 'lane': this.hiss(t, 'bandpass', 900, 1900, 0.2, 0.12); break;
      case 'bump': this.osc(t, 'square', 150, 50, 0.4, 0.15); this.hiss(t, 'lowpass', 2000, 200, 0.7, 0.16); break;
      case 'near': this.hiss(t, 'bandpass', 2600, 350, 0.85, 0.42, this.fx, pan); this.osc(t, 'sawtooth', 420, 250, 0.1, 0.4); break;
      case 'power': [0, 4, 7, 12].forEach((s, i) => this.osc(t + i * 0.05, 'square', 520 * 2 ** (s / 12), 520 * 2 ** (s / 12), 0.1, 0.16)); break;
      case 'rush': this.osc(t, 'sawtooth', 90, 1500, 0.24, 0.55); this.hiss(t, 'bandpass', 300, 7000, 0.6, 0.6); this.osc(t + 0.5, 'sine', 130, 32, 1, 0.8); break;
      case 'smash': this.osc(t, 'sine', 150, 34, 0.9, 0.3); this.hiss(t, 'lowpass', 6000, 300, 0.9, 0.35, this.fx, pan); for (let i = 0; i < 4; i++) this.osc(t + Math.random() * 0.12, 'square', 900 + Math.random() * 2400, 500, 0.05, 0.12); break;
      case 'crash': this.osc(t, 'sine', 130, 25, 1, 0.9); this.hiss(t, 'lowpass', 5000, 90, 1, 0.8); for (let i = 0; i < 8; i++) this.osc(t + Math.random() * 0.3, 'square', 700 + Math.random() * 2600, 400, 0.05, 0.2); break;
      case 'thunder': this.hiss(t, 'lowpass', 420, 50, 0.8, 1.9); break;
      case 'district': this.osc(t, 'sine', 65, 40, 0.8, 1.2); this.bell(t, 587, 0.3); this.bell(t + 0.12, 880, 0.26); break;
      case 'ui': this.osc(t, 'triangle', 700, 900, 0.16, 0.08); break;
    }
  }
}
