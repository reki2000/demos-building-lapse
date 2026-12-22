
(()=>{
'use strict';
const canvas=document.getElementById('world');
let gl=null;
try { gl=canvas.getContext('webgl',{antialias:true,alpha:false,depth:true,preserveDrawingBuffer:true}); } catch (_) { /* WebGL disabled or unsupported */ }
function reportWebGLFailure(message){
 const scene=document.querySelector('.scene-wrap');
 scene.classList.add('webgl-unavailable');
 const warning=document.createElement('div');warning.className='webgl-error';
 warning.textContent=message;scene.appendChild(warning);
 document.getElementById('live-status').textContent='WEBGL UNAVAILABLE';
 document.querySelectorAll('button,input').forEach(el=>{el.disabled=true;});
}
if(!gl){reportWebGLFailure('WebGLを利用できません。このデモはWebGL必須です。ブラウザのGPU設定または対応環境を確認してください。');return;}
const $=id=>document.getElementById(id);
const N=6,LEVELS=21,H=.37; const STONE_SIDES=8, MAX_DEPOT=24, CART_LOAD=8, TIMBER_CART_LOAD=6;
const ROOF_H=(LEVELS-2)*H+.045; const HATCH={x0:3.18,x1:4.13,z0:2.18,z1:3.20};
const octagon=[[1.55,0],[4.45,0],[6,1.55],[6,4.45],[4.45,6],[1.55,6],[0,4.45],[0,1.55]];
function betweenStone(a,b,t){return {x:a[0]+(b[0]-a[0])*t,z:a[1]+(b[1]-a[1])*t}}
function stoneShape(side,u0,u1){const a=octagon[side],b=octagon[(side+1)%8],p=betweenStone(a,b,u0),q=betweenStone(a,b,u1);const mx=(p.x+q.x)/2,mz=(p.z+q.z)/2;const nx=(3-mx)/Math.hypot(3-mx,3-mz)*.46,nz=(3-mz)/Math.hypot(3-mx,3-mz)*.46;return {a:p,b:q,c:{x:q.x+nx,z:q.z+nz},d:{x:p.x+nx,z:p.z+nz},center:{x:mx,z:mz}}}
const quarry={x:-6.45,z:1.05,h:0},sawmill={x:-7.1,z:7.36,h:0},timberDepot={x:-1.5,z:7.55,h:0};
const workerColors=['#d88555','#629a8c','#d4ae6d','#8b91be','#ba7c8c','#76a3b9','#ba9870','#7ca87e','#b58eaa','#cba86e'];
const phases=[];let tasks=[],workers=[],built=new Set(),scaffold=new Set(),flag=false,played=true,speed=12,time=0,desiredCount=5,last=0,finished=false,lastUi=0;
let selectedWorker=-1,rewinding=false,showStructure=false,zoomTower=false,archCentering=false;
let depotCount=0, quarriedCount=0, stoneUsed=0,lumberCount=0,lumberDelivered=0,lumberUsed=0,recoveredTimber=0;
let events=[]; const logEvent=(msg)=>{events.unshift({time:Math.floor(time/60),msg});if(events.length>5)events.pop()};
let hoist={mode:'idle',taskId:-1,y:0,top:2.8,timer:0},hoistQueue=[],hoistedCount=0,hoistParts=new Set(),ladderOwner=-1;
const dock={x:8.16,z:5.45,h:0},winch={x:9.28,z:5.55,h:0};
const stoneTypes=new Set(['brick','foundation','voussoir','cornice','capstone']);
const woodTypes=new Set(['roofBeam','roofPlank','roofRim','roofHatch','scaffold','rigging','archForm','doorFrame','doorLeaf','flag']);
const isStone=t=>t&&stoneTypes.has(t.type);
const isTimber=t=>t&&woodTypes.has(t.type);
const resourceType=t=>isStone(t)?'stone':isTimber(t)?'timber':null;
const recoverable=t=>t&&['dismantle','removeRig','removeArchForm'].includes(t.type);
const needsHoist=t=>!!t&&(isStone(t)&&t.type!=='foundation'&&t.k>=4||['roofBeam','roofPlank','roofRim','roofHatch','flag','capstone'].includes(t.type)||t.type==='scaffold'&&t.k>=5);
const finishedFloor=()=>tasks.filter(t=>t.type==='roofPlank').every(t=>t.state==='done');
const supplyModes=new Set(['to-quarry','cutting-stone','from-quarry','unload-cart','to-sawmill','cutting-timber','from-sawmill','unload-timber']);
const supplying=()=>workers.some(w=>supplyModes.has(w.mode));
const hoistReady=()=>hoistParts.has('mast')&&hoistParts.has('winch');
const isOperator=w=>w.id===0 && w.mode==='operating';

const ladder={x:7.24,z:5.9,h:0},ringMin=-.78,ringMax=7.24;
const fnv=(a,b,c=0)=>{let t=(a*73856093^b*19349663^c*83492791)>>>0;t=Math.imul(t^(t>>>16),2246822507)>>>0;return ((t^(t>>>13))>>>0)/4294967295};
function makePlan(){tasks=[];phases.length=0;
const phase=(name,label)=>{let p={name,label,ids:[]};phases.push(p);return p};
const task=(p,t)=>{t.id=tasks.length;t.phase=phases.length-1;t.state='todo';t.delivered=false;tasks.push(t);p.ids.push(t.id)};
let p=phase('FOUNDATION','基礎石を運んで据え付ける');
for(let x=0;x<N;x++)for(let z=0;z<N;z++)task(p,{type:'foundation',x,z,k:-1});
for(let k=0;k<LEVELS;k++){
 if(k===4){p=phase('RIGGING','製材所の木材で滑車支柱と巻上げ機を組み立てる');task(p,{type:'rigging',part:'mast'});task(p,{type:'rigging',part:'winch'});}
 if(k>=4&&k!==LEVELS-2){p=phase('SCAFFOLD',`足場を ${k+1} 段目まで増設`);for(let side=0;side<4;side++)task(p,{type:'scaffold',side,k});}
 p=phase(k>=LEVELS-2?'BATTLEMENT':'MASONRY',k>=LEVELS-2?'胸壁と狭間の仕上げ':`小割り石を積む ${k+1} 段目`);
 for(let side=0;side<STONE_SIDES;side++){
  const breaks=k%2===0?[0,.2,.4,.6,.8,1]:[0,.1,.3,.5,.7,.9,1];
  for(let j=0;j<breaks.length-1;j++){
   const u0=breaks[j],u1=breaks[j+1],mid=(u0+u1)/2;
   // The southern portal is two metres high, with masonry above the curved arch.
   if(side===4&&mid>.30&&mid<.70&&k<6)continue;
   // Narrow arrow slits with real recesses on two different faces.
   if(((side===2&&k>=11&&k<=14)||(side===4&&k>=12&&k<=15)||(side===6&&k>=11&&k<=13))&&mid>.40&&mid<.60)continue;
   // Every other merlon is removed from the very top course.
   if(k===LEVELS-1 && j%2===1)continue;
   const shape=stoneShape(side,u0,u1);
   task(p,{type:'brick',side,seg:j,u0,u1,shape,k, x:shape.center.x,z:shape.center.z});
  }
 }
 // A timber centering supports the doorway arch until its voussoirs are laid.
 if(k===3){p=phase('ARCH_CENTER','アーチ用の木製仮枠を製材・運搬・組み立てる');task(p,{type:'archForm',x:3,z:6.05,k:4});}
 if(k===5){
   p=phase('ARCH_STONES','入口アーチの要石を含む9個の迫石を順に据える');
   for(let i=0;i<9;i++){const a=Math.PI-i*Math.PI/9,b=Math.PI-(i+1)*Math.PI/9,ang=(a+b)/2;
     task(p,{type:'voussoir',index:i,ang0:a,ang1:b,x:3+.76*Math.cos(ang),z:6.035,k:5,h:1.5+.76*Math.sin(ang)});
   }
   p=phase('REMOVE_CENTER','アーチが自立してから木製仮枠を解体する');task(p,{type:'removeArchForm',x:3,z:6.05,k:5});
 }
 // Two projecting belts and the parapet coping are laid stone-by-stone.
 if(k===8||k===17||k===LEVELS-1){
   const top=k===LEVELS-1;
   p=phase(top?'CAPSTONE':'CORNICE',top?'胸壁の笠石を石材ごとに取り付ける':`${k+1} 段目の装飾帯を石材ごとに据える`);
   for(let side=0;side<8;side++)for(let seg=0;seg<5;seg++){
     const shape=stoneShape(side,seg/5,(seg+1)/5);
     task(p,{type:top?'capstone':'cornice',side,seg,shape,k,x:shape.center.x,z:shape.center.z});
   }
 }
 // All stonework through course 19 must be complete before roof framing begins.
 if(k===LEVELS-3){
   p=phase('ROOF_SCAFFOLD','天井施工用に足場を一段増設');
   for(let side=0;side<4;side++)task(p,{type:'scaffold',side,k:LEVELS-2});
   p=phase('ROOF_BEAMS','製材所から梁を運び、滑車で吊り上げて一本ずつ架ける');
   for(let i=0;i<7;i++){
     const z=.78+i*.72;
     const xEdge=z<1.55?1.55-z:z>4.45?z-4.45:0;
     task(p,{type:'roofBeam',index:i,x0:xEdge+.48,x1:6-xEdge-.48,z,width:.18});
   }
   p=phase('ROOF_RIM','床の開口部を残して、点検口の木枠を組み立てる');
   for(let i=0;i<4;i++)task(p,{type:'roofRim',index:i});
   p=phase('ROOF_PLANKS','板をデポから運び、滑車で上げ、足場から一枚ずつ敷く');
   const plankWidth=.32;
   for(let i=0;i<16;i++){
     const x=.51+i*.31;
     const xc=x+plankWidth/2;
     const edge=xc<1.55?1.55-xc:xc>4.45?xc-4.45:0;
     const z0=edge+.40,z1=6-edge-.40;
     if(x+plankWidth>HATCH.x0 && x<HATCH.x1){
       task(p,{type:'roofPlank',index:i,segment:0,x,width:plankWidth,z0,z1:HATCH.z0-.035});
       task(p,{type:'roofPlank',index:i,segment:1,x,width:plankWidth,z0:HATCH.z1+.035,z1});
     }else task(p,{type:'roofPlank',index:i,segment:0,x,width:plankWidth,z0,z1});
   }
   p=phase('ROOF_HATCH','床板が完成してから点検口に木製ハッチを設置する');
   task(p,{type:'roofHatch',x:3.59,z:2.61,k:LEVELS-2});
 }
}
p=phase('DOOR_FRAME','入口の扉枠を製材して取り付ける');
for(let i=0;i<3;i++)task(p,{type:'doorFrame',index:i,x:3,z:6.05,k:0});
p=phase('DOOR_LEAF','扉を左右1枚ずつ製作し、金具を取り付ける');
for(let i=0;i<2;i++)task(p,{type:'doorLeaf',index:i,x:3,z:6.05,k:0});
p=phase('FINISH','旗竿を搬入・吊上げ、屋上に旗を掲げる');task(p,{type:'flag',x:3,z:3,k:LEVELS});
p=phase('DISMANTLE','上段から足場を撤去する');for(let k=LEVELS-1;k>=4;k--)for(let side=0;side<4;side++)task(p,{type:'dismantle',side,k});
p=phase('CLEANUP','滑車と巻上げ機を解体する');task(p,{type:'removeRig',part:'winch'});task(p,{type:'removeRig',part:'mast'});
}
const stock={x:-3.35,z:5.2,h:0},base={x:7.3,z:6.7,h:0};
function workHeight(t){
 if(t.type==='foundation'||t.type==='rigging'||t.type==='removeRig'||t.type==='doorFrame'||t.type==='doorLeaf')return 0;
 if(['brick','cornice','capstone'].includes(t.type))return t.k>=4?t.k*H:0;
 if(t.type==='voussoir')return 1.36;
 if(t.type==='archForm'||t.type==='removeArchForm')return 0;
 if(['roofBeam','roofPlank','roofRim','roofHatch'].includes(t.type))return (LEVELS-2)*H;
 if(t.type==='scaffold')return Math.max(0,(t.k-1)*H);
 if(t.type==='dismantle')return Math.max(0,(t.k-1)*H);
 if(t.type==='flag')return ROOF_H+.10;
 return 0;
}
function target(t){
 const h=workHeight(t);
 if(t.type==='rigging'||t.type==='removeRig')return t.part==='winch'?{...winch}:{...dock};
 if(['archForm','removeArchForm','doorFrame','doorLeaf'].includes(t.type))return {x:3,z:ringMax,h:0};
 if(t.type==='voussoir')return {x:t.x,z:ringMax,h:workHeight(t)};
 if(t.type==='roofHatch')return {x:3.59,z:2.61,h:ROOF_H+.09};
 if(t.type==='scaffold'||t.type==='dismantle'){
  const pos=[{x:ringMax,z:3.1},{x:3.1,z:ringMax},{x:ringMin,z:3.1},{x:3.1,z:ringMin}][t.side];return {...pos,h};
 }
 if(t.type==='flag')return {x:3,z:3,h};
 if(isTimber(t))return {x:Math.max(.5,Math.min(5.6,t.x??(t.type==='roofBeam'?(t.x0+t.x1)/2:(2.35+t.index*.38)))),z:ringMax,h};
 if(t.type==='foundation')return {x:t.x+.5,z:t.z+.62,h:0};
 if(['brick','cornice','capstone'].includes(t.type)){const c=t.shape.center; if(t.side===0||t.side===7)return {x:c.x,z:ringMin,h};if(t.side===1||t.side===2)return {x:ringMax,z:c.z,h};if(t.side===3||t.side===4)return {x:c.x,z:ringMax,h};return {x:ringMin,z:c.z,h};}
 return {x:ringMin,z:t.z+.5,h};
}
// Each high-level job is reached via the same visible ladder and a continuous perimeter walkway.
// The path always follows one of the two arcs around the tower, never crossing a wall.
const perimeter=4*(ringMax-ringMin);
function perimS(p){let L=ringMax-ringMin;
 if(Math.abs(p.z-ringMax)<.08)return ringMax-p.x;
 if(Math.abs(p.x-ringMin)<.08)return L+(ringMax-p.z);
 if(Math.abs(p.z-ringMin)<.08)return 2*L+(p.x-ringMin);
 return 3*L+(p.z-ringMin);
}
function perimP(s,h){let L=ringMax-ringMin;s=((s%perimeter)+perimeter)%perimeter;
 if(s<L)return {x:ringMax-s,z:ringMax,h};
 if(s<2*L)return {x:ringMin,z:ringMax-(s-L),h};
 if(s<3*L)return {x:ringMin+(s-2*L),z:ringMin,h};
 return {x:ringMax,z:ringMin+(s-3*L),h};
}
function ringPath(a,b,h){let start=perimS(a),end=perimS(b),delta=(end-start+perimeter)%perimeter;
 let forward=delta<=perimeter/2,remaining=forward?delta:perimeter-delta,step=forward?1:-1,L=ringMax-ringMin;
 let points=[],p=start;
 while(remaining>.001){let r=forward?(Math.floor((p+.0001)/L)+1)*L:(Math.ceil((p-.0001)/L)-1)*L;
 let n=Math.min(Math.abs(r-p),remaining);p+=step*n;remaining-=n;points.push(perimP(p,h));}
 return points;
}
function routeToTask(t){const dest=target(t),h=dest.h,route=[];
 if(['rigging','removeRig','archForm','removeArchForm','doorFrame','doorLeaf'].includes(t.type))return [{...base},dest];
 if(t.type==='foundation')return [{x:4.5,z:6.9,h:0},dest];
 route.push({...base,h:0},{...ladder,h:0});
 if(h>.01)route.push({...ladder,h});
 route.push(...ringPath({...ladder,h},dest,h));
 if(!route.length||Math.hypot(route.at(-1).x-dest.x,route.at(-1).z-dest.z)>.01)route.push(dest);
 if(t.type==='flag'||t.type==='roofHatch'){route.push({x:5.65,z:5.55,h});route.push(dest);}
 return route;
}
function routeToHoistTop(t){const h=workHeight(t);return [{...base,h:0},{...ladder,h:0},{...ladder,h},{x:ringMax,z:5.4,h},{x:8.0,z:5.4,h}];}
function routeFromHoistTop(t){const h=workHeight(t),dest=target(t);if(['roofHatch','flag'].includes(t.type))return [{x:ringMax,z:5.4,h},{x:5.65,z:5.55,h},dest];return [{x:ringMax,z:5.4,h},...ringPath({x:ringMax,z:5.4,h},dest,h)];}
function routeHome(w){let route=[],start={x:w.x,z:w.z,h:w.h};
 if(w.task&&['foundation','rigging','removeRig','archForm','removeArchForm','doorFrame','doorLeaf'].includes(w.task.type))route.push({x:4.5,z:6.9,h:0});
 else if(w.task&&['flag','roofHatch'].includes(w.task.type)){
   route.push({x:5.65,z:5.55,h:w.h},{x:ringMax,z:5.55,h:w.h});
   route.push(...ringPath({x:ringMax,z:5.55,h:w.h},{...ladder,h:w.h},w.h));
   route.push({...ladder,h:w.h},{...ladder,h:0});
 }
 else {if(w.h>.01)route.push(...ringPath(start,{...ladder,h:w.h},w.h));route.push({...ladder,h:w.h});if(w.h>.01)route.push({...ladder,h:0});}
 route.push({...base,h:0},recoverable(w.task)?{...timberDepot}:{...stock});return route;
}
function taskDuration(t){return isTimber(t)?(t.type==='roofBeam'?3.2:t.type==='roofRim'?1.7:['archForm','doorFrame','doorLeaf'].includes(t.type)?2.2:1.2):t.type==='flag'?2.0:t.type==='rigging'?2:t.type==='removeRig'?1.6:t.type==='scaffold'?1.5:t.type==='dismantle'?1.25:t.type==='foundation'?1.0:1.1}
function addWorker(i){const prev=workers.find(w=>w.id===i);if(prev){prev.retired=false;return;}let w={id:i,x:stock.x+(i%3)*.45-.45,z:stock.z+Math.floor(i/3)*.4,h:0,from:null,to:null,route:[],task:null,mode:'idle',timer:0,workTotal:1,heading:0,lastTask:null,trafficWait:0,lock:false,carryStone:false,carryTimber:false,cartLoad:0,retired:false};workers.push(w)}
function init(){makePlan();built.clear();scaffold.clear();flag=false;time=0;finished=false;workers=[];selectedWorker=-1;depotCount=0;quarriedCount=0;stoneUsed=0;lumberCount=0;lumberDelivered=0;lumberUsed=0;recoveredTimber=0;archCentering=false;hoist={mode:'idle',taskId:-1,y:0,top:2.8,timer:0};hoistQueue=[];hoistedCount=0;hoistParts.clear();ladderOwner=-1;events=[];for(let i=0;i<desiredCount;i++)addWorker(i);played=true;$('play').textContent='❚❚ 一時停止';updateUi(true)}
function currentPhase(){return phases.findIndex(p=>p.ids.some(i=>tasks[i].state!=='done'))}
function startSupply(w){w.task=null;w.carryStone=false;w.carryTimber=false;w.cartLoad=0;setRoute(w,[{...stock},{...quarry}],'to-quarry');}
function startTimberSupply(w){w.task=null;w.carryStone=false;w.carryTimber=false;w.cartLoad=0;setRoute(w,[{...timberDepot},{...sawmill}],'to-sawmill');}
function assign(w){const pi=currentPhase();
 if(pi<0){w.mode='idle';w.task=null;return;}
 const p=phases[pi];const next=p.ids.map(i=>tasks[i]).find(t=>t.state==='todo');
 if(next&&isStone(next)&&depotCount<=CART_LOAD && !supplying() && (w.id===1||depotCount===0)) {startSupply(w);return;}
 if(next&&isTimber(next)&&lumberCount<=TIMBER_CART_LOAD && !supplying() && (w.id===1||lumberCount===0)){startTimberSupply(w);return;}
 if(w.id===0&&desiredCount>=3&&hoistReady()&&pi>=0&&p.ids.some(id=>needsHoist(tasks[id])&&tasks[id].state!=='done')){w.task=null;w.lastTask=null;setRoute(w,[{...base},{...winch}],'to-operator');return;}
 if(!next){w.mode='idle';return;}
 // Workers claim a stone job only after an actual piece has reached the depot.
 const kind=resourceType(next);
 const alreadyClaimed=workers.filter(q=>q.task&&resourceType(q.task)===kind&&q.mode!=='working').length;
 const available=kind==='stone'?depotCount:kind==='timber'?lumberCount:1e9;
 if(kind&&available<=alreadyClaimed){setRoute(w,[kind==='timber'?{...timberDepot}:{...stock}],'stock-wait');return;}
 next.state='claimed';w.task=next;w.mode='to-stock';w.route=[isTimber(next)?{...timberDepot}:{...stock}];w.timer=0;w.carryStone=false;w.carryTimber=false;
}
function setRoute(w,points,mode){w.route=points.map(p=>({...p}));w.mode=mode}
function travel(w,dt){
 let remain=dt,steps=0;
 while(w.route.length&&remain>0&&steps++<7){
  const d=w.route[0],dx=d.x-w.x,dz=d.z-w.z,dh=(d.h||0)-w.h;
  const dist=Math.hypot(dx,dz,dh*1.15);
  if(dist<.035){w.x=d.x;w.z=d.z;w.h=d.h||0;w.route.shift();if(w.lock){ladderOwner=-1;w.lock=false;}continue;}
  const vertical=Math.abs(dh)>.2 && Math.hypot(dx,dz)<.12;
  if(vertical && !w.lock){if(ladderOwner!==-1&&ladderOwner!==w.id)return false;ladderOwner=w.id;w.lock=true;}
  const rate=vertical?2.4:(supplyModes.has(w.mode)?3.65:3.35),duration=dist/rate,m=Math.min(remain,duration),a=m/duration;
  const nx=w.x+dx*a,nz=w.z+dz*a,nh=w.h+dh*a;
  // A one-person ladder plus yielding on narrow shared ground/platform routes.
  if(!vertical && !w.lock && ['to-stock','to-work','to-hoist','returning','to-operator','to-quarry','from-quarry','stock-wait','to-pickup'].includes(w.mode)){
    let blocked=false;
    for(const other of workers){if(other===w||Math.abs(other.h-nh)>.38)continue;
      if(!['to-stock','to-work','to-hoist','returning','to-operator','await-hoist','to-quarry','from-quarry','stock-wait','to-pickup','await-top'].includes(other.mode))continue;
      const distance=Math.hypot(other.x-nx,other.z-nz);
      const approach=(other.x-w.x)*dx+(other.z-w.z)*dz;
      if(distance<.43&&approach>0 && (other.id<w.id || other.mode==='await-hoist')){blocked=true;break;}
    }
    if(blocked){w.trafficWait+=dt;if(w.trafficWait<.9)return false;} else w.trafficWait=0;
  }
  w.x=nx;w.z=nz;w.h=nh;w.heading=Math.atan2(dz,dx);remain-=m;
  if(m>=duration-.00001){w.x=d.x;w.z=d.z;w.h=d.h||0;w.route.shift();if(w.lock){ladderOwner=-1;w.lock=false;}}
 }
 return w.route.length===0;
}
function startHoist(){
 if(hoist.mode!=='idle'||!hoistQueue.length||!hoistReady())return;
 const operator=workers.some(isOperator);
 if(!operator&&desiredCount>=3)return;
 const id=hoistQueue.shift(),t=tasks[id],w=workers.find(w=>w.task===t);
 if(!w)return;
 hoist={mode:'handoff',taskId:id,y:0,top:workHeight(t),timer:.72};
 w.mode='handing-off';w.timer=.72;w.carryStone=false;w.carryTimber=false;
 logEvent(`作業員${w.id+1}が滑車係に${isTimber(t)?'木材':'石材'}を受け渡し`);
}
function updateHoist(dt){
 startHoist();if(hoist.mode==='idle')return;
 const t=tasks[hoist.taskId];
 if(hoist.mode==='handoff'){
  hoist.timer-=dt;
  if(hoist.timer<=0){
   hoist.mode='lifting';
   const w=workers.find(w=>w.task===t);
   if(w){if(workers.some(isOperator))setRoute(w,routeToHoistTop(t),'to-pickup');else {w.mode='manual-hoist';w.timer=0;}}
  }
 }else if(hoist.mode==='lifting'){
  hoist.y=Math.min(hoist.top,hoist.y+dt*2.0);
  if(hoist.y>=hoist.top-.001){hoist.mode='unloading';hoist.timer=.62;}
 }else if(hoist.mode==='unloading'){
  hoist.timer-=dt;
  if(hoist.timer<=0){t.delivered=true;const carrier=workers.find(w=>w.task===t);if(carrier){carrier.carryStone=false;carrier.carryTimber=false;}hoistedCount++;hoist.mode='lowering';if(hoistedCount%15===0)logEvent(`滑車による石材搬入 ${hoistedCount} 個`);}
 }else if(hoist.mode==='lowering'){
  hoist.y=Math.max(0,hoist.y-dt*3.1);
  if(hoist.y<=.001)hoist={mode:'idle',taskId:-1,y:0,top:2.8,timer:0};
 }
}
function doTask(t){
 t.state='done';
 if(isStone(t)||isTimber(t))built.add(t.id);
 if(t.type==='scaffold')scaffold.add(`${t.k}-${t.side}`);
 if(t.type==='dismantle')scaffold.delete(`${t.k}-${t.side}`);
 if(t.type==='flag')flag=true;
 if(t.type==='rigging')hoistParts.add(t.part);
 if(t.type==='removeRig')hoistParts.delete(t.part);
 if(t.type==='archForm')archCentering=true;
 if(t.type==='removeArchForm')archCentering=false;
}
function update(dt){time+=dt;
 for(let i=0;i<desiredCount;i++)addWorker(i);
 updateHoist(dt);
 for(const w of workers){
  if(w.id>=desiredCount&&w.mode==='idle'){w.retired=true;continue;}
  if(w.mode==='idle'){if(w.id<desiredCount)assign(w);continue;}
  if(w.mode==='stock-wait'){if(travel(w,dt) && ((isTimber(phases[currentPhase()]?.ids.map(i=>tasks[i]).find(t=>t.state==='todo'))?lumberCount:depotCount)>0||!supplying()))w.mode='idle';continue;}
  if(w.mode==='to-quarry'){if(travel(w,dt)){w.mode='cutting-stone';w.timer=1.6;}continue;}
  if(w.mode==='cutting-stone'){w.timer-=dt;if(w.timer<=0){w.cartLoad=CART_LOAD;setRoute(w,[{...stock}],'from-quarry');logEvent(`作業員${w.id+1}が採石して手押し車に${CART_LOAD}個積載`);}continue;}
  if(w.mode==='from-quarry'){if(travel(w,dt)){w.mode='unload-cart';w.timer=.9;}continue;}
  if(w.mode==='unload-cart'){w.timer-=dt;if(w.timer<=0){depotCount+=w.cartLoad;quarriedCount+=w.cartLoad;logEvent(`作業員${w.id+1}が石材${w.cartLoad}個をデポへ納入`);w.cartLoad=0;w.mode='idle';}continue;}
  if(w.mode==='to-sawmill'){if(travel(w,dt)){w.mode='cutting-timber';w.timer=1.7;}continue;}
  if(w.mode==='cutting-timber'){w.timer-=dt;if(w.timer<=0){w.cartLoad=TIMBER_CART_LOAD;setRoute(w,[{...timberDepot}],'from-sawmill');logEvent(`作業員${w.id+1}が製材所で木材${TIMBER_CART_LOAD}本・枚を積載`);}continue;}
  if(w.mode==='from-sawmill'){if(travel(w,dt)){w.mode='unload-timber';w.timer=1.0;}continue;}
  if(w.mode==='unload-timber'){w.timer-=dt;if(w.timer<=0){lumberCount+=w.cartLoad;lumberDelivered+=w.cartLoad;logEvent(`作業員${w.id+1}が木材${w.cartLoad}本・枚をデポへ納入`);w.cartLoad=0;w.mode='idle';}continue;}
  if(w.mode==='to-operator'){if(travel(w,dt))w.mode='operating';continue;}
  if(w.mode==='operating'){
    if((desiredCount<3||!hoistReady()||['FINISH','DISMANTLE','CLEANUP'].includes(phases[currentPhase()]?.name))&&hoist.mode==='idle')setRoute(w,[{...base},{...stock}],'returning');
    continue;
  }
  if(w.mode==='to-stock'){if(travel(w,dt)){w.mode='loading';w.timer=.48;}continue;}
  if(w.mode==='loading'){w.timer-=dt;if(w.timer<=0){if(isStone(w.task)){if(depotCount===0){w.mode='waiting-stock';continue;}depotCount--;stoneUsed++;w.carryStone=true;}else if(isTimber(w.task)){if(lumberCount===0){w.mode='waiting-stock';continue;}lumberCount--;lumberUsed++;w.carryTimber=true;}setRoute(w,needsHoist(w.task)?[{...base},{...dock}]:routeToTask(w.task),needsHoist(w.task)?'to-hoist':'to-work');}continue;}
  if(w.mode==='waiting-stock'){if((isTimber(w.task)?lumberCount:depotCount)>0){w.mode='loading';w.timer=.2;}continue;}
  if(w.mode==='to-hoist'){
    if(travel(w,dt)){w.mode='await-hoist';hoistQueue.push(w.task.id);}
    continue;
  }
  if(w.mode==='await-hoist'||w.mode==='handing-off'){continue;}
  if(w.mode==='manual-hoist'){if(w.task.delivered)setRoute(w,routeToHoistTop(w.task),'to-pickup');continue;}
  if(w.mode==='to-pickup'){if(travel(w,dt))w.mode='await-top';continue;}
  if(w.mode==='await-top'){if(w.task.delivered){w.carryStone=isStone(w.task);w.carryTimber=isTimber(w.task);setRoute(w,routeFromHoistTop(w.task),'to-work');}continue;}
  if(w.mode==='to-work'){
    if(travel(w,dt)){
      if(needsHoist(w.task)&&!w.task.delivered)w.mode='waiting-load';
      else {w.mode='working';w.workTotal=taskDuration(w.task);w.timer=w.workTotal;w.carryStone=false;w.carryTimber=false;w.carryTimber=false;}
    }continue;
  }
  if(w.mode==='waiting-load'){
    if(w.task.delivered){w.mode='working';w.workTotal=taskDuration(w.task);w.timer=w.workTotal;w.carryStone=false;}
    continue;
  }
  if(w.mode==='working'){
    w.timer-=dt;
    if(w.timer<=0){const old=w.task;const home=routeHome(w);doTask(old);if(old.type==='rigging'||old.type==='removeRig'||old.type==='flag'||isTimber(old)||old.type==='scaffold'&&old.side===0)logEvent(`作業員${w.id+1}：${taskName(old)}`);w.lastTask=old;w.task=null;w.timer=0;w.carryStone=false;w.carryTimber=recoverable(old);setRoute(w,home,'returning');}
    continue;
  }
  if(w.mode==='returning'){if(travel(w,dt)){if(w.carryTimber&&!w.task){recoveredTimber++;w.carryTimber=false;}w.mode='idle';}}
 }
 if(!finished&&tasks.every(t=>t.state==='done')&&workers.every(w=>w.mode==='idle')){logEvent('全工程完了。足場と揚重機も撤去しました');finished=true;played=false;$('play').textContent='▶ もう一度再生';}
}
function seekTo(ratio){
 const count=Math.max(0,Math.min(tasks.length,Math.floor(ratio*tasks.length)));
 built.clear();scaffold.clear();flag=false;finished=false;depotCount=0;quarriedCount=0;stoneUsed=0;lumberCount=0;lumberDelivered=0;lumberUsed=0;recoveredTimber=0;archCentering=false;hoist={mode:'idle',taskId:-1,y:0,top:2.8,timer:0};hoistQueue=[];hoistedCount=0;hoistParts.clear();ladderOwner=-1;events=[];
 for(const t of tasks){t.state='todo';t.delivered=false;}
 for(let i=0;i<count;i++){doTask(tasks[i]);if(isStone(tasks[i])){stoneUsed++;quarriedCount++;}if(isTimber(tasks[i])){lumberUsed++;lumberDelivered++;}if(needsHoist(tasks[i]))hoistedCount++;if(recoverable(tasks[i]))recoveredTimber++;}depotCount=0;
 workers=[];for(let i=0;i<desiredCount;i++)addWorker(i);
 time=count*1.65;played=false;selectedWorker=-1;logEvent('工事の履歴位置を再構成しました。続けると作業員が資材補充から再開します');
 finished=count===tasks.length;
 $('play').textContent=finished?'▶ もう一度再生':'▶ 再開';updateUi(true);
}
// WebGL-only renderer: every visible element uses the shared depth buffer.
let camYaw=.79,camPitch=.55,camScale=18.2,camPan=[.25,3.25,4.15],lastMVP=null;
const rgbaCache=new Map();
function rgb(hex){if(Array.isArray(hex))return hex;let hit=rgbaCache.get(hex);if(hit)return hit;let s=hex.replace('#','');if(s.length===3)s=s.split('').map(x=>x+x).join('');const c=[parseInt(s.slice(0,2),16)/255,parseInt(s.slice(2,4),16)/255,parseInt(s.slice(4,6),16)/255];rgbaCache.set(hex,c);return c;}
const v3=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]], vdot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const norm=a=>{const l=Math.hypot(...a)||1;return a.map(x=>x/l)};
function lookAt(eye,to){let f=norm(v3(to,eye)),s=norm(cross(f,[0,1,0])),u=cross(s,f);return [s[0],u[0],-f[0],0,s[1],u[1],-f[1],0,s[2],u[2],-f[2],0,-vdot(s,eye),-vdot(u,eye),vdot(f,eye),1]}
function ortho(l,r,b,t,n,f){return [2/(r-l),0,0,0,0,2/(t-b),0,0,0,0,-2/(f-n),0,-(r+l)/(r-l),-(t+b)/(t-b),-(f+n)/(f-n),1]}
function mult(a,b){const out=Array(16).fill(0);for(let j=0;j<4;j++)for(let i=0;i<4;i++)for(let k=0;k<4;k++)out[j*4+i]+=a[k*4+i]*b[j*4+k];return out;}
function cameraMatrix(){const scale=camScale*(zoomTower?.69:1),center=zoomTower?[3.2,4.35,3.1]:camPan,range=25;
 let aspect=canvas.width/canvas.height;let eye=[center[0]+Math.sin(camYaw)*range*Math.cos(camPitch),center[1]+range*Math.sin(camPitch),center[2]+Math.cos(camYaw)*range*Math.cos(camPitch)];
 return mult(ortho(-scale*aspect/2,scale*aspect/2,-scale/2,scale/2,.1,140),lookAt(eye,center));}
