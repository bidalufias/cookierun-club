import club from './assets/audio/club.mp3';
import butterdash from './assets/audio/butterdash.mp3';
import tart from './assets/audio/tart.mp3';
import street from './assets/audio/street.wav';

const files = { club, butterdash, tart, street };
type Clip = keyof typeof files;
type Track = Exclude<Clip, 'street'>;
type Cue = 'step' | 'chip' | 'extra' | 'egg' | 'sniff' | 'finish' | 'closed' | 'jump' |
  'land' | 'slide' | 'lane' | 'bump' | 'near' | 'rush' | 'rushEnd' | 'smash' | 'crash' |
  'helmet' | 'teh' | 'magnet' | 'shield' | 'thunder' | 'ui' | 'back' | 'confirm' | 'turn' |
  'trip' | 'gravelFall' | 'clearGap' | 'rushGap' | 'guardGap' |
  'page' | 'district' | 'pause' | 'count' | 'go' | 'warning' | 'record';

// Offsets and durations in seconds. The PCM bank has no encoder padding. Keep the
// front of each transient within a few milliseconds of the animation event.
const cuts = {
  toeL:[.023,.155], toeR:[.215,.141], heelL:[.386,.148], heelR:[.560,.152],
  push:[.724,.248], spring:[.972,.360], dodge:[1.332,.340], tap:[1.687,.145],
  boost:[1.832,1.10], skid:[2.932,.580], brush:[3.512,.320],
  grit:[3.832,.60], gravel:[4.432,.84]
} as const;
const trackFor = (id:string):Track => id === '5' ? 'tart' : 'butterdash';
const clamp = (x:number) => Math.max(-1, Math.min(1,x));

/** One context for the entire app. The music uses its own sample clock, even
 * on a static panel or in the standalone Cookie Book with no renderer. */
export class Sound {
  private c?: AudioContext;
  private out!: GainNode;
  private music!: GainNode;
  private lp!: BiquadFilterNode;
  private fx!: GainNode;
  private noise!: AudioBuffer;
  private rainG!: GainNode;
  private windG!: GainNode;
  private hidden = false;
  private clubUnavailable = false;
  private paused = false;
  private started = false;
  private buffers = new Map<Clip, AudioBuffer>();
  private pending = new Map<Clip, AbortController>();
  private selected?: Track;
  private wanted: Track = 'club';
  private active?: {track:Track, source:AudioBufferSourceNode, level:GainNode};
  private shoe = 0;
  private lastStep = -1;
  private lastChip = -1;
  private previousSecond = 11;
  private duckUntil = 0;
  private sliding?: AudioBufferSourceNode;
  day = false;
  rush = false;
  muted = false;
  onChange?: () => void;
  get enabled() { return !this.muted && this.c?.state === 'running'; }

  start() {
    this.started = true;
    if (this.muted || this.hidden) return;
    if (!this.c) {
      try {
        this.init();
      } catch {
        // Playback may be unavailable in an embedded view. Never block a race.
        this.dispose();
        return;
      }
      this.prepare();
    }
    // Retry within the input event itself, including after a phone interruption.
    if (this.c && this.c.state !== 'running') void this.c.resume().catch(()=>{});
  }

  private dispose() {
    void this.c?.close().catch(()=>{});
    this.c = undefined;
  }

