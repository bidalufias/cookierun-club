import * as THREE from 'three';
import type { Look } from '../runners';
type V = [number, number, number];
type Joint = [string, string | null, V];
export const HIP = .925, ANKLE = .095, LENGTH = (HIP-ANKLE)/2;
export const sides = [-1,1] as const;
export const rig: Joint[] = [
  ['hips',null,[0,HIP,0]],['chest','hips',[0,1.075,0]],['head','chest',[0,1.515,0]],
  ['tail','head',[0,1.756,.096]],['tip','tail',[0,1.746,.228]],
  ['pack','chest',[0,1.298,.138]],
];
for (const s of sides) {
  rig.push(['arm'+s,'chest',[s*.178,1.414,0]],['elbow'+s,'arm'+s,[s*.22,1.145,0]],
    ['hand'+s,'elbow'+s,[s*.247,.916,0]],['thigh'+s,'hips',[s*.095,HIP,0]],
    ['knee'+s,'thigh'+s,[s*.095,.51,0]],['ankle'+s,'knee'+s,[s*.095,ANKLE,0]]);
}
const joint = Object.fromEntries(rig.map(([name],i)=>[name,i]));
// Height, half width, depth radius, centre Z, centre X, weight of the second joint
type Ring = [number,number,number,number?,number?,number?];
type Dye = (u:number,v:number,y:number,i:number)=>string;
type MapUV = (u:number,v:number,y:number,i:number)=>[number,number];
const white = '#ffffff';
const navy = '#181b32';
const ink = '#100f22';
const honey = '#ffa42b';
const solid = ():[number,number] => [1290,1820];

