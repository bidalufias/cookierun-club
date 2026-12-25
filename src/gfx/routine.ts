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
const box=signature('1 2 3 4 5 6 7 8 9 10 11 12',
  [112,77,68,80,94,175,60,64,72,85,58,140]);

// Each bib has a different opener, preferred drills, hold lengths and rhythm.
const routines:Record<number,Drill[]>={
  1:[rally,wave,left,right,pack,march,rest],
  2:[blocks,pace(pair(knees,other,2),1.3),pace(watch,1.35),pace(squat,1.14),pace(blocks,1.18),pack],
  3:[glasses,pace(wave,1.25),pace(march,1.15),rest,pace(glasses,1.12),pace(right,1.18)],
  4:[breathe,pace(watch,.85),pace(left,.85),pace(right,.85),pace(bends,.88),rest],
  5:[flex,squat,pace(squat,1.25),pack,pace(bends,1.08),pace(flex,1.12)],
  6:[lunge,pace(squat,.82),pace(march,.9),pace(lunge,1.22),watch,pack],
  7:[box,pace(pack,1.15),pace(box,1.23),pace(right,1.33),pace(left,1.33),pace(march,1.25)]
};

export class Warmup {
  private moves:Drill[];
  private routine=0;
  private step=0;
  private elapsed=0;
  private exit:string[]=[];
  constructor(bib=1) { this.moves=routines[bib]; }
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
    if(turn<0) {
      // Paired leg and trunk drills can unwind just the active side.
      const side=[knees,other,bend,reach].find(d=>d.beats.some(([key])=>key===id))!;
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
        if(this.elapsed<34) return this.exit[0];
        this.elapsed-=34;
        this.exit.shift();
        if(!this.exit.length) this.advance();
        continue;
      }
      const [id,ms]=this.move.beats[this.step];
      if(this.elapsed<ms) return id;
      this.elapsed-=ms;
      if(++this.step===this.move.beats.length) this.advance();
    }
  }
}
