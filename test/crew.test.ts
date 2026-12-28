import {expect,it} from 'vitest';
import {books} from '../src/gfx/frames';
import {lift} from '../src/gfx/aina';
import {LOOKS} from '../src/runners';

const pages=import.meta.glob<string>('../src/assets/crew/*.webp',{eager:true,import:'default'});
const names=new Set(Object.keys(pages).map(path=>path.split('/').pop()!.split('.')[0]));
const unused=/^(EX0[1-4]|SH0[1-4]|D0[12567]|D12|J0[1]|J1[12]|S1[012]|TR0[14567]|TR1[012]|HW0[167])$/;
for(const look of LOOKS.slice(1)){
  it(look.name+' owns every active home, race and result pose',()=>{
    const frames=books[look.bib];
    const missing=Object.keys(books[1]).filter(id=>!unused.test(id)&&!frames[id]);
    expect(missing).toEqual([]);
    for(const [id,[page,sx,sy,sw,sh,x,y,w,h]] of Object.entries(frames)){
      expect(names.has(String(page)),id).toBe(true);
      expect(String(page).startsWith(look.name.toLowerCase().replaceAll(' ','')+'-')).toBe(true);
      expect(Math.min(+sx,+sy,+sw,+sh)).toBeGreaterThan(0);
      const home=/^(HE|HW|CS|SH|SG|EX|KN|LT|SB|SQ|GE)/.test(id);
      const edge=home?530/1.95:300;
      expect(Math.max(-Number(x),+x+Math.abs(+w)),id).toBeLessThan(edge);
      expect(+y-lift(id),id).toBeGreaterThan(home?-1042/1.95:-576);
      expect(+y + +h-lift(id),id).toBeLessThan(home?18/1.95:24);
    }
    for(let i=1;i<=8;i++){
      const l=frames['LF0'+i],r=frames['RT0'+i];
      expect(r[7]).toBe(-Number(l[7]));
    }
    const cycle='B01 B02 B03 B04 TR02 TR03 B05 B06 B07 B08 B09 B10 TR08 TR09 B11 B12';
    expect(new Set(cycle.split(' ').map(id=>frames[id].slice(0,3).join(','))).size).toBe(16);
  });
}
