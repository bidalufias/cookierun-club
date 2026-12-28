// Each drill begins and ends at its own relaxed stance. Combine drills
// into short phrases so tapping can safely leave through the closest rest.
type Beat = [id:string, ms:number];
type Drill = {beats:Beat[], turn:number, repeatEnd:number};
function drill(ids:string, times:number[], repeats=0):Drill {
  const poses=ids.split(' ');
  if(poses.length!==times.length) throw Error('Missing warm-up timing');
  const beats=poses.map((id,i):Beat=>[id,times[i]]);
  const turn=beats.length-1;
  const repeatEnd=turn-repeats;
  for(let i=repeatEnd-1;i>=0;i--) beats.push([poses[i],Math.min(times[i],95)]);
  return {beats,turn,repeatEnd};
}
const wave=drill('HE01 HW02 HW03 HW04 HW05 HE04 HE05 HE06 HE05 HE06',
  [195,60,58,60,60,88,108,126,126,140],2);
const stretch=[125,72,65,72,74,86,110,125,590];
const left=drill('HE01 CS01 CS02 CS03 CS04 CS05 CS06 SH05 SH06',stretch);
const right=drill('HE01 CS07 CS08 CS09 CS10 CS11 CS12 EX05 EX06',stretch);
const watch=drill('HE01 GE01 GE02 GE03',[120,100,142,560]);
const pack=drill('HE01 GE07 GE08 GE09',[105,80,120,390]);
const squat=drill('HE01 SQ01 SQ02 SQ03 SQ04 SQ05 SQ06',[120,84,95,100,115,120,380]);
const rest=drill('HE01 HE03 HE01 HE02',[160,85,135,260]);
const hips='HE01 HW08 HW09 HW10 HW11 HW12';
const set=[110,54,54,52,70,85];
const knees=drill(hips+' KN01 KN02 KN03 KN04 KN05 KN06',[...set,60,54,56,52,76,168]);
const other=drill(hips+' LT01 LT02 LT03 LT04 LT05 LT06',[...set,60,54,56,52,76,168]);
const bend=drill(hips+' SB01 SB02 SB03 SB04 SB05 SB06',[...set,80,90,85,95,145,490]);
const reach=drill(hips+' EX07 EX08 EX09 EX10 EX11 EX12',[...set,80,84,86,110,145,490]);

// A rest at the hips links alternating reps without dropping the hands.
function pair(a:Drill,b:Drill,reps=1):Drill {
  const beats=a.beats.slice(0,set.length-1);
  for(let n=0;n<reps;n++) for(const move of [a,b])
    beats.push(...move.beats.slice(set.length-1,-set.length));
  beats.push(...b.beats.slice(-set.length));
  return {beats,turn:-1,repeatEnd:0};
}
const pace=(move:Drill,rate:number):Drill=>({
  ...move, beats:move.beats.map(([id,ms])=>[id,Math.round(ms/rate)])
});
const bends=pair(bend,reach),march=pair(knees,other);
const signature=(ids:string,times:number[])=>drill(ids.split(' ').map(n=>'SG'+n.padStart(2,'0')).join(' '),times);

const rally=signature('1 2 3 4 5 6 7 5 4 5 6 7 8 9 10 11 12',
  [185,82,76,90,52,72,60,48,90,46,78,62,86,95,87,70,410]);
const blocks=signature('1 2 3 4 5 6 7 8 9 10 11 12',
  [105,64,70,78,95,390,64,52,52,56,76,235]);
const glasses=signature('1 2 3 4 5 6 7 8 9 10 11 12',
  [172,88,82,78,110,255,74,70,70,85,120,430]);
const breathe=signature('1 2 3 4 5 6 7 8 9 10 11 12',
  [240,122,138,126,117,145,320,140,135,155,162,740]);
const flex=signature('1 2 3 4 5 6 7 8 9 10 11 12',
  [245,105,82,88,100,320,124,145,104,93,122,565]);
const lunge=signature('1 2 3 4 5 6 7 8 9 10 11 12',
  [160,110,92,112,134,420,97,100,100,94,140,435]);
const hello=signature('1 2 3 4 5 6 7 8 7 8 7 6 9 10 11 12',
  [280,86,68,79,76,96,109,106,96,109,87,78,73,122,96,680]);
const box=signature('1 2 3 4 5 6 7 8 9 10 11 12',
  [112,77,68,80,94,175,60,64,72,85,58,140]);

// The four drawings are unique to each athlete. Different beat lengths,
// repeat counts and takeoffs give the six routines their own timing.
function sequence(cels:string,ms:number[]):Drill {
  if(ms.length!==cels.length) throw Error('Missing warm-up beat');
  const beats=cels.split('').map((n,i):Beat=>[n==='0'?'HE01':'HM0'+n,ms[i]]);
  return {beats,turn:-1,repeatEnd:0};
}
const rituals:Record<number,Drill>={
  1:sequence('0121034340',[120,245,385,148,82,150,184,137,310,170]),
  2:sequence('0123232340',[130,167,135,106,143,104,151,92,256,170]),
  3:sequence('012343420',[126,365,175,218,154,207,160,108,215]),
  8:sequence('01234323410',[110,155,113,103,125,92,127,110,147,196,170]),
  5:sequence('012123430',[125,211,269,160,270,148,335,180,140]),
  6:sequence('0212034340',[130,170,392,125,103,220,292,167,389,166])
};
function elevation(bib:number,id:string,u:number) {
  if(bib===3 && id==='HM03') return Math.round(54*4*u*(1-u));
  if(bib===2 && id==='HM02') return Math.round(12*4*u*(1-u));
  if(bib===8 && id==='HM03') return Math.round(8*4*u*(1-u));
  return 0;
}
export function ritualPose(bib:number,time:number) {
  const frames=rituals[bib].beats;
  let at=time*1000;
  for(const [id,ms] of frames) {
    if(at<ms) return {id,lift:elevation(bib,id,at/ms)};
    at-=ms;
  }
  return {id:'HE01',lift:0};
}