function project3D(x,z,h=0){let m=lastMVP||cameraMatrix(),w=[x,h,z,1],p=[0,0,0,0];for(let i=0;i<4;i++)for(let j=0;j<4;j++)p[i]+=m[j*4+i]*w[j];return {x:(p[0]/p[3]*.5+.5)*canvas.width,y:(.5-p[1]/p[3]*.5)*canvas.height,visible:p[2]/p[3]<1};}
let renderVerts=[];
function tri(a,b,c,col,brightness=1){const color=rgb(col),n=norm(cross(v3(b,a),v3(c,a))),light=norm([-.57,.82,.65]);let shade=(.72+.32*Math.abs(vdot(n,light)))*brightness;shade=Math.min(1.3,shade);for(const p of [a,b,c])renderVerts.push(p[0],p[1],p[2],color[0]*shade,color[1]*shade,color[2]*shade);}
function quad(a,b,c,d,col,brightness=1){tri(a,b,c,col,brightness);tri(a,c,d,col,brightness)}
function polygonPrism(points,lo,hi,col,seed=0){if(points.length<3)return;const cy=lo;const noise=.925+fnv(Math.floor(seed)+10,Math.floor(seed*17)+9)*.16;
 for(let i=1;i<points.length-1;i++)tri([points[0][0],hi,points[0][1]],[points[i][0],hi,points[i][1]],[points[i+1][0],hi,points[i+1][1]],col,noise*1.05);
 for(let i=1;i<points.length-1;i++)tri([points[0][0],cy,points[0][1]],[points[i+1][0],cy,points[i+1][1]],[points[i][0],cy,points[i][1]],col,noise*.57);
 for(let i=0;i<points.length;i++){const a=points[i],b=points[(i+1)%points.length];quad([a[0],lo,a[1]],[b[0],lo,b[1]],[b[0],hi,b[1]],[a[0],hi,a[1]],col,noise);}}
