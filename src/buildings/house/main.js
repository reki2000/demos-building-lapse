
(()=>{'use strict';
const $=id=>document.getElementById(id),canvas=$('world'),scene=$('scene');let gl;
try{gl=canvas.getContext('webgl',{antialias:true,depth:true,alpha:false,preserveDrawingBuffer:false});if(!gl)throw Error('WebGL context unavailable');}catch(err){scene.classList.add('no-webgl');const d=document.createElement('div');d.className='err';d.textContent='このデモはWebGL必須です。WebGLが有効なブラウザで開いてください。';scene.append(d);document.querySelectorAll('button,input').forEach(b=>b.disabled=true);return}
const MATS=['stone','wood','tile','joinery'],COL={stone:'#bcb09b',wood:'#b78556',tile:'#c16c4b',joinery:'#a9d0cf'};
const PLACES={stone:{src:[-12,0,-6],depot:[-6.5,0,-3.0],name:'採石場'},wood:{src:[-12.5,0,6.3],depot:[-6.7,0,2.8],name:'製材所'},tile:{src:[12,0,-6.5],depot:[6.7,0,-3],name:'瓦工房'},joinery:{src:[12,0,6.2],depot:[6.7,0,3],name:'建具工房'}};
let phases=[],tasks=[],workers=[],stock={},supply={},used={},carried={},lifts=0,teamLifts=0,recoveredWood=0,built=new Set(),scaffolds=new Set(),time=0,speed=32,played=true,finished=false,selected=-1,desiredWorkers=6,events=[],lastFrame=0,lastUI=0,showStructure=false,focus=false;
const maxStock={stone:24,wood:28,tile:28,joinery:12},batch={stone:8,wood:7,tile:12,joinery:5};
const rand=(a,b,c=0)=>{let n=Math.imul((a+27)|0,73856093)^Math.imul((b+17)|0,19349663)^Math.imul((c+9)|0,83492791);n^=n>>>13;return ((n>>>0)%1000)/1000};
function phase(name,label){phases.push({name,label,ids:[]});return phases.length-1}
function task(kind,mat,loc,opts={}){let t={id:tasks.length,kind,mat,x:loc[0],y:loc[1],z:loc[2],phase:phases.length-1,state:'todo',...opts};tasks.push(t);phases.at(-1).ids.push(t.id);return t}
const height=3.1,baseY=.3,width=8.2,depth=6.2;
function framePosts(level){const y=baseY+level*height;const out=[];for(const z of [-3.05,3.05])for(const x of [-4,-2,0,2,4])out.push([x,y,z]);for(const x of [-4,4])for(const z of [-1.5,0,1.5])out.push([x,y,z]);return out}
function framesH(level){const y=baseY+(level+1)*height-.12;let out=[];for(const z of [-3.05,3.05])for(let i=0;i<4;i++)out.push([[-4+i*2,y,z],[-2+i*2,y,z]]);for(const x of [-4,4])for(let i=0;i<4;i++)out.push([[x,y,-3.05+i*1.525],[x,y,-1.525+i*1.525]]);return out}
const sections=[];for(let level=0;level<2;level++){for(const z of [-3.05,3.05])for(let i=0;i<4;i++)sections.push({level,wall:'front',dir:1,z,x0:-4+i*2,x1:-2+i*2,side:z>0?'front':'back',bay:i});for(const x of [-4,4])for(let i=0;i<4;i++)sections.push({level,wall:'side',dir:2,x,z0:-3.05+i*1.525,z1:-1.525+i*1.525,side:x>0?'right':'left',bay:i})}
function panelType(s){if(s.level===0&&s.side==='front'&&s.bay===2)return 'door';if(s.level===0&&(s.side==='front'&&[0,3].includes(s.bay)||s.side==='back'&&[0,3].includes(s.bay)||s.side==='left'&&s.bay===1||s.side==='right'&&s.bay===2))return 'window';if(s.level===1&&(s.side==='front'&&[0,3].includes(s.bay)||s.side==='back'&&[0,3].includes(s.bay)||s.side==='left'&&s.bay===2||s.side==='right'&&s.bay===1))return 'window';return 'solid'}
function panelPos(s){return s.wall==='front'?[(s.x0+s.x1)/2,baseY+s.level*height+1.5,s.z]:[s.x,baseY+s.level*height+1.5,(s.z0+s.z1)/2]}
function buildPlan(){tasks=[];phases=[];
 phase('FOUNDATION','採石場の石を使って、基礎を一個ずつ据え付ける');
 for(const z of [-3.05,3.05])for(let i=0;i<9;i++)task('foundation','stone',[-4+i,.10,z],{sx:.98,sy:.45,sz:.56});
 for(const x of [-4,4])for(let i=1;i<6;i++)task('foundation','stone',[x,.10,-3+i],{sx:.56,sy:.45,sz:.98});
 phase('SILLS','土台を配置し、木材の骨組みが載る準備をする');
 for(const z of [-3.05,3.05])for(let i=0;i<4;i++)task('sill','wood',[-3+i*2,.48,z],{a:[-4+i*2,.48,z],b:[-2+i*2,.48,z],r:.16});
 for(const x of [-4,4])for(let i=0;i<4;i++)task('sill','wood',[x,.48,-2.29+i*1.525],{a:[x,.48,-3.05+i*1.525],b:[x,.48,-1.525+i*1.525],r:.16});
 phase('HOIST_SETUP','滑車と手動ウインチを組み、長い部材を揚重できるようにする');
 task('hoist','wood',[5.55,.9,3.85]);
 for(let level=0;level<2;level++){
  if(level===1){phase('FLOOR_JOISTS','2階床を支える根太を一本ずつ架ける');for(let i=0;i<17;i++){let x=-3.85+i*.48;task('joist','wood',[x,3.49,0],{a:[x,3.49,-3],b:[x,3.49,3],r:.13})}
    phase('FLOOR_PLANKS','根太の上へ床板を運んで敷き詰める');for(let i=0;i<26;i++){let z=-2.97+i*.23;task('floorPlank','wood',[0,3.63,z],{x0:-3.9,z0:z,sx:7.8,sz:.21})}}
  phase(level===0?'GROUND_POSTS':'UPPER_POSTS',level===0?'1階の柱を立て、仕口を組み合わせる':'2階の柱を一本ずつ立てる');
  for(const p of framePosts(level))task('post','wood',[p[0],p[1]+1.44,p[2]],{a:[p[0],p[1],p[2]],b:[p[0],p[1]+2.88,p[2]],r:.17,level});
  phase(level===0?'GROUND_SCAFFOLD':'UPPER_SCAFFOLD',level===0?'梁の架設に先立ち、外周に作業用足場を組む':'2階の梁と屋根の作業用足場を組む');
  for(const side of ['front','back','left','right'])task('scaffold','wood',side==='front'?[0,level===0?2.65:6.0,4.0]:side==='back'?[0,level===0?2.65:6.0,-4.0]:side==='left'?[-4.9,level===0?2.65:6,0]:[4.9,level===0?2.65:6,0],{side,level});
  phase(level===0?'GROUND_BEAMS':'UPPER_BEAMS',level===0?'1階の横架材と胴差を架ける':'2階の横架材をつなぐ');
  for(const [a,b] of framesH(level))task('beam','wood',[(a[0]+b[0])/2,a[1],(a[2]+b[2])/2],{a,b,r:.17,level});
  phase(level===0?'GROUND_BRACES':'UPPER_BRACES',level===0?'柱と梁の間に壁一面の筋交いを架ける':'上階の壁一面に筋交いを組み込む');
  for(const s of sections.filter(s=>s.level===level&&panelType(s)==='solid')){
   // Full-height diagonals connect the structural posts and beams, not the center of a panel.
   // Open bays are kept clear for windows and doors; mirror consecutive diagonals for a timber-frame rhythm.
   const low=baseY+level*height+.28, high=baseY+level*height+2.78;
   const reverse=((s.bay+level)%2===1);
   const lo=s.wall==='front'?s.x0+.18:s.z0+.18;
   const hi=s.wall==='front'?s.x1-.18:s.z1-.18;
   const along0=reverse?hi:lo, along1=reverse?lo:hi;
   const a=s.wall==='front'?[along0,low,s.z]:[s.x,low,along0];
   const b=s.wall==='front'?[along1,high,s.z]:[s.x,high,along1];
   task('brace','wood',[(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2],{a,b,r:.112,level,side:s.side});
  }
   phase(level===0?'GROUND_INFILL':'UPPER_INFILL',level===0?'竹木舞の下地に漆喰パネルを施工する':'上階の外壁パネルをはめ込む');
  for(const s of sections.filter(s=>s.level===level))task('panel','wood',panelPos(s),{section:s,opening:panelType(s),level});
 }
 phase('ROOF_TRUSS','屋根を支える棟木と垂木を組み上げる');
 for(let i=0;i<9;i++){let x=-3.8+i*.95;task('ridge','wood',[x,8.77,0],{a:[x-.47,8.77,0],b:[x+.47,8.77,0],r:.12})}
 for(let i=0;i<15;i++){let x=-4.15+i*.59;for(const side of [-1,1])task('rafter','wood',[x,7.47,side*1.68],{a:[x,8.72,0],b:[x,6.2,side*3.55],r:.12,side})}
 phase('ROOF_BATTENS','垂木の上に瓦桟を横方向へ固定して瓦の支持を作る');
 for(const side of [-1,1])for(let row=0;row<7;row++)for(let i=0;i<4;i++){
  const z=side*(row+.55)*.51,y=8.72-(row+.55)*.365-.09,x=-4.2+i*2.1;
  task('batten','wood',[x+1.05,y,z],{a:[x,y,z],b:[x+2.1,y,z],r:.052,side});
 }
 phase('GABLES','切妻の妻壁と小屋裏の骨組みを施工する');for(const x of [-4.0,4.0])task('gable','wood',[x,7.35,0],{side:x<0?'left':'right'});
 phase('CHIMNEY','屋根を貫く煙突を、石材で一段ずつ積む');for(let i=0;i<14;i++)task('chimney','stone',[2.45,5.95+i*.31,-.78],{level:i});
 phase('ROOF_TILES','軒先から棟へ向けて瓦を一枚ずつ葺く');for(const side of [-1,1])for(let row=6;row>=0;row--)for(let col=0;col<13;col++)task('tile','tile',[-3.94+col*.66,8.72-(row+.5)*.365,side*(row+.5)*.502],{side,row,col});
 phase('WINDOWS_DOOR','建具工房から窓・扉を運んで取り付ける');
 for(const s of sections.filter(s=>panelType(s)!=='solid'))task(panelType(s),'joinery',panelPos(s),{section:s,level:s.level});
 phase('FINISH','足場を上段から順に解体し、滑車を撤収する');for(const level of [1,0])for(const side of ['front','back','left','right'])task('dismantle',null,side==='front'?[0,level?6:2.65,4]:side==='back'?[0,level?6:2.65,-4]:side==='left'?[-4.9,level?6:2.65,0]:[4.9,level?6:2.65,0],{side,level});
 task('hoistDismantle',null,[5.55,0,3.85]);
}
function init(){buildPlan();built.clear();scaffolds.clear();time=0;finished=false;lifts=0;teamLifts=0;recoveredWood=0;stock=Object.fromEntries(MATS.map(m=>[m,0]));supply=Object.fromEntries(MATS.map(m=>[m,0]));used=Object.fromEntries(MATS.map(m=>[m,0]));carried=Object.fromEntries(MATS.map(m=>[m,0]));workers=[];selected=-1;events=[];for(let i=0;i<desiredWorkers;i++)addWorker(i);played=true;$('play').textContent='❚❚ 一時停止';log('着工。資材は各工房から搬入します');updateUI(true)}
function addWorker(i){workers.push({id:i,pos:[-7.7+(i%4)*.45,0,1.8+Math.floor(i/4)*.5],path:[],mode:'idle',task:null,mat:null,load:0,progress:0,duration:0,cart:false,working:false,retire:false,direction:0,helperId:-1,leadId:-1,hoistLifted:false,retireAfter:false});}
function log(s){events.unshift({t:Math.floor(time/60),text:s});if(events.length>6)events.pop()}
const phaseNow=()=>phases.findIndex(p=>p.ids.some(i=>tasks[i].state!=='done'));
const phaseDemand=m=>{let pi=phaseNow();return pi<0?0:phases[pi].ids.reduce((s,i)=>s+(tasks[i].mat===m&&tasks[i].state!=='done'?1:0),0)};
const inflightSupply=m=>workers.some(w=>w.mat===m&&w.mode.startsWith('supply'));
const reserved=m=>workers.reduce((s,w)=>s+(w.task&&w.task.mat===m&&w.mode==='to-depot'?1:0),0);
function path(w,points,mode){w.path=points.map(p=>p.slice());w.mode=mode}
const groundWay=(x,z)=>[x,0,z];
 const RIG=[5.65,0,4.85];
 const isHeavy=t=>t?.mat==='wood'&&['post','beam','joist','floorPlank','ridge','rafter','batten'].includes(t.kind)&&((t.a&&Math.hypot(...t.a.map((v,i)=>t.b[i]-v))>1.7)||t.kind==='floorPlank');
 const isRoof=t=>t&&['tile','batten','rafter','ridge','gable','chimney'].includes(t.kind);
 const rigHeight=t=>Math.max(1.3,Math.min(9.4,(t?.y||1)+.8));
 
function routeToDepot(w,m){let p=[];let h=w.pos[1];if(h>.25){p.push([5.25,h,4.15]);p.push([5.25,0,4.15]);}p.push([...PLACES[m].depot]);return p}
function buildStand(t){let side=t.section?.side || t.side;if(['scaffold','dismantle'].includes(t.kind))side=t.side;
 if(!side||!['front','back','left','right'].includes(side)){let dx=t.x/4.0,dz=t.z/3.05;side=Math.abs(dx)>Math.abs(dz)?(dx>0?'right':'left'):(dz>0?'front':'back')}
 const h=t.kind==='foundation'||t.kind==='sill'||t.kind==='post'&&t.level===0||t.kind==='scaffold'&&t.level===0?0:
  t.kind==='dismantle'&&t.level===0?2.65:
  t.kind==='panel'&&t.level===0||t.kind==='brace'&&t.level===0||t.kind==='beam'&&t.level===0?2.65:
  t.kind==='joist'||t.kind==='floorPlank'||t.kind==='post'&&t.level===1?3.55:
  t.kind==='panel'&&t.level===1||t.kind==='brace'&&t.level===1||t.kind==='beam'&&t.level===1||t.kind==='scaffold'&&t.level===1?5.95:
  t.kind==='dismantle'&&t.level===1?5.95:
  ['ridge','rafter','batten','tile','gable','chimney'].includes(t.kind)?6.85:
  t.kind==='window'||t.kind==='door'?t.level?5.95:2.65:0;
 let x=side==='right'?4.95:side==='left'?-4.95:Math.max(-4.05,Math.min(4.05,t.x));
 let z=side==='front'?4.05:side==='back'?-4.05:Math.max(-3.1,Math.min(3.1,t.z));
 if(isRoof(t)){
    const sign=t.z>=0?1:-1;
    if(t.kind==='tile'||t.kind==='batten'){
      const roofZ=Math.max(.32,Math.min(3.3,Math.abs(t.z)));
      // The plank at roof edge is a temporary walking access; the roofer advances upslope.
      return {side,pos:[Math.max(-3.85,Math.min(3.85,t.x)),8.76-roofZ*.713+.28,sign*roofZ],roof:true};
    }
    z=sign*4.05;
  }
  return {side,pos:[x,h,z]};}
function perimeterPath(start,end,h){let xmin=-5.05,xmax=5.05,zmin=-4.12,zmax=4.12,Lx=xmax-xmin,Lz=zmax-zmin,P=2*(Lx+Lz);
 function s(p){if(p[2]>=zmax-.05)return Math.max(0,Math.min(Lx,p[0]-xmin));if(p[0]>=xmax-.05)return Lx+Math.max(0,Math.min(Lz,zmax-p[2]));if(p[2]<=zmin+.05)return Lx+Lz+Math.max(0,Math.min(Lx,xmax-p[0]));return 2*Lx+Lz+Math.max(0,Math.min(Lz,p[2]-zmin))}
 function at(t){t=(t%P+P)%P;if(t<Lx)return[xmin+t,h,zmax];t-=Lx;if(t<Lz)return[xmax,h,zmax-t];t-=Lz;if(t<Lx)return[xmax-t,h,zmin];t-=Lx;return[xmin,h,zmin+t]}
 let a=s(start),b=s(end),cw=(b-a+P)%P,ccw=P-cw,dir=cw<=ccw?1:-1,count=Math.ceil(Math.min(cw,ccw)/1.1),out=[];for(let i=1;i<=count;i++)out.push(at(a+dir*Math.min(cw,ccw)*i/count));out.push(end.slice());return out}
function routeToSite(w,t){const stand=buildStand(t),dst=stand.pos,h=stand.roof?6.85:dst[1],p=[];
   p.push([5.25,0,4.12]);if(h>.3){let k=Math.ceil(h/.55);for(let i=1;i<=k;i++)p.push([5.25+(i%2)*.28,h*i/k,4.12]);p.push([5.05,h,4.12]);
   if(stand.roof){const sign=dst[2]>=0?1:-1,outer=[dst[0],h,4.12*sign];p.push(...perimeterPath([5.05,h,4.12],outer,h));
     p.push([dst[0],6.24,3.48*sign]);const n=Math.max(1,Math.ceil((3.48-Math.abs(dst[2]))/.45));for(let i=1;i<=n;i++){let z=(3.48+(Math.abs(dst[2])-3.48)*i/n);p.push([dst[0],8.76-.713*z+.28,z*sign])}
   }else p.push(...perimeterPath([5.05,h,4.12],dst,h));
   }else p.push(dst);return p}
function beginSupply(w,m){w.mat=m;w.cart=true;path(w,[...routeToDepot(w,m),PLACES[m].src],'supply-to-source')}
function assign(w){if(w.retire)return;let pi=phaseNow();if(pi<0)return;
 const open=phases[pi].ids.map(i=>tasks[i]).filter(t=>t.state==='todo');
 for(const t of open){if(!t.mat||stock[t.mat]-reserved(t.mat)>0){t.state='claimed';w.task=t;w.mat=t.mat;w.cart=false;w.progress=0;w.helperId=-1;w.hoistLifted=false;
    if(isHeavy(t)){const mate=workers.find(q=>q!==w&&!q.retire&&!q.retireAfter&&q.mode==='idle'&&q.task===null);
      if(mate){w.helperId=mate.id;mate.leadId=w.id;mate.task=t;mate.mat=null;mate.load=0;mate.cart=false;path(mate,[RIG.slice()],'rigging-to-hoist')}
    }
    if(t.mat)path(w,routeToDepot(w,t.mat),'to-depot');else path(w,routeToSite(w,t),'to-site');return}}
 const demanded=MATS.filter(m=>phaseDemand(m)>stock[m]+carried[m]);
 for(const m of demanded){if(!inflightSupply(m)){beginSupply(w,m);return}}
 w.mode='idle';}
function stepMove(w,dt){let remain=dt;while(remain>1e-4&&w.path.length){const p=w.path[0],o=w.pos,d=[p[0]-o[0],p[1]-o[1],p[2]-o[2]],len=Math.hypot(...d);if(len<.025){w.pos=p;w.path.shift();continue}let speed=w.mode.startsWith('supply')?3.8:4.3;if(Math.abs(d[1])>.12)speed=2.4;const move=Math.min(len,speed*remain);const a=move/len;const next=[o[0]+d[0]*a,o[1]+d[1]*a,o[2]+d[2]*a];
  // Congestion: pause when stepping toward an occupied location on a narrow elevated platform.
  if(w.pos[1]>1&&workers.some(q=>q!==w&&!q.retire&&q.mode!=='idle'&&q.pos[1]>1&&Math.abs(q.pos[1]-next[1])<.35&&Math.hypot(q.pos[0]-next[0],q.pos[2]-next[2])<.28&&q.id<w.id))break;
  w.direction=Math.atan2(d[2],d[0]);w.pos=next;remain-=move/speed;if(move>=len-.001){w.pos=p;w.path.shift()}}
 if(!w.path.length){arrived(w)} }
function arrived(w){const t=w.task,m=w.mat;
 switch(w.mode){
 case 'supply-to-source':w.mode='supply-loading';w.progress=0;w.duration=2.2;break;
 case 'supply-from-source':w.mode='supply-unload';w.progress=0;w.duration=1.6;break;
 case 'rigging-to-hoist':w.mode='rigging-ready';break;
  case 'to-hoist':w.mode='waiting-rigger';w.progress=0;w.duration=2.6+Math.min(4,(Math.abs(t?.y||0))*.35);break;
  case 'to-depot':if(stock[m]<=0){w.mode='waiting-stock';break;}stock[m]--;carried[m]++;w.load=1;w.mode='loading';w.progress=0;w.duration=.85;break;
 case 'to-site':w.mode='install';w.progress=0;w.duration=t.kind==='foundation'?2.4:['post','joist','beam','rafter','ridge'].includes(t.kind)?3.2:t.kind==='tile'?1.2:t.kind==='panel'?2.7:t.kind==='scaffold'||t.kind==='dismantle'?3.2:1.8;break;
 case 'rigging-home':w.mode='idle';w.task=null;w.mat=null;w.load=0;w.cart=false;if(w.retireAfter)w.retire=true;break;
  case 'to-home':w.mode='idle';w.task=null;w.mat=null;w.load=0;w.cart=false;if(w.retireAfter)w.retire=true;break;
 case 'to-recovery':stock.wood++;carried.wood--;recoveredWood++;w.load=0;log('足場材を木材デポへ返却');path(w,[[ -7.7+(w.id%4)*.45,0,1.8+Math.floor(w.id/4)*.5 ]],'to-home');break;
 }}
function releaseRigger(w){if(w.helperId<0)return;const mate=workers.find(q=>q.id===w.helperId);
   if(mate&&!mate.retire){mate.leadId=-1;mate.task=null;mate.mat=null;mate.load=0;path(mate,[[-7.7+(mate.id%4)*.45,0,1.8+Math.floor(mate.id/4)*.5]],'rigging-home')}
   w.helperId=-1;
 }
 function completed(t){t.state='done';built.add(t.id);if(t.kind==='scaffold')scaffolds.add(`${t.level}-${t.side}`);if(t.kind==='dismantle')scaffolds.delete(`${t.level}-${t.side}`);if(t.mat){carried[t.mat]--;used[t.mat]++}if(t.kind==='dismantle')log(`足場 ${t.level+1} 段・${t.side} 側を回収`);if(t.kind==='hoistDismantle')log('揚重機を解体・回収');let pi=phaseNow();if(pi>=0&&tasks.filter(t=>t.phase===pi).every(t=>t.state==='done'))log(`${phases[pi].name} 完了`)}
function finishWorker(w){const home=[-7.7+(w.id%4)*.45,0,1.8+Math.floor(w.id/4)*.5],pts=[];if(w.pos[1]>.2){pts.push([5.25,w.pos[1],4.12],[5.25,0,4.12])}pts.push(home);w.load=0;w.hoistLifted=false;path(w,pts,'to-home')}
function update(dt){time+=dt;
 for(const w of workers){if(w.retire||w.mode==='idle')continue;if(w.path.length){stepMove(w,dt);continue}
  if(w.mode==='rigging-ready'||w.mode==='rigging-operate'){continue}
  if(w.mode==='waiting-rigger'){
    const mate=workers.find(q=>q.id===w.helperId);
    if(!mate||mate.mode==='rigging-ready'||mate.mode==='rigging-operate'){
      if(mate)mate.mode='rigging-operate';w.mode='hoisting';w.progress=0;
    }
    continue;
  }
 if(w.mode==='waiting-stock'){if(stock[w.mat]>0){stock[w.mat]--;carried[w.mat]++;w.load=1;w.mode='loading';w.progress=0;w.duration=.85;}continue}
 if(['supply-loading','supply-unload','loading','install','hoisting'].includes(w.mode)){w.progress+=dt;if(w.progress<w.duration)continue;
  switch(w.mode){
   case 'supply-loading':w.load=Math.min(batch[w.mat],maxStock[w.mat]-stock[w.mat]);w.mode='supply-from-source';path(w,[...routeToDepot(w,w.mat)],'supply-from-source');break;
   case 'supply-unload':stock[w.mat]+=w.load;supply[w.mat]+=w.load;log(`${PLACES[w.mat].name} から ${w.load} 点をデポに搬入`);w.load=0;w.cart=false;w.mat=null;w.mode='idle';break;
   case 'loading':if(isHeavy(w.task))path(w,[RIG.slice()],'to-hoist');else path(w,routeToSite(w,w.task),'to-site');break;
    case 'hoisting':lifts++;if(w.helperId>=0)teamLifts++;w.hoistLifted=true;w.load=0;
      // The hoisted component is held in the cradle until the setter arrives.
      releaseRigger(w);path(w,routeToSite(w,w.task),'to-site');break;
   case 'install':completed(w.task);if(w.task.kind==='dismantle'||w.task.kind==='hoistDismantle'){used.wood--;carried.wood++;w.mat='wood';w.load=1;const route=routeToDepot(w,'wood');path(w,route,'to-recovery');break;}if(['post','beam','ridge','rafter','batten','gable','chimney','door','hoist'].includes(w.task.kind))log(`${taskLabel(w.task)} を設置`);finishWorker(w);break;
  }
 }
 }
 for(const w of workers){if(w.retire)continue;if(w.mode==='idle')assign(w)}
 // Retire workers only after returning with no resources.
 if(tasks.every(t=>t.state==='done')&&workers.every(w=>w.retire||w.mode==='idle')&&!finished){finished=true;log('竣工。作業員が足場材を持ち帰り、現場を片付けました')}
}
function taskLabel(t){return {foundation:'基礎石',sill:'土台',post:'柱',beam:'横梁',brace:'筋交い',scaffold:'足場',joist:'床根太',floorPlank:'床板',panel:'漆喰壁',ridge:'棟木',rafter:'垂木',batten:'瓦桟',gable:'妻壁',chimney:'煙突',tile:'屋根瓦',window:'窓',door:'玄関扉',dismantle:'足場撤去',hoist:'手動揚重機',hoistDismantle:'揚重機撤去'}[t.kind]||t.kind}
function seekTo(frac){let n=Math.max(0,Math.min(tasks.length,Math.floor(tasks.length*frac)));init();for(let i=0;i<n;i++){const t=tasks[i];t.state='done';built.add(i);if(t.mat){used[t.mat]++;supply[t.mat]++;}if(t.kind==='scaffold')scaffolds.add(`${t.level}-${t.side}`);if(t.kind==='dismantle'){scaffolds.delete(`${t.level}-${t.side}`);used.wood--;stock.wood++;recoveredWood++;}if(t.kind==='hoistDismantle'){used.wood--;stock.wood++;recoveredWood++;}if(isHeavy(t))lifts++;}workers.forEach(w=>{w.task=null;w.mode='idle'});finished=n===tasks.length;time=n*2.2;if(finished){played=false;$('play').textContent='↺ もう一度'}else played=true;log(`工程 ${n} / ${tasks.length} から再開`);updateUI(true)}
// -------- WebGL 1 rendering (no Canvas 2D fallback) --------
const cache=new Map();function rgb(hex){if(Array.isArray(hex))return hex;if(cache.has(hex))return cache.get(hex);let s=hex.replace('#','');let c=[0,2,4].map(i=>parseInt(s.slice(i,i+2),16)/255);cache.set(hex,c);return c}
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],norm=a=>{let d=Math.hypot(...a)||1;return a.map(v=>v/d)};
function mul(a,b){let r=Array(16).fill(0);for(let j=0;j<4;j++)for(let i=0;i<4;i++)for(let k=0;k<4;k++)r[j*4+i]+=a[k*4+i]*b[j*4+k];return r}
function lookAt(eye,to){let f=norm(sub(to,eye)),s=norm(cross(f,[0,1,0])),u=cross(s,f);return[s[0],u[0],-f[0],0,s[1],u[1],-f[1],0,s[2],u[2],-f[2],0,-dot(s,eye),-dot(u,eye),dot(f,eye),1]}
function ortho(l,r,b,t,n,f){return[2/(r-l),0,0,0,0,2/(t-b),0,0,0,0,-2/(f-n),0,-(r+l)/(r-l),-(t+b)/(t-b),-(f+n)/(f-n),1]}
let camYaw=.68,camPitch=.56,camRadius=23.5,camCenter=[0,3.2,0],mvp=null,verts=[];
function camera(){const w=Math.max(1,canvas.width),h=Math.max(1,canvas.height),asp=w/h;let cy=camCenter[1],eye=[camCenter[0]+camRadius*Math.cos(camPitch)*Math.cos(camYaw),cy+camRadius*Math.sin(camPitch),camCenter[2]+camRadius*Math.cos(camPitch)*Math.sin(camYaw)];const view=lookAt(eye,camCenter),r=camRadius*.68;return mul(ortho(-r*asp,r*asp,-r,r,.1,150),view)}
function projection(p){const m=mvp||camera(),v=[...p,1],out=[0,0,0,0];for(let i=0;i<4;i++)for(let j=0;j<4;j++)out[i]+=m[j*4+i]*v[j];return [(out[0]/out[3]*.5+.5)*canvas.width,(.5-out[1]/out[3]*.5)*canvas.height,out[2]/out[3]]}
function tri(a,b,c,color){let color3=rgb(color),n=norm(cross(sub(b,a),sub(c,a))),light=norm([-.58,.83,.45]),shade=.70+.30*Math.abs(dot(light,n));for(const p of [a,b,c])verts.push(...p,color3[0]*shade,color3[1]*shade,color3[2]*shade)}
function quad(a,b,c,d,color){tri(a,b,c,color);tri(a,c,d,color)}
function box(x,y,z,sx,sy,sz,color){let a=[x-sx/2,y-sy/2,z-sz/2],b=[x+sx/2,y-sy/2,z-sz/2],c=[x+sx/2,y-sy/2,z+sz/2],d=[x-sx/2,y-sy/2,z+sz/2],e=[a[0],a[1]+sy,a[2]],f=[b[0],b[1]+sy,b[2]],g=[c[0],c[1]+sy,c[2]],h=[d[0],d[1]+sy,d[2]];quad(e,f,g,h,color);quad(d,c,b,a,color);quad(a,b,f,e,color);quad(b,c,g,f,color);quad(c,d,h,g,color);quad(d,a,e,h,color)}
function beam(a,b,r,color){let v=sub(b,a),len=Math.hypot(...v);if(len<.001)return;let dir=norm(v),axis=Math.abs(dir[1])<.85?[0,1,0]:[1,0,0],u=norm(cross(dir,axis)),w=norm(cross(dir,u));const p=[],q=[];for(const s of [[-1,-1],[1,-1],[1,1],[-1,1]]){p.push(a.map((v,i)=>v+(u[i]*s[0]+w[i]*s[1])*r));q.push(b.map((v,i)=>v+(u[i]*s[0]+w[i]*s[1])*r))}for(let i=0;i<4;i++)quad(p[i],p[(i+1)%4],q[(i+1)%4],q[i],color);quad(...p,color);quad(...q,color)}
function areaPanel(t){const s=t.section,y0=baseY+s.level*height+.27,y1=y0+2.53,open=t.opening;let amin,amax,coord;const f=s.wall==='front';amin=f?s.x0+.20:s.z0+.18;amax=f?s.x1-.20:s.z1-.18;coord=f?s.z:s.x;let b=amin,e=amax;
 const seg=(lo,hi,bot,top)=>{if(top<=bot||hi<=lo)return;let col='#eadcba';if(f)box((lo+hi)/2,(bot+top)/2,coord,(hi-lo),top-bot,.13,col);else box(coord,(bot+top)/2,(lo+hi)/2,.13,top-bot,hi-lo,col)};
 if(open==='solid'){seg(b,e,y0,y1);return}
 let holeLo=(b+e)/2-(open==='door'?.78:.57),holeHi=(b+e)/2+(open==='door'?.78:.57),holeBottom=open==='door'?y0-.03:y0+.78,holeTop=open==='door'?y0+2.22:y0+1.85;
 seg(b,holeLo,y0,y1);seg(holeHi,e,y0,y1);seg(holeLo,holeHi,y0,holeBottom);seg(holeLo,holeHi,holeTop,y1);
}
function windowOrDoor(t){let s=t.section,open=panelType(s),f=s.wall==='front',c=f?(s.x0+s.x1)/2:(s.z0+s.z1)/2,coord=f?s.z:s.x,lev=baseY+s.level*height;const place=(long,y,depth,w,h,th,col)=>{if(f)box(long,y,depth,w,h,th,col);else box(depth,y,long,th,h,w,col)};
 const brown='#63442e',wood='#8e633d';if(open==='door'){let b=lev+.27;place(c,b+1.03,coord+.17,1.51,2.04,.11,'#845033');for(const offset of [-.7,.7])place(c+offset,b+1.03,coord+.27,.09,2.18,.11,brown);place(c,b+2.12,coord+.23,1.57,.10,.12,brown);place(c-.48,b+.82,coord+.34,.055,.055,.08,'#dfc18a');for(let i=0;i<6;i++)place(c-.58+i*.23,b+.96,coord+.28,.025,1.78,.03,wood);}
 else{const y=lev+1.57;place(c,y,coord+.11,1.04,.99,.08,'#85abb2');for(const d of [-.54,.54])place(c+d,y,coord+.2,.10,1.13,.14,brown);for(const d of [-.56,.56])place(c,y+d,coord+.2,1.20,.09,.14,brown);place(c,y,coord+.2,.07,1.05,.10,wood);place(c,y,coord+.2,1.09,.07,.10,wood);place(c,y-.65,coord+.22,1.3,.12,.2,'#b9a99a');}
}
function roofTile(t){const s=t.side,col=t.col,row=t.row,x0=-4.25+col*.66,x1=x0+.65,z0=s*row*.51,z1=s*(row+1)*.51,y0=8.79-row*.369,y1=8.79-(row+1)*.369;const v=rand(row,col,s),colr=v<.2?'#9f503d':v<.50?'#b75c43':v<.8?'#cb7452':'#d18460';quad([x0,y0,z0],[x1,y0,z0],[x1,y1,z1],[x0,y1,z1],colr);beam([x0,y1-.025,z1],[x1,y1-.025,z1],.025,'#8f4936')}
function gable(t){const x=t.x,main='#e4d4b6';quad([x,6.31,-3],[x,6.31,3],[x,8.72,0],[x,8.72,0],main);beam([x,6.28,-3.12],[x,8.76,0],.15,'#604530');beam([x,8.76,0],[x,6.28,3.12],.15,'#604530');beam([x,6.31,-3.0],[x,6.31,3],.13,'#604530');box(x,7.14,0,.1,.54,.52,'#6c553e')}
function scaffoldShape(t){let lv=t.level,hh=lv===0?2.65:5.95,upper=lv===0?2.65:3.1,col='#a48d6d',side=t.side;for(let i=0;i<5;i++){let s=-3.9+i*1.95;if(side==='front'||side==='back'){let z=side==='front'?4.05:-4.05;beam([s,0,z],[s,hh,z],.067,col);if(i<4)box(s+.97,hh-.09,z,1.9,.11,.66,'#ad946e');if(lv===1&&i<4)box(s+.97,6.78,z,1.9,.11,.66,'#a4875f');if(lv===0&&i<4)box(s+.97,3.48,z,1.9,.11,.66,'#ad946e');if(i<4)beam([s,hh*.47,z],[s+1.95,hh*.82,z],.049,col);if(lv===1)beam([s,hh,z],[s,6.86,z],.056,col);else beam([s,hh,z],[s,3.55,z],.056,col)}else{let x=side==='right'?4.95:-4.95;let z=-3.1+i*1.55;beam([x,0,z],[x,hh,z],.067,col);if(i<4)box(x,hh-.09,z+.76,.65,.11,1.48,'#ac916b');if(lv===1&&i<4)box(x,6.78,z+.76,.65,.11,1.48,'#a4875f');if(lv===0&&i<4)box(x,3.48,z+.76,.65,.11,1.48,'#ad946e');if(i<4)beam([x,hh*.47,z],[x,hh*.82,z+1.55],.05,col);if(lv===1)beam([x,hh,z],[x,6.86,z],.056,col);else beam([x,hh,z],[x,3.55,z],.056,col)}}
}
function hoistShape(){
   const c='#92754f',iron='#454b46';const x=5.55,z=3.84;
   for(const [dx,dz] of [[-.65,-.65],[-.65,.65],[.65,-.65],[.65,.65]]){beam([x,0,z],[x+dx*1.4,0,z+dz*1.4],.105,c)}
   beam([x,0,z],[x,9.65,z],.15,c);beam([x-.9,0,z],[x,7.4,z],.08,c);beam([x+.9,0,z],[x,7.4,z],.08,c);
   beam([x,9.4,z],[2.1,9.75,3.84],.14,c);beam([x,7.9,z],[2.1,9.75,3.84],.065,iron);
   // Hand-driven drum at waist height, drawn as two flywheel spokes.
   box(x+.55,.95,z,.64,.36,.44,'#7b6248');for(let i=0;i<6;i++){let a=i*Math.PI/3;beam([x+.85,1.1,z],[x+.85+Math.cos(a)*.42,1.1+Math.sin(a)*.42,z],.031,iron)}
 }
 function drawHoistedLoads(){for(const w of workers){if(!w.task||!isHeavy(w.task)||w.task.state!=='claimed'||!(w.mode==='hoisting'||w.hoistLifted))continue;
   const t=w.task,ratio=w.mode==='hoisting'?Math.max(0,Math.min(1,w.progress/w.duration)):1,
      start=[5.25,.78,4.0],target=[t.x,Math.min(9.2,t.y+.45),t.z],
      p=start.map((v,i)=>v+(target[i]-v)*ratio);
   beam([5.55,9.5,3.84],[p[0],p[1]+.5,p[2]],.026,'#51483f');
   const a=t.a,b=t.b,side=a?Math.max(1.35,Math.min(6.1,Math.hypot(...a.map((v,i)=>b[i]-v)))):4;
   beam([p[0]-side/2,p[1],p[2]],[p[0]+side/2,p[1],p[2]],.115,'#ca9960');
   beam([p[0]-side*.25,p[1],p[2]],[p[0],p[1]+.5,p[2]],.025,'#d5c4a4');
   beam([p[0]+side*.25,p[1],p[2]],[p[0],p[1]+.5,p[2]],.025,'#d5c4a4');
 }}
 function drawTask(t,f=1){if(t.kind==='scaffold'){scaffoldShape(t);return}if(t.kind==='dismantle'||t.kind==='hoistDismantle')return;if(t.kind==='hoist'){hoistShape();return}
 const darkWood='#755235',lightWood='#a8784b';switch(t.kind){
 case 'foundation':box(t.x,.04,t.z,t.sx,.40,t.sz,'#c3b5a0');break;
 case 'sill':case 'post':case 'beam':case 'brace':case 'joist':case 'ridge':case 'rafter':case 'batten':{let b=t.b.map((v,i)=>t.a[i]+(v-t.a[i])*f);beam(t.a,b,t.r||.14,t.kind==='brace'?darkWood:lightWood);break}
 case 'floorPlank':box(t.x0+t.sx/2,3.65,t.z0+t.sz/2,t.sx*f,.09,t.sz,'#c5a679');break;
 case 'panel':if(!showStructure)areaPanel(t);break;
 case 'gable':if(!showStructure)gable(t);break;
 case 'tile':if(!showStructure)roofTile(t);break;
 case 'chimney':box(t.x,5.96+t.level*.31,t.z,.92,.31,.83,t.level%2?'#ad8e78':'#c1a68d');break;
 case 'window':case 'door':windowOrDoor(t);break;
 }}
function drawYard(){box(0,-.39,0,33,.32,19,'#a5b59d');for(let i=0;i<55;i++){let x=-15+rand(i,71)*30,z=-9+rand(i,91)*18;if(Math.abs(x)<5&&Math.abs(z)<5)continue;box(x,-.21,z,.07,.1,.08,i%3===0?'#879a78':'#9aa989')}
 // site plot and paths
 box(0,-.19,0,10,.10,8.8,'#c3b798');for(const m of MATS){const p=PLACES[m],x=p.depot[0],z=p.depot[2],count=Math.min(stock[m],18);box(x,-.10,z,2.1,.11,1.9,'#928d71');for(let i=0;i<count;i++){let px=x+(i%5-2)*.31,pz=z+((i/5)|0)*.36-.6,py=.15+((i/10)|0)*.12,mat=m==='tile'?'#b66b52':m==='stone'?'#c5b6a3':m==='joinery'?'#84adac':'#b98954';box(px,py,pz,.25,.21,.32,mat)}
 const s=p.src;box(s[0],-.11,s[2],3.1,.18,2.5,'#ae987a');if(m==='wood'){for(let i=0;i<9;i++)beam([s[0]-1.2,.22+i*.075,s[2]-.6],[s[0]+1.3,.22+i*.075,s[2]-.6],.075,'#9e7147');box(s[0]-.9,.65,s[2]+.65,1.8,1.2,.35,'#675342')}
 if(m==='stone'){for(let i=0;i<8;i++)box(s[0]-1.2+i*.36,.3+(i%2)*.1,s[2],.37,.46,.6,'#b8b4a6')}
 if(m==='tile'){box(s[0],.45,s[2]-.5,1.65,.85,1.05,'#a55b40');box(s[0],1.1,s[2]-.5,1.9,.38,1.3,'#625446')}
 if(m==='joinery'){for(let i=0;i<4;i++)box(s[0]-.9+i*.58,.63,s[2],.42,1.1,.13,'#6d8f86')}
 }
}
function human(w){const [x,y,z]=w.pos;const colors=['#d98a61','#70a9a1','#d5b074','#839bbb','#bf8583','#7eaa80','#b5a176','#9d8aac','#bd9468','#6e9a97'];let c=colors[w.id%colors.length],moving=w.path.length>0,step=moving?Math.sin(time*10+w.id)*.12:0;
 box(x,y+.9,z,.30,.52,.22,c);box(x,y+1.27,z,.23,.24,.23,'#ddbb97');box(x-.11,y+.42,z+.06+step,.095,.51,.12,'#4c514d');box(x+.11,y+.42,z+.06-step,.095,.51,.12,'#4c514d');
 let action=w.mode==='install';let hand=action?Math.sin(time*9+w.id)*.15:0;box(x-.22,y+.95+hand,z,.11,.43,.12,'#d9ac87');box(x+.22,y+.95-hand,z,.11,.43,.12,'#d9ac87');box(x,y+1.46,z,.32,.10,.33,'#bba373');box(x,y+1.41,z,.26,.12,.3,'#cbb57d');
 if(w.load&&w.mode.startsWith('supply')){const p=[x-.55,y+.22,z+.07];box(...p,.88,.28,.64,'#74684d');for(let i=0;i<4;i++)box(p[0]+(i%2)*.3-.17,p[1]+.3,p[2]+Math.floor(i/2)*.26-.12,.25,.21,.25,COL[w.mat]);for(const dz of [-.25,.25])box(x-.87,y+.11,z+dz,.15,.22,.16,'#383b38')}
 else if(w.cart){box(x-.5,y+.22,z,.75,.26,.62,'#80674a');for(const dz of [-.23,.23])box(x-.8,y+.12,z+dz,.16,.24,.16,'#343735')}
 if(w.load&&!w.cart){if(w.mat==='wood'){
    let length=w.task?.a?Math.hypot(...w.task.a.map((v,i)=>w.task.b[i]-v)):w.task?.kind==='floorPlank'?3.5:1.3;
    length=Math.min(6.2,Math.max(1.25,length));
    beam([x-length/2,y+1.1,z+.17],[x+length/2,y+1.1,z+.17],.095,'#b78556');
    if(length>2.4)beam([x-.26,y+1.25,z+.15],[x+.26,y+1.25,z+.15],.045,'#674a30');
   }else box(x,y+1.06,z+.28,.40,.25,.38,COL[w.mat])}
   if(w.mode==='rigging-ready'||w.mode==='rigging-operate'){
      const delta=w.mode==='rigging-operate'?Math.sin(time*8+w.id)*.2:0;
      beam([x+.17,y+1.0,z],[x+.44,y+1+delta,z-.2],.075,'#d9ac87')
   }
 if(selected===w.id){beam([x,y+.02,z],[x,y+1.55,z],.026,'#f4d27c');box(x,y+.025,z,.68,.028,.68,'#ffda78')}
}
function roofSafety(){const pi=phaseNow();if(pi<0)return;
 const n=phases[pi]?.name,roofTime=['ROOF_TRUSS','ROOF_BATTENS','GABLES','CHIMNEY','ROOF_TILES'].includes(n);
 if(!roofTime||![...scaffolds].some(s=>s.startsWith('1-')))return;
 for(const side of [-1,1]){
  for(let i=0;i<5;i++){
    const x=-4+i*2.0;
    beam([x,6.92,side*3.58],[x,6.92,side*3.85],.032,'#9a714a');
  }
  beam([-4.1,6.89,side*3.72],[4.1,6.89,side*3.72],.062,'#d7b78c');
 }
 }
 function accessLadder(){
 if(!scaffolds.size)return;
 const highest=[...scaffolds].some(k=>k.startsWith('1-'))?6.89:2.72;
 for(const x of [5.09,5.46])beam([x,0,4.13],[x,highest,4.13],.047,'#765a40');
 for(let y=.27;y<highest-.1;y+=.31)beam([5.09,y,4.13],[5.46,y,4.13],.031,'#b49062');
}
function drawWorld(){verts=[];drawYard();for(const t of tasks){if(t.state==='done'&&t.kind!=='dismantle'&&!(t.kind==='scaffold'&&!scaffolds.has(`${t.level}-${t.side}`))&&!(t.kind==='hoist'&&tasks.some(q=>q.kind==='hoistDismantle'&&q.state==='done')))drawTask(t);if(t.state==='claimed'){let w=workers.find(w=>w.task===t&&w.mode==='install');if(w&&t.kind!=='dismantle'&&t.kind!=='hoistDismantle'&&t.kind!=='scaffold'&&!['panel','window','door','gable','tile'].includes(t.kind))drawTask(t,Math.min(1,w.progress/w.duration));}}
 accessLadder();roofSafety();drawHoistedLoads();for(const w of workers)if(!w.retire)human(w);
}
function compile(type,src){let sh=gl.createShader(type);gl.shaderSource(sh,src);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));return sh}
const prog=gl.createProgram();gl.attachShader(prog,compile(gl.VERTEX_SHADER,'attribute vec3 aP;attribute vec3 aC;uniform mat4 uM;varying vec3 vC;void main(){gl_Position=uM*vec4(aP,1.);vC=aC;}'));gl.attachShader(prog,compile(gl.FRAGMENT_SHADER,'precision mediump float;varying vec3 vC;void main(){gl_FragColor=vec4(vC,1.);}'));gl.linkProgram(prog);if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog));const buf=gl.createBuffer(),aP=gl.getAttribLocation(prog,'aP'),aC=gl.getAttribLocation(prog,'aC'),uM=gl.getUniformLocation(prog,'uM');gl.useProgram(prog);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.disable(gl.CULL_FACE);
function resize(){const box=canvas.getBoundingClientRect(),dpr=Math.min(devicePixelRatio||1,2),scale=Math.min(1,2100/(box.width*dpr),1600/(box.height*dpr));let w=Math.max(1,Math.round(box.width*dpr*scale)),h=Math.max(1,Math.round(box.height*dpr*scale));if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}}
function draw(){resize();mvp=camera();drawWorld();gl.viewport(0,0,canvas.width,canvas.height);gl.clearColor(.65,.73,.66,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(verts),gl.DYNAMIC_DRAW);gl.vertexAttribPointer(aP,3,gl.FLOAT,false,24,0);gl.vertexAttribPointer(aC,3,gl.FLOAT,false,24,12);gl.enableVertexAttribArray(aP);gl.enableVertexAttribArray(aC);gl.uniformMatrix4fv(uM,false,new Float32Array(mvp));gl.drawArrays(gl.TRIANGLES,0,verts.length/6);for(const [name,m] of Object.entries(PLACES)){let pos=projection([m.src[0],1.3,m.src[2]]),label=$(name==='wood'?'sawmill-label':name==='stone'?'quarry-label':name==='tile'?'kiln-label':'joinery-label');label.style.left=pos[0]/canvas.width*100+'%';label.style.top=pos[1]/canvas.height*100+'%';label.style.display=pos[2]<1?'':'none'} }
// -------- Fullscreen and camera inputs --------
const fingers=new Map();let drag=null,pinch=null,ignoreClick=0;
canvas.addEventListener('contextmenu',e=>e.preventDefault());canvas.addEventListener('dragstart',e=>e.preventDefault());canvas.addEventListener('selectstart',e=>e.preventDefault());
canvas.addEventListener('pointerdown',e=>{if(e.cancelable)e.preventDefault();try{canvas.setPointerCapture(e.pointerId)}catch{}fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(fingers.size===1){drag={x:e.clientX,y:e.clientY,beginX:e.clientX,beginY:e.clientY,pan:e.shiftKey||e.button===2}}else if(fingers.size===2){let v=[...fingers.values()];pinch={distance:Math.hypot(v[0].x-v[1].x,v[0].y-v[1].y),radius:camRadius};drag=null;ignoreClick=performance.now()+500}},{passive:false});
canvas.addEventListener('pointermove',e=>{if(!fingers.has(e.pointerId))return;if(e.cancelable)e.preventDefault();fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(fingers.size===2){let v=[...fingers.values()],dist=Math.hypot(v[0].x-v[1].x,v[0].y-v[1].y);if(pinch&&dist>8)camRadius=Math.max(10,Math.min(53,pinch.radius*pinch.distance/dist));return}if(!drag)return;let dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.hypot(e.clientX-drag.beginX,e.clientY-drag.beginY)>6)ignoreClick=performance.now()+260;if(drag.pan){const s=camRadius/700;camCenter[0]+=(-Math.sin(camYaw)*dx+Math.cos(camYaw)*dy*.24)*s;camCenter[2]+=(Math.cos(camYaw)*dx+Math.sin(camYaw)*dy*.24)*s;camCenter[1]+=dy*s*.48}else{camYaw+=dx*.008;camPitch=Math.max(.14,Math.min(1.37,camPitch+dy*.006))}drag.x=e.clientX;drag.y=e.clientY},{passive:false});
function release(e){fingers.delete(e.pointerId);if(fingers.size<2)pinch=null;drag=null}canvas.addEventListener('pointerup',release);canvas.addEventListener('pointercancel',release);canvas.addEventListener('lostpointercapture',release);
canvas.addEventListener('wheel',e=>{if(e.cancelable)e.preventDefault();camRadius=Math.max(10,Math.min(53,camRadius*Math.exp(e.deltaY*(e.deltaMode?0.02:.0013))))},{passive:false});
canvas.addEventListener('click',e=>{if(performance.now()<ignoreClick)return;let r=canvas.getBoundingClientRect(),x=(e.clientX-r.left)/r.width*canvas.width,y=(e.clientY-r.top)/r.height*canvas.height,dist=31,best=-1;for(const w of workers){let [px,py]=projection([w.pos[0],w.pos[1]+1,w.pos[2]]),dd=Math.hypot(px-x,py-y);if(dd<dist){dist=dd;best=w.id}}selected=best;updateInspector()});
const fullscreen=()=>(document.fullscreenElement===scene||document.webkitFullscreenElement===scene);
$('fullscreen').addEventListener('click',async()=>{try{if(fullscreen())await(document.exitFullscreen?.()||document.webkitExitFullscreen?.());else await(scene.requestFullscreen?.()||scene.webkitRequestFullscreen?.())}catch(e){$('fullscreen').title=e.message}syncFullscreen()});
function syncFullscreen(){$('fullscreen').textContent=fullscreen()?'× 全画面解除':'⛶ 全画面';resize()}document.addEventListener('fullscreenchange',syncFullscreen);document.addEventListener('webkitfullscreenchange',syncFullscreen);window.addEventListener('resize',resize);
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();played=false;scene.classList.add('no-webgl');const n=document.createElement('div');n.className='err';n.textContent='WebGLコンテキストが失われました。ページを再読み込みしてください。';scene.append(n)});
$('craneView').onclick=()=>{camYaw=.77;camPitch=.44;camRadius=17.8;camCenter=[3.1,4.3,1.8];focus=false;$('focus').textContent='建物を拡大'};
 $('focus').onclick=()=>{focus=!focus;camRadius=focus?14.5:23.5;camCenter=focus?[0,3.65,0]:[0,3.2,0];$('focus').textContent=focus?'現場全体':'建物を拡大'};
