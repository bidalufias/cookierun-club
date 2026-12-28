import type { Chip, Power, Step } from './course';
import type { Route } from './route';
import { lanesAt } from './dbkl';

/**
 * Place short, readable groups on the actual playable path. This pass consumes
 * no random numbers, so adding a marker can never move traffic or a recipe.
 * An empty beat separates a lane cue from the jump, gate or ramp it leads to.
 */
export function layTrails(route:Route, path:Step[], powers:Power[], nextId:number,
  pace:(d:number,finish:number)=>number, ramp:number, deck:number) {
  const chips:Chip[]=[];
  let last=-Infinity;
  for(let i=0;i<path.length;i++) {
    const {lane,d,end,act,egg}=path[i];
    const speed=pace(d,route.finish);
    const step=Math.max(2.4,speed*.121);
    // The slowest lane cut must clear the previous row, even in Sugar Rush.
    const from=Math.max(last+6, i ? path[i-1].end+Math.max(5.8,speed*.34) : 0);
    const put=(at:number,y=.9)=>{
      if(at<from || at-last<1.45 || !lanesAt(route.road,at).includes(lane))return;
      if(powers.some(p=>p.lane===lane&&Math.abs(p.d-at)<3))return;
      chips.push({id:nextId++,d:at,y,lane,taken:false});
      last=at;
    };
    const line=(start:number,n:number,space=step)=>{
      for(let j=0;j<n;j++)put(start+j*space);
    };
    if(i===0) {
      if(end<50) {line(22,3);line(end-5*step,6);}
      else {line(22,7);line(end-6*step,7);}
      continue;
    }
    if(i===1)line(d-36,7);
    // A long clear junction can otherwise hide the next turn for two
    // seconds. Mark its entry, with a visible break before the next group.
    const next=egg ? d-6*step-4 : path[i].crossing ? end-6*step
      : i===path.length-1 ? d : d-5*step;
    if(i>1 && next-last>29 && next-from>3*step+8 && (path[i+1]?.lane!==lane || path[i+1].end-next+3*step+8<76))line(next-3*step-8,4);
    if(egg) {
      // Leave the silhouette of the biscuit clear. The last chips show
      // whether to take off, stay low or follow the lorry onto its deck.
      if(egg.how==='roof') {
        line(d-6*step,6);
        for(let j=0;j<=2;j++)put(d+j*ramp/2,.9+deck*j/2);
      } else {
        for(let j=6;j>=0;j--) {
          const offset=3.6+j*step;
          const rise=1-Math.min(1,offset/(.31*speed+1.2))**2;
          const low=j<=2?.46:j===3?.66:.9;
          put(egg.d-offset,egg.how==='under'?low:egg.how==='high'?.9+1.48*rise:.9);
        }
      }
      continue;
    }
    if(i===path.length-1) {
      line(d,6,2.5);line(route.finish-19,6,2.5);
      continue;
    }
    if(act==='jump') {
      // Centre the arch on the obstacle in the runner's lane, regardless
      // of the length of a parked bus in the next lane.
      const mid=d+(path[i].apex??.55), half=speed*(.24-.03*Math.min(1,(speed-12)/10));
      line(mid-half-3*step,3);
      for(let j=-2;j<=2;j++)put(mid+half*j/2,.9+1.48*(1-(j*.43)**2));
    } else if(act==='slide') {
      line(d-5*step,3);
      for(let j=-2;j<=2;j++)put(d+.25+j*step,Math.abs(j)===2?.67:.46);
    } else if(path[i].crossing) {
      line(end-6*step,7);
    } else {
      // Through lanes carry a small group into the gap. At a long vehicle
      // another short group marks the exit, with space before the next turn.
      line(d-4*step,6);
      if(end-d>=11)line(end-2*step,3);
      else if(end-d>=3)put(d+2*step);
    }
  }
  return chips;
}
