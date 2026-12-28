import './book.css';
import { shopfront } from './shopArt';
import { DROPS } from './sim/drops';
import { SHOPS } from './sim/shop';
import { drawCookie } from './cookies';
import { discoveries, type Save } from './meta';
import { COOKIES, RECIPES, SETS, TIERS, locationOf, type Rarity } from './sim/collection';
import { ROUTES, type RouteId } from './sim/route';

const glyphs={
  back:'M20 12H4m7-7-7 7 7 7', right:'m9 5 7 7-7 7', left:'m15 5-7 7 7 7',
  check:'m5 12 5 5 10-11', filter:'M3 7h3m4 0h11M3 17h10m4 0h4M6 5h4v4H6zM13 15h4v4h-4z',
  spot:'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0zm-5 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
  lock:'M7 10V7a5 5 0 0 1 10 0v3M5 10h14v11H5zM12 14v3',
  star:'M12 1l2.8 7.7 8.2 3.3-8.2 3.3L12 23l-2.8-7.7L1 12l8.2-3.3Z',
  crown:'M3 7l5 4 4-7 4 7 5-4-2 10H5zM6 21h12'
};
const icon=(which:keyof typeof glyphs)=>`<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${glyphs[which]}"/></svg>`;
const tier=(r:Rarity)=>`<span class="grade"><i aria-hidden="true">${'<b></b>'.repeat(TIERS[r].rank)}</i>${r}<em>${DROPS[r].odds}% tier chance</em></span>`;
const availability=(id:number)=>{
  const shops=locationOf(id);
  return shops.length===categories.length-1 ? 'All shops' : shops.map(title).join(' · ');
};
const dateLabel=(day?:number)=>day ? new Date(Date.UTC(Math.floor(day/10000),Math.floor(day/100)%100-1,day%100)).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}) : 'Earlier edition';
type Category='All'|RouteId;
const categories:Category[]=['All',...Object.values(ROUTES).map(r=>r.id)];
// Shelf numbers stay stable as the catalogue grows.
const shelf=[9,4,18,2,6,15,1,0,3,12,14,5,7,11,10,19,16,17,8,13,...COOKIES.slice(RECIPES.length).map(c=>c.id)];
const serial=(id:number)=>String(shelf.indexOf(id)+1).padStart(2,'0');
const filterNames=['All flavours','To find','Collected',...Object.keys(TIERS)];
const title=(r:RouteId)=>SHOPS[r].name;
const paint=(el:HTMLCanvasElement,id:number,pixels=256)=>{
  el.width=el.height=pixels;
  drawCookie(el.getContext('2d')!,id,pixels/2,pixels/2,pixels/2,true);
};
const twinkles=`<span class="glints" aria-hidden="true">${icon('star').repeat(4)}</span>`;

/** Undiscovered cookies reveal their identity but keep the story locked.
 * Cross-map classics count once in the album and remain traceable by route. */