  private init() {
    const c = this.c = new AudioContext({latencyHint:'interactive'});
    c.onstatechange = () => this.onChange?.();
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -10;
    comp.knee.value = 9;
    comp.attack.value = .003;
    comp.release.value = .16;
    comp.ratio.value = 6;
    comp.connect(c.destination);
    this.out = c.createGain();
    this.out.gain.value = .86;
    this.out.connect(comp);
    this.lp = c.createBiquadFilter();
    this.lp.type = 'lowpass';
    this.lp.frequency.value = 19500;
    this.music = c.createGain();
    this.music.connect(this.lp).connect(this.out);
    this.fx = c.createGain();
    this.fx.connect(this.out);
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i=0; i<data.length; i++) data[i] = Math.random() * 2 - 1;
    this.rainG = this.bed('highpass', 2700);
    this.windG = this.bed('bandpass', 520);
  }

  private bed(type:BiquadFilterType, frequency:number) {
    const c = this.c!, src = c.createBufferSource(), b = c.createBiquadFilter(), level = c.createGain();
    src.buffer = this.noise;
    src.loop = true;
    b.type = type;
    b.frequency.value = frequency;
    level.gain.value = 0;
    src.connect(b).connect(level).connect(this.out);
    src.start();
    return level;
  }

  private async load(key:Clip) {
    const c = this.c;
    if (!c || this.buffers.has(key) || this.pending.has(key)) return;
    const controller = new AbortController();
    this.pending.set(key, controller);
    try {
      const response = await fetch(files[key], {signal:controller.signal});
      if (!response.ok) throw new Error('Audio unavailable');
      const data = await response.arrayBuffer();
      if (controller.signal.aborted) return;
      const buffer = await c.decodeAudioData(data);
      if (controller.signal.aborted) return;
      this.buffers.set(key, buffer);
      if (key==='club') this.clubUnavailable=false;
      this.transition();
    } catch {
      // Keep the current loop and synthetic cues intact on a slow or lost
      // connection. Retry missing clips at the next scene change or reconnect.
      if (key==='club') {
        this.clubUnavailable=true;
        this.transition();
      }
    } finally {
      if (this.pending.get(key) === controller) this.pending.delete(key);
    }
  }

  prepare() {
    if (!this.c || this.muted || this.hidden) return;
    void this.load('street');
    void this.load('club');
    if (this.selected) void this.load(this.selected);
    this.transition();
  }

  // Retain just the lobby and the selected course on memory-limited phones.
  select(id:string) {
    this.selected = trackFor(id);
    const other = this.selected === 'tart' ? 'butterdash' : 'tart';
    this.pending.get(other)?.abort();
    this.pending.delete(other);
    this.buffers.delete(other);
    this.prepare();
  }

  private transition() {
    const c = this.c;
    if (!c || this.muted || this.hidden) return;
    // When a run starts before the race track arrives, retain the menu groove.
    const fallback = this.clubUnavailable && this.selected ? this.selected : 'club';
    const track = this.buffers.has(this.wanted) ? this.wanted : fallback;
    const buffer = this.buffers.get(track);
    if (!buffer || this.active?.track === track) return;
    const t = c.currentTime, previous = this.active;
    const level = c.createGain(), source = c.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    level.gain.value = 0;
    source.connect(level).connect(this.music);
    source.start(t);
    level.gain.setTargetAtTime(track === 'club' ? .71 : .86, t, previous ? .14 : .032);
    this.active = {track, source, level};
    if (previous) {
      previous.level.gain.setTargetAtTime(0, t, .10);
      previous.source.stop(t + .65);
    }
  }

  race(id:string) {
    this.wanted = trackFor(id);
    this.rush = false;
    this.lastStep = this.lastChip = -1;
    this.previousSecond = 11;
    this.start();
    this.select(id);
    this.pause(false);
  }

  menu() {
    this.rush = false;
    this.wanted = 'club';
    this.pause(false);
    this.prepare();
  }

  mute(m:boolean) {
    this.muted = m;
    this.suspend(this.hidden);
    this.onChange?.();
  }

  // Background tabs must go completely silent. A visible pause panel keeps
  // a quieter, filtered instrumental under its buttons and countdown.
  suspend(hidden:boolean) {
    this.hidden = hidden;
    if (hidden || this.muted) {
      if (this.c) void this.c.suspend().catch(()=>{});
    } else if (this.started) {
      this.start();
      this.prepare();
      this.tick({rain:0,speed:0,slow:0});
    }
  }

  pause(value:boolean) {
    this.paused = value;
    if (value || this.wanted === 'club') this.stopSlide();
    this.tick({rain:0,speed:0,slow:0});
  }

  clock(seconds:number) {
    const second = Math.ceil(seconds);
    if (second > 0 && second <= 10 && second < this.previousSecond) {
      this.previousSecond = second;
      this.play('warning',0,second);
    }
  }

  tick(o:{slow:number;rain:number;speed:number}) {
    const c = this.c;
    if (this.muted || this.hidden || !c) return;
    const t = c.currentTime;
    const live = this.wanted !== 'club' && !this.paused;
    this.lp.frequency.setTargetAtTime(this.paused ? 1650 : o.slow > .1 ? 870 : 19500,t,.08);
    this.music.gain.setTargetAtTime(this.paused ? .34 : this.rush ? 1.08 : 1, Math.max(t,this.duckUntil), .12);
    this.rainG.gain.setTargetAtTime(live ? o.rain*.046 : 0,t,.16);
    this.windG.gain.setTargetAtTime(live ? .015 + clamp(o.speed)*.09 : 0,t,.12);
  }

  private duck(t:number, duration:number) {
    if (this.paused) return;
    this.duckUntil = Math.max(this.duckUntil,t+duration);
    this.music.gain.cancelScheduledValues(t);
    this.music.gain.setTargetAtTime(.49,t,.022);
    this.music.gain.setTargetAtTime(1,this.duckUntil,.17);
  }

  private sample(name:keyof typeof cuts, gain:number, rate=1, pan=0) {
    const c = this.c!, buffer = this.buffers.get('street');
    if (!buffer) return;
    const [start,duration] = cuts[name];
    const source = c.createBufferSource(), level = c.createGain();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    level.gain.value = gain;
    source.connect(level);
    if (pan && c.createStereoPanner) {
      const p = c.createStereoPanner();
      p.pan.value = clamp(pan);
      level.connect(p).connect(this.fx);
    } else level.connect(this.fx);
    source.start(c.currentTime,start,duration);
    return source;
  }

  private stopSlide() {
    this.sliding?.stop();
    this.sliding = undefined;
  }

  private env(t:number, a:number, dur:number) {
    const level = this.c!.createGain();
    level.gain.setValueAtTime(.0001,t);
    level.gain.exponentialRampToValueAtTime(a,t+.004);
    level.gain.exponentialRampToValueAtTime(.0001,t+dur);
    level.connect(this.fx);
    return level;
  }
  private osc(t:number, type:OscillatorType, f0:number, f1:number, a:number, dur:number) {
    const o = this.c!.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0,t);
    if (f0!==f1) o.frequency.exponentialRampToValueAtTime(f1,t+dur);
    o.connect(this.env(t,a,dur));
    o.start(t); o.stop(t+dur+.01);
  }
  private hiss(t:number, type:BiquadFilterType, f0:number, f1:number, a:number, dur:number, pan=0) {
    const c=this.c!, s=c.createBufferSource(), b=c.createBiquadFilter();
    s.buffer=this.noise; b.type=type; b.Q.value=1.2;
    b.frequency.setValueAtTime(f0,t); b.frequency.exponentialRampToValueAtTime(f1,t+dur);
    s.connect(b);
    const level=this.env(t,a,dur);
    if (pan && c.createStereoPanner) {
      const p=c.createStereoPanner(); p.pan.value=clamp(pan);
      b.connect(p).connect(level);
    } else b.connect(level);
    s.start(t,Math.random()*.6); s.stop(t+dur+.01);
  }
  private chime(t:number,notes:number[],volume=.18,gap=.055,tail=.35) {
    notes.forEach((f,i)=>{
      const start=t+i*gap;
      this.osc(start,'sine',f,f,volume,tail);
      this.osc(start,'triangle',f*2,f*2,volume*.32,tail*.5);
    });
  }

  play(n:Cue,pan=0,k=1) {
    const c=this.c;
    if (this.muted || this.hidden || !c) return;
    if (c.state !== 'running') {
      // Autoplay gates can release just after the activating click. Never
      // replay stale race effects or a backlog of menu clicks on unlock.
      if (n==='ui' || n==='page' || n==='confirm' || n==='go' || n==='turn') {
        const tapped = performance.now();
        void c.resume().then(()=>{
          if (c.state==='running' && performance.now()-tapped < 150) this.play(n,pan,k);
        }).catch(()=>{});
      }
      return;
    }
    const t=c.currentTime;
    switch (n) {
      case 'step': {
        // Every other contact uses a second take of that shoe. Discard bursts
        // from network catch-up, so several stale steps never land at once.
        if (this.paused || t-this.lastStep < .072) return;
        this.lastStep=t;
        const soft = (this.shoe++ % 4) < 2;
        const key = pan<0 ? (soft?'toeL':'heelL') : (soft?'toeR':'heelR');
        this.sample(key,(soft ? .51 : .42)*k,.89+.09*k+Math.random()*.07,pan*.21);
        this.osc(t,'sine',158,76,.078*k,.086);
        this.hiss(t,'bandpass',1700,580,.135*k,.079,pan*.2);
        break;
      }
      case 'jump':
        this.stopSlide();
        this.sample('push',.48,1.16);
        this.sample('spring',.69,1.23);
        this.hiss(t,'bandpass',580,2200,.18,.27);
        this.osc(t,'sine',264,602,.13,.23);
        break;
      case 'land':
        this.lastStep=t;
        this.sample('push',.66*k,.85,pan);
        this.osc(t,'sine',172,46,.32*k,.18);
        this.hiss(t,'lowpass',2550,470,.25*k,.15);
        break;
      case 'slide':
        this.stopSlide();
        this.sliding=this.sample('skid',.82);
        this.hiss(t,'bandpass',3100,750,.31,.46);
        this.osc(t,'sine',148,67,.15,.21);
        break;
      case 'lane':
        this.sample('dodge',.48,1.55,pan*.63);
        this.hiss(t,'bandpass',1250,2800,.21,.17,pan*.55);
        break;
      case 'chip': {
        if (t-this.lastChip < .034) return;
        this.lastChip=t;
        const f=[587,659,740,880,988,1175,1319,1480][Math.min(7,k)];
        this.chime(t,[f],.162,.04,.164);
        this.osc(t,'sine',420,830,.072,.061);
        break;
      }
      case 'extra': this.chime(t+.048,[988,1319],.145,.074,.31); break;
      case 'sniff': this.chime(t,[880,1175,988,1480].slice(0,k),.17,.1,.42); break;
      case 'egg':
        this.duck(t,.47);
        this.sample('tap',.44,1.16);
        this.chime(t,[587,740,880,1175,1319,1480,1760].slice(0,2+k+(k===4?1:0)),.245,.062,.61);
        this.hiss(t,'highpass',4800,8700,.091,.51);
        break;
      case 'trip':
        // A short scuff followed by a second, off-beat shoe strike.
        this.stopSlide();
        this.duck(t,.2);
        this.sample('grit',.65,.93,pan*.4);
        this.sample('push',.46,.83,-pan*.22);
        this.osc(t,'sine',176,61,.31,.18);
        this.hiss(t+.107,'bandpass',1740,510,.25,.16,-pan*.35);
        this.osc(t+.11,'triangle',124,70,.16,.14);
        break;
      case 'gravelFall':
        // Cut the sliding loop on impact. Two low hits sit below the stones.
        this.stopSlide();
        this.duck(t,.43);
        this.sample('gravel',.77,.9,pan*.42);
        this.sample('brush',.45,.82,-pan*.31);
        this.osc(t,'sine',165,41,.48,.37);
        this.hiss(t,'lowpass',2580,470,.47,.32,pan*.3);
        this.osc(t+.136,'triangle',104,49,.22,.4);
        this.hiss(t+.148,'bandpass',2750,640,.24,.31,-pan*.28);
        break;
      case 'clearGap':
        this.chime(t,[880,1319],.138,.073,.32);
        break;
      case 'rushGap':
        this.sample('dodge',.46,1.28);
        this.sample('grit',.27,1.37);
        this.hiss(t,'bandpass',1250,4000,.19,.24);
        break;
      case 'guardGap':
        this.sample('grit',.37,1.15,pan*.32);
        this.chime(t,[1480,880,740],.2,.038,.43);
        break;
      case 'bump':
        this.sample('push',.73,.73,pan*.42);
        this.osc(t,'triangle',220,54,.29,.28);
        this.hiss(t,'lowpass',2450,310,.34,.17,pan);
        break;
      case 'near':
        this.sample('dodge',.73,.82,pan*.72);
        this.hiss(t,'bandpass',2740,360,.43,.38,pan);
        break;
      case 'magnet': this.osc(t,'sine',340,1320,.19,.24); this.chime(t+.086,[740,1175]); break;
      case 'helmet': this.sample('tap',.45,.84); this.chime(t,[392,587,784]); break;
      case 'shield': this.chime(t,[1480,880,740],.2,.038,.43); break;
      case 'teh': this.chime(t,[440,659,880,1319],.18,.046); this.sample('spring',.48,.87); break;
      case 'rush':
        this.duck(t,.32);
        this.sample('boost',.83,1.2);
        this.hiss(t,'bandpass',690,6500,.42,.76);
        this.osc(t,'sine',136,975,.21,.58);
        this.chime(t+.28,[587,740,880,1175],.184,.045);
        break;
      case 'rushEnd': this.sample('brush',.43,.84); this.osc(t,'sine',440,220,.126,.21); break;
      case 'smash':
        this.osc(t,'sine',155,43,.46,.24);
        this.hiss(t,'lowpass',6200,380,.49,.32,pan);
        this.sample('tap',.52,.72,pan);
        break;
      case 'crash':
        this.stopSlide();
        this.duck(t,.39);
        this.osc(t,'sine',138,35,.56,.74);
        this.hiss(t,'lowpass',5380,95,.59,.66,pan*.5);
        this.sample('push',.7,.68);
        this.sample('brush',.64,.72,pan*.4);
        break;
      case 'thunder': this.hiss(t,'lowpass',430,52,.52,1.9); break;
      case 'district': this.chime(t,[587,880],.14,.115); break;
      case 'pause': this.chime(t,[659,440],.15,.067); break;
      case 'count': this.chime(t,[587],.2,.05,.2); break;
      case 'go':
        this.sample('spring',.46);
        this.chime(t,[587,880,1175],.225,.054);
        break;
      case 'warning':
        this.sample('tap',.26,k<4?1.2:1);
        this.osc(t,'sine',k<4?988:740,k<4?988:740,.157,.204);
        break;
      case 'closed': this.duck(t,.63); this.chime(t,[740,659,440,294],.206,.135,.71); break;
      case 'finish':
        this.duck(t,.92);
        this.sample('boost',.58,1.16);
        this.chime(t,[587,740,880,1175,988,1175,1480],.224,.104,.83);
        this.chime(t+.604,[294,440,587],.154,.023,1.33);
        break;
      case 'record': this.chime(t,[880,1175,1480,1760],.14,.08,.61); break;
      case 'ui': this.sample('tap',.23,1.11); this.osc(t,'sine',680,915,.149,.116); break;
      case 'back': this.osc(t,'triangle',564,320,.175,.146); break;
      case 'turn': this.sample('dodge',.27,1.6,pan*.4); this.osc(t,'sine',435,660,.135,.12); break;
      case 'page': this.sample('brush',.4,1.59); this.hiss(t,'bandpass',1680,4700,.18,.21); break;
      case 'confirm': this.sample('tap',.28,1.12); this.chime(t,[740,988],.15,.065,.27); break;
    }
  }
}
