import { afterEach, describe, expect, it, vi } from 'vitest';
import { Sound } from '../src/audio';

class Param {
  value = 0;
  cancelScheduledValues() {}
  setValueAtTime(v:number) {this.value=v;}
  setTargetAtTime(v:number) {this.value=v;}
  exponentialRampToValueAtTime(v:number) {this.value=v;}
}
class Node {
  gain=new Param();
  pan=new Param();
  frequency=new Param();
  Q=new Param();
  playbackRate=new Param();
  threshold=new Param();
  knee=new Param();
  attack=new Param();
  release=new Param();
  ratio=new Param();
  buffer?:{id:string};
  loop=false;
  start=vi.fn();
  stop=vi.fn();
  connect(next:Node) {return next;}
}
class Context {
  currentTime=0;
  sampleRate=24000;
  destination=new Node();
  state='running';
  sources:Node[]=[];
  tones:Node[]=[];
  async resume() {this.state='running';}
  async suspend() {this.state='suspended';}
  createBuffer(){return {getChannelData:()=>new Float32Array(8)};}
  createGain(){return new Node();}
  createStereoPanner(){return new Node();}
  createDynamicsCompressor(){return new Node();}
  createBiquadFilter(){return new Node();}
  createBufferSource(){const src=new Node();this.sources.push(src);return src;}
  createOscillator(){const src=new Node();this.tones.push(src);return src;}
  async decodeAudioData(id:string){return {id};}
  get tracks(){return this.sources.filter(x=>x.loop && x.buffer?.id);}
  get cuts(){return this.sources.filter(x=>x.buffer?.id==='street');}
}
const ready=()=>new Promise(resolve=>setTimeout(resolve,0));
function setup(late?:string,failed?:string){
  const c=new Context();
  let release=()=>{};
  const hold=new Promise<void>(r=>{release=r;});
  vi.stubGlobal('AudioContext',class {constructor(){return c;}});
  const fetch=vi.fn(async(url:string)=>{
    const id=url.split('/').pop()!.split('.')[0];
    return {ok:id!==failed,arrayBuffer:async()=>{if(id===late)await hold;return id;}};
  });
  vi.stubGlobal('fetch',fetch);
  return {c,fetch,release,s:new Sound()};
}

afterEach(()=>vi.unstubAllGlobals());

describe('audio session',()=>{
  it('keeps one loop across repeated gestures and active menus, crossfades only on change',async()=>{
    const {c,s,fetch}=setup();
    s.start();s.start();s.select('3');s.start();await ready();
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(c.tracks.map(x=>x.buffer?.id)).toEqual(['club']);
    s.race('3');s.pause(true);s.pause(false);s.menu();s.menu();
    expect(c.tracks.map(x=>x.buffer?.id)).toEqual(['club','butterdash','club']);
    expect(c.tracks.map(x=>x.stop.mock.calls.length)).toEqual([1,1,0]);
  });
  it('drops a late decode for a deselected shop and keeps music while loading',async()=>{
    const {c,s,release}=setup('butterdash');
    s.start();s.race('3');await ready();
    expect(c.tracks[0].buffer?.id).toBe('club');
    s.menu();s.race('5');await ready();release();await ready();
    expect(c.tracks.map(x=>x.buffer?.id)).toEqual(['club','tart']);
  });
  it('never steals focus back from results after a late load',async()=>{
    const {c,s,release}=setup('tart');
    s.start();s.race('5');s.menu();release();await ready();
    expect(c.tracks.map(x=>x.buffer?.id)).toEqual(['club']);
  });
  it('keeps the lobby loop if a course track fails',async()=>{
    const {c,s}=setup(undefined,'tart');
    s.start();s.race('5');await ready();
    expect(c.tracks.map(x=>x.buffer?.id)).toEqual(['club']);
    expect(c.tracks[0].stop).not.toHaveBeenCalled();
  });
  it('holds all audio while hidden or muted, including when a track arrives',async()=>{
    const {s,c,fetch,release}=setup('tart');
    s.mute(true);s.start();s.select('5');expect(fetch).not.toHaveBeenCalled();
    s.mute(false);s.race('5');await ready();s.suspend(true);release();await ready();
    expect(c.tracks.map(x=>x.buffer?.id)).toEqual(['club']);
    s.mute(true);s.suspend(false);s.play('jump');
    expect(c.state).toBe('suspended');
    expect(c.cuts).toHaveLength(0);
    s.mute(false);
    expect(c.state).toBe('running');
    expect(c.tracks.map(x=>x.buffer?.id)).toEqual(['club','tart']);
  });
  it('varies alternating shoes, suppresses catch-up bursts and cancels a skid on jump',async()=>{
    const {s,c}=setup();
    s.race('3');await ready();
    for (const foot of [-1,1,-1,1]){
      s.play('step',foot);s.play('step',foot);c.currentTime+=.24;
    }
    expect(new Set(c.cuts.map(n=>n.start.mock.calls[0][1])).size).toBe(4);
    s.pause(true);s.play('step',1);expect(c.cuts).toHaveLength(4);
    s.pause(false);s.play('slide');
    const skid=c.cuts.at(-1)!;
    expect(skid.start.mock.calls[0][2]).toBe(.58);
    s.play('jump');expect(skid.stop).toHaveBeenCalledOnce();
    expect(c.cuts).toHaveLength(7);
  });
  it('uses a single warning per final second even when cookie time is added',async()=>{
    const {s,c}=setup();
    s.race('5');await ready();
    for(const t of [11,10,9.8,10.5,10,9,8.7,9.7,9,8,.5,0])s.clock(t);
    expect(c.cuts).toHaveLength(4);
    s.race('5');s.clock(10);expect(c.cuts).toHaveLength(5);
  });
  it('plays movement accents even before the sample bank is loaded',async()=>{
    const {s,c,release}=setup('street');
    s.race('3');await ready();
    s.play('step',1);s.play('jump');s.play('land');s.play('slide');s.play('lane',1);
    expect(c.tones.length).toBeGreaterThan(3);
    expect(c.cuts.length).toBe(0);
    release();await ready();s.play('slide');
    expect(c.cuts).toHaveLength(1);
  });
  it('plays one distinct pothole cue per result, cuts a rolling skid on impact and respects mute',async()=>{
    const {s,c}=setup();
    s.race('3');await ready();
    s.play('trip');
    expect(c.cuts[0].start.mock.calls[0][1]).toBe(3.832);
    s.play('slide');const skid=c.cuts.at(-1)!;
    s.play('gravelFall');
    expect(skid.stop).toHaveBeenCalledOnce();
    expect(c.cuts.at(-2)!.start.mock.calls[0][1]).toBe(4.432);
    const before=c.tones.length;
    s.play('clearGap');expect(c.tones.length).toBe(before+4);
    s.play('guardGap');s.play('rushGap');
    const count=c.cuts.length, tones=c.tones.length;
    s.mute(true);
    for(const cue of ['trip','gravelFall','guardGap','rushGap','clearGap'] as const)s.play(cue);
    expect(c.cuts).toHaveLength(count);
    expect(c.tones).toHaveLength(tones);
  });
  it('keeps the game playable without Web Audio',()=>{
    vi.stubGlobal('AudioContext',undefined);
    const s=new Sound();
    expect(()=>{s.start();s.race('3');s.play('land');s.menu();}).not.toThrow();
    expect(s.enabled).toBe(false);
  });
});