/** A single indexed, skinned mesh. All coordinates in metres, forward is -Z. */
export function figure(k: Look) {
  const p:number[]=[], indices:number[]=[], uv:number[]=[], colors:number[]=[], props:number[]=[];
  const joints:number[]=[],weights:number[]=[], c = new THREE.Color();
  const vertex = (x:number,y:number,z:number,color:string,bone:string,b:string,w:number,t:number[],lit=0) => {
    p.push(x,y,z); c.set(color); colors.push(c.r,c.g,c.b);
    joints.push(joint[bone],joint[b],0,0); weights.push(1-w,w,0,0);
    uv.push(t[0]/2048,1-t[1]/2048); props.push(.84,0,0,lit);
  };
  function grid(start:number,n:number,m:number) {
    for(let i=0;i<m;i++) for(let j=0;j<n;j++){
      const a=start+i*n+j, b=start+i*n+(j+1)%n;
      indices.push(a,b,a+n,b,b+n,a+n);
    }
  }
  // Increasing angle moves from front towards +X. Rings go top to bottom.
  function shell(bone:string,color:string|Dye,rows:Ring[],b=bone,texture:MapUV=solid,n=24,folds=0,face=false) {
    const start=p.length/3;
    rows.forEach(([y,w,d,z=0,x=0,mix=0],i)=>{
      for(let j=0;j<n;j++){
        const jersey=bone==='hips'&&b==='chest';
        const a=jersey ? Math.PI*(j<21 ? j/20-.5 : (j-21)/20+.5) : 2*Math.PI*j/n;
        const u=Math.sin(a),v=Math.cos(a);
        const r=1+folds*(.48*Math.sin(a*5+4*y)+.32*Math.cos(a*8-7*y)+.2*Math.cos(a*3+y*19));
        const tint=typeof color==='string'?color:color(u,v,y,i);
        // Raised nose bridge, lips and cheek planes, receding temples.
        const nose=face && v>0 ? .017*Math.exp(-((u/.15)**2)-((y-1.62)/.030)**2)
          + .006*Math.exp(-((u/.46)**2)-((y-1.592)/.014)**2) : 0;
        // Split the jersey hem across the thighs. On a high knee the front
        // follows the raised leg while the back drapes from the pelvis.
        const hem = jersey && y<.93;
        const hemWeight = THREE.MathUtils.smoothstep(.93-y,0,.236)*.55;
        vertex(x+w*r*u,y,z-d*r*v-nose,tint,bone,hem?'thigh'+(u<0?-1:1):b,hem?hemWeight:mix,texture(u,jersey?(j<21?1:-1):v,y,i),face?1:0);
      }
    });
    grid(start,n,rows.length-1);
  }
  function oval(bone:string,tint:string,[x,y,z]:V,[w,h,d]:V,n=14) {
    const rings:Ring[]=[];
    for(let i=0;i<=8;i++){
      const a=Math.PI*i/8; rings.push([y+h*Math.cos(a),w*Math.sin(a),d*Math.sin(a),z,x]);
    }
    shell(bone,tint,rings,bone,solid,n);
  }
  // Parallel-transport frames along a curved lock of hair, piping or a lace.
  function cord(bone:string,color:string,points:V[],r:number,end=r,depth=1,b=bone,n=7) {
    const start=p.length/3;
    const curve = new THREE.CatmullRomCurve3(points.map(a=>new THREE.Vector3(...a)));
    const count=(points.length-1)*3, frame=curve.computeFrenetFrames(count,false);
    for(let i=0;i<=count;i++){
      const t=i/count,at=curve.getPointAt(t),radius=r+(end-r)*t;
      for(let j=0;j<n;j++){
        const q=2*Math.PI*j/n;
        const point=at.clone().addScaledVector(frame.normals[i],radius*Math.cos(q)).addScaledVector(frame.binormals[i],depth*radius*Math.sin(q));
        vertex(point.x,point.y,point.z,color,bone,b,THREE.MathUtils.smoothstep(t,.14,.65),solid());
      }
    }
    grid(start,n,count);
  }
  const male=k.style==='short'||k.style==='cap', scarf=k.style==='hijab';
  const id=k.bib-1, tx=id%4*512,ty=Math.floor(id/4)*512;
  const hem=[.721,.854,.833,.732,.848,.83,.817,.846][id];
  const shoulders=[1,1.14,.97,1.01,1.18,.99,1,1.065][id];
  const basic:Ring[]=[
    [1.483,.061,.067,0,0,1],[1.46,.139,.081,0,0,1],[1.43,.188*shoulders,.099,0,0,1],
    [1.365,.18*shoulders,.119,-.007,0,1],[1.287,.167*shoulders,.123,-.008,0,1],
    [1.20,.157*shoulders,.114,0,0,.88],[1.113,.15*shoulders,.114,.002,0,.65],
    [1.062,.155*shoulders,.112,0,0,.38],[1.026,.161*shoulders,.12,0,0,.18],
    [.96,.194,.151,.004],[.9,.214,.178,.002],[hem+.026,.224,scarf?.214:.186,.002],
    [hem,.228,scarf?.224:.19,.001],[hem+.006,.196,scarf?.2:.145,.009],
  ];
  // Each half of the torso projects onto its own side of the shirt print.
  const bodyUV:MapUV=(u,v,y)=>[tx+(v>0?128:384)-u*114*(v>0?1:-1),ty+1035+(1.483-y)/(1.483-hem)*484];
  shell('hips',white,basic,'chest',bodyUV,42,.056);
  shell('chest',k.skin,[[1.62,.069,.059,.002],[1.53,.053,.056,.004],[1.48,.067,.067,.006],[1.445,.104,.08]]);
  shell('chest',k.trim,[[1.494,.067,.069],[1.48,.078,.075],[1.465,.098,.081]]);
  shell('chest',k.top,[[1.491,.071,.072],[1.481,.086,.083],[1.466,.099,.086]]);
  // Waist underneath the hem.
  oval('hips',k.pants,[0,.913,.005],[.133,.078,.104]);
  for(const s of sides){
    const x=.09*s,thigh='thigh'+s,knee='knee'+s,ankle='ankle'+s;
    const arm='arm'+s,fore='elbow'+s,hand='hand'+s;
    const a=.178*s,el=.22*s,w=.247*s;
    const stripe = k.bib===4 ? '#5ae4e8': k.shoe;
    const pants:Ring[]=[
      [.933,.05,.069,0,x],[.885,.074,.088,0,x],[.818,.078,.091,0,x],
      [.776,scarf?.074:.089,scarf?.084:.101,0,x],[.686,.088,.097,.002,x],[.61,.079,.089,.003,x],
      [.569,.079,.079,0,x,.06],[.548,.076,.086,-.004,x,.16],
      [.51,.077,.082,0,x,.5],[.475,.073,.074,.006,x,.86],[.445,.071,.077,.004,x,1],
      [.37,.076,.08,.014,x,1],[.292,.063,.069,.01,x,1],[.236,.063,.058,.003,x,1],
      [.216,.072,.065,0,x,1],[.203,.057,.054,.005,x,1],[.196,.063,.057,.002,x,1],
      [.181,.046,.048,0,x,1],[.15,.046,.047,0,x,1],[.15,.035,.035,0,x,1],
    ];
    shell(thigh,(u,v,y)=> y<.182 ? navy : s*u>.91 && v<-.09 && v>-.33 ? stripe : k.pants,pants,knee,solid,36,.105);
    shell(knee,k.sock,[[.182,.04,.04,0,x],[.115,.038,.04,0,x],[.07,.036,.035,0,x]]);
    // Layered outsole, foam midsole, running upper and crossing laces.
    shell(ankle,(u,v,y,i)=>i>=8?navy:i>=6?k.trim:i===5?white:k.shoe,[
      [.138,.042,.055,-.008,x],[.123,.055,.071,-.01,x],[.103,.058,.082,-.014,x],
      [.079,.061,.116,-.044,x],[.062,.062,.134,-.059,x],[.049,.064,.138,-.061,x],
      [.042,.066,.14,-.06,x],[.014,.066,.14,-.06,x],[.007,.062,.134,-.058,x],
      [.001,.056,.104,-.056,x],[.001,.001,.001,-.056,x]
    ]);
    for(let j=0;j<4;j++){
      const z=-.064-j*.019, y=.13-j*.013;
      cord(ankle,white,[[x-.034,y-.013,z],[x,y,z-.01],[x+.034,y-.012,z-.012]],.005);
    }
    cord(ankle,white,[[x+s*.056,.09,.013],[x+s*.064,.063,-.033],[x+s*.057,.07,-.106]],.007,.0035);
    cord(ankle,k.trim,[[x-.042,.081,.048],[x,.085,.07],[x+.042,.081,.048]],.007);
    // Relaxed hand, individual knuckles, swept thumb and sports watch.
    const sleeve=k.sleeves??k.skin, flex=male?1.15:1;
    oval(arm,k.top,[a,1.412,0],[male?.069:.058,.059,.066]);
    shell(arm,sleeve,[[1.431,.045,.05,0,a],[1.3,.048*flex,.05*flex,0,s*.196],[1.206,.043*flex,.043*flex,0,s*.211],
      [1.145,.038*flex,.042*flex,0,el,.5],[1.11,.039*flex,.045*flex,0,s*.224,1],[1.055,.04*flex,.041*flex,0,s*.23,1],
      [.949,.026,.028,0,w,1],[.898,.025,.024,0,w,1]],fore);
    const bicep = male?.077:.067;
    shell(arm,(u,v,y,i)=>i===5?k.trim:k.top,[
      [1.463,.023,.038,0,a*.85],[1.438,.059,.066,0,a*.953],[1.392,bicep,.084,0,a],
      [1.343,bicep,.079,0,a*1.1],[1.299,bicep,.078,0,s*.20],
      [1.289,bicep,.079,0,s*.202],[1.279,bicep,.078,0,s*.204],[1.278,.032,.032,0,s*.204]
    ],arm,solid,20,.045);
    if (s===-1) {
      shell(fore,stripe,[[.965,.033,.035,0,w],[.931,.034,.035,0,w]]);
      oval(fore,navy,[w+s*.029,.948,0],[.01,.02,.022],10);
    }
    oval(hand,k.skin,[w,.884,-.006],[.033,.053,.041]);
    for(let j=0;j<4;j++) oval(hand,k.skin,[w-s*.008,.855+j*.003,-.033+j*.017],[.027,.029,.012],8);
    cord(hand,k.skin,[[w-s*.01,.906,-.03],[w-s*.029,.887,-.044],[w-s*.033,.87,-.024]],.016,.011);
    // Padded straps and brass hardware.
    for(const [r,col] of [[.024,navy],[.025,honey]] as const) {
      const xx=s*(male?.138:.123);
      if(col===honey) cord('chest',col,[[xx,1.4,-.096],[xx,1.385,-.102]],r,r,.6);
      else cord('chest',col,[[s*.145,1.065,.045],[xx,1.18,-.089],[xx,1.32,-.11],[xx,1.445,-.061],[xx,1.457,.033],[s*.115,1.374,.136]],r,r,.63);
    }
  }
  // Rim, toasted edge, dark zip and domed, irregular chocolate chunks.
  oval('pack',navy,[0,1.268,.158],[.176,.18,.074],28);
  oval('pack','#965023',[0,1.268,.191],[.17,.174,.079],30);
  oval('pack',k.cookie,[0,1.268,.204],[.164,.165,.078],32);
  for(const [x,y,q] of [[-.09,.065,1.06],[.043,.102,.9],[.103,.021,1.12],[.008,.013,.88],[-.111,-.03,.79],[-.053,-.097,1.1],[.061,-.087,.85]]){
    const z=.204+.077*Math.sqrt(1-(x*x+y*y)/.027);
    oval('pack',k.chip,[x,1.268+y,z],[.023*q,.021*q,.014],7);
    oval('pack','#905030',[x-.005,1.277+y,z+.011],[.011,.004,.002],6);
  }
  for(let i=1;i<=26;i++){
    const a=i*2.4,r=.153*Math.sqrt(i/26);
    oval('pack','#bc652a',[r*Math.cos(a),1.268+r*Math.sin(a),.204+.078*Math.sqrt(1-r*r/.027)],[.004,.003,.002],5);
  }
  // Portrait landmarks measured in pixels of a 444 px tile. Use a separate
  // horizontal profile at jaw, lips and cheek to avoid projected neck pixels.
  const headStart=p.length;
  const [cx,eye,chin,half,faceTint]=([
    [223,197,406,136,'#ffffff'],[230,196,415,141,'#ffffff'],[225,202,411,140,'#ffffff'],
    [233,200,409,134,'#ffe0c9'],[224,187,416,141,'#ffffff'],[240,194,407,136,'#ffffff'],[234,200,415,137,'#fff4e6'],
    [222,196,419,141,'#ffffff']
  ] as const)[id];
  const skull:Ring[]=[
    [1.782,.018,.03,.018],[1.759,.076,.087,.014],[1.731,.097,.108,.012],
    [1.703,.108,.114,.009],[1.669,.11,.119,.009],[1.654,.11,.118,.008],[1.641,.109,.119,.006],
    [1.631,.106,.117,.005],[1.62,.103,.118,.002],[1.61,.099,.117,0],
    [1.594,.09,.11,-.005],[1.58,.078,.103,-.012],[1.563,.059,.084,-.024],
    [1.549,.036,.059,-.046],[1.542,.021,.043,-.057],[1.54,.004,.005,-.086]
  ];
  const fx=[.1,.57,.76,.88,.96,.97,.97,.966,.95,.92,.856,.73,.55,.36,.2,.04];
  shell('head',faceTint,skull,'head',(u,v,y,i)=>{
    const py = eye + (1.655-y)*(y>1.655 ? 1460 : (chin-eye-8)/.115);
    const px = cx - u*half*fx[i]*.963;
    return [tx+px*512/443.5,ty+py*512/443.5];
  },48,0,true);
  // Sculpt a cap of hair or fabric around the skull, leaving a face opening.
  const hair=k.wrap??k.hair, hood=scarf?1.09:1;
  const hairline=(a:number,t:number,offset=0):V=>{
    const v=Math.cos(a),u=Math.sin(a);
    const edge=1.09+1.47*THREE.MathUtils.smoothstep(1-v,.04,1.38);
    const phi=t*edge;
    const radius=hood*(1+.029*Math.sin(11*a+phi*1.3)*Math.sin(phi))+offset;
    return [.119*radius*u*Math.sin(phi),1.658+.145*radius*Math.cos(phi),.009-.143*radius*v*Math.sin(phi)];
  };
  const mark=p.length/3;
  for(let i=0;i<=18;i++)for(let j=0;j<48;j++){
    const a=2*Math.PI*j/48,t=i/18;
    const [x,y,z]=hairline(a,t);
    vertex(x,y,z,i===18?ink:hair,'head','head',0,solid());
  }
  grid(mark,48,18);
  for(const s of sides) {
    if(!scarf) oval('head',k.skin,[s*.108,1.63,-.002],[.018,.032,.018]);
    for(let l=0;l<5;l++){
      const a=s*(.48+l*.54);
      const path=[.1,.3,.53,.7,.85,.96].map(t=>hairline(a+s*.23*(t-.5),t,.006));
      cord('head',scarf?(id===0?'#41416a':'#a684e6'):'#51374a',path,.0025,.0005);
    }
    if(!scarf && !male) {
      cord('head',hair,[[s*.069,1.724,-.072],[s*.107,1.693,-.066],[s*.115,1.612,-.052],[s*.105,1.54,-.076]],.014,.001);
    }
  }
  if (scarf) {
    for(const s of sides) {
      cord('head',hair,[[s*.105,1.7,-.04],[s*.112,1.615,-.03],[s*.086,1.545,-.056],[0,1.505,-.073]],.026,.043);
    }
    shell('head',hair,[[1.68,.12,.125,.04],[1.592,.129,.107,.035],[1.541,.125,.105,.02],[1.486,.15,.132,.007],[1.455,.161,.116,0,0,.6],[1.413,.124,.105,-.014,0,1]],'chest',solid,28,.063);
    for(let i=0;i<3;i++) cord('head',i===1?hair:id===0?'#39355f':'#9968e3',
      [[-.112,1.539-i*.018,0],[-.069,1.504-i*.018,-.093],[.05,1.481-i*.019,-.117],[.138,1.505-i*.018,0]],.019,.012);
  }
  if(k.band&&k.style!=='buns') {
    const base=p.length/3;
    for(let i=0;i<=5;i++) for(let j=0;j<48;j++){
      const a=2*Math.PI*j/48, v=Math.cos(a),phi=1.25-.42*v+.07*(i-2.5);
      const f=(scarf?1.166:1.11)*Math.sin(phi);
      vertex(.123*Math.sin(a)*f,1.658+(scarf?.17:.164)*Math.cos(phi),.01-.143*v*f,
        i===0||i===5?hair:k.band,'head','head',0,solid());
    }
    grid(base,48,5);
  }
  if(k.style==='pony'){
    const long=k.bib===6;
    // Offset the locks so the ponytail reads even when viewed straight from behind.
    for(let j=-3;j<=3;j++){
      const dx=j*.021, extra=long?.106:0;
      const path:V[]=[[dx*.48,1.748,.075],[dx,1.825-.006*j*j,.163],
        [dx*1.17+.032,1.79,.237],[dx*1.3+.065,1.672-extra*.3,.278],
        [dx*1.24+.131,1.589-extra,.34],[dx+.204,1.59-extra+dx*.5,.373+dx*.35]];
      cord('tail',j%3===0?'#352538':k.hair,path,.043,.002,1.14,'tip',10);
      if(j%2===0) cord('tail','#654052',path.map(([x,y,z])=>[x,y+.012,z+.026]),.004,.001,1,'tip');
    }
    oval('tail',k.band!,[0,1.774,.126],[.068,.042,.038]);
  }
  if(k.style==='buns') for(const s of sides){
    oval('head',honey,[s*.091,1.768,.049],[.053,.038,.045]);
    oval('head',hair,[s*.106,1.796,.054],[.064,.062,.062]);
    for(let i=-1;i<=1;i++)cord('head','#553143',[[s*.055,1.799+i*.017,.065],[s*.092,1.806+i*.02,.111],[s*.15,1.798+i*.02,.085]],.004,.002);
  }
  if(k.style==='short') for(let i=-4;i<=4;i++){
    const x=i*.023;
    cord('head',hair,[[x,1.737,-.064],[x+.023,1.811-Math.abs(x)*.41,-.036],[x+.071+.019*Math.sin(i*2),1.847-Math.abs(x)*.69+.018*Math.sin(i*3),.046]],.036,.002);
  }
  if(k.bib===8) cord('head',k.top,[[.065,1.718,-.092],[.03,1.787,-.071],[-.028,1.834,-.025]],.012,.003);
  if(k.style==='cap'){
    oval('head',hair,[0,1.737,.007],[.132,.091,.145],24);
    oval('head',k.top,[0,1.712,-.125],[.127,.011,.103],28);
    oval('head',hair,[0,1.717,-.121],[.127,.012,.103],28);
    oval('head',honey,[0,1.828,.009],[.014,.007,.014]);
  }
  for (let i=headStart;i<p.length;i+=3) p[i]*=male?.954:.90;
  const g=new THREE.BufferGeometry();
  const attr=(name:string,a:number[],size:number)=>g.setAttribute(name,new THREE.Float32BufferAttribute(a,size));
  attr('position',p,3); attr('color',colors,3); attr('uv',uv,2); attr('aMat',props,4);
  attr('skinWeight',weights,4); g.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(joints,4));
  g.setIndex(indices); g.computeVertexNormals(); return g;
}
