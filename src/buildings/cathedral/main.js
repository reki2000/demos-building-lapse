(()=>{'use strict';
const $=x=>document.getElementById(x),canvas=$('world'),scene=$('scene'), gl=canvas.getContext('webgl',{antialias:true,alpha:false});if(!gl){const e=document.createElement('div');e.className='err';e.textContent='WebGLが利用できないため、このデモは動作しません。';scene.append(e);return;}
const MATERIAL=['stone','wood','tile','metal','glass'];const COL={stone:'#c6bcae',wood:'#a47f54',tile:'#586878',metal:'#747d7b',glass:'#538fa0'};
const SOURCES={stone:[-20,0,-9],wood:[-20,0,9],tile:[20,0,-10],metal:[20,0,11],glass:[19,0,0]};const DEPOTS={stone:[-12.4,0,-6.4],wood:[-12.4,0,4.0],tile:[12.5,0,-8],metal:[13.0,0,9.5],glass:[13.0,0,1.7]};const CAP={stone:48,wood:36,tile:54,metal:20,glass:30},BATCH={stone:16,wood:12,tile:18,metal:8,glass:10};
const home=i=>[-11.0+i%4*.53,0,.2+Math.floor(i/4)*.53];
let tasks=[],phases=[],workers=[],stock={},delivered={},used={},inTransit={},built=new Set(),scaffolds=new Set(),time=0,finished=false,played=true,speed=32,workerN=6,events=[],recover=0,waterOn=false,selected=-1;
const rand=(a,b,c=0)=>{let n=Math.imul(a+35,73856093)^Math.imul(b+29,19349663)^Math.imul(c+7,83492791);n^=n>>>12;return(n>>>0)%1000/1000};
function phase(name,note){phases.push({name,note,ids:[]});}function add(kind,mat,x,y,z,opts={}){const t={id:tasks.length,kind,mat,x,y,z,state:'todo',phase:phases.length-1,...opts};tasks.push(t);phases.at(-1).ids.push(t.id);}

function plan(){tasks=[];phases=[];
const block=(x,y,z,sx=.72,sy=.49,sz=.64,tone=0)=>add('block','stone',x,y,z,{sx,sy,sz,tone});
const seg=(kind,mat,a,b,r=.10,other={})=>add(kind,mat,(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,{a,b,r,...other});
const centerline=(x1,x2,y,z,step=.72)=>{for(let x=x1;x<x2-.01;x+=step)block(Math.min(x+step/2,x2-.4),y,z,Math.min(step,x2-x),.46,.74)};
const wallX=(x,z0,z1,y0,y1,windows=[])=>{for(let row=0;y0+(row+.5)*.48<y1;row++){let y=y0+(row+.5)*.48;for(let z=z0+(row%2)*.37;z<z1;z+=.74){if(windows.some(w=>Math.abs(z-w.z)<w.w/2&&y>w.lo&&y<w.hi))continue;block(x,y,z,.49,.46,.73,row%7)}}};
const wallZ=(z,x0,x1,y0,y1,windows=[])=>{for(let row=0;y0+(row+.5)*.48<y1;row++){let y=y0+(row+.5)*.48;for(let x=x0+(row%2)*.37;x<x1;x+=.74){if(windows.some(w=>Math.abs(x-w.x)<w.w/2&&y>w.lo&&y<w.hi))continue;block(x,y,z,.73,.46,.49,row%7)}}};
const doorSite=[{x:0,w:2.4,lo:0,hi:4.1}];
const lowerWindows=[-6.2,-2.85,.5,3.85].map(z=>({z,w:1.38,lo:2.15,hi:4.6}));
const highWindows=[-6.2,-2.85,.5,3.85].map(z=>({z,w:1.65,lo:6.15,hi:8.65}));
phase('礎石と基礎','石工が壁と柱を受ける礎石を据える');
for(let x=-6.9;x<=6.9;x+=.88)for(const z of [-8.2,6.45])block(x,.23,z,.86,.46,.86);
for(let z=-7.7;z<6.25;z+=.84)for(const x of [-6.5,-3.65,3.65,6.5])block(x,.25,z,.84,.5,.84);
for(const x of [-4.25,4.25])for(let z=6.0;z<=10.0;z+=.82)block(x,.25,z,.86,.5,.86);
for(let x=-6.5;x<=6.5;x+=.84)for(let z=7.1;z<=9.8;z+=.84)if(Math.abs(x)>2.1)block(x,.25,z,.84,.48,.84);
phase('身廊と側廊の石積み','小さな切石を目地をずらして積み上げる');
for(const x of [-6.5,6.5])wallX(x,-8.0,6.2,.52,5.25,lowerWindows);
for(const x of [-3.68,3.68])wallX(x,-8.0,6.2,5.2,8.85,highWindows);
wallZ(-8.05,-6.5,6.5,.52,5.28,[]);
wallZ(6.4,-6.5,6.5,.52,8.9,doorSite.concat([{x:0,w:2.7,lo:6.0,hi:8.65}]));
phase('列柱と尖頭アーチ','内側に列柱を立て、尖頭アーチを石材ごとに架ける');
for(const x of [-3.3,3.3])for(const z of [-6.7,-3.35,0,3.35,5.6]){
 for(let y=.85;y<6.1;y+=.55)block(x,y,z,.71,.54,.7);
 add('capital','stone',x,6.1,z,{sx:1.02,sy:.45,sz:1.02});
}
for(const x of [-3.3,3.3])for(const z of [-5.0,-1.65,1.7,4.48]){
 for(const side of [-1,1])for(let k=0;k<5;k++){let f=k/5,f2=(k+1)/5;let a=[x,6.05+1.17*f,z+side*1.55*(1-f)],b=[x,6.05+1.17*f2,z+side*1.55*(1-f2)];seg('arch','stone',a,b,.19);}
}
phase('仮設足場・揚重機','足場を組み、長い部材を高所へ運ぶ');
for(const side of ['west','east','north','south','towerL','towerR']){
 const pos={west:[-7.3,5.5,0],east:[7.3,5.5,0],north:[0,5.2,-8.9],south:[0,5.2,10.2],towerL:[-4.3,7.5,10.0],towerR:[4.3,7.5,10.0]}[side];add('scaffold','wood',...pos,{side});
}
phase('側廊と高窓の組立','開口部へアーチ状の窓枠と石のリブを取り付ける');
for(const x of [-6.5,6.5])for(const z of [-6.2,-2.85,.5,3.85])add('lancet','glass',x,3.28,z,{orient:'x',height:2.15,width:1.18});
for(const x of [-3.68,3.68])for(const z of [-6.2,-2.85,.5,3.85])add('lancet','glass',x,7.18,z,{orient:'x',height:2.5,width:1.42});
phase('控え壁とフライング・バットレス','外側の控え壁から身廊へ石のアーチを架ける');
for(const z of [-6.7,-3.35,0,3.35,5.8])for(const sign of [-1,1]){
 const x=sign*7.15;for(let y=1.0;y<6.9;y+=.58)block(x,y,z,.78,.56,.86);
 add('buttressCap','stone',x,7.05,z,{sign});
 for(let k=0;k<6;k++){let u=k/6,v=(k+1)/6,a=[sign*(7.02-3.38*u),6.55+1.55*Math.sin(u*Math.PI*.70),z],b=[sign*(7.02-3.38*v),6.55+1.55*Math.sin(v*Math.PI*.70),z];seg('flying','stone',a,b,.18)}
}
phase('身廊のリブ・ヴォールト','交差する石のリブを一区画ずつ構築する');
for(const z of [-5.6,-2.4,.8,4.0]){
 for(const x of [-3.1,3.1])for(const dz of [-1.3,1.3]){
  const a=[x,7.85,z+dz],mid=[x*.54,9.55,z+dz*.48],top=[0,10.1,z];
  seg('vault','stone',a,mid,.13);seg('vault','stone',mid,top,.13);
 }
 add('boss','stone',0,10.08,z,{sx:.48,sy:.36,sz:.48});
}
phase('鐘楼二基の石組み','双塔の壁、開口部、階層ごとの装飾帯を積む');
for(const xc of [-4.35,4.35]){
 for(let row=0;row<22;row++){let y=.65+row*.55;
   for(let a=-1.45;a<=1.48;a+=.65){let xx=xc+a;
     if(!(Math.abs(a)<.5&&y>7.3&&y<11.35))block(xx,y,9.9,.62,.53,.43,row%5);
     if(!(Math.abs(a)<.5&&y>7.3&&y<11.35))block(xx,y,6.85,.62,.53,.43,(row+2)%6);
   }
   for(let z=7.25;z<9.9;z+=.68){for(const sign of [-1,1])block(xc+sign*1.48,y,z,.44,.53,.66,row%5)}
 }
 for(let y of [3.8,7.0,11.7]){for(let xx=xc-1.6;xx<xc+1.68;xx+=.62){block(xx,y,10.02,.65,.24,.66);block(xx,y,6.8,.65,.24,.66)}}
 for(const dx of [-1.53,1.53])for(const dz of [6.84,9.94])for(let y=1.5;y<12.45;y+=.55)block(xc+dx,y,dz,.4,.5,.4);
}
phase('正面玄関と薔薇窓','石造りの大扉、円形ステンドグラスを組み立てる');
for(let n=0;n<18;n++)add('rose','glass',0,7.3,6.71,{n,total:18});
for(let side of [-1,1])for(let j=0;j<6;j++){
 const f=j/6,f2=(j+1)/6;
 seg('arch','stone',[side*(1.3-1.3*f),3.1+1.45*f,6.67],[side*(1.3-1.3*f2),3.1+1.45*f2,6.67],.19);
}
add('door','wood',0,1.78,6.82,{sx:2.45,sy:3.55,sz:.23});
for(const xc of [-4.35,4.35])for(const y of [8.1,9.55,11.0])add('bellWindow','glass',xc,y,10.09,{width:.95,height:1.1});
phase('小屋組と垂木','屋根下地となる木材を先に架ける');
for(let z=-8.15;z<=6.1;z+=.92){
 for(const sign of [-1,1]){seg('rafter','wood',[0,11.2,z],[sign*3.72,8.55,z],.115);
 seg('rafter','wood',[sign*3.73,6.0,z],[sign*6.55,4.75,z],.085)}
}
for(let x of [-2.6,0,2.6])seg('purlin','wood',[x,11.0-Math.abs(x)*.71,-8.35],[x,11.0-Math.abs(x)*.71,6.45],.11);
phase('石板葺き','軒先から棟へ、木組みの上に石板を敷く');
for(const side of [-1,1])for(let row=9;row>=0;row--)for(let zi=0;zi<22;zi++){
 const x0=side*(row/10*3.78),x1=side*((row+1)/10*3.78),z=-8.22+zi*.67;
 add('slate','tile',(x0+x1)/2,11.45-(row+.5)*.265,z+.33,{p:[[x0,11.45-row*.265,z],[x1,11.45-(row+1)*.265,z],[x1,11.45-(row+1)*.265,z+.67],[x0,11.45-row*.265,z+.67]],row,zi,side});
}
for(const side of [-1,1])for(let row=5;row>=0;row--)for(let zi=0;zi<22;zi++){
 const x0=side*(3.7+row/6*2.95),x1=side*(3.7+(row+1)/6*2.95),z=-8.2+zi*.67;
 add('slate','tile',(x0+x1)/2,6.25-(row+.5)*.2,z+.33,{p:[[x0,6.25-row*.2,z],[x1,6.25-(row+1)*.2,z],[x1,6.25-(row+1)*.2,z+.67],[x0,6.25-row*.2,z+.67]],row,zi,side,aisle:true});
}
phase('尖塔と小尖塔','塔の頂部に石板屋根、尖塔と十字架を据える');
for(const xc of [-4.35,4.35]){
 for(let level=0;level<7;level++)for(let side=0;side<4;side++){
   let angles=[Math.PI/4,Math.PI*3/4,Math.PI*5/4,Math.PI*7/4],a=angles[side],b=angles[(side+1)%4],r1=1.8*(1-level/7),r2=1.8*(1-(level+1)/7),y=12.45+level*.79;
   add('spire','tile',xc,y+.4,8.38,{p:[[xc+Math.cos(a)*r1,y,8.38+Math.sin(a)*r1],[xc+Math.cos(b)*r1,y,8.38+Math.sin(b)*r1],[xc+Math.cos(b)*r2,y+.79,8.38+Math.sin(b)*r2],[xc+Math.cos(a)*r2,y+.79,8.38+Math.sin(a)*r2]]});
 }
 seg('cross','metal',[xc,18.05,8.38],[xc,19.25,8.38],.11);
 seg('cross','metal',[xc-.48,18.77,8.38],[xc+.48,18.77,8.38],.09);
}
for(const x of [-6.65,6.65])for(const z of [-6.7,-3.35,0,3.35,5.8])add('finial','stone',x,7.8,z);
phase('足場解体・竣工','外部の足場と揚重機を解体して資材を回収');
for(const side of ['west','east','north','south','towerL','towerR']){const pos={west:[-7.3,5.5,0],east:[7.3,5.5,0],north:[0,5.2,-8.9],south:[0,5.2,10.2],towerL:[-4.3,7.5,10.0],towerR:[4.3,7.5,10.0]}[side];add('dismantle',null,...pos,{side});}
}
function addWorker(i){workers.push({id:i,pos:home(i),path:[],mode:'idle',task:null,mat:null,load:0,cart:false,progress:0,duration:0,retire:false,angle:0});}
function init(){plan();workers=[];stock=Object.fromEntries(MATERIAL.map(m=>[m,0]));delivered={...stock};used={...stock};inTransit={...stock};built=new Set();scaffolds.clear();events=[];recover=0;waterOn=false;finished=false;time=0;played=true;for(let i=0;i<workerN;i++)addWorker(i);updateStatus();}
function log(s){events.unshift(s);if(events.length>12)events.pop()}
function phaseNow(){return phases.findIndex(p=>p.ids.some(i=>tasks[i].state!=='done'))}
const need=m=>{const p=phaseNow();return p<0?0:phases[p].ids.reduce((n,i)=>n+(tasks[i].mat===m&&tasks[i].state!=='done'?1:0),0)};
const sourcing=m=>workers.some(w=>w.mat===m&&w.mode.startsWith('supply'));
function getPath(w,pts,mode){w.path=pts.map(v=>v.slice());w.mode=mode}

function routeToDepot(w,m){const p=[];if(w.pos[1]>.2)p.push([9,w.pos[1],11.4],[9,0,11.4]);p.push(DEPOTS[m]);return p}
function stand(t){let y=t.y<=2.4?0:t.y<=5.5?3.0:t.y<=9.8?6.0:t.y<=14?10.5:12.5;
 if(t.kind==='scaffold'||t.kind==='dismantle')return [t.x,0,t.z];
 const x=Math.max(-8.3,Math.min(8.3,t.x)),z=Math.max(-10.5,Math.min(11.5,t.z));return[x,y,z];}
function routeToSite(w,t){const dst=stand(t),p=[],h=dst[1];if(h>.12){p.push([9,0,11.6],[9,h,11.6]);p.push([dst[0],h,11.6]);}p.push(dst);return p;}
function assign(w){if(w.retire||w.mode!=='idle')return;const p=phaseNow();if(p<0)return;
 const demand=MATERIAL.filter(m=>need(m)>0&&stock[m]<Math.min(CAP[m]*.45,Math.max(3,need(m)))&&!sourcing(m));
 if(demand.length){const m=demand.sort((a,b)=>(need(b)-stock[b])-(need(a)-stock[a]))[0];w.mat=m;w.cart=true;getPath(w,[...routeToDepot(w,m),SOURCES[m]],'supply-source');return;}
 const avail=phases[p].ids.map(i=>tasks[i]).filter(t=>t.state==='todo');
 let t=avail.find(t=>!t.mat||stock[t.mat] > workers.filter(q=>q.task?.mat===t.mat&&['to-depot','pickup'].includes(q.mode)).length);
 if(!t)return;t.state='claimed';w.task=t;w.mat=t.mat;w.load=0;w.cart=false;if(!t.mat){getPath(w,routeToSite(w,t),'to-site');return}getPath(w,routeToDepot(w,t.mat),'to-depot');}
function move(w,dt){let steps=dt;while(steps>.0001&&w.path.length){let p=w.path[0],d=p.map((v,i)=>v-w.pos[i]),dist=Math.hypot(...d),speed=w.cart?2.4:w.load?2.0:2.8,step=Math.min(steps*speed,dist);if(dist>.001){w.pos=w.pos.map((v,i)=>v+d[i]/dist*step);w.angle=Math.atan2(d[2],d[0]);}steps-=step/speed;if(dist-step<.015){w.pos=p;w.path.shift();}else break}if(!w.path.length)arrival(w);}
function arrival(w){let t=w.task,m=w.mat;
 switch(w.mode){case 'supply-source':w.mode='supply-load';w.progress=0;w.duration=1.4;break;
 case 'supply-return':w.mode='supply-unload';w.progress=0;w.duration=1.1;break;
 case 'to-depot':w.mode='pickup';w.progress=0;w.duration=.72;break;
 case 'to-site':w.mode='install';w.progress=0;w.duration=t?.kind==='slate'?.28:t?.kind==='block'?.55:1.0;break;
 case 'to-hoist':w.mode='hoist';w.progress=0;w.duration=2.4;break;
 case 'to-recovery':stock.wood++;inTransit.wood--;recover++;w.load=0;w.mat=null;w.task=null;getPath(w,[home(w.id)],'return');break;
 case 'return':w.mode='idle';w.task=null;w.mat=null;w.load=0;break;}
}
function finishedTask(w){const t=w.task;t.state='done';built.add(t.id);if(t.mat){used[t.mat]++;inTransit[t.mat]--;}if(t.kind==='scaffold')scaffolds.add(t.side);if(t.kind==='dismantle'){scaffolds.delete(t.side);used.wood--;inTransit.wood++;w.mat='wood';w.load=1;getPath(w,routeToDepot(w,'wood'),'to-recovery');return;}
 if(['arch','flying','vault','spire','cross','door'].includes(t.kind))log(`${t.kind} を設置・施工`);
 w.load=0;w.task=null;w.mat=null;getPath(w,[home(w.id)],'return');}
function update(dt){time+=dt;for(const w of workers){if(w.retire)continue;if(w.path.length){move(w,dt);continue;}if(['supply-load','supply-unload','pickup','install','hoist'].includes(w.mode)){w.progress+=dt;if(w.progress<w.duration)continue;
 switch(w.mode){case 'supply-load':w.load=Math.min(BATCH[w.mat],CAP[w.mat]-stock[w.mat]);getPath(w,[DEPOTS[w.mat]],'supply-return');break;
 case 'supply-unload':stock[w.mat]+=w.load;delivered[w.mat]+=w.load;w.mat=null;w.load=0;w.cart=false;w.mode='idle';break;
 case 'pickup':if(stock[w.mat]<=0){w.mode='waiting-stock';break;}stock[w.mat]--;inTransit[w.mat]++;w.load=1;if(w.task?.y>3.6&&w.task.kind!=='window'){getPath(w,[[9.0,0,11.6]],'to-hoist');}else getPath(w,routeToSite(w,w.task),'to-site');break;
 case 'hoist':w.load=0;getPath(w,routeToSite(w,w.task),'to-site');break;
 case 'install':finishedTask(w);break;
 }
 }}
 for(const w of workers){if(w.mode==='waiting-stock'&&stock[w.mat]>0){w.mode='pickup';w.progress=w.duration;}}
 for(const w of workers)if(w.mode==='idle'&&!w.retire)assign(w);
 if(!finished&&tasks.every(t=>t.state==='done')&&workers.every(w=>w.retire||w.mode==='idle')){finished=true;played=false;log('石造りの聖堂が竣工しました');}
}
function seekTo(f){const n=Math.max(0,Math.min(tasks.length,Math.floor(tasks.length*f)));init();for(let i=0;i<n;i++){const t=tasks[i];t.state='done';built.add(i);if(t.mat){delivered[t.mat]++;used[t.mat]++;}if(t.kind==='scaffold')scaffolds.add(t.side);if(t.kind==='dismantle'){scaffolds.delete(t.side);used.wood--;stock.wood++;recover++;}}time=n*2.1;finished=n===tasks.length;played=!finished;updateStatus();}
// WebGL: flat shaded 3D geometry and depth buffer
const cCache=new Map();function rgb(s){if(cCache.has(s))return cCache.get(s);const a=[0,2,4].map(i=>parseInt(s.slice(i+1,i+3),16)/255);cCache.set(s,a);return a}
const sub=(a,b)=>a.map((v,i)=>v-b[i]),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),normal=a=>{const n=Math.hypot(...a)||1;return a.map(v=>v/n)};
function mul(a,b){const r=Array(16).fill(0);for(let j=0;j<4;j++)for(let i=0;i<4;i++)for(let k=0;k<4;k++)r[j*4+i]+=a[k*4+i]*b[j*4+k];return r}
function lookAt(eye,p){let f=normal(sub(p,eye)),s=normal(cross(f,[0,1,0])),u=cross(s,f);return[s[0],u[0],-f[0],0,s[1],u[1],-f[1],0,s[2],u[2],-f[2],0,-dot(s,eye),-dot(u,eye),dot(f,eye),1]}
function ortho(l,r,b,t,n,f){return[2/(r-l),0,0,0,0,2/(t-b),0,0,0,0,-2/(f-n),0,-(r+l)/(r-l),-(t+b)/(t-b),-(f+n)/(f-n),1]}
let yaw=.78,pitch=.39,radius=37,center=[0,8,0],zoomed=false,seeRoof=false,mvp=null,V=[];
function cam(){let asp=canvas.width/canvas.height,eye=[center[0]+radius*Math.cos(pitch)*Math.cos(yaw),center[1]+radius*Math.sin(pitch),center[2]+radius*Math.cos(pitch)*Math.sin(yaw)],r=radius*.58;return mul(ortho(-r*asp,r*asp,-r,r,.1,180),lookAt(eye,center))}
function project(p){let m=mvp||cam(),v=[...p,1],out=[0,0,0,0];for(let i=0;i<4;i++)for(let j=0;j<4;j++)out[i]+=m[j*4+i]*v[j];return[(out[0]/out[3]*.5+.5)*canvas.width,(.5-out[1]/out[3]*.5)*canvas.height,out[2]/out[3]]}
function tri(a,b,c,col){const n=normal(cross(sub(b,a),sub(c,a))),shade=.68+.32*Math.abs(dot(n,normal([-.45,.85,.52]))),v=rgb(col);for(const p of [a,b,c])V.push(...p,v[0]*shade,v[1]*shade,v[2]*shade)}
function quad(a,b,c,d,col){tri(a,b,c,col);tri(a,c,d,col)}
function box(x,y,z,sx,sy,sz,col){let a=[x-sx/2,y-sy/2,z-sz/2],b=[x+sx/2,y-sy/2,z-sz/2],c=[x+sx/2,y-sy/2,z+sz/2],d=[x-sx/2,y-sy/2,z+sz/2],e=[a[0],a[1]+sy,a[2]],f=[b[0],b[1]+sy,b[2]],g=[c[0],c[1]+sy,c[2]],h=[d[0],d[1]+sy,d[2]];quad(e,f,g,h,col);quad(d,c,b,a,col);quad(a,b,f,e,col);quad(b,c,g,f,col);quad(c,d,h,g,col);quad(d,a,e,h,col)}
function beam(a,b,r,col){const dir=normal(sub(b,a)),axis=Math.abs(dir[1])<.85?[0,1,0]:[1,0,0],u=normal(cross(dir,axis)),v=normal(cross(dir,u)),p=[],q=[];for(const signs of [[-1,-1],[1,-1],[1,1],[-1,1]]){p.push(a.map((d,i)=>d+(u[i]*signs[0]+v[i]*signs[1])*r));q.push(b.map((d,i)=>d+(u[i]*signs[0]+v[i]*signs[1])*r));}for(let i=0;i<4;i++)quad(p[i],p[(i+1)%4],q[(i+1)%4],q[i],col);quad(p[0],p[1],p[2],p[3],col);quad(q[0],q[3],q[2],q[1],col)}

function pointedGlass(t){const {x,y,z,orient,width,height}=t;
 const base=y-height/2;const colorMap=['#33698b','#4b9ab0','#b45352','#d2aa66','#527858','#a56e96','#417da0','#d19d54'];
 for(let row=0;row<5;row++)for(let col=0;col<3;col++){
  const xx=(col-1)*width/3,yy=base+.20+row*(height-.48)/5;
  const colr=colorMap[(row*3+col*7+Math.round(Math.abs(z)))%colorMap.length];
  if(orient==='x')box(x,yy,z+xx,.12,(height-.48)/5-.028,width/3-.03,colr);
  else box(x+xx,yy,z,width/3-.03,(height-.48)/5-.028,.12,colr);
 }
 const bounds=[-width/2,width/2];for(let v of bounds){if(orient==='x')beam([x,base,z+v],[x,base+height-.44,z+v],.095,'#aaa18d');else beam([x+v,base,z],[x+v,base+height-.44,z],.095,'#aaa18d')}
 for(let v of bounds){if(orient==='x')beam([x,base+height-.44,z+v],[x,base+height+.20,z],.11,'#ccc0ab');else beam([x+v,base+height-.44,z],[x,base+height+.20,z],.11,'#ccc0ab');}
 if(orient==='x')beam([x,base+height*.53,z-width/2],[x,base+height*.53,z+width/2],.045,'#c2b5a4');else beam([x-width/2,base+height*.53,z],[x+width/2,base+height*.53,z],.045,'#c2b5a4');
}
function shape(t){const pale='#c6bbae',stone=['#c3b9ac','#b2a799','#d0c7ba','#a99e90','#cbbfae','#beb4a7','#d8cbb9'];
 switch(t.kind){
 case 'block':{const tone=t.tone??t.id%7;box(t.x,t.y,t.z,t.sx||.7,t.sy||.48,t.sz||.7,stone[tone%7]);break}
 case 'capital':{box(t.x,t.y,t.z,t.sx,t.sy,t.sz,'#d5c8b6');box(t.x,t.y+.16,t.z,.83,.12,.83,'#aea38e');break}
 case 'arch':case 'flying':case 'vault':{beam(t.a,t.b,t.r||.15,t.kind==='vault'?'#d8c8b2':'#c3b6a4');break}
 case 'boss':box(t.x,t.y,t.z,t.sx,t.sy,t.sz,'#e4cfae');break;
 case 'buttressCap':{
   box(t.x,t.y,t.z,.9,.34,.98,'#cabdab');beam([t.x,7.15,t.z],[t.x,7.66,t.z],.13,'#c9baa4');break;
 }
 case 'lancet':pointedGlass(t);break;
 case 'rose':{
   const n=t.n,num=t.total,a0=2*Math.PI*n/num,a1=2*Math.PI*(n+1)/num,R=1.25;
   const p=ang=>[Math.cos(ang)*R,7.30+Math.sin(ang)*R,6.72];
   tri([0,7.3,6.72],p(a0),p(a1),['#3b8baa','#b85a58','#dbad63','#657c9c','#568b78'][n%5]);
   beam([0,7.3,6.82],p(a0),.048,'#d9c8ad');
   beam(p(a0),p(a1),.10,'#d9c8ad');
   if(n===0){for(let i=0;i<40;i++){let aa=i*Math.PI/20,bb=(i+1)*Math.PI/20;beam([Math.cos(aa)*R,7.3+Math.sin(aa)*R,6.79],[Math.cos(bb)*R,7.3+Math.sin(bb)*R,6.79],.15,'#d9c8ad')}}
   break;
 }
 case 'bellWindow':pointedGlass({...t,orient:'z',height:t.height||1.12,width:t.width||.9});break;
 case 'door':{
   box(t.x,t.y,t.z,2.34,3.18,.21,'#75472d');
   for(let i=-1;i<=1;i++)beam([i*.62,.35,6.98],[i*.62,3.22,6.98],.065,'#a4774a');
   for(let yy of [.85,1.6,2.35])beam([-1.12,yy,7.00],[1.13,yy,7.00],.041,'#4e3b34');
   box(.25,1.67,7.06,.10,.12,.10,'#e7c885');break;
 }
 case 'rafter':case 'purlin':{beam(t.a,t.b,t.r||.11,'#876447');break}
 case 'slate':{let col=['#586579','#4e5c71','#677084','#5a687d','#647181'][(t.row+t.zi*3+Math.abs(t.side))%5];quad(t.p[0],t.p[1],t.p[2],t.p[3],col);break}
 case 'spire':{quad(t.p[0],t.p[1],t.p[2],t.p[3],t.id%3?'#657081':'#788293');break}
 case 'cross':beam(t.a,t.b,t.r||.09,'#af9258');break;
 case 'finial':{box(t.x,7.52,t.z,.55,.55,.55,'#ccbfae');beam([t.x,7.8,t.z],[t.x,8.5,t.z],.12,'#b8ad9d');break}
 case 'scaffold':scaffold(t.side);break;
 }
}
function scaffold(side){
 const vertical=side==='west'||side==='east';const z=side==='north'?-8.9:side==='south'?10.4:0;
 if(side==='towerL'||side==='towerR'){
 const x=side==='towerL'?-6.25:6.25;
 for(let i=0;i<3;i++){const zz=6.7+i*1.65;beam([x,0,zz],[x,14.1,zz],.075,'#9b815e');for(let yy of [3.6,7.2,10.8]){beam([x,yy,zz],[x-.5,yy,zz],.08,'#a88e67');if(i<2)beam([x,yy,zz],[x,yy,zz+1.65],.1,'#b59c72')}}return;
 }
 for(let i=0;i<7;i++){
   const xx=vertical?(side==='west'?-7.38:7.38):-7.5+i*2.45;
   const zz=vertical?-7.5+i*2.45:z;
   beam([xx,0,zz],[xx,10.7,zz],.075,'#9b805b');
   for(let yy of [3.3,6.7,10.0]){
     if(i<6){let x2=vertical?xx:xx+2.45,z2=vertical?zz+2.45:zz;beam([xx,yy,zz],[x2,yy,z2],.095,'#b69a71');}
   }
 }
}

function scenery(){
 box(0,-.5,0,49,.55,38,'#7c977e');
 box(0,-.19,.9,16.5,.16,21.8,'#b8ad92');
 for(let i=0;i<70;i++){const x=-22+rand(i,1)*44,z=-17+rand(i,2)*34;if(Math.abs(x)<10.5&&Math.abs(z)<13.0)continue;box(x,-.08,z,.3,.16,.3,i%3?'#72936d':'#8faa83')}
 for(const m of MATERIAL){const s=SOURCES[m],d=DEPOTS[m];box(s[0],.12,s[2],2.7,.24,2.4,'#998b7b');box(d[0],.13,d[2],2.7,.24,2.1,'#c3b394');let piles=Math.min(9,Math.ceil(stock[m]/6));for(let j=0;j<piles;j++)box(d[0]-.7+(j%3)*.65,.39+Math.floor(j/3)*.27,d[2]-.36,.52,.33,.48,COL[m]);}
 for(let x of [-18,18])for(let z of [-15,15]){beam([x,0,z],[x,2.15,z],.16,'#695b48');for(let yy of [1.5,2.05])box(x,yy,z,1.9,.55,1.9,'#648466')}
 // Yard cart roads and a timber hoist mast, not permanent building geometry.
 if(phaseNow()>=0&&phaseNow()<phases.findIndex(p=>p.name==='足場解体・竣工')&&built.size>130){
   beam([9.0,0,11.6],[9.0,15.2,11.6],.17,'#856746');beam([9.0,15.1,11.6],[6.5,15.1,9.1],.13,'#98734e');
   beam([9.0,0,11.6],[9.0,13.4,11.6],.06,'#7c6042');
 }
}
function workerGeom(w){const [x,y,z]=w.pos,bob=Math.sin(time*7+w.id)*.035,coat=['#557b79','#be764e','#6e90a0','#92674f','#786c8c','#84985d'][w.id%6];box(x,y+.90+bob,z,.35,.61,.24,coat);box(x,y+1.3+bob,z,.23,.22,.22,'#d5a779');box(x,y+1.48+bob,z,.28,.10,.27,'#93744d');const k=Math.sin(time*7+w.id)*.12;beam([x-.11,y+.6,z],[x-.11,y+.03,z+k],.07,'#525452');beam([x+.11,y+.6,z],[x+.11,y+.03,z-k],.07,'#525452');if(w.load&&!w.cart){if(w.mat==='wood')beam([x-.5,y+1.02,z],[x+.5,y+1.02,z],.105,COL.wood);else box(x,y+1.0,z+.3,.33,.26,.34,COL[w.mat]||COL.wood)}if(w.cart){box(x-.53,y+.23,z,.86,.24,.60,'#876844');for(let dz of [-.25,.25])box(x-.86,y+.13,z+dz,.19,.20,.19,'#454743');if(w.load)box(x-.5,y+.49,z,.58,.27,.47,COL[w.mat]||COL.wood);}if(selected===w.id)box(x,y+.04,z,.66,.035,.66,'#e9d48a')}

function hoistGeom(w){if(w.mode!=='hoist'||!w.task)return;const t=w.task,f=Math.min(1,w.progress/w.duration),y=.7+f*Math.max(0,t.y-.6);beam([9,15.1,11.6],[9,y+.35,11.6],.027,'#766b55');box(9,y,11.6,.75,.33,.49,COL[w.mat]||COL.wood)}
function drawWorld(){V=[];scenery();for(const t of tasks){if(t.state==='done'&&t.kind!=='dismantle'&&!(t.kind==='scaffold'&&!scaffolds.has(t.side))&&!(seeRoof&&(t.kind==='slate'||t.kind==='spire')))shape(t)}
 for(const w of workers){if(!w.retire)workerGeom(w);hoistGeom(w)}
 for(const side of scaffolds){const t=tasks.find(q=>q.kind==='scaffold'&&q.side===side);if(t&&t.state!=='done')scaffold(side)}
}
function compile(type,src){let s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s}
const prg=gl.createProgram();gl.attachShader(prg,compile(gl.VERTEX_SHADER,'attribute vec3 a;attribute vec3 c;uniform mat4 mat;varying vec3 col;void main(){gl_Position=mat*vec4(a,1.);col=c;}'));gl.attachShader(prg,compile(gl.FRAGMENT_SHADER,'precision mediump float;varying vec3 col;void main(){gl_FragColor=vec4(col,1.);}'));gl.linkProgram(prg);if(!gl.getProgramParameter(prg,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prg));const buf=gl.createBuffer(),a=gl.getAttribLocation(prg,'a'),c=gl.getAttribLocation(prg,'c'),mat=gl.getUniformLocation(prg,'mat');gl.useProgram(prg);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.disable(gl.CULL_FACE);
function resize(){let rect=canvas.getBoundingClientRect(),dpr=Math.min(2,devicePixelRatio||1),scale=Math.min(1,2100/(rect.width*dpr),1500/(rect.height*dpr)),w=Math.max(1,Math.round(rect.width*dpr*scale)),h=Math.max(1,Math.round(rect.height*dpr*scale));if(w!==canvas.width||h!==canvas.height){canvas.width=w;canvas.height=h}}
function draw(){resize();mvp=cam();drawWorld();gl.viewport(0,0,canvas.width,canvas.height);gl.clearColor(.57,.68,.65,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(V),gl.DYNAMIC_DRAW);gl.vertexAttribPointer(a,3,gl.FLOAT,false,24,0);gl.vertexAttribPointer(c,3,gl.FLOAT,false,24,12);gl.enableVertexAttribArray(a);gl.enableVertexAttribArray(c);gl.uniformMatrix4fv(mat,false,new Float32Array(mvp));gl.drawArrays(gl.TRIANGLES,0,V.length/6);
 for(const m of MATERIAL){const s=SOURCES[m],pos=project([s[0],1.6,s[2]]),el=$(m==='stone'?'quarry-label':m+'-label');el.style.left=pos[0]/canvas.width*100+'%';el.style.top=pos[1]/canvas.height*100+'%';el.style.display=pos[2]>=1?'none':'';}}
function updateStatus(){const p=phaseNow();$('ph').textContent=p<0?'竣工 / ゴシック聖堂':`${String(p+1).padStart(2,'0')} / ${phases[p].name}`;$('note').textContent=p<0?'双塔のゴシック聖堂が完成しました':phases[p].note;}
// Camera; capture gestures and prevent browser scroll / selection.
const fingers=new Map();let drag=null,pinch=null,ignore=0;
canvas.addEventListener('contextmenu',e=>e.preventDefault());canvas.addEventListener('dragstart',e=>e.preventDefault());canvas.addEventListener('selectstart',e=>e.preventDefault());
canvas.addEventListener('pointerdown',e=>{if(e.cancelable)e.preventDefault();try{canvas.setPointerCapture(e.pointerId)}catch{}fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(fingers.size===1)drag={x:e.clientX,y:e.clientY,bx:e.clientX,by:e.clientY,pan:e.shiftKey||e.button===2};else if(fingers.size===2){const p=[...fingers.values()];pinch={dist:Math.hypot(p[0].x-p[1].x,p[0].y-p[1].y),radius};drag=null;}},{passive:false});
canvas.addEventListener('pointermove',e=>{if(!fingers.has(e.pointerId))return;if(e.cancelable)e.preventDefault();fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(fingers.size===2){const p=[...fingers.values()],dis=Math.hypot(p[0].x-p[1].x,p[0].y-p[1].y);if(pinch&&dis>8)radius=Math.max(9,Math.min(48,pinch.radius*pinch.dist/dis));return;}if(!drag)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.hypot(e.clientX-drag.bx,e.clientY-drag.by)>6)ignore=performance.now()+250;if(drag.pan){const s=radius/650;center[0]+=(-Math.sin(yaw)*dx+Math.cos(yaw)*dy*.28)*s;center[2]+=(Math.cos(yaw)*dx+Math.sin(yaw)*dy*.28)*s;center[1]+=dy*s*.5;}else{yaw+=dx*.008;pitch=Math.max(.13,Math.min(1.4,pitch+dy*.006))}drag.x=e.clientX;drag.y=e.clientY;},{passive:false});
function release(e){fingers.delete(e.pointerId);drag=null;if(fingers.size<2)pinch=null;}canvas.addEventListener('pointerup',release);canvas.addEventListener('pointercancel',release);canvas.addEventListener('lostpointercapture',release);
canvas.addEventListener('wheel',e=>{if(e.cancelable)e.preventDefault();radius=Math.max(9,Math.min(48,radius*Math.exp(e.deltaY*(e.deltaMode?.021:.0012))))},{passive:false});
canvas.addEventListener('click',e=>{if(performance.now()<ignore)return;const r=canvas.getBoundingClientRect(),xx=(e.clientX-r.left)/r.width*canvas.width,yy=(e.clientY-r.top)/r.height*canvas.height;let best=30,found=-1;for(const w of workers){let p=project([w.pos[0],w.pos[1]+1,w.pos[2]]),d=Math.hypot(p[0]-xx,p[1]-yy);if(d<best){best=d;found=w.id;}}selected=found;});
$('focus').onclick=()=>{zoomed=!zoomed;radius=zoomed?24:37;center=zoomed?[0,8.3,0]:[0,8,0];$('focus').textContent=zoomed?'現場全体':'聖堂を拡大'};$('struct').onclick=()=>{seeRoof=!seeRoof;$('struct').textContent=seeRoof?'屋根を戻す':'屋根を透かす'};
let last=0,lastStatus=0;function tick(now){if(!last)last=now;const dt=Math.min(.05,(now-last)/1000);last=now;if(played&&!gl.isContextLost()){let sim=dt*speed,count=Math.max(1,Math.ceil(sim/.12));for(let i=0;i<count;i++)update(sim/count);}else if(waterOn)time+=dt*1.5;if(!gl.isContextLost())draw();if(now-lastStatus>160){updateStatus();lastStatus=now}requestAnimationFrame(tick)}
window.__cathedral={get state(){return{done:tasks.filter(t=>t.state==='done').length,total:tasks.length,phase:phaseNow(),phaseName:phases[phaseNow()]?.name||'竣工',played,finished,speed,workerN,stock:{...stock},delivered:{...delivered},used:{...used},inTransit:{...inTransit},recover,waterOn,workers:workers.map(w=>({id:w.id,mode:w.mode,task:w.task?.id,mat:w.mat,pos:w.pos,load:w.load})),balance:Object.fromEntries(MATERIAL.map(m=>[m,delivered[m]-used[m]-stock[m]-inTransit[m]]))}},get tasks(){return tasks},get phases(){return phases},seekTo,init,update,draw,setPlaying(v){if(finished&&v)seekTo(0);played=!!v},setSpeed(v){speed=+v},setWorkers(v){workerN=Math.max(1,Math.min(10,+v));if(workerN>workers.length)while(workers.length<workerN)addWorker(workers.length);else for(const w of workers)w.retire=w.id>=workerN;},verify(){return{balance:window.__watermill.state.balance,allDone:tasks.every(t=>t.state==='done'),finished,waterOn,scaffolds:[...scaffolds],recover}}};
init();requestAnimationFrame(tick);
})();