function box3(x,y,z,dx,dy,dz,col,key=0){let shade=.94+fnv(key+17,73)*.12;const A=[x,y,z],B=[x+dx,y,z],C=[x+dx,y,z+dz],D=[x,y,z+dz],E=[x,y+dy,z],F=[x+dx,y+dy,z],G=[x+dx,y+dy,z+dz],Hh=[x,y+dy,z+dz];
 quad(A,B,F,E,col,shade);quad(B,C,G,F,col,shade*.86);quad(C,D,Hh,G,col,shade*.83);quad(D,A,E,Hh,col,shade*.8);quad(E,F,G,Hh,col,shade*1.08);quad(D,C,B,A,col,shade*.65);}
function beam3(a,b,r,col){const delta=v3(b,a),dir=norm(delta),axis=Math.abs(dir[1])<.88?[0,1,0]:[1,0,0],u=norm(cross(dir,axis)),v=norm(cross(dir,u)),base=[],end=[];
 for(const [pu,pv] of [[1,1],[1,-1],[-1,-1],[-1,1]]){let d=[u[0]*pu*r+v[0]*pv*r,u[1]*pu*r+v[1]*pv*r,u[2]*pu*r+v[2]*pv*r];base.push(a.map((x,i)=>x+d[i]));end.push(b.map((x,i)=>x+d[i]));}
 quad(base[3],base[2],base[1],base[0],col,.76);quad(end[0],end[1],end[2],end[3],col,1.03);
 for(let i=0;i<4;i++){let j=(i+1)%4;quad(base[i],base[j],end[j],end[i],col,.88);}}
