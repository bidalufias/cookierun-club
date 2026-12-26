import {expect,it} from 'vitest';
import {PlaneGeometry} from 'three';
import {layout} from '../src/gfx/frames';
import {LOOKS} from '../src/runners';
import {activeGlow,glowGrid,powerGlow} from '../src/gfx/powerGlow';

const clear={rush:0,boost:0,magnet:0,helmet:false,over:false};
it('shows one glow and restores each remaining effect as others expire',()=>{
  const s={...clear,helmet:true,magnet:8,boost:5,rush:2};
  expect(activeGlow(s)).toBe('rush');
  s.rush=0;
  expect(activeGlow(s)).toBe('teh');
  s.boost=0;
  expect(activeGlow(s)).toBe('magnet');
  s.magnet=0;
  expect(activeGlow(s)).toBe('helmet');
  s.helmet=false;
  expect(activeGlow(s)).toBeNull();
});

it('reuses the runner strip, stays off between pickups and clears on finish or crash',()=>{
  const strip=new PlaneGeometry(), glow=powerGlow(strip,2.64/600);
  expect(glow.mesh.geometry).toBe(strip);
  expect(glow.mesh.material.depthWrite).toBe(false);
  expect(glow.mesh.visible).toBe(false);
  const colours=new Set<number>();
  for (const power of [{helmet:true},{magnet:2},{boost:1},{rush:3}]) {
    glow.update({...clear,...power});
    expect(glow.mesh.visible).toBe(true);
    colours.add(glow.mesh.material.uniforms.tint.value.getHex());
    glow.update({...clear,...power,over:true});
    expect(glow.mesh.visible).toBe(false);
  }
  expect(colours.size).toBe(4);
  glow.update(clear);
  expect(glow.mesh.visible).toBe(false);
});


it('fits every current drawing with room for the blur and a clear gutter',()=>{
  for(const {bib} of LOOKS) {
    const atlas=layout(bib);
    const {width,height,columns,scale,margin}=glowGrid;
    expect(Math.ceil(atlas.slots.size/columns)*height).toBeLessThanOrEqual(1024);
    expect(columns*width).toBeLessThanOrEqual(1024);
    for(const f of atlas.sprites.values()) {
      expect(f.w*scale+2*(margin+1)).toBeLessThanOrEqual(width);
      expect(f.h*scale+2*(margin+1)).toBeLessThanOrEqual(height);
    }
  }
});
