import { ANKLE, LENGTH } from './figure';

export const TAU = 2*Math.PI;
export const SCALE = 1.09;
const mix = (a:number,b:number,t:number) => a+(b-a)*t;
const unit = (t:number) => Math.min(1,Math.max(0,t));
const smooth = (t:number) => unit(t)**2*(3-2*unit(t));
export const cadence = (speed:number) => 2.85+1.57*smooth((speed-2)/21);
export const phaseRate = (speed:number) => Math.PI*cadence(speed);
const strike = -.294, sweep = .868;
const duration = (speed:number) => Math.min(.33,sweep*SCALE*cadence(speed)/(2*Math.max(1,speed)));

// In stance the shoe rolls around the ball of the foot. Its local pivot
// stays on the road even as the heel comes up. During flight the foot travels
// through heel recovery, knee drive and reach before the next contact.
export function stride(phase:number,speed:number,land:number) {
  const cycle=((phase/TAU)%1+1)%1, fraction=duration(speed), t=cycle%.5;
  const stance=t/fraction;
  const flight=unit((t-fraction)/(.5-fraction));
  const fast=smooth((speed-5)/20);
  const pelvis = (stance<1 ? .858-.035*Math.sin(stance*Math.PI) : .858+(.065+fast*.033)*4*flight*(1-flight))-.084*land;
  return {cycle, fraction, pelvis, fast};
}
type Target = [z:number,y:number,pitch:number];
export function footprint(cycle:number, fraction:number, fast:number):Target {
  const t=cycle/fraction;
  const planted=(a:number):Target=>{
    const pitch=-.81*smooth((a-.46)/.54), c=Math.cos(pitch),s=Math.sin(pitch);
    const z=strike+sweep*a+.166*(c-1)+ANKLE*s;
    return [z,ANKLE*c-.166*s,pitch];
  };
  if(t<=1) return planted(t);
  const swing=(cycle-fraction)/(1-fraction);
  const [z,y,angle]=planted(1);
  // Cubic Hermite segments. Tangents are in metres or radians per swing.
  const push=Math.min(4.7,sweep*(1-fraction)/fraction);
  const keys = [
    [0,z,y,angle,1.5,2.1,-3],
    [.135,.667,.49+fast*.06,-1.3,-.43,1.5,-2.3],
    [.305,.49,.624+fast*.107,-1.55,-1.6,.14,.3],
    [.515,.085,.515+fast*.084,-1.04,-2,-.83,3.6],
    [.74,-.352,.35+fast*.048,-.26,-1.59,-.87,2.4],
    [.902,-.415,.189,.065,.18,-1.32,0],
    [1,strike,ANKLE,0,push,0,-.15]
  ];
  let i=1;
  while(i<keys.length-1 && swing>keys[i][0])i++;
  const a=keys[i-1],b=keys[i],dt=b[0]-a[0],u=(swing-a[0])/dt;
  const f=(j:number)=>mix(a[j],b[j],smooth(u))+dt*u*(1-u)*((1-u)*a[j+3]-u*b[j+3]);
  return [f(1),f(2),f(3)];
}

// Two equal length links, solving for the forward-facing knee. The foot
// counter-rotates so the sole follows the target pitch, not the shin.
export function legIK(height:number,z:number,y:number,pitch:number) {
  const down=height-y;
  const distance=Math.hypot(down,z);
  const reach=2*LENGTH, give=.016;
  const ratio=distance<reach-give ? distance/reach : 1-give/reach*Math.exp(-(distance-reach+give)/give);
  const bend=Math.acos(ratio);
  const hip=Math.atan2(-z,down)+bend, knee=-2*bend;
  return {hip,knee,ankle:pitch-hip-knee};
}