function disk3(x,y,z,r,col,segments=14){const ps=[];for(let i=0;i<segments;i++){let a=2*Math.PI*i/segments;ps.push([x+Math.cos(a)*r,z+Math.sin(a)*r])}polygonPrism(ps,y,y+.018,col,4);}
function gridGround(){box3(-20,-.47,-13,47,.16,36,'#91a386',9);box3(-10,-.28,-4,23,.15,17,'#c7b79a',14);
 box3(-8.6,-.095,3.65,10,.015,1.55,'#b29d79',1);box3(-.5,-.075,5.1,3,.013,3.2,'#b6a484',1);
 box3(-.3,-.055,-.3,6.6,.045,6.6,'#897c68',4);box3(0,-.02,0,6,.04,6,'#a49a83',7);
 // muted grass clumps / rocks around site, kept away from walkways
 for(let i=0;i<95;i++){let x=-10+fnv(i,25)*24,z=-5+fnv(i,52)*21;if(x>-1&&x<10&&z>-1&&z<10)continue;
  const a=.08+fnv(i,16)*.14;box3(x,-.10,z,a,.06,a,i%3===0?'#8c9d79':'#819a74',i);}}
function yards3(){
 box3(-8.15,-.05,-.65,3.1,.11,2.9,'#938b79');box3(-7.75,.04,-.4,2.25,.48,1.15,'#a79f8d');
 for(let i=0;i<17;i++){const x=-7.95+(i%5)*.48,z=-.26+Math.floor(i/5)*.6;box3(x,.08,z,.38,.22,.37,['#d6c3a0','#c1b298','#e2d0aa'][i%3],i);}
 box3(-4.74,-.09,3.88,2.54,.12,3.05,'#80694d');for(let i=0;i<Math.min(depotCount,24);i++){const x=-4.56+(i%5)*.42,z=4.13+(Math.floor(i/5)%3)*.67,y=.05+Math.floor(i/15)*.22;box3(x,y,z,.35,.19,.53,'#d3c2a1',i);}
 box3(-8.6,-.09,5.9,2.8,.13,3.12,'#8f7756');for(let i=0;i<12;i++){const x=-8.36+(i%3)*.54,z=6.1+Math.floor(i/3)*.55;box3(x,.03,z,.39,.13,1.07,'#bb8b58',i)}
 box3(-2.6,-.09,6.96,2.45,.13,2.42,'#8d6f51');for(let i=0;i<Math.min(lumberCount,20);i++){const x=-2.39+(i%5)*.4,z=7.14+Math.floor(i/5)*.42;box3(x,.03,z,.32,.13,.34,'#b88a58',i)}
 for(let i=0;i<Math.min(recoveredTimber,16);i++){const x=-.48+(i%4)*.34,z=8.15+Math.floor(i/4)*.33;box3(x,.03,z,.26,.13,.4,'#987754',i)}
 // narrow work road
 for(let i=0;i<5;i++)box3(-5.7+i*.92,-.12,3.7+i*.15,.85,.035,1.25,'#c0ad89',i);
 }
