import {mix,smooth} from './ink';
import {footprint,legIK,type stride} from './gait';
import type {Motion} from './runner';

type Step = ReturnType<typeof stride>;
export function footFrame(g:Step,s:number,m:Pick<Motion,'air'>,fold:number) {
  const u=(g.cycle+(s===1?0:.5))%1;
  const [z,y,pitch]=footprint(u,g.fraction,g.fast);
  const {hip}=legIK(g.pelvis,z,y,pitch);
  const toe=smooth(-pitch/1.3);
  const air=m.air*(1-fold);
  const a=s===1;
  // Perspective pulls the recovering foot towards the camera. The contact
  // height at toe-off accounts for heel rise rather than skating upwards.
  const sole=mix(toe,a?.92:.42,air);
  const rise=Math.max(0,y-.095-.087*toe);
  const x=mix(s*(17+13*toe+6*Math.sin(hip)),a?48:-29,air);
  const ankle=mix(463-238*rise,a?349:425,air);
  return {x:mix(x,s>0?36:-77,fold),y:mix(ankle,s>0?461:432,fold),sole,z};
}

