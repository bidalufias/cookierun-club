export type Rect={x:number,y:number,w:number,h:number};

// Place the tall drawings first. Each span is a flat section of the
// top edge, so narrow side views can fill gaps between wider actions.
export function pack(slots:Map<string,Rect>,size:number) {
  const spans=[{x:0,y:0}];
  let height=0;
  for(const rect of [...slots.values()].sort((a,b)=>b.h-a.h || b.w-a.w)) {
    const w=rect.w+4,h=rect.h+4;
    let best=size+1,first=0;
    for(let i=0;i<spans.length;i++) {
      const end=spans[i].x+w;
      if(end>size) break;
      let y=spans[i].y;
      for(let j=i+1;j<spans.length && spans[j].x<end && y<best;j++) y=Math.max(y,spans[j].y);
      if(y<best) {best=y; first=i;}
    }
    if(best+h>size) return size+1;
    const x=spans[first].x;
    rect.x=x+2; rect.y=best+2;
    let right=first;
    while(right+1<spans.length && spans[right+1].x<=x+w) right++;
    spans.splice(first,right-first+1,{x,y:best+h},{x:x+w,y:spans[right].y});
    height=Math.max(height,best+h);
  }
  return height;
}