function stone3(t){if(t.type==='foundation'){box3(t.x,-.20,t.z,.97,.26,.97,'#cfbd9d',t.id);return;}
 const shp=t.shape,center=[(shp.a.x+shp.b.x+shp.c.x+shp.d.x)/4,(shp.a.z+shp.b.z+shp.c.z+shp.d.z)/4];let pts=[shp.a,shp.b,shp.c,shp.d].map(p=>[center[0]+(p.x-center[0])*.98,center[1]+(p.z-center[1])*.98]);
 polygonPrism(pts,t.k*H+.014,(t.k+1)*H-.014,['#d7c5a4','#caba9b','#e0cfaf','#c4b396'][Math.floor(fnv(t.id,78)*4)],t.id);}
function trim3(t){const s=t.shape,top=t.type==='capstone';let out=p=>{let dx=p.x-3,dz=p.z-3,d=Math.hypot(dx,dz)||1;return [p.x+dx/d*(top?.22:.13),p.z+dz/d*(top?.22:.13)]};let pts=[out(s.a),out(s.b),[s.c.x,s.c.z],[s.d.x,s.d.z]],y=t.k*H+(top?.28:.22);polygonPrism(pts,y,y+(top?.20:.14),top?'#e2d2b4':'#d4bfa0',t.id);}
function arch3(t){const r0=.66,r1=.89,z0=6.045,z1=5.67;const pt=(angle,r,z)=>[3+Math.cos(angle)*r,1.49+Math.sin(angle)*r,z];
 const a=pt(t.ang0,r0,z0),b=pt(t.ang1,r0,z0),c=pt(t.ang1,r1,z0),d=pt(t.ang0,r1,z0),aa=pt(t.ang0,r0,z1),bb=pt(t.ang1,r0,z1),cc=pt(t.ang1,r1,z1),dd=pt(t.ang0,r1,z1);
 let col=t.index===4?'#eee1bd':'#d4c5a8';quad(a,b,c,d,col);quad(aa,dd,cc,bb,col);quad(a,aa,bb,b,col);quad(d,c,cc,dd,col);quad(a,d,dd,aa,col);quad(b,bb,cc,c,col);}
function archFrame3(){if(!archCentering)return;for(let i=0;i<9;i++){const a=Math.PI*i/9,b=Math.PI*(i+1)/9;
  beam3([3+Math.cos(a)*.68,1.48+Math.sin(a)*.63,6.12],[3+Math.cos(b)*.68,1.48+Math.sin(b)*.63,6.12],.065,'#b88a53');}
 for(const x of [2.48,3,3.52])beam3([x,.03,6.14],[x,1.65,6.14],.055,'#986b42');}
function door3(t){if(t.type==='doorFrame'){if(t.index<2)box3(t.index===0?2.31:3.61,.01,6.07,.11,1.5,.17,'#775338',t.id);else box3(2.32,1.47,6.07,1.42,.12,.17,'#966c41',t.id);}else{
 let x=t.index===0?2.43:3.04;box3(x,.04,6.14,.56,1.37,.10,t.index?'#875b38':'#7f5839',t.id);
 for(let i=1;i<4;i++)box3(x+.56*i/4,.06,6.249,.018,1.3,.014,'#583a27',t.id);
 for(const y of [.36,1.1])box3(x+.03,y,6.25,.51,.038,.035,'#3e4541',t.id);
 disk3(t.index===0?x+.48:x+.08,.74,6.275,.055,'#d3bc7e',8);}}
function roof3(t){if(t.type==='roofBeam')box3(t.x0,ROOF_H-.27,t.z-t.width/2,t.x1-t.x0,.24,t.width,'#ad8050',t.id);
 else if(t.type==='roofPlank'){if(!showStructure)box3(t.x,ROOF_H-.02,t.z0,t.width,.095,t.z1-t.z0,'#bf9160',t.id);}
 else if(t.type==='roofRim'){const f=HATCH,y=ROOF_H-.09,th=.15;if(t.index===0)box3(f.x0-.14,y,f.z0-.1,f.x1-f.x0+.28,th,.16,'#956d45',t.id);if(t.index===1)box3(f.x0-.14,y,f.z1-.05,f.x1-f.x0+.28,th,.16,'#956d45',t.id);if(t.index===2)box3(f.x0-.12,y,f.z0+.04,.16,th,f.z1-f.z0-.02,'#956d45',t.id);if(t.index===3)box3(f.x1-.04,y,f.z0+.04,.16,th,f.z1-f.z0-.02,'#956d45',t.id);}
 else if(t.type==='roofHatch'&&!showStructure)box3(HATCH.x0+.08,ROOF_H+.07,HATCH.z0+.07,.70,.105,.63,'#a77744',t.id);}
