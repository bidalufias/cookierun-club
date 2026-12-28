import {LOOKS} from '../runners';
import type {RouteId} from '../sim/route';
import {SHOPS} from '../sim/shop';
import {playerName,raceTime,type Board,type Entry,type Submit,type Snapshot} from './types';
import {send,Session,message,ClubError} from './network';

const $=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
const input=(id:string)=>$<HTMLInputElement>(id);
const disable=(id:string,on:boolean)=>{$<HTMLButtonElement>(id).disabled=on;};
const say=(id:string,text:string)=>{$(id).textContent=text;};
const option=(tag:string,text:string)=>{const e=document.createElement(tag);e.textContent=text;return e;};
const mapName=(id:RouteId)=>SHOPS[id].name;
const country=typeof Intl.DisplayNames!=='undefined'?new Intl.DisplayNames('en',{type:'region'}):null;
const region=(code:string)=>code?country?.of(code)??code:'';
const flag=(code:string)=>Array.from(code,c=>String.fromCodePoint(c.charCodeAt(0)+127397)).join('');
const face=(bib:number)=>{
  const i=Math.max(LOOKS.findIndex(r=>r.bib===bib),0),el=option('i','');
  el.className='bib';el.title=LOOKS[i].name;
  el.style.backgroundPosition=i*20+'% center';el.style.backgroundColor=LOOKS[i].top;
  return el;
};
const crown='<svg viewBox="0 0 28 23" aria-hidden="true"><path d="M1 4l7 6 6-9 6 9 7-6-4 14H5zM6 22h16"/></svg>';
function line(name:string,bib:number,detail:string,stat:string,rank?:number){
  const el=option('div','');el.className='line';
  if(rank)el.append(option('em','#'+rank));
  const info=option('div',''),user=option('bdi',name);
  info.append(user,option('small',detail));
  el.append(face(bib),info,option('strong',stat));
  return el;
}
function score(item:Entry) {
  const e=line(item.name,item.bib,item.country?flag(item.country)+' '+region(item.country):'Club runner',raceTime(item.ticks),item.rank);
  e.lastElementChild!.append(option('small',item.cookies+(item.cookies===1?' cookie':' cookies')));
  return e;
}
type ClubActions={
  show:(panel:'room'|'board'|'entry')=>void;
  runner:()=>number;route:()=>RouteId;
  prepare:(route:RouteId)=>Promise<boolean>;
  update:(session:Session,corrected:boolean)=>void;
  disconnect:(error:string)=>void;
  get:(k:string)=>string|null;set:(k:string,v:string)=>void;
};
export class Club {
  private active?:Session;
  private boardVersion=0;
  private track:RouteId='3';
  private entry?:Submit;
  private finalised=false;
  private roster='';
  private chosenName='';
  constructor(private a:ClubActions) {
    $('scoresBtn').onclick=$('spectate').onclick=()=>this.board(a.route());
    document.querySelectorAll<HTMLButtonElement>('[data-map]').forEach(b=>b.onclick=()=>this.board(b.dataset.map as RouteId));
    const tracks=Object.keys(SHOPS) as RouteId[];
    if(tracks.length>2){
      const step=(n:number)=>this.board(tracks[(tracks.indexOf(this.track)+tracks.length+n)%tracks.length]);
      $('previousBoard').onclick=()=>step(-1);
      $('nextBoard').onclick=()=>step(1);
    }
    $('reloadBoard').onclick=()=>this.board(this.track);
    $('roomBtn').onclick=()=>this.open();
    $('hostRoom').onclick=()=>void this.enter('host');
    $('joinRoom').onclick=()=>void this.enter('join');
    input('digits').oninput=()=>{const e=input('digits');e.value=e.value.replace(/\D/g,'').slice(0,4);};
    input('digits').onkeydown=e=>{if(e.key==='Enter')$('joinRoom').click();};
    $('launch').onclick=()=>{disable('launch',true);this.active?.command('start');};
    $('copyRoom').onclick=async()=>{
      const label=$('copyRoom').querySelector('span')!;
      try{await navigator.clipboard.writeText($('roomCode').textContent!);label.textContent='Copied!';}
      catch{say('roomHint','Select the four digits above to copy your code.');}
      setTimeout(()=>label.textContent='Copy code',1800);
    };
    $('postBtn').onclick=()=>this.finalised?this.board(a.route()):this.postPanel();
    $('postForm').onsubmit=e=>{e.preventDefault();void this.submit();};
  }
  private board(route:RouteId,data?:Board){
    const version=++this.boardVersion;
    this.track=route;
    this.a.show('board');
    document.querySelectorAll<HTMLButtonElement>('[data-map]').forEach(b=>b.setAttribute('aria-pressed',String(route===b.dataset.map)));
    $('standings').replaceChildren();say('boardStatus','Checking times…');
    const render=(result:Board)=>{
      if(version!==this.boardVersion)return;
      const {leaders,mine,total,posted}=result;
      say('boardStatus',total===0?'No times posted yet':total.toLocaleString('en')+' '+(total===1?'runner':'runners')+(total>50?' · Top 50':''));
      const root=$('standings'),king=option('div','');
      king.className='king';king.innerHTML='<div class="crown">'+crown+'King of the Road</div>';
      if(leaders.length)king.append(score(leaders[0]));
      else king.append(option('p','The crown is yours to claim. Be the first to reach '+mapName(route)+' and post your time.'));
      root.append(king);
      if(mine){
        const note=option('div','');note.className='yourPlace';
        const retained=posted&&(posted.ticks!==mine.ticks||posted.cookies!==mine.cookies);
        note.append(option('span','Your rank  #'+mine.rank+' of '+total),option('strong',raceTime(mine.ticks)));
        if(retained)note.append(option('small','Your previous best stays on the board.'));
        else if(mine.rank===1)note.append(option('small','You hold the crown at '+mapName(route)+'!'));
        root.append(note);
      }
      for(const item of leaders.slice(1)){
        const e=score(item);
        if(mine?.rank===item.rank)e.classList.add('myLine');
        root.append(e);
      }
    };
    if(data)return render(data);
    // Both versions read the same scores during rollout. Only a read may
    // fall back. Tickets, submissions and races always use their own version.
    const request={op:'board',route,name:this.a.get('lastBoard'+route)};
    void send<Board>(request).catch(error=>{
      if(route.startsWith('m-') || error instanceof ClubError || version!==this.boardVersion || !navigator.onLine)throw error;
      return send<Board>(request,12000,12);
    }).then(render).catch(error=>{
      if(version===this.boardVersion)say('boardStatus',message(error));
    });
  }
  finish(entry:Submit|undefined,ticks:number,cookies:number,place:string) {
    this.entry=entry;this.finalised=false;
    $('postBtn').hidden=!entry;
    $('postBtn').querySelector('span')!.textContent='Post my time';
    if(!entry)return;
    say('finalTime',raceTime(ticks)+' min');say('finalCookies',cookies+(cookies===1?' cookie':' cookies')+place);
    say('postInfo','Your name and country will appear on the leaderboard.');
    void send<{country:string}>({op:'location'}).then(({country})=>{
      if(entry===this.entry)say('postInfo',country?'On the leaderboard · '+flag(country)+' '+region(country):'Your name will appear on the leaderboard.');
    }).catch(()=>{});
    input('scoreName').value=this.a.get('name')||this.chosenName;
    this.postPanel();
  }
  private postPanel(){say('postStatus','');disable('submitTime',false);this.a.show('entry');}
  private async submit(){
    const name=playerName(input('scoreName').value);
    if(!name)return say('postStatus','Enter 1 to 14 characters, starting with a letter or number.');
    const route=this.a.route(),entry=this.entry;
    disable('submitTime',true);say('postStatus','Verifying your run…');
    try{
      const data=await send<Board>({op:'post',name,...entry},25000,entry && 'ticket' in entry ? entry.rules : undefined);
      this.a.set('name',name);this.a.set('lastBoard'+route,name);
      if(entry!==this.entry)return;
      this.finalised=true;this.chosenName=name;
      if(data.posted && typeof window!=='undefined')window.dispatchEvent(new Event('crc:posted'));
      $('postBtn').querySelector('span')!.textContent='Leaderboard';
      if(!$('entry').inert)this.board(route,data);
    }catch(e){
      if(entry===this.entry){say('postStatus',message(e));disable('submitTime',false);}
    }
  }
  open(error='') {
    this.close();this.a.show('room');
    $('setup').hidden=false;$('lobby').hidden=true;
    disable('hostRoom',false);disable('joinRoom',false);
    say('roomStatus',error);this.roster='';
    input('roomName').value=this.a.get('name')||'';input('digits').value='';
    const runner=LOOKS.find(r=>r.bib===this.a.runner())!;
    $('yourRunner').replaceChildren(face(runner.bib),option('strong',runner.name),option('span',mapName(this.a.route())));
  }
  close(){this.active?.close();this.active=undefined;}
  private async enter(op:'host'|'join'){
    const name=playerName(input('roomName').value),code=input('digits').value;
    if(!name)return say('roomStatus','Enter a name of 1 to 14 characters.');
    if(op==='join'&&!/^\d{4}$/.test(code))return say('roomStatus','Enter the four digits from your host.');
    this.chosenName=name;
    disable('hostRoom',true);disable('joinRoom',true);
    say('roomStatus',op==='host'?'Creating your room…':'Joining the race…');
    const session=this.active=new Session((s,corrected)=>{
      if(this.active!==s)return;
      if(s.race)this.a.update(s,corrected);
      else this.members(s.snap);
    },err=>{
      if(this.active!==session)return;
      if(session.race)this.a.disconnect(err);
      this.open(err);
    });
    try{
      await session.enter({op,name,code,bib:this.a.runner(),route:this.a.route()});
      if(session!==this.active)return;
      this.a.set('name',name);
      say('roomStatus','');$('setup').hidden=true;$('lobby').hidden=false;
      const ok=await this.a.prepare(session.snap.route);
      if(session!==this.active)return;
      if(!ok)return this.open('The map or runner failed to load. Try again.');
      session.command('ready');
    }catch(e){if(this.active===session)this.open(message(e));}
  }
  private members(s:Snapshot){
    const {players,host,me,code,route}=s;
    const ready=players.length>1&&players.every(p=>p.ready);
    disable('launch',!ready);$('launch').hidden=me!==host;
    const key=JSON.stringify([players,me,host]);
    if(this.roster===key)return;
    this.roster=key;
    say('roomCode',code);say('roomMap',mapName(route));say('roomSize',players.length+' / 8');
    say('roomHint',!players[me]?.ready?'Preparing your runner and map…':players.length<2?'Share the code with a friend to get started.':
      !ready?'Waiting for runners to load…':host===me?'Everyone is ready. Start when your group is here.':'Ready! Waiting for the host to start.');
    $('memberList').replaceChildren(...players.map((p,i)=>{
      const runner=LOOKS.find(r=>r.bib===p.bib)!;
      return line(p.name,p.bib,runner.name+(i===host?' · Host':'')+(i===me?' · You':''),p.ready?'Ready':'Loading');
    }));
  }
}