$('structure').onclick=()=>{showStructure=!showStructure;$('structure').textContent=showStructure?'壁・屋根を戻す':'壁・屋根を透かす';};
$('play').onclick=()=>{if(finished){init();return}played=!played;$('play').textContent=played?'❚❚ 一時停止':'▶ 再生'};$('reset').onclick=()=>init();
$('less').onclick=()=>{if(desiredWorkers<=1)return;desiredWorkers--;const w=workers.find(w=>w.id===desiredWorkers);if(w){if(w.mode==='idle'){w.retire=true}else w.retireAfter=true}updateUI(true)};
$('more').onclick=()=>{if(desiredWorkers>=10)return;let n=desiredWorkers++;let w=workers.find(w=>w.id===n);if(w){w.retire=false;w.retireAfter=false}else addWorker(n);updateUI(true)};
$('seek').addEventListener('input',e=>$('seekout').textContent=(+e.target.value/10).toFixed(0)+'%');$('seek').addEventListener('change',e=>seekTo(+e.target.value/1000));
$('speeds').querySelectorAll('button').forEach(b=>b.onclick=()=>{speed=+b.dataset.speed;for(const bb of $('speeds').querySelectorAll('button'))bb.classList.toggle('on',bb===b)});
function updateInspector(){const w=workers.find(w=>w.id===selected);$('inspector').innerHTML=w?`<b>作業員 ${w.id+1}</b><div>担当：${w.task?taskLabel(w.task):w.mode.startsWith('supply')?PLACES[w.mat]?.name+' から補充':'なし'}</div><div>行動：${{idle:'待機','to-depot':'デポへ移動','to-site':'設置場所へ移動',loading:'資材を積み込む',install:'据付・組立中','supply-to-source':'工房へ移動','supply-loading':'資材を積む','supply-from-source':'台車で運搬','supply-unload':'デポで荷下ろし','to-home':'帰還中','to-hoist':'揚重機へ資材を運ぶ','waiting-rigger':'揚重機の操作準備','hoisting':'滑車で部材を吊り上げる','rigging-to-hoist':'揚重係として移動','rigging-ready':'操作員待機','rigging-operate':'巻上げ操作中','rigging-home':'揚重係の帰還','waiting-stock':'資材待機'}[w.mode]||w.mode}</div><div>持ち物：${w.load?(w.mat||'回収材'):w.hoistLifted?'部材は滑車で搬入済み':'なし'}　高度：${w.pos[1].toFixed(1)}m</div>`:'<b>作業員を選択</b><div>3D画面内の人物をクリックすると、担当作業と運搬状況を確認できます。</div>'}
function updateUI(force=false){const n=tasks.filter(t=>t.state==='done').length,pi=phaseNow(),pct=n/tasks.length*100;$('percentage').textContent=pct.toFixed(1)+'%';$('barfill').style.width=pct+'%';$('done').textContent=n;$('total').textContent='/ '+tasks.length;$('minutes').textContent=Math.floor(time/60);$('active').textContent=workers.filter(w=>!w.retire&&w.mode!=='idle').length;$('delivered').textContent=MATS.reduce((a,m)=>a+supply[m],0);$('lifts').textContent=lifts;$('teamlifts').textContent=teamLifts;$('workers').textContent=desiredWorkers;for(const m of MATS)$('stock-'+m).textContent=stock[m];$('phasebadge').textContent=pi<0?'COMPLETE / 竣工':`${String(pi+1).padStart(2,'0')} / ${phases[pi].name}`;$('phasecaption').textContent=pi<0?'足場を撤去し、木骨造住宅が完成しました':phases[pi].label;
 if(document.activeElement!==$('seek')){$('seek').value=Math.round(pct*10);$('seekout').textContent=Math.floor(pct)+'%'}
 $('stages').innerHTML=phases.map((p,i)=>`<div class="stage ${i<pi||pi<0?'done':i===pi?'active':''}">${i<pi||pi<0?'✓':i===pi?'●':'○'}　${p.label}</div>`).join('');$('events').innerHTML=events.map(e=>`<div class="event"><time>${String(e.t).padStart(2,'0')}:00</time>${e.text}</div>`).join('');updateInspector();if(finished){played=false;$('play').textContent='↺ もう一度'}}