function scaffold3(){for(let side=0;side<4;side++){
 const levels=[...scaffold].filter(s=>s.endsWith(`-${side}`)).map(s=>+s.split('-')[0]).sort((a,b)=>a-b);if(!levels.length)continue;
 const p=(q)=> side===0?[ringMax,q]:side===1?[q,ringMax]:side===2?[ringMin,q]:[q,ringMin];const posts=[.1,2.2,4.2,6.1];let top=levels.at(-1)*H+.22;
 for(const q of posts){let [x,z]=p(q);beam3([x,0,z],[x,top,z],.065,'#805f3b');}
 for(const k of levels){let y=k*H+.07;
  for(let i=0;i<posts.length-1;i++){let [ax,az]=p(posts[i]),[bx,bz]=p(posts[i+1]);
   beam3([ax,y,az],[bx,y,bz],.055,'#d4a575');
   // realistic walkable plank width extends outward, not through the tower
   const a=side===0?[ax-.09,az-.32]:side===1?[ax-.32,az-.09]:side===2?[ax+.09,az-.32]:[ax-.32,az+.09];
   const b=side===0?[bx+.10,bz+.32]:side===1?[bx+.32,bz+.10]:side===2?[bx-.10,bz+.32]:[bx+.32,bz-.10];
   box3(Math.min(a[0],b[0]),y-.07,Math.min(a[1],b[1]),Math.max(.18,Math.abs(a[0]-b[0])),.06,Math.max(.18,Math.abs(a[1]-b[1])),'#bd925f',k*12+i);
  }
 }
 for(let i=0;i<posts.length-1;i++){let [ax,az]=p(posts[i]),[bx,bz]=p(posts[i+1]);
   for(const k of levels.filter(v=>v%2===0)){let lo=Math.max(0,(k-1)*H),hi=k*H;beam3([ax,lo,az],[bx,hi,bz],.031,'#89653d');}}
 }
 if(scaffold.size){const highest=Math.max(...[...scaffold].map(s=>+s.split('-')[0]));const a=[ladder.x,0,ladder.z],b=[ladder.x+.35,0,ladder.z],height=highest*H;
  beam3(a,[a[0],height,a[2]],.052,'#927046');beam3(b,[b[0],height,b[2]],.052,'#927046');for(let y=.18;y<height;y+=.3)beam3([a[0],y,a[2]],[b[0],y,b[2]],.027,'#d1a26d');}}
function hoist3(){if(!hoistParts.size)return;const top=Math.min(11,Math.max(3,((LEVELS-1)*H)*(built.size/260)+2.6,hoist.top+1.15)),mast=hoistParts.has('mast');
 if(mast){beam3([8.58,0,5.6],[8.58,top,5.6],.13,'#85643e');beam3([8.58,top,5.6],[8.15,top,5.40],.08,'#b48d55');beam3([8.58,top-1.06,5.6],[8.15,top,5.40],.052,'#775839');
  beam3([8.15,top,5.4],[8.15,hoist.mode==='idle'?Math.max(0,top-1.2):hoist.y+.50,5.4],.022,'#3e4543');
  box3(8.07,top-.12,5.32,.18,.20,.18,'#635c4a');
  if(hoist.mode!=='idle'){const t=tasks[hoist.taskId];if(isTimber(t))box3(7.36,hoist.y,5.28,1.4,.20,.32,'#ba8a58');else box3(7.91,hoist.y,5.16,.45,.35,.46,'#d7c6a6');}}
 if(hoistParts.has('winch')){box3(9.00,.03,5.2,.66,.41,.65,'#795737');beam3([9.32,.36,5.25],[9.32,.36,5.75],.13,'#b28a56');}}
function human3(w){const x=w.x,y=w.h,z=w.z,coat=workerColors[w.id%workerColors.length];const moving=['to-stock','to-work','to-hoist','to-operator','returning','to-quarry','from-quarry','from-sawmill','to-sawmill','to-pickup'].includes(w.mode),step=moving?Math.sin(time*9+w.id*.87)*.11:0,working=['working','operating','manual-hoist','handing-off'].includes(w.mode);
 // legs and torso in world space, so rear workers are occluded by masonry
 beam3([x-.09,y+.33,z],[x-.12,y+.055,z+step],.045,'#363f3d');beam3([x+.09,y+.33,z],[x+.12,y+.055,z-step],.045,'#363f3d');
 box3(x-.16,y+.31,z-.105,.32,.35,.21,coat,w.id);
 beam3([x-.16,y+.59,z],[x-.25,y+.39+Math.sin(time*12+w.id)*(working?.10:0),z+.10],.046,'#c79c78');
 beam3([x+.16,y+.59,z],[x+.27,y+.40-Math.sin(time*12+w.id)*(working?.10:0),z+.10],.046,'#c79c78');
 box3(x-.115,y+.68,z-.115,.23,.23,.23,'#d4aa87',w.id);
 box3(x-.16,y+.87,z-.16,.32,.11,.32,'#e7b85d',w.id);
 box3(x-.19,y+.83,z-.03,.38,.045,.14,'#c99744',w.id);
 if(w.carryStone)box3(x-.18,y+.42,z+.20,.37,.22,.32,'#d6c3a0',w.id);
 if(w.carryTimber)box3(x-.43,y+.47,z+.16,.94,.16,.16,'#bd8f5e',w.id);
 if(supplyModes.has(w.mode)){
  beam3([x+.20,y+.34,z+.16],[x+.55,y+.24,z+.22],.038,'#8c633d');
  box3(x+.46,y+.14,z+.10,.47,.14,.49,'#b37e4b');
  disk3(x+.82,y+.1,z+.14,.115,'#555850',10);
  if(w.cartLoad>0)for(let i=0;i<4;i++)box3(x+.48+(i%2)*.19,y+.31,z+.15+Math.floor(i/2)*.20,.16,.17,.17,w.mode==='from-sawmill'||w.mode==='unload-timber'?'#b98b57':'#dbc8a9',i);
 }
 if(w.id===selectedWorker){disk3(x,y+.01,z,.38,'#e6d070',18);const pts=[[x,y+.48,z],...w.route.map(t=>[t.x,t.h+.48,t.z])];for(let i=1;i<pts.length;i++)beam3(pts[i-1],pts[i],.025,'#e8cf76');}
}
function flag3(){if(!flag)return;let top=LEVELS*H+2.55;beam3([3,LEVELS*H+.12,3],[3,top,3],.052,'#6c553d');let wave=Math.sin(time*3)*.16;const a=[3,top-.15,3],b=[4.30,top-.19+wave,3+.16],c=[4.23,top-.83+wave*.65,3+.08],d=[3,top-.73,3];quad(a,b,c,d,'#ae5041');}
function build3D(){renderVerts=[];gridGround();yards3();
 // actual erected masonry, construction pieces and workers all share one depth buffer
 for(const t of tasks){if(!built.has(t.id))continue;
  if(t.type==='brick'||t.type==='foundation')stone3(t);
  else if(t.type==='voussoir')arch3(t);
  else if(t.type==='cornice'||t.type==='capstone')trim3(t);
  else if(t.type.startsWith('roof'))roof3(t);
  else if(t.type==='doorFrame'||t.type==='doorLeaf')door3(t);
 }
 archFrame3();scaffold3();hoist3();flag3();for(const w of workers)if(!w.retired)human3(w);
}
let glProgram=null,glBuffer=null,locPos,locColor,locMvp;
function init3D(){
 const shader=(type,src)=>{const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;};
 const vertex=shader(gl.VERTEX_SHADER,'attribute vec3 aPos; attribute vec3 aColor;uniform mat4 uMVP;varying vec3 vColor;void main(){gl_Position=uMVP*vec4(aPos,1.0);vColor=aColor;}');
 const fragment=shader(gl.FRAGMENT_SHADER,'precision mediump float;varying vec3 vColor;void main(){gl_FragColor=vec4(vColor,1.0);}');
 glProgram=gl.createProgram();gl.attachShader(glProgram,vertex);gl.attachShader(glProgram,fragment);gl.linkProgram(glProgram);if(!gl.getProgramParameter(glProgram,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(glProgram));
 gl.useProgram(glProgram);glBuffer=gl.createBuffer();locPos=gl.getAttribLocation(glProgram,'aPos');locColor=gl.getAttribLocation(glProgram,'aColor');locMvp=gl.getUniformLocation(glProgram,'uMVP');gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.disable(gl.BLEND);gl.disable(gl.CULL_FACE);
}
function resizeCanvasToDisplaySize(){
 const rect=canvas.getBoundingClientRect();
 if(rect.width<1||rect.height<1)return;
 const ratio=Math.min(window.devicePixelRatio||1,2);
 const budget=Math.min(1,2200/(rect.width*ratio),1600/(rect.height*ratio));
 const width=Math.max(1,Math.round(rect.width*ratio*budget));
 const height=Math.max(1,Math.round(rect.height*ratio*budget));
 if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
}
function drawScene3D(){
 resizeCanvasToDisplaySize();
 lastMVP=cameraMatrix();build3D();gl.viewport(0,0,canvas.width,canvas.height);gl.clearColor(.66,.75,.72,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
 gl.useProgram(glProgram);gl.uniformMatrix4fv(locMvp,false,new Float32Array(lastMVP));gl.bindBuffer(gl.ARRAY_BUFFER,glBuffer);
 gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(renderVerts),gl.DYNAMIC_DRAW);
 gl.enableVertexAttribArray(locPos);gl.enableVertexAttribArray(locColor);
 gl.vertexAttribPointer(locPos,3,gl.FLOAT,false,24,0);gl.vertexAttribPointer(locColor,3,gl.FLOAT,false,24,12);
 gl.drawArrays(gl.TRIANGLES,0,renderVerts.length/6);
 for(const [id,point] of [['label-quarry',[-7.05,0,-.5]],['label-stone',[-3.35,0,4.0]],['label-sawmill',[-7.55,0,6]],['label-timber',[-1.6,0,7]]]){const el=$(id);if(el){const p=project3D(point[0],point[2],point[1]);el.style.left=(p.x/canvas.width*100)+'%';el.style.top=(p.y/canvas.height*100)+'%';}}
}
try {init3D();} catch (error) {reportWebGLFailure('WebGLの初期化に失敗しました: '+error.message);return;}
// All camera gestures are owned by the scene: no scrolling, selection or browser zoom.
const pointers=new Map();
let drag=null,pinch=null,ignoreWorkerClickUntil=0;
canvas.style.cursor='grab';
canvas.tabIndex=0;
const prevent=e=>{if(e.cancelable)e.preventDefault();};
canvas.addEventListener('contextmenu',prevent);
canvas.addEventListener('dragstart',prevent);
canvas.addEventListener('selectstart',prevent);
canvas.addEventListener('dblclick',prevent);
// Some Safari variants still dispatch touchmove despite touch-action:none.
canvas.addEventListener('touchstart',prevent,{passive:false});
canvas.addEventListener('touchmove',prevent,{passive:false});
const pinchDistance=()=>{const pp=[...pointers.values()];return Math.hypot(pp[0].x-pp[1].x,pp[0].y-pp[1].y)};
canvas.addEventListener('pointerdown',e=>{
 prevent(e);
 if(e.button!==0 && e.pointerType==='mouse')return;
 pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
 try{canvas.setPointerCapture(e.pointerId)}catch(_){}
 if(pointers.size===1){drag={id:e.pointerId,x:e.clientX,y:e.clientY,yaw:camYaw,pitch:camPitch,moved:false};pinch=null;}
 else if(pointers.size===2){pinch={distance:Math.max(1,pinchDistance()),scale:camScale};drag=null;ignoreWorkerClickUntil=Date.now()+550;}
 canvas.style.cursor='grabbing';
},{passive:false});
canvas.addEventListener('pointermove',e=>{
 if(!pointers.has(e.pointerId))return;
 prevent(e);
 pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
 if(pointers.size>=2 && pinch){
   camScale=Math.max(8,Math.min(28,pinch.scale*pinch.distance/Math.max(1,pinchDistance())));
   ignoreWorkerClickUntil=Date.now()+550;
 }else if(pointers.size===1 && drag && drag.id===e.pointerId){
   const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
   if(Math.hypot(dx,dy)>3)drag.moved=true;
   if(drag.moved){camYaw=drag.yaw-dx*.008;camPitch=Math.max(.20,Math.min(1.37,drag.pitch+dy*.006));ignoreWorkerClickUntil=Date.now()+550;}
 }
},{passive:false});
function releasePointer(e){
 if(!pointers.has(e.pointerId))return;
 prevent(e);
 if(drag?.moved || pinch)ignoreWorkerClickUntil=Date.now()+550;
 pointers.delete(e.pointerId);
 try{if(canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId)}catch(_){}
 // Re-anchor a remaining finger to avoid jumps on pinch -> orbit transition.
 if(pointers.size===1){const [id,p]=[...pointers.entries()][0];drag={id,x:p.x,y:p.y,yaw:camYaw,pitch:camPitch,moved:false};pinch=null;}
 else{drag=null;pinch=null;}
 if(pointers.size===0)canvas.style.cursor='grab';
}
canvas.addEventListener('pointerup',releasePointer,{passive:false});
canvas.addEventListener('pointercancel',releasePointer,{passive:false});
canvas.addEventListener('lostpointercapture',e=>{
 if(!pointers.has(e.pointerId))return;
 pointers.delete(e.pointerId);
 if(pointers.size===1){const [id,p]=[...pointers.entries()][0];drag={id,x:p.x,y:p.y,yaw:camYaw,pitch:camPitch,moved:false};pinch=null;}
 else{drag=null;pinch=null;}
 if(pointers.size===0)canvas.style.cursor='grab';
});
canvas.addEventListener('wheel',e=>{
 prevent(e);
 const step=e.deltaMode===1?16:e.deltaMode===2?canvas.clientHeight:e.deltaY;
 camScale=Math.max(8,Math.min(28,camScale*Math.exp(step*.001)));
},{passive:false});
canvas.addEventListener('keydown',e=>{
 const arrows={ArrowLeft:[-.14,0],ArrowRight:[.14,0],ArrowUp:[0,.10],ArrowDown:[0,-.10]};
 if(arrows[e.key]){prevent(e);const [yaw,pitch]=arrows[e.key];camYaw+=yaw;camPitch=Math.max(.20,Math.min(1.37,camPitch+pitch));}
 else if(['+','=','-','_'].includes(e.key)){prevent(e);camScale=Math.max(8,Math.min(28,camScale*((e.key==='+'||e.key==='=')?.9:1.1)));}
});
// Fullscreen the scene (not the whole document), so the canvas and its HUD stay visible.
const scene=document.querySelector('.scene-wrap');
const fullscreenButton=document.getElementById('fullscreen');
const isFullscreen=()=>document.fullscreenElement===scene || document.webkitFullscreenElement===scene;
function syncFullscreen(){
 const active=isFullscreen();scene.classList.toggle('is-fullscreen',active);
 fullscreenButton.setAttribute('aria-pressed',String(active));
 fullscreenButton.textContent=active?'⤢ 全画面を終了':'⛶ 全画面表示';
 fullscreenButton.title=active?'全画面表示を終了':'全画面表示に切り替え';
 resizeCanvasToDisplaySize();
}
fullscreenButton.addEventListener('click',async()=>{
 try{
   if(isFullscreen()){
     if(document.exitFullscreen)await document.exitFullscreen();
     else if(document.webkitExitFullscreen)document.webkitExitFullscreen();
   }else if(scene.requestFullscreen)await scene.requestFullscreen();
   else if(scene.webkitRequestFullscreen)scene.webkitRequestFullscreen();
   else throw Error('このブラウザは全画面表示APIに対応していません。');
 }catch(error){fullscreenButton.title='全画面表示に失敗: '+error.message;}
 syncFullscreen();
});
document.addEventListener('fullscreenchange',syncFullscreen);
document.addEventListener('webkitfullscreenchange',syncFullscreen);
window.addEventListener('resize',resizeCanvasToDisplaySize);
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();played=false;reportWebGLFailure('WebGLコンテキストが失われました。ページを再読み込みしてください。');});


