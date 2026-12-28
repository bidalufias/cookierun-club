import { lanesAt } from './dbkl';
import { rng } from './rng';
import type { Course, Step, Kind, Spec } from './course';

type Branch = NonNullable<Step['branches']>[number];
const canTurn=(a:number,b:number,space:number)=>Math.abs(a-b)<=1 || (Math.abs(a-b)===2 && space>=27);

/**
 * Pick actual openings in the same traffic row, not a copy of the preferred
 * trail shifted sideways. A separate random stream keeps the previous traffic,
 * recipes and boosts intact. The options also describe a playable route for
 * the control/replay tests. Neither the player nor the camera follows them.
 */
export function addForks(c:Course, spec:Record<Kind,Spec>, ramp:number, pace:(d:number,finish:number)=>number) {
  const {path,route,chips}=c,road=route.road!;
  const r=rng(c.seed^0x611b382);
  const byRow=new Map<number,typeof c.obs>();
  for(const obstacle of c.obs){
    if(!byRow.has(obstacle.d))byRow.set(obstacle.d,[]);
    byRow.get(obstacle.d)!.push(obstacle);
  }
  let id=chips[0].id+chips.length;
  const base=chips.slice(), extras:typeof chips=[];
  let cursor=0, lastTriple=0,lastFork=0;
  const candidates:number[]=[];
  // Open with a centre line, then fan out across three lanes before
  // the first car. Leave room to change sides before the first turn.
  for(const lane of [-1,1]){
    for(let j=0;j<6;j++)extras.push({id:id++,lane,d:path[0].end-j*2.4,y:.9,taken:false});
  }
  const lastInLane=new Map<number,number>();
  for(let i=1;i<path.length;i++){
    const p=path[i], prev=path[i-1], next=path[i+1], row=byRow.get(p.d)??[];
    const final=!next;
    // Keep the first teaching jumps and rolls clear. The opening traffic
    // island has two ways round it. Reopen choices after the tutorial.
    if(i>1 && i<=3)continue;
    if(i>3 && !final && !p.crossing && p.d-lastFork<68 && r()<(p.egg ? .32 : .13))continue;
    const openings:Branch[]=[];
    const from=prev.end+.6;
    const aim=p.crossing ? p.end-7 : final ? route.finish-30 : p.d;
    for(const lane of lanesAt(road,from)){
      if(lane===p.lane || Math.abs(lane-p.lane)>2)continue;
      if(!canTurn(prev.lane,lane,aim-from) || prev.branches?.some(b=>!canTurn(b.lane,lane,aim-from)))continue;
      if(next && !canTurn(lane,next.lane,next.d-p.end))continue;
      if(road.changes.some(([at,open])=>at>from && at<=p.end+10 && !open.includes(lane)))continue;
      const block=row.find(o=>o.lane===lane)?.kind;
      // A bus, moving bike, car, stall or van cannot be a suggested way through.
      if(block && !['barrier','beam','trench','lorry'].includes(block))continue;
      if(block==='lorry' && (next?.d??route.finish)-p.end<23)continue;
      const act=block==='beam'?'slide':block==='trench'||block==='barrier'?'jump':'run';
      openings.push({lane,act,type:block==='lorry'?'ramp':act});
    }
    if(!openings.length)continue;
    const speed=pace(aim,route.finish),step=Math.max(2.4,speed*.121);
    const triple=openings.length>=2 && !p.egg && (aim-lastTriple>=150 || final);
    const count=triple?2:1;
    // Prefer a contrasting action and, at a three-way choice, spread the lines.
    const score=(b:Branch)=>r()*.85+(b.type!==p.act ? .52 : 0)-.15*Math.abs(b.lane-p.lane) - (i===1 ? b.lane*p.lane : 0);
    const ranked=openings.map(b=>({b,weight:score(b)})).sort((a,b)=>b.weight-a.weight);
    if(triple && ranked.length>2){
      const opposite=ranked.findIndex(({b})=>(b.lane-p.lane)*(ranked[0].b.lane-p.lane)<0);
      if(opposite>1)ranked.splice(1,0,...ranked.splice(opposite,1));
    }
    while(cursor<base.length && base[cursor].d<from-4)cursor++;
    for(const {b} of ranked){
      if((p.branches?.length??0)>=count)break;
      const {lane,type}=b;
      const line:{d:number;y:number}[]=[];
      const add=(d:number,y=.9)=>{
        if(d<from+Math.max(5,speed*.25) || d>p.end+5 || d>=route.finish-5 || !lanesAt(road,d).includes(lane))return;
        if(d-(lastInLane.get(lane)??-Infinity)<6 || c.powers.some(t=>t.lane===lane && Math.abs(t.d-d)<3))return;
        for(let j=cursor;j<base.length && base[j].d<d+5;j++)
          if(base[j].lane===lane && Math.abs(base[j].d-d)<5)return;
        line.push({d,y});
      };
      if(type==='ramp'){
        for(let j=3;j>0;j--)add(aim-j*step);
        for(let j=0;j<=2;j++)add(aim+ramp*j/2,.9+spec.lorry.y1*j/2);
        for(let j=1;j<=3;j++)add(aim+ramp+j*step,.9+spec.lorry.y1);
      }else if(type==='jump'){
        const mid=aim+spec[row.find(o=>o.lane===lane)!.kind].len/2;
        const half=Math.min(4.9,speed*.215);
        for(let j=4;j>0;j--)add(mid-half-j*step);
        for(let j=-2;j<=2;j++)add(mid+half*j/2,.9+1.48*(1-(j*.43)**2));
      }else if(type==='slide'){
        for(let j=-6;j<=2;j++)add(aim+.25+j*step,Math.abs(j)<2?.46:Math.abs(j)===2?.67:.9);
      }else{
        const n=p.egg||p.act!=='run'?4+Math.floor(r()*2):5+Math.floor(r()*3);
        const end=aim+(p.crossing?6:p.egg?-3.6:2.4);
        for(let j=n-1;j>=0;j--)add(end-j*step);
      }
      if(line.length<3)continue;
      (p.branches??=[]).push(b);
      if(p.branches.length===2)lastTriple=aim;
      for(const {d,y} of line)extras.push({id:id++,lane,d,y,taken:false});
      lastInLane.set(lane,line.at(-1)!.d);
    }
    if(!p.branches)continue;
    lastFork=aim;
    // Trade a few ground pickups for the alternatives. Do not add a full
    // second clock's worth of chips to a run with a magnet. Protect the
    // jump peak, slide gate, and the approaches to every special cookie.
    if(!p.egg && !final && i>3){
      const local=[];
      for(let j=cursor;j<base.length && base[j].d<=p.end+5;j++){
        const q=base[j];
        if(q.lane===p.lane && q.d>=aim-16 && q.y===.9)local.push(q);
      }
      const trim=p.act==='run' ? Math.min(local.length-4,2) : Math.min(local.length-2,1);
      for(let k=0;k<trim;k++)candidates.push(local[k].id);
    }
  }
  // A layout with few magnets must still have enough on the through line
  // for a clean unboosted run. Budget only side chips within the first 7.5
  // seconds of an eight-second magnet. Spread the cuts across the course.
  const magnets=c.powers.filter(t=>t.kind==='magnet').map(t=>[t.d,t.d+7.5*pace(t.d,route.finish)]);
  const budget=extras.filter(q=>magnets.some(([a,b])=>a+1<q.d && q.d<=b)).length;
  // The v8 through route paid about 225 chips per km before boosts.
  // Never remove chips if that target is already out of reach.
  const available=base.length+budget-225*route.km;
  const cuts=Math.min(Math.max(0,available),candidates.length),redistribute=new Set<number>();
  for(let i=0;i<cuts;i++)redistribute.add(candidates[Math.floor(i*candidates.length/cuts)]);
  chips.length=0;
  chips.push(...base.filter(q=>!redistribute.has(q.id)),...extras);
  chips.sort((a,b)=>a.d-b.d || a.lane-b.lane);
}
