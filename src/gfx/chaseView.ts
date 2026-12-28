import {LANE,finishEffort} from '../sim/course';
import type {Sim} from '../sim/sim';

// Speed changes the view smoothly across an entire effort. The last push
// comes from the same stretch of road as the runner's actual acceleration.
export function chaseLens(s:Sim, rush:number, punch:number, slow:number, motion:number) {
  const pace=Math.max(0,Math.min(1,(s.spd-10)/15));
  const tea=s.boost>0 && !s.rush ? .9 : 0;
  const finish=s.course.progressive && !s.over ? finishEffort(s.d,s.route.finish) : 0;
  // Give peripheral scenery more travel from the first stride. Retain
  // headroom for the boost and the same 66.5-degree comfort limit.
  const travel=s.course.faster ? Math.min(1,s.spd/13)*(1.55+4.05*pace) : 4.4*pace;
  return 58 + motion*Math.min(8.5,travel+2.35*rush+tea+.95*punch+1.85*finish-2*slow);
}

// Project in units of screen height. The vanishing point is 30.5% down the
// picture. A tall, narrow phone needs more distance to frame an outside cut.
export function chaseView(aspect:number, fov=58) {
  // Track the focal length so the pavement streams past faster while
  // the horizon, foot contact and projected lane width stay put.
  const focal=.5/Math.tan(fov*Math.PI/360);
  const horizon=.305,feet=.858,angle=Math.atan((.5-horizon)/focal);
  const lane=Math.min(.242,Math.max(.156,.475*aspect));
  const y=(feet-horizon)*Math.cos(angle)*LANE/lane;
  const back=(focal*LANE/lane-y*Math.sin(angle))/Math.cos(angle);
  // Preserve room for a full arm span, even when the runner reverses twice.
  const margin=Math.max(.3,Math.min(1.34,.46*aspect*LANE/lane-1.04));
  return {y,back,pitch:-angle,margin};
}