function updateUi(force=false){const done=tasks.filter(t=>t.state==='done').length,percent=done/tasks.length*100,phaseIdx=currentPhase();$('percent').textContent=percent.toFixed(1)+'%';$('fill').style.width=percent+'%';$('blocks').textContent=done;$('total').textContent='/ '+tasks.length;$('simtime').textContent=Math.floor(time/60);$('active').textContent=workers.filter(w=>!w.retired&&w.mode!=='idle').length;$('count').textContent=desiredCount;
let completedCourses=0;for(let k=0;k<LEVELS;k++){const a=tasks.filter(t=>t.type==='brick'&&t.k===k);if(a.every(t=>t.state==='done'))completedCourses++} $('courses').textContent=completedCourses;$('hoisted').textContent=hoistedCount;$('depot').textContent=depotCount;$('quarried').textContent=quarriedCount;$('lumber').textContent=lumberCount;$('beams').textContent=tasks.filter(t=>t.type==='roofBeam'&&t.state==='done').length;$('beamtotal').textContent='/ '+tasks.filter(t=>t.type==='roofBeam').length;$('planks').textContent=tasks.filter(t=>t.type==='roofPlank'&&t.state==='done').length;$('planktotal').textContent='/ '+tasks.filter(t=>t.type==='roofPlank').length;$('archstones').textContent=tasks.filter(t=>t.type==='voussoir'&&t.state==='done').length;$('recovered').textContent=recoveredTimber;$('activity').innerHTML=(events.length?events:[{time:0,msg:'建築を開始。資材置き場から作業が始まります'}]).map(e=>`<div class="activity-item"><time>${String(e.time).padStart(2,'0')}:00</time>${e.msg}</div>`).join('');$('live-status').textContent=hoist.mode==='idle'?'WEBGL / DEPTH TEST ON':`滑車 ${hoist.mode==='handoff'?'石材受け渡し中':hoist.mode==='lifting'?'吊り上げ中':hoist.mode==='unloading'?'荷下ろし中':'巻き戻し中'}`;
$('scene-stage').textContent=phaseIdx<0?'COMPLETE / 完成':`${String(phaseIdx+1).padStart(2,'0')} / ${phases[phaseIdx].name}`;
$('scene-action').textContent=phaseIdx<0?'石造りの塔が完成しました':phases[phaseIdx].label;
if(!rewinding){$('seek').value=Math.floor(percent*10);$('seeklabel').textContent=Math.floor(percent)+'%';}
updateInspector();document.querySelector('.scene-tip').style.display=finished?'none':'block';
// stage group state comes from actual task phase name instead of hardcoded indices
const groups=[
 {label:'基礎の採石・運搬・据付',filter:p=>p.name==='FOUNDATION'},
 {label:'下層の石積み・入口の仮枠',filter:p=>p.name==='ARCH_CENTER'||p.name==='MASONRY'&&tasks[p.ids[0]].k<4},
 {label:'滑車・足場の組立と増設',filter:p=>['RIGGING','SCAFFOLD'].includes(p.name)},
 {label:'入口アーチ・迫石と仮枠撤去',filter:p=>['ARCH_STONES','REMOVE_CENTER'].includes(p.name)},
 {label:'上層の石積み・装飾帯・窓',filter:p=>p.name==='CORNICE'||p.name==='MASONRY'&&tasks[p.ids[0]].k>=4},
 {label:'天井梁・床板・点検口の施工',filter:p=>['ROOF_SCAFFOLD','ROOF_BEAMS','ROOF_RIM','ROOF_PLANKS','ROOF_HATCH'].includes(p.name)},
 {label:'胸壁・銃眼・笠石の施工',filter:p=>['CAPSTONE','BATTLEMENT'].includes(p.name)},
 {label:'木製扉・旗の取付',filter:p=>['DOOR_FRAME','DOOR_LEAF','FINISH'].includes(p.name)},
 {label:'足場・揚重機の解体と資材回収',filter:p=>['DISMANTLE','CLEANUP'].includes(p.name)}];
$('stages').innerHTML=groups.map(g=>{let indices=phases.map((p,i)=>g.filter(p,i)?i:-1).filter(i=>i>=0);let isDone=indices.every(i=>phases[i].ids.every(id=>tasks[id].state==='done')),current=indices.includes(phaseIdx);return `<div class="stage ${isDone?'done':current?'current':''}">${isDone?'✓':current?'●':'○'}　${g.label}</div>`}).join('');
}
function taskName(t){if(!t)return '仕事の割り当て待ち';
 if(t.type==='rigging')return `揚重機を組立 (${t.part==='mast'?'滑車支柱':'巻上げ機'})`;
 if(t.type==='removeRig')return `揚重機を撤去 (${t.part==='mast'?'滑車支柱':'巻上げ機'})`;
 if(t.type==='foundation')return `基礎の敷設 (${t.x+1}, ${t.z+1})`;
 if(t.type==='brick')return `石材の据付 ${t.k+1} 段目（壁面${t.side+1}・${t.seg+1}石）`;
 if(t.type==='archForm')return '入口アーチの木製仮枠を架設';
 if(t.type==='removeArchForm')return 'アーチの木製仮枠を撤去・回収';
 if(t.type==='voussoir')return `アーチ迫石 ${t.index+1} / 9 を設置`;
 if(t.type==='cornice')return `石の装飾帯 ${t.k+1} 段目（${t.side+1} 面）`;
 if(t.type==='capstone')return `胸壁の笠石（${t.side+1} 面）`;
 if(t.type==='doorFrame')return `入口扉枠 ${t.index+1} / 3 を設置`;
 if(t.type==='doorLeaf')return `木製扉 ${t.index+1} / 2 を取り付け`;
 if(t.type==='roofHatch')return '点検口の木製ふたを取り付け';
 if(t.type==='roofBeam')return `天井梁 ${t.index+1} / 7 を吊り上げ・架設`;
 if(t.type==='roofRim')return `点検口の木枠 ${t.index+1} / 4 を取り付け`;
 if(t.type==='roofPlank')return `床板 ${t.index+1}（区画 ${t.segment+1}）を敷設`;
 if(t.type==='scaffold')return `足場を ${t.k+1} 段まで延長`;
 if(t.type==='dismantle')return `${t.k+1} 段の足場を解体`;
 return '塔の旗を設置';
}
const modeName={'to-sawmill':'製材所へ資材取りに行く','cutting-timber':'木材を製材して台車に積む','from-sawmill':'木材デポへ台車で運ぶ','unload-timber':'木材をデポへ荷下ろし','to-quarry':'石切り場へ手押し車で移動','cutting-stone':'石を割り出し積載中','from-quarry':'デポへ石材を搬入中','unload-cart':'デポに石を荷下ろし','stock-wait':'デポ補充待ち','waiting-stock':'石材の在庫待ち','idle':'待機','to-stock':'資材置き場へ移動','loading':'資材を積み込み','to-hoist':'受渡し場所へ運搬','await-hoist':'滑車係への受渡し待ち','handing-off':'滑車係に資材を受け渡し','to-pickup':'上段の受渡し台へ向かう','await-top':'上段の石材を受領待ち','manual-hoist':'滑車を操作中','to-operator':'巻上げ機へ移動','operating':'滑車を操作・吊り上げ','to-work':'設置場所へ移動','waiting-load':'吊り上げた石材を待機','working':'取り付け・作業中','returning':'資材置き場へ帰還'};
function updateInspector(){const el=$('inspector'),w=workers.find(w=>w.id===selectedWorker);
 if(!w){el.innerHTML='<b>作業員を選択</b><p>作業員をクリックすると、担当タスクと移動ルートを黄色い破線で表示します。</p>';return}
 const stage=modeName[w.mode]||'待機';
 el.innerHTML=`<b>作業員 ${String(w.id+1).padStart(2,'0')}</b><div class="worker-detail"><span>状態</span><strong>${stage}</strong></div><p>${taskName(w.task||w.lastTask)}</p><div class="worker-detail"><span>高度</span><strong>${w.h.toFixed(1)} / ${(LEVELS*H).toFixed(1)}</strong></div>`;
}
canvas.addEventListener('click',ev=>{const r=canvas.getBoundingClientRect(),x=(ev.clientX-r.left)/r.width*canvas.width,y=(ev.clientY-r.top)/r.height*canvas.height;
 let best=null,d=28;for(const w of workers){const p=project3D(w.x,w.z,w.h),v=Math.hypot(p.x-x,p.y-27-y);if(v<d){d=v;best=w}}
 if(Date.now()>=ignoreWorkerClickUntil){selectedWorker=best?best.id:-1;updateInspector();}});
