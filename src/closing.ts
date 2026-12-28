import { SHOPS, regularTime, CHIPS_PER_SECOND } from './sim/shop';
import {elapsed} from './hud';
import type {Sim} from './sim/sim';
import {parcel,shopfront} from './shopArt';
import './closing.css';

const get=(id:string)=>document.getElementById(id)!;
const img=(id:string)=>get(id) as HTMLImageElement;
const time=(s:Sim)=>s.timeLeft<10 ? (Math.ceil(s.timeLeft*10-1e-7)/10).toFixed(1)+'s' : elapsed(Math.ceil(s.timeLeft-1e-8));
export const spare=(s:Sim)=>s.timeLeft>0 && s.timeLeft<.1 ? 'Under 0.1s' : s.timeLeft.toFixed(1)+'s';

// The clock is a view of the 120 Hz race state, including corrected online
// frames. No wall time, visual effects or animation delays can award seconds.
export class Closing {
  private last='';
  private previous=-1;
  private marker=get('shopMarker');
  private closing=get('closing');
  private clock=get('clock');
  private fill=get('chipBonus');
  private effects=get('addTime');
  private distance=0;
  private banked=0;
  reset(s:Sim) {
    this.previous=-1; this.last=''; this.distance=0; this.banked=0;
    this.effects.replaceChildren();
    this.marker.hidden=true;
    this.marker.querySelector('img')!.src=shopfront[s.route.id];
    this.marker.querySelector('b')!.textContent=SHOPS[s.route.id].name;
    get('clockTitle').textContent=s.lastOrders?'Last Order':s.opening?'Time left':'Run time';
    get('door').hidden=true;
    get('parcel').hidden=true;
    this.fill.hidden=!s.opening;
    this.draw(s);
  }
  draw(s:Sim) {
    const value=s.opening ? time(s) : elapsed(s.t);
    if(value!==this.last) {
      this.clock.textContent=value;this.last=value;
      this.closing.classList.toggle('urgent',!!s.opening && s.timeLeft<=10);
      this.closing.classList.toggle('soon',!!s.opening && s.timeLeft<=30);
    }
    if(!s.opening)return;
    if(s.chips!==this.previous) {
      this.previous=s.chips;
      this.fill.style.transform='scaleX('+(s.chips%CHIPS_PER_SECOND)/CHIPS_PER_SECOND+')';
    }
    const left=Math.ceil(s.route.finish-s.d);
    if(left<=500 && left!==this.distance) {
      this.distance=left;
      this.marker.hidden=left<58 || s.over;
      const call=left<=100?'Final sprint':left<=200?'Closing soon':'Shop ahead';
      this.marker.querySelector('small')!.textContent=call+' · '+Math.max(0,left)+' m';
    }
    if(s.extraTime!==this.banked){
      const more=s.extraTime-this.banked;
      this.banked=s.extraTime;
      if(more>0) {
        const tag=document.createElement('b');
        tag.textContent='+'+more+'s';
        tag.onanimationend=()=>tag.remove();
        this.effects.replaceChildren(tag);
      }
    }
  }
  pause(s:Sim) {
    const p=get('pauseClock');
    p.hidden=!s.opening;
    if(s.opening) p.textContent=SHOPS[s.route.id].name+(s.lastOrders?' · Last Order · ':' closes in ')+time(s)+' · +'+s.extraTime+'s earned';
  }
  end(s:Sim) {
    this.marker.hidden=true;
    if(!s.opening)return;
    if(s.expired){
      get('door').querySelector('img')!.src=shopfront[s.route.id];
      const sign=get('door').querySelector('b')!;
      sign.classList.remove('shut'); sign.textContent=matchMedia('(prefers-reduced-motion: reduce)').matches?'Closed':'Open';
      sign.onanimationend=()=>{sign.onanimationend=null;sign.textContent='Closed';sign.classList.add('shut');};
      get('door').hidden=false;
    } else if(s.done) {
      img('parcel').src=parcel[s.route.id];
      get('parcel').hidden=false;
    }
  }
  receipt(s:Sim) {
    const summary=get('receipt'),more=get('timeBill');
    summary.hidden=!s.opening || (!s.done && !s.expired);
    summary.textContent=s.done?spare(s)+' before closing   ·   +'+s.extraTime+'s earned':'Shop closed   ·   +'+s.extraTime+'s earned';
    more.hidden=!s.opening;
    more.replaceChildren();
    if(!s.opening)return;
    for(const [name,amount] of [
      [s.lastOrders?'Last Order clock':'Starting clock',elapsed(s.opening)+' min'],['Chip time','+'+regularTime(s.chips)+'s'],
      ...(s.course.single?[]:[['Cookie time','+'+s.specialSeconds+'s']]),['Time left',spare(s)]
    ]){
      const row=document.createElement('div'),value=document.createElement('b');
      value.textContent=amount;
      row.className='between';row.append(name,value);more.append(row);
    }
  }
}