function tick(ts){if(!lastFrame)lastFrame=ts;const d=Math.min(.06,(ts-lastFrame)/1000),scaled=d*speed;lastFrame=ts;if(played&&!gl.isContextLost()){const steps=Math.max(1,Math.ceil(scaled/.12));for(let i=0;i<steps;i++)update(scaled/steps)}if(!gl.isContextLost())draw();if(ts-lastUI>180){updateUI();lastUI=ts}requestAnimationFrame(tick)}
window.__timberwright={get state(){return{done:tasks.filter(t=>t.state==='done').length,total:tasks.length,phase:phaseNow(),phaseName:phases[phaseNow()]?.name||'COMPLETE',stock:{...stock},supply:{...supply},used:{...used},carried:{...carried},workers:workers.map(w=>({id:w.id,mode:w.mode,pos:w.pos,task:w.task?.id,load:w.load,mat:w.mat,retire:w.retire})),built:built.size,scaffolds:[...scaffolds],recoveredWood,lifts,teamLifts,finished,time,renderer:'webgl',woodBalance:supply.wood-used.wood-stock.wood-carried.wood}},get tasks(){return tasks},get phases(){return phases},seekTo,update,draw,verify(){const balances={};for(const m of MATS)balances[m]=supply[m]-used[m]-stock[m]-carried[m];return {balances,claimed:tasks.filter(t=>t.state==='claimed').length,finished,allDone:tasks.every(t=>t.state==='done'),dangling:workers.filter(w=>w.leadId>=0&&(!workers.find(q=>q.id===w.leadId)?.task)).length}}};
init();requestAnimationFrame(tick);
})();