$('seek').addEventListener('pointerdown',()=>{rewinding=true});
$('seek').addEventListener('input',e=>{$('seeklabel').textContent=Math.round(e.target.value/10)+'%';});
$('seek').addEventListener('change',e=>{rewinding=false;seekTo(+e.target.value/1000)});
$('play').onclick=()=>{if(finished){init();return}played=!played;$('play').textContent=played?'❚❚ 一時停止':'▶ 再開'};
$('reset').onclick=()=>init();
$('structure').onclick=()=>{showStructure=!showStructure;$('structure').setAttribute('aria-pressed',String(showStructure));$('structure').textContent=showStructure?'床板を戻す':'天井の構造を見る';};
$('zoom').onclick=()=>{zoomTower=!zoomTower;$('zoom').setAttribute('aria-pressed',String(zoomTower));$('zoom').textContent=zoomTower?'現場全体を見る':'塔を拡大';};
document.querySelectorAll('[data-chapter]').forEach(b=>b.onclick=()=>{
 const name=b.dataset.chapter,idx=name==='end'?tasks.length:tasks.findIndex(t=>phases[t.phase].name===name);
 if(idx>=0)seekTo(idx/tasks.length);
});
$('minus').onclick=()=>{if(desiredCount<=1)return;desiredCount--;updateUi(true)};
$('plus').onclick=()=>{if(desiredCount>=10)return;desiredCount++;addWorker(desiredCount-1);updateUi(true)};
document.querySelectorAll('#speedset button').forEach(btn=>btn.onclick=()=>{speed=+btn.dataset.speed;document.querySelectorAll('#speedset button').forEach(b=>b.classList.toggle('active',b===btn));});
function frame(now){if(!last)last=now;let elapsed=Math.min((now-last)/1000,.05);last=now;
if(!gl.isContextLost() && played){const scaled=elapsed*speed;let pieces=Math.ceil(scaled/.055);let step=scaled/pieces;for(let i=0;i<pieces;i++)update(step)}if(!gl.isContextLost())drawScene3D();if(now-lastUi>220){updateUi();lastUi=now}requestAnimationFrame(frame)}
window.__stonework={get state(){return {done:tasks.filter(t=>t.state==='done').length,total:tasks.length,phase:currentPhase(),phaseName:phases[currentPhase()]?.name||'COMPLETE',workingCount:workers.filter(w=>w.mode==='working').length,claimed:tasks.filter(t=>t.state==='claimed').length,workers:workers.map(w=>({id:w.id,mode:w.mode,x:w.x,z:w.z,h:w.h,carryStone:w.carryStone,carryTimber:w.carryTimber,cartLoad:w.cartLoad,retired:w.retired,task:w.task?.type})),scaffold:[...scaffold],depotCount,quarriedCount,stoneUsed,lumberCount,lumberDelivered,lumberUsed,hoistParts:[...hoistParts],materialBalance:{stone:quarriedCount-stoneUsed-depotCount,wood:lumberDelivered-lumberUsed-lumberCount},roof:{beams:tasks.filter(t=>t.type==='roofBeam'&&t.state==='done').length,rim:tasks.filter(t=>t.type==='roofRim'&&t.state==='done').length,planks:tasks.filter(t=>t.type==='roofPlank'&&t.state==='done').length,hatch:tasks.filter(t=>t.type==='roofHatch'&&t.state==='done').length,complete:tasks.filter(t=>['roofBeam','roofRim','roofPlank','roofHatch'].includes(t.type)).every(t=>t.state==='done')},arch:{centering:archCentering,voussoirs:tasks.filter(t=>t.type==='voussoir'&&t.state==='done').length},doors:tasks.filter(t=>['doorFrame','doorLeaf'].includes(t.type)&&t.state==='done').length,recoveredTimber,zoomTower,hoist:{...hoist},queue:hoistQueue.length,hoisted:hoistedCount,operator:workers.some(isOperator),played,finished,time}},seekTo,update,get renderer(){return "webgl-depth-test"},get tasks(){return tasks.map(t=>({id:t.id,type:t.type,state:t.state,phase:phases[t.phase].name,k:t.k,delivered:t.delivered}))},get phases(){return phases.map(p=>({name:p.name,label:p.label,ids:[...p.ids]}))}};
resizeCanvasToDisplaySize();init();requestAnimationFrame(frame);
})();
