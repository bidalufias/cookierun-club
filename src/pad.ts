export type PadKey='l'|'r'|'u'|'d'|'start'|'accept';
type Pad=Pick<Gamepad,'buttons'|'axes'>;

// Read one edge per gesture. Hysteresis stops a stick near its threshold
// from sending repeated swipes or adding unexpected online inputs.
export class PadEdges {
  private prior=0;
  read(pad:Pad|undefined,send:(key:PadKey)=>void) {
    if(!pad){this.prior=0;return;}
    const held=(i:number)=>pad.buttons[i]?.pressed===true;
    const x=pad.axes[0]||0,y=pad.axes[1]||0;
    const stick=(v:number,bit:number)=>v>((this.prior&bit)?.31:.62);
    const bits=Number(held(14)||stick(-x,1))|(Number(held(15)||stick(x,2))<<1)|
      (Number(held(12)||stick(-y,4))<<2)|(Number(held(13)||held(1)||stick(y,8))<<3)|
      (Number(held(9))<<4)|(Number(held(0))<<5);
    const down=bits&~this.prior;
    this.prior=bits;
    if(down&16)return send('start');
    if(down&1)send('l');else if(down&2)send('r');
    if(down&32)send('accept');else if(down&4)send('u');else if(down&8)send('d');
  }
}