export class CookieBook {
  private tab:Category='All';
  private filter=0;
  private known=new Set<number>();
  private saved!:Save;
  private preferred:RouteId='3';
  private canSelect=false;
  private items:number[]=[];
  private current=-1;
  private get=<T extends HTMLElement=HTMLElement>(s:string)=>this.root.querySelector<T>(s)!;
  constructor(private root:HTMLElement,close:()=>void,private choose:(id:RouteId)=>void) {
    root.innerHTML=`
      <div class="album">
        <header class="cover">${twinkles}
          <button class="albumBack" aria-label="Close Cookie Book">${icon('back')}</button>
          <h2>Cookie <span>Book</span></h2>
        </header>
        <div class="collectionProgress" aria-live="polite"></div>
        <div class="bookControls">
          <div class="bookTabs" role="group" aria-label="Filter by cookie shop">
            ${categories.map(t=>`<button data-tab="${t}">${t==='All'?'All':title(t)}</button>`).join('')}
          </div>
          <label class="bookFilter">${icon('filter')}
            <select aria-label="Filter by discovery or rarity">${filterNames.map((s,i)=>`<option value="${i}">${s}</option>`).join('')}</select>
          </label>
        </div>
        <button class="clearFilter" hidden></button>
        <div class="shelves"><div class="bookGrid"></div><div class="bookNote"></div></div>
      </div>
      <div class="recipePage" hidden>
        <div class="pageTop"><button class="albumBack" aria-label="Back to Cookie Book">${icon('back')}</button><b>Cookie Book</b><span></span></div>
        <div class="pageScroll"><div class="recipeBody" aria-live="polite"></div></div>
      </div>`;
    this.get('.cover button').onclick=close;
    this.get('.pageTop button').onclick=()=>this.back();
    for(const btn of root.querySelectorAll<HTMLButtonElement>('[data-tab]'))btn.onclick=()=>{
      this.tab=btn.dataset.tab as Category;
      this.show();
    };
    const filter=this.get<HTMLSelectElement>('select');
    filter.onchange=()=>{this.filter=Number(filter.value);this.show();};
    this.get('.clearFilter').onclick=()=>{this.filter=0;this.show();filter.focus();};
    const scroll=this.get('.pageScroll');
    let touch:{x:number;y:number}|undefined;
    scroll.addEventListener('touchstart',e=>{
      touch=e.touches.length===1?{x:e.touches[0].clientX,y:e.touches[0].clientY}:undefined;
    },{passive:true});
    scroll.addEventListener('touchend',e=>{
      if(!touch)return;
      const dx=e.changedTouches[0].clientX-touch.x,dy=e.changedTouches[0].clientY-touch.y;
      if(Math.abs(dx)>50 && Math.abs(dx)>Math.abs(dy)*1.6)this.flip(dx>0?-1:1);
      touch=undefined;
    },{passive:true});
  }
  open(saved:Save,preferred:RouteId,canSelect:boolean) {
    this.saved=saved; this.known=discoveries(saved);
    this.preferred=preferred;this.canSelect=canSelect;
    this.get('.bookTabs').scrollLeft=0;
    this.tab='All';this.filter=0;this.current=-1;
    this.get('.recipePage').hidden=true;
    this.get('.album').hidden=false;
    this.show();
  }
  private show() {
    const ids=this.tab==='All'?shelf:SETS[this.tab];
    const count=ids.filter(id=>this.known.has(id)).length;
    const total=ids.length;
    this.get('.collectionProgress').innerHTML=`
      <strong>${count} <small>/ ${total}</small></strong>
      <span>${count===total?'Complete':'Collected'}</span>
      <div class="albumMeter" role="progressbar" aria-label="Cookies collected" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${count}">
        <div style="width:${count/total*100}%"></div>
      </div>
      <b>${Math.round(count/total*100)}%</b>`;
    for(const btn of this.root.querySelectorAll<HTMLButtonElement>('[data-tab]'))
      btn.setAttribute('aria-pressed',String(btn.dataset.tab===this.tab));
    this.get<HTMLSelectElement>('select').value=String(this.filter);
    this.get('.bookFilter').classList.toggle('active',!!this.filter);
    const clear=this.get('.clearFilter');
    clear.hidden=!this.filter;
    clear.textContent=filterNames[this.filter]+'  ·  Clear filter ×';
    this.items=ids.filter(id=>this.matches(id));
    const grid=this.get('.bookGrid');
    grid.replaceChildren();
    for(const id of this.items) {
      const {name,rarity}=COOKIES[id], on=this.known.has(id);
      const tile=document.createElement('button');
      tile.className='recipeTile'+(on?' owned':'');
      tile.dataset.cookie=String(id);
      tile.style.setProperty('--glow',TIERS[rarity].colour);
      tile.setAttribute('aria-label',[name,rarity,availability(id),on?'Collected '+(this.saved.drops[id]?.count??1)+' times':'To find'].join(', '));
      tile.innerHTML=`<span class="corner">${on?"×"+(this.saved.drops[id]?.count??1):"#"+serial(id)}</span>
        <span class="ownership">${icon(on?'check':'lock')}</span>
        <canvas aria-hidden="true"></canvas>
        <strong>${name}</strong>${tier(rarity)}`;
      paint(tile.querySelector('canvas')!,id);
      tile.onclick=()=>this.detail(id);
      grid.append(tile);
    }
    const note=this.get('.bookNote');
    note.innerHTML=this.items.length ? 'One surprise cookie per run. Tap a cookie to see which shops carry it.' :
      `<b>${this.filter===1?'Every flavour collected!':this.filter===2?'Find your first cookie on a run.':'No matches at this shop.'}</b><button>Show all flavours</button>`;
    const reset=note.querySelector('button');
    if(reset)reset.onclick=()=>{this.filter=0;this.show();this.get('select').focus();};
    this.get('.shelves').scrollTop=0;
  }
  private matches(id:number) {
    if(!this.filter)return true;
    if(this.filter<3)return this.known.has(id)===(this.filter===2);
    return COOKIES[id].rarity===filterNames[this.filter];
  }
  private hint(r:RouteId,id:number) {
    const stamped=this.saved.book[r]?.includes(id);
    const text=`<img class="bookStore" src="${shopfront[r]}" alt="">
      <span class="hintText"><b>${title(r)} ${stamped?icon('check'):''}</b>
      <small>${stamped?"Collected here":SHOPS[r].location}</small></span>`;
    return this.canSelect ? `<button data-pick="${r}" class="hint" aria-label="Choose ${title(r)}">${text}${icon('right')}</button>`
      : `<div class="hint">${text}</div>`;
  }
  private detail(id:number,focus='') {
    const c=COOKIES[id], known=this.known.has(id), places=locationOf(id);
    const priority=this.tab==='All'?this.preferred:this.tab;
    places.sort((a,b)=>Number(b===priority)-Number(a===priority));
    this.current=id;
    this.get('.album').hidden=true;
    this.get('.recipePage').hidden=false;
    this.get('.recipePage').style.setProperty('--glow',TIERS[c.rarity].colour);
    this.get('.pageTop span').textContent='#'+serial(id);
    const body=this.get('.recipeBody');
    const record=this.saved.drops[id],reward=DROPS[c.rarity].duplicate;
    const first=record?.firstShop;
    body.classList.toggle('sealed',!known);
    const history=this.saved.book['5']?.includes(id) && !places.includes('5');
    body.innerHTML=`
      <div class="displayStage">
        <div class="disc"></div>${twinkles}
        <canvas aria-hidden="true"></canvas>
        ${this.items.length>1?`<button class="pagePrev" aria-label="Previous cookie">${icon('left')}</button>
        <button class="pageNext" aria-label="Next cookie">${icon('right')}</button>`:''}
      </div>
      ${tier(c.rarity)}
      <h2>${c.name}</h2>
      <div class="recipeStatus ${known?'owned':''}">${icon(known?'check':'lock')}${known?'Collected':'To find'} <i></i>${availability(id)}${places.length===1?' only':''}</div>
      <p>${known?c.story:'Collect this cookie to unlock its story. Look for the glowing ring on your run.'}</p>
      ${known?`<div class="ledger">
        <div><small>First found</small><b>${dateLabel(record?.firstDay)}</b></div>
        <div><small>First shop</small><b>${first?title(first):'Earlier edition'}</b></div>
        <div><small>Collected</small><b>×${record?.count??1}</b></div>
      </div>`:''}
      <div class="repeatReward">Duplicates earn +${reward} chips</div>
      <div class="where"><b>${icon('spot')} Where to find it</b>
        ${places.map(r=>this.hint(r,id)).join('')}
      </div>
      ${history?'<p class="originalStamp">First edition · Original Bukit Nanas run</p>':''}
      ${this.canSelect?'<small class="routeCall">Tap a shop to select it for your next run.</small>':''}`;
    // Keep the adjacent illustrations within reach without losing the filter.
    if(this.items.length>1) {
      const tray=document.createElement('div');
      tray.className='bookRail';
      tray.setAttribute('role','group');
      tray.setAttribute('aria-label','Browse nearby cookies');
      const n=this.items.length,i=this.items.indexOf(id),limit=Math.min(5,n);
      for(let j=0;j<limit;j++) {
        const item=this.items[(n+i+j-Math.floor(limit/2))%n];
        const button=document.createElement('button');
        button.setAttribute('aria-label',COOKIES[item].name);
        button.setAttribute('aria-current',String(item===id));
        button.disabled=item===id;
        const mini=document.createElement('canvas');
        paint(mini,item,128);mini.classList.toggle('locked',!this.known.has(item));
        button.append(mini);tray.append(button);
        button.onclick=()=>this.detail(item);
      }
      body.append(tray);
    }
    paint(this.get('.displayStage canvas'),id,320);
    if(this.items.length>1) {
      this.get('.pagePrev').onclick=()=>this.flip(-1);
      this.get('.pageNext').onclick=()=>this.flip(1);
    }
    for(const btn of body.querySelectorAll<HTMLButtonElement>('[data-pick]'))btn.onclick=()=>this.choose(btn.dataset.pick as RouteId);
    this.get('.pageScroll').scrollTop=0;
    this.get(focus||'.pageTop button').focus({preventScroll:true});
  }
  private flip(d:number) {
    if(this.current<0 || this.items.length<2)return;
    const n=this.items.length;
    this.detail(this.items[(this.items.indexOf(this.current)+d+n)%n],d<0?'.pagePrev':'.pageNext');
  }
  key(code:string) {
    if(this.current<0 || !['ArrowLeft','ArrowRight'].includes(code))return false;
    this.flip(code==='ArrowLeft'?-1:1);
    return true;
  }
  back() {
    if(this.current<0)return false;
    this.get('.recipePage').hidden=true;
    this.get('.album').hidden=false;
    this.get('[data-cookie="'+this.current+'"]').focus({preventScroll:true});
    this.current=-1;
    return true;
  }
}
