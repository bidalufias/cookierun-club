import { drawRecipe } from './gfx/art';
import { COOKIES } from './sim/collection';
export { COOKIES };

/** Keep the original illustration's silhouette on the HUD and race cards. */
export function drawCookie(g: CanvasRenderingContext2D,k:number,x:number,y:number,r:number,on:boolean) {
  if(on && drawRecipe(g,k,x,y,r*2)) return;
  g.save();
  g.fillStyle=on ? COOKIES[k].base : '#2c3b5c';
  g.beginPath();g.arc(x,y,r*.92,0,Math.PI*2);g.fill();
  g.lineWidth=Math.max(1,r*.065);g.strokeStyle=on ? '#ffda6c' : '#8494b0';
  g.setLineDash([r*.19,r*.14]);g.stroke();
  g.textAlign='center';g.textBaseline='middle';
  g.fillStyle='#f6f1da';g.font='800 '+r*1.25+'px "Barlow Condensed", sans-serif';
  g.fillText(on ? '✓' : '?',x,y);g.restore();
}