// Each bib has a different opener, preferred drills, hold lengths and rhythm.
const routines:Record<number,Drill[]>={
  1:[rally,wave,left,right,rituals[1],pack,march,rest],
  2:[blocks,rituals[2],pace(pair(knees,other,2),1.3),pace(watch,1.35),pace(squat,1.14),pace(blocks,1.18),pack],
  3:[glasses,rituals[3],pace(wave,1.25),pace(march,1.15),rest,pace(glasses,1.12),pace(right,1.18)],
  4:[breathe,pace(watch,.85),pace(left,.85),pace(right,.85),pace(bends,.88),rest],
  5:[flex,rituals[5],squat,pace(squat,1.25),pack,pace(bends,1.08),pace(flex,1.12)],
  6:[lunge,rituals[6],pace(squat,.82),pace(march,.9),pace(lunge,1.22),watch,pack],
  8:[hello,rituals[8],watch,pace(march,1.12),pace(squat,1.1),left,right,pack],
  7:[box,pace(pack,1.15),pace(box,1.23),pace(right,1.33),pace(left,1.33),pace(march,1.25)]
};

// Several shared drill IDs point to the same source cel. Time those as
// one beat, keeping deliberate holds on the end of a stretch.
const repeats=/^(HW0[48]|HW10|HE04|CS05|CS11|SH05|EX05|EX09|EX11|SB03|SB05|SQ01|SQ03|SQ05|KN0[135]|LT0[135]|SB01|EX07)$/;
const bridges:Record<number,string[]>={
  3:['GE07','GE08'], 5:['CS02','CS03','CS04'], 6:['GE07','GE08','GE09'], 7:['GE07','GE08']
};
function retime(bib:number,d:Drill,first:boolean):Drill {
  if(bib===1) return d;
  const beats=d.beats.map(([id,ms]):Beat=>[id,repeats.test(id)?Math.round(ms*.28):ms]);
  const link=beats[0][0]==='SG01'?bridges[bib]:undefined;
  if(!link) return {...d,beats};
  const path=link.map((id):Beat=>[id,64]);
  const intro=first?[]:path;
  return {beats:[...intro,...beats,...path.slice().reverse()],turn:d.turn+intro.length,repeatEnd:d.repeatEnd+intro.length};
}

export class Warmup {
  private moves:Drill[];
  private routine=0;
  private step=0;
  private elapsed=0;
  private exit:string[]=[];
  constructor(private bib=1) {
    this.moves=routines[bib].map((d,i)=>retime(bib,d,i===0));
    const link=bridges[bib];
    if(link) {
      const last=this.moves.at(-1)!;
      last.beats.push(...link.map((id):Beat=>[id,64]));
    }
  }
  get lift() {
    if(this.exit.length) return 0;
    const [id,ms]=this.move.beats[this.step];
    return elevation(this.bib,id,this.elapsed/ms);
  }
  private get move() { return this.moves[this.routine]; }
  private advance() {
    this.routine=(this.routine+1)%this.moves.length;
    this.step=0;
  }
  next() {
    if(this.exit.length) return;
    const {beats,turn,repeatEnd}=this.move;
    this.elapsed=0;
    const id=beats[this.step][0];
    if(id.startsWith('HM')) {
      this.exit=[id,'HE01'];
    } else if(turn<0) {
      // Paired leg and trunk drills can unwind just the active side.
      const side=[knees,other,bend,reach].find(d=>d.beats.some(([key])=>key===id));
      // A tap can also land on the bridge back to the first drill.
      if(!side) {this.exit=beats.slice(this.step).map(([key])=>key); return;}
      const i=side.beats.findIndex(([key])=>key===id);
      this.exit=side.beats.slice(0,i+1).reverse().map(([key])=>key);
    } else if(this.step<=turn) {
      this.exit=beats.slice(0,Math.min(repeatEnd,this.step)+1).reverse().map(([key])=>key);
      this.exit[0]=id;
    } else this.exit=beats.slice(this.step).map(([key])=>key);
  }
  pose(seconds:number,still:boolean) {
    if(still) return 'HE01';
    this.elapsed+=seconds*1000;
    for(;;) {
      if(this.exit.length) {
        if(this.elapsed<34-1e-7) return this.exit[0];
        this.elapsed-=34;
        this.exit.shift();
        if(!this.exit.length) this.advance();
        continue;
      }
      const [id,ms]=this.move.beats[this.step];
      if(this.elapsed<ms-1e-7) return id;
      this.elapsed-=ms;
      if(++this.step===this.move.beats.length) this.advance();
    }
  }
}
