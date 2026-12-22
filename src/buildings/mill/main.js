(()=>{'use strict';
const $=x=>document.getElementById(x),canvas=$('world'),scene=$('scene'), gl=canvas.getContext('webgl',{antialias:true,alpha:false});if(!gl){const e=document.createElement('div');e.className='err';e.textContent='WebGLが利用できないため、このデモは動作しません。';scene.append(e);return;}
const MATERIAL=['stone','wood','tile','metal'];const COL={stone:'#b5a58d',wood:'#aa7d4e',tile:'#b76044',metal:'#747d7b'};
const SOURCES={stone:[-12,0,-7],wood:[-12,0,6.5],tile:[12,0,-7],metal:[12,0,7]};const DEPOTS={stone:[-6.8,0,-3],wood:[-6.8,0,2.8],tile:[7.9,0,-5],metal:[8.4,0,5.7]};const CAP={stone:30,wood:36,tile:42,metal:16},BATCH={stone:10,wood:10,tile:16,metal:5};
const home=i=>[-8.8+i%4*.48,0,.6+Math.floor(i/4)*.55];
let tasks=[],phases=[],workers=[],stock={},delivered={},used={},inTransit={},built=new Set(),scaffolds=new Set(),time=0,finished=false,played=true,speed=32,workerN=6,events=[],recover=0,waterOn=false,selected=-1;
const rand=(a,b,c=0)=>{let n=Math.imul(a+35,73856093)^Math.imul(b+29,19349663)^Math.imul(c+7,83492791);n^=n>>>12;return(n>>>0)%1000/1000};
function phase(name,note){phases.push({name,note,ids:[]});}function add(kind,mat,x,y,z,opts={}){const t={id:tasks.length,kind,mat,x,y,z,state:'todo',phase:phases.length-1,...opts};tasks.push(t);phases.at(-1).ids.push(t.id);}
function plan(){tasks=[];phases=[];
phase('石の基礎','石切り場から石材を運び、小屋の基礎を築く');
for(let x=-4;x<=4.05;x+=.8)for(let z of [-3,3])add('foundation','stone',x,.18,z,{axis:'x'});
for(let z=-2.2;z<=2.21;z+=.8)for(let x of [-4,4])add('foundation','stone',x,.18,z,{axis:'z'});
phase('水路の築造','水車に水を導くための石組みの導水路を設置');
for(let z=-8;z<=7.3;z+=.8)for(const x of [5.45,7.35])add('race','stone',x,.12,z);
phase('土台と柱','大工が土台を敷き、柱を立てる');
for(const z of [-3,3])add('sill','wood',0,.48,z,{a:[-4,.48,z],b:[4,.48,z]});
for(const x of [-4,4])add('sill','wood',x,.48,0,{a:[x,.48,-3],b:[x,.48,3]});
for(let x=-4;x<=4.01;x+=2)for(const z of [-3,3])add('post','wood',x,2.85,z,{a:[x,.5,z],b:[x,5.2,z]});
for(const x of [-4,4])for(const z of [-1,1])add('post','wood',x,2.85,z,{a:[x,.5,z],b:[x,5.2,z]});
phase('梁と筋交い','横梁と斜材で木組みを固定');
for(const z of [-3,3])for(let x=-4;x<4;x+=2)add('beam','wood',x+1,5.23,z,{a:[x,5.23,z],b:[x+2,5.23,z]});
for(const x of [-4,4])for(let z=-3;z<3;z+=2)add('beam','wood',x,5.23,z+1,{a:[x,5.23,z],b:[x,5.23,z+2]});
for(let x=-4;x<4;x+=2)for(const z of [-3,3]){const k=(x+4)/2,rev=k%2;add('brace','wood',x+1,2.18,z,{a:[rev?x+2:x,.7,z],b:[rev?x:x+2,3.7,z]})}
phase('足場の設置','作業員が外周に仮設足場を組み立てる');for(const side of ['front','back','left','right'])add('scaffold','wood',side==='right'?4.9:side==='left'?-4.9:0,2.3,side==='front'?3.85:side==='back'?-3.85:0,{side});
phase('2階床の組立','床根太を渡して床板を順に敷く');
for(let x=-3.6;x<=3.7;x+=.8)add('joist','wood',x,3.26,0,{a:[x,3.26,-2.85],b:[x,3.26,2.85]});
for(let x=-3.8;x<=3.8;x+=.8)for(let z=-2.4;z<=2.41;z+=.8)add('floor','wood',x,3.38,z);
phase('壁と建具','漆喰の壁を埋め、窓と玄関扉を取り付ける');
for(let x=-3.6;x<=3.61;x+=.8)for(const z of [-3,3]){const isDoor=z===3&&x>-.8&&x<.6;const isWindow=(Math.abs(x-2.4)<.5||Math.abs(x+2.4)<.5);if(!isDoor&&!isWindow)add('panel','wood',x,2.3,z,{wall:'z'});}
for(let z=-2.6;z<=2.61;z+=.8)for(const x of [-4,4]){const isWindow=Math.abs(z-1.0)<.48||Math.abs(z+1.4)<.48;if(!isWindow)add('panel','wood',x,2.3,z,{wall:'x'});}
add('door','wood',-.4,1.55,3.12);for(const p of [[-2.4,2.4,3.1],[2.4,2.4,3.1],[-2.4,2.4,-3.1],[2.4,2.4,-3.1],[4.1,2.4,1.0],[-4.1,2.4,-1.4]])add('window','wood',...p);
phase('屋根の小屋組','棟木と垂木を架け、屋根の下地を施工');
add('ridge','wood',0,7.50,0,{a:[-4.35,7.50,0],b:[4.35,7.50,0]});
for(let x=-4.05;x<=4.06;x+=.9)for(const side of [-1,1])add('rafter','wood',x,6.35,side*1.64,{a:[x,7.48,0],b:[x,5.18,side*3.48]});
for(let z=-3.4;z<=3.41;z+=.6){if(Math.abs(z)<.22)continue;for(let x=-3.85;x<=3.85;x+=1.1)add('batten','wood',x,7.46-Math.abs(z)*.67,z,{a:[x,7.46-Math.abs(z)*.67,z],b:[x+1.1,7.46-Math.abs(z)*.67,z]});}
phase('瓦屋根','軒先から棟に向けて瓦を一枚ずつ葺く');
for(const side of [-1,1])for(let row=9;row>=0;row--)for(let col=0;col<12;col++)add('tile','tile',-4.24+col*.77,7.62-(row+.5)*.23,side*(row+.5)*.34,{side,row,col});
phase('水車軸と機械','鍛冶職人の金具と木製の伝達機構を取り付ける');
add('axle','wood',4.4,2.55,0,{a:[3,2.55,0],b:[5.5,2.55,0]});
for(let i=0;i<12;i++)add('spoke','wood',5.12,2.55,0,{n:i});
for(let i=0;i<24;i++)add('rim','wood',5.12,2.55,0,{n:i});
for(let i=0;i<16;i++)add('paddle','wood',5.12,2.55,0,{n:i});
add('gear','wood',2.8,2.4,0);add('millstone','stone',1.8,.64,0);add('shaft','metal',3.12,2.2,0);
phase('水門と通水','水門を取り付け、導水路から水車へ水を流す');add('gate','wood',6.45,3.9,-3.6);add('openGate',null,6.45,3.4,-3.6);
phase('足場解体','仮設足場を解体し、材木をデポへ回収');for(const side of ['front','back','left','right'])add('dismantle',null,side==='right'?4.9:side==='left'?-4.9:0,2.3,side==='front'?3.85:side==='back'?-3.85:0,{side});
}
function addWorker(i){workers.push({id:i,pos:home(i),path:[],mode:'idle',task:null,mat:null,load:0,cart:false,progress:0,duration:0,retire:false,angle:0});}
function init(){plan();workers=[];stock=Object.fromEntries(MATERIAL.map(m=>[m,0]));delivered={...stock};used={...stock};inTransit={...stock};built=new Set();scaffolds.clear();events=[];recover=0;waterOn=false;finished=false;time=0;played=true;for(let i=0;i<workerN;i++)addWorker(i);updateStatus();}
function log(s){events.unshift(s);if(events.length>12)events.pop()}
function phaseNow(){return phases.findIndex(p=>p.ids.some(i=>tasks[i].state!=='done'))}
const need=m=>{const p=phaseNow();return p<0?0:phases[p].ids.reduce((n,i)=>n+(tasks[i].mat===m&&tasks[i].state!=='done'?1:0),0)};
const sourcing=m=>workers.some(w=>w.mat===m&&w.mode.startsWith('supply'));
function getPath(w,pts,mode){w.path=pts.map(v=>v.slice());w.mode=mode}
function routeToDepot(w,m){const p=[];if(w.pos[1]>.2)p.push([5.1,w.pos[1],4.3],[5.1,0,4.3]);p.push(DEPOTS[m]);return p}
function stand(t){if(t.kind==='race')return[t.x>.0?t.x-.25:t.x,0,t.z];if(t.kind==='rim'||t.kind==='spoke'||t.kind==='paddle'||t.kind==='axle')return[5.55,Math.max(0,t.y-.8),.8];if(t.kind==='gear'||t.kind==='millstone'||t.kind==='shaft')return[4.6,0,2.5];if(t.kind==='gate'||t.kind==='openGate')return[6.1,0,-3.7];let y=t.y<=2.3?0:t.y<=5.3?3.26:5.9;
 const x=Math.max(-4.65,Math.min(4.65,t.x)),z=Math.max(-3.7,Math.min(3.7,t.z));return[x,y,z];}
function routeToSite(w,t){let dst=stand(t),p=[],h=dst[1];if(h>.12){p.push([5.1,0,4.25],[5.1,h,4.25]);p.push([dst[0],h,4.05]);}p.push(dst);return p;}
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
 case 'to-site':w.mode='install';w.progress=0;w.duration=t?.kind==='tile'?.48:t?.kind==='paddle'?.72:1.0;break;
 case 'to-hoist':w.mode='hoist';w.progress=0;w.duration=2.4;break;
 case 'to-recovery':stock.wood++;inTransit.wood--;recover++;w.load=0;w.mat=null;w.task=null;getPath(w,[home(w.id)],'return');break;
 case 'return':w.mode='idle';w.task=null;w.mat=null;w.load=0;break;}
}
function finishedTask(w){const t=w.task;t.state='done';built.add(t.id);if(t.mat){used[t.mat]++;inTransit[t.mat]--;}if(t.kind==='scaffold')scaffolds.add(t.side);if(t.kind==='dismantle'){scaffolds.delete(t.side);used.wood--;inTransit.wood++;w.mat='wood';w.load=1;getPath(w,routeToDepot(w,'wood'),'to-recovery');return;}if(t.kind==='openGate')waterOn=true;
 if(['post','beam','ridge','axle','gate','openGate'].includes(t.kind))log(`${t.kind} を設置・施工`);
 w.load=0;w.task=null;w.mat=null;getPath(w,[home(w.id)],'return');}
function update(dt){time+=dt;for(const w of workers){if(w.retire)continue;if(w.path.length){move(w,dt);continue;}if(['supply-load','supply-unload','pickup','install','hoist'].includes(w.mode)){w.progress+=dt;if(w.progress<w.duration)continue;
 switch(w.mode){case 'supply-load':w.load=Math.min(BATCH[w.mat],CAP[w.mat]-stock[w.mat]);getPath(w,[DEPOTS[w.mat]],'supply-return');break;
 case 'supply-unload':stock[w.mat]+=w.load;delivered[w.mat]+=w.load;w.mat=null;w.load=0;w.cart=false;w.mode='idle';break;
 case 'pickup':if(stock[w.mat]<=0){w.mode='waiting-stock';break;}stock[w.mat]--;inTransit[w.mat]++;w.load=1;if(w.task?.y>3.6&&w.task.kind!=='window'){getPath(w,[[5.2,0,4.4]],'to-hoist');}else getPath(w,routeToSite(w,w.task),'to-site');break;
 case 'hoist':w.load=0;getPath(w,routeToSite(w,w.task),'to-site');break;
 case 'install':finishedTask(w);break;
 }
 }}
 for(const w of workers){if(w.mode==='waiting-stock'&&stock[w.mat]>0){w.mode='pickup';w.progress=w.duration;}}
 for(const w of workers)if(w.mode==='idle'&&!w.retire)assign(w);
 if(!finished&&tasks.every(t=>t.state==='done')&&workers.every(w=>w.retire||w.mode==='idle')){finished=true;played=false;log('竣工、水路が流れ水車が回転しています');}
}
function seekTo(f){const n=Math.max(0,Math.min(tasks.length,Math.floor(tasks.length*f)));init();for(let i=0;i<n;i++){const t=tasks[i];t.state='done';built.add(i);if(t.mat){delivered[t.mat]++;used[t.mat]++;}if(t.kind==='scaffold')scaffolds.add(t.side);if(t.kind==='dismantle'){scaffolds.delete(t.side);used.wood--;stock.wood++;recover++;}if(t.kind==='openGate')waterOn=true;}time=n*2.1;finished=n===tasks.length;played=!finished;updateStatus();}
// WebGL: flat shaded 3D geometry and depth buffer
const cCache=new Map();function rgb(s){if(cCache.has(s))return cCache.get(s);const a=[0,2,4].map(i=>parseInt(s.slice(i+1,i+3),16)/255);cCache.set(s,a);return a}
const sub=(a,b)=>a.map((v,i)=>v-b[i]),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),normal=a=>{const n=Math.hypot(...a)||1;return a.map(v=>v/n)};
function mul(a,b){const r=Array(16).fill(0);for(let j=0;j<4;j++)for(let i=0;i<4;i++)for(let k=0;k<4;k++)r[j*4+i]+=a[k*4+i]*b[j*4+k];return r}
function lookAt(eye,p){let f=normal(sub(p,eye)),s=normal(cross(f,[0,1,0])),u=cross(s,f);return[s[0],u[0],-f[0],0,s[1],u[1],-f[1],0,s[2],u[2],-f[2],0,-dot(s,eye),-dot(u,eye),dot(f,eye),1]}
function ortho(l,r,b,t,n,f){return[2/(r-l),0,0,0,0,2/(t-b),0,0,0,0,-2/(f-n),0,-(r+l)/(r-l),-(t+b)/(t-b),-(f+n)/(f-n),1]}
let yaw=.72,pitch=.55,radius=23,center=[.5,3.1,.2],zoomed=false,seeRoof=false,mvp=null,V=[];
function cam(){let asp=canvas.width/canvas.height,eye=[center[0]+radius*Math.cos(pitch)*Math.cos(yaw),center[1]+radius*Math.sin(pitch),center[2]+radius*Math.cos(pitch)*Math.sin(yaw)],r=radius*.72;return mul(ortho(-r*asp,r*asp,-r,r,.1,180),lookAt(eye,center))}
function project(p){let m=mvp||cam(),v=[...p,1],out=[0,0,0,0];for(let i=0;i<4;i++)for(let j=0;j<4;j++)out[i]+=m[j*4+i]*v[j];return[(out[0]/out[3]*.5+.5)*canvas.width,(.5-out[1]/out[3]*.5)*canvas.height,out[2]/out[3]]}
function tri(a,b,c,col){const n=normal(cross(sub(b,a),sub(c,a))),shade=.68+.32*Math.abs(dot(n,normal([-.45,.85,.52]))),v=rgb(col);for(const p of [a,b,c])V.push(...p,v[0]*shade,v[1]*shade,v[2]*shade)}
function quad(a,b,c,d,col){tri(a,b,c,col);tri(a,c,d,col)}
function box(x,y,z,sx,sy,sz,col){let a=[x-sx/2,y-sy/2,z-sz/2],b=[x+sx/2,y-sy/2,z-sz/2],c=[x+sx/2,y-sy/2,z+sz/2],d=[x-sx/2,y-sy/2,z+sz/2],e=[a[0],a[1]+sy,a[2]],f=[b[0],b[1]+sy,b[2]],g=[c[0],c[1]+sy,c[2]],h=[d[0],d[1]+sy,d[2]];quad(e,f,g,h,col);quad(d,c,b,a,col);quad(a,b,f,e,col);quad(b,c,g,f,col);quad(c,d,h,g,col);quad(d,a,e,h,col)}
function beam(a,b,r,col){const dir=normal(sub(b,a)),axis=Math.abs(dir[1])<.85?[0,1,0]:[1,0,0],u=normal(cross(dir,axis)),v=normal(cross(dir,u)),p=[],q=[];for(const signs of [[-1,-1],[1,-1],[1,1],[-1,1]]){p.push(a.map((d,i)=>d+(u[i]*signs[0]+v[i]*signs[1])*r));q.push(b.map((d,i)=>d+(u[i]*signs[0]+v[i]*signs[1])*r));}for(let i=0;i<4;i++)quad(p[i],p[(i+1)%4],q[(i+1)%4],q[i],col);quad(p[0],p[1],p[2],p[3],col);quad(q[0],q[3],q[2],q[1],col)}
function waterwheel(t){let a=0,r=0;const rot=waterOn?time*.28:0,yy=2.55,zz=0,x=5.14,brown='#745538',light='#b18754';let ang=i=>i+rot;const pt=(rr,aa,xx=x)=>[xx,yy+Math.sin(aa)*rr,zz+Math.cos(aa)*rr];
 if(t.kind==='axle'){beam(t.a,t.b,.22,'#75644f');return}
 if(t.kind==='spoke'){a=ang(t.n*Math.PI/6);beam(pt(.13,a),pt(1.72,a),.105,light);return;}
 if(t.kind==='rim'){a=ang(t.n*Math.PI/12);beam(pt(1.71,a),pt(1.71,a+Math.PI/12),.13,brown);beam(pt(1.71,a,5.43),pt(1.71,a+Math.PI/12,5.43),.09,brown);return;}
 if(t.kind==='paddle'){a=ang(t.n*Math.PI/8);const pa=pt(1.55,a),pb=pt(2.04,a),pc=pt(2.04,a+.15),pd=pt(1.55,a+.15);quad([x-.23,pa[1],pa[2]],[x+.38,pb[1],pb[2]],[x+.38,pc[1],pc[2]],[x-.23,pd[1],pd[2]],'#947044');return}
}
function shape(t){const wood='#88613c',pale='#dbcaa7',stone='#bdb3a2';switch(t.kind){
 case 'foundation':box(t.x,.08,t.z,.78,.35,.78,rand(t.id,3)<.4?'#b2a590':'#c6b8a2');break;
 case 'race':box(t.x,.03,t.z,.52,.51,.78,rand(t.id,8)<.5?'#a4a99e':'#bbc1b5');break;
 case 'sill':case 'post':case 'beam':case 'brace':case 'joist':case 'ridge':case 'rafter':case 'batten':beam(t.a,t.b,t.kind==='post'?.145:t.kind==='sill'?.17:t.kind==='beam'?.14:t.kind==='brace'?.085:.085,wood);break;
 case 'floor':box(t.x,3.39,t.z,.78,.11,.78,'#b78b58');break;
 case 'panel':if(t.wall==='z'){box(t.x,2.32,t.z,.75,3.56,.13,pale);box(t.x,2.32,t.z+.03,.045,3.5,.17,'#cbb99a')}else{box(t.x,2.32,t.z,.13,3.56,.75,pale)}break;
 case 'door':box(t.x,1.65,t.z,1.55,2.42,.18,'#805137');for(const x of [-.67,.67])beam([t.x+x,.45,t.z+.14],[t.x+x,2.88,t.z+.14],.08,'#553b2a');beam([t.x-.76,2.89,t.z+.14],[t.x+.76,2.89,t.z+.14],.09,'#65432b');box(t.x-.38,1.55,t.z+.14,.08,.08,.09,'#dfb66e');break;
 case 'window':if(Math.abs(t.x)>4){box(t.x,2.4,t.z,.22,1.12,1.18,'#83a9ac');for(let z of [-.54,.54])beam([t.x+Math.sign(t.x)*.12,1.82,t.z+z],[t.x+Math.sign(t.x)*.12,2.99,t.z+z],.10,wood);box(t.x+Math.sign(t.x)*.12,2.4,t.z, .14,.09,1.2,wood)}else{box(t.x,2.4,t.z,1.2,1.14,.22,'#89b2b9');for(let x of [-.56,.56])box(t.x+x,2.4,t.z+Math.sign(t.z)*.12,.12,1.28,.18,wood);box(t.x,2.4,t.z+Math.sign(t.z)*.14,1.23,.085,.17,wood)}break;
 case 'tile':{let side=t.side,row=t.row,col=t.col;const xa=-4.31+col*.735,xb=xa+.74,z0=side*row*.36,z1=side*(row+1)*.36,y0=7.82-row*.232,y1=7.82-(row+1)*.232;let colr=['#a64c39','#b55d40','#c16d51','#a9553f'][Math.floor(rand(row,col,side)*4)];quad([xa,y0,z0],[xb,y0,z0],[xb,y1,z1],[xa,y1,z1],colr);beam([xa,y1-.018,z1],[xb,y1-.018,z1],.025,'#874737');break}
 case 'spoke':case 'rim':case 'paddle':case 'axle':waterwheel(t);break;
 case 'gear':for(let k=0;k<12;k++){let a=k*Math.PI/6+(waterOn?time*.30:0);beam([2.8,2.45,0],[2.8,2.45+Math.sin(a)*.7,Math.cos(a)*.7],.075,'#88633b')}beam([2.6,2.45,0],[3.1,2.45,0],.18,'#695343');break;
 case 'millstone':{for(let i=0;i<20;i++){const a=i*Math.PI/10,b=(i+1)*Math.PI/10;quad([t.x+Math.cos(a)*.8,.7,t.z+Math.sin(a)*.8],[t.x+Math.cos(b)*.8,.7,t.z+Math.sin(b)*.8],[t.x+Math.cos(b)*.52,.75,t.z+Math.sin(b)*.52],[t.x+Math.cos(a)*.52,.75,t.z+Math.sin(a)*.52],'#96928b')}box(t.x,.54,t.z,.95,.18,.95,'#aea79a');break}
 case 'shaft':beam([3.12,.8,0],[3.12,3.1,0],.12,'#858780');break;
 case 'gate':box(6.45,3.0+(waterOn?1.0:0),-3.6,1.4,1.5,.18,'#856344');beam([5.65,4.15,-3.6],[7.25,4.15,-3.6],.13,'#5b4438');break;
 case 'scaffold':scaffold(t.side);break;
 }
}
function scaffold(side){let x=side==='right'?4.8:side==='left'?-4.8:0,z=side==='front'?3.9:side==='back'?-3.9:0;const north=side==='front'||side==='back';for(let i=0;i<5;i++){let xx=north?-4.1+i*2.05:x,zz=north?z:-3.1+i*1.55;beam([xx,0,zz],[xx,5.9,zz],.053,'#988263');if(i<4){const xx2=north?xx+2.05:xx,zz2=north?zz:zz+1.55;beam([xx,2.9,zz],[xx2,2.9,zz2],.08,'#ba9a6e');beam([xx,5.65,zz],[xx2,5.65,zz2],.08,'#ba9a6e');beam([xx,1.1,zz],[xx2,3.2,zz2],.037,'#8b6d48')}}}
function scenery(){box(0,-.43,0,40,.3,31,'#809b83');box(0,-.22,0,10,.22,8,'#b8ab8b');box(6.43,-.16,0,1.35,.12,19,'#647d7a');for(let i=0;i<26;i++){let z=-9+i*.7;box(6.43,-.075,z,1.15,.018,.51,i%3?'#4d93a1':'#66a7af')}
 for(let i=0;i<42;i++){let x=-14+rand(i,6)*28,z=-11+rand(i,5)*22;if(Math.abs(x)<8&&Math.abs(z)<6)continue;box(x,-.07,z,.2,.09,.17,i%3?'#678b6c':'#799e71')}
 for(const m of MATERIAL){const s=SOURCES[m],d=DEPOTS[m];box(s[0],.11,s[2],2.5,.23,2.2,'#9d9480');box(d[0],.11,d[2],2.4,.2,1.9,'#c4b597');let piles= Math.min(7,Math.ceil(stock[m]/5));for(let j=0;j<piles;j++)box(d[0]-.7+(j%3)*.65,.34+Math.floor(j/3)*.22,d[2]-.4, .48,.32,.41,COL[m]);}
 // A millrace feed trough above the wheel, and a sluice channel.
 beam([6.45,4.65,-5.8],[6.45,4.65,-1.2],.18,'#72543b');for(const x of [5.85,7.04])beam([x,4.58,-5.8],[x,4.58,-1.2],.13,'#886847');
 for(let z=-5.5;z<-1.0;z+=.65)quad([6.05,4.56,z],[6.83,4.56,z],[6.83,4.56,z+.55],[6.05,4.56,z+.55],'#538e9b');
 if(waterOn){const wave=(time*.5)%1;for(let i=0;i<8;i++){let z=-5.6+i*.65+wave*.24;quad([6.16,4.59,z],[6.69,4.59,z],[6.69,4.59,z+.27],[6.16,4.59,z+.27],'#8ec5c8')}
 for(let i=0;i<9;i++){let y=4.5-i*.29;box(5.15,y,-1.32,.12,.25,.19,i%2?'#7cc4ce':'#a1d3d6')}}
 // Wood stores & simple workshop structures
 box(-12,1.03,6.5,2.5,1.5,2.2,'#876d4b');box(-12,1.92,6.5,2.8,.21,2.4,'#785d45');for(let i=0;i<4;i++)beam([-13,2.12,5.5+i*.55],[-11,2.12,5.5+i*.55],.11,'#ae8e59');
 box(-12,.45,-7,3,1.0,2.3,'#948e82');box(12,.55,-7,2.3,1.3,2.3,'#b28b74');box(12,.55,7,2.2,1.3,2.2,'#747675');}
function workerGeom(w){const [x,y,z]=w.pos,bob=Math.sin(time*7+w.id)*.035,coat=['#557b79','#be764e','#6e90a0','#92674f','#786c8c','#84985d'][w.id%6];box(x,y+.90+bob,z,.35,.61,.24,coat);box(x,y+1.3+bob,z,.23,.22,.22,'#d5a779');box(x,y+1.48+bob,z,.28,.10,.27,'#93744d');const k=Math.sin(time*7+w.id)*.12;beam([x-.11,y+.6,z],[x-.11,y+.03,z+k],.07,'#525452');beam([x+.11,y+.6,z],[x+.11,y+.03,z-k],.07,'#525452');if(w.load&&!w.cart){if(w.mat==='wood')beam([x-.5,y+1.02,z],[x+.5,y+1.02,z],.105,COL.wood);else box(x,y+1.0,z+.3,.33,.26,.34,COL[w.mat]||COL.wood)}if(w.cart){box(x-.53,y+.23,z,.86,.24,.60,'#876844');for(let dz of [-.25,.25])box(x-.86,y+.13,z+dz,.19,.20,.19,'#454743');if(w.load)box(x-.5,y+.49,z,.58,.27,.47,COL[w.mat]||COL.wood);}if(selected===w.id)box(x,y+.04,z,.66,.035,.66,'#e9d48a')}
function hoistGeom(w){if(w.mode!=='hoist'||!w.task)return;const t=w.task,f=Math.min(1,w.progress/w.duration),y=.55+f*Math.max(0,t.y-.4);beam([5.1,6.8,4.4],[5.1,y+.34,4.4],.022,'#8d7e62');box(5.1,y,4.4,.75,.25,.45,COL[w.mat]||COL.wood)}
function drawWorld(){V=[];scenery();for(const t of tasks){if(t.state==='done'&&!['dismantle','openGate'].includes(t.kind)&&!(t.kind==='scaffold'&&!scaffolds.has(t.side))&&!(seeRoof&&t.kind==='tile'))shape(t);}
 for(const w of workers){if(!w.retire)workerGeom(w);hoistGeom(w)}for(const side of scaffolds){const t=tasks.find(q=>q.kind==='scaffold'&&q.side===side);if(t&&t.state!=='done')scaffold(side)}
 // Hoist mast and cable, visible only during construction.
 const needRig=phaseNow()>=0&&phaseNow()<phases.findIndex(p=>p.name==='足場解体');if(needRig&&built.size>100){beam([5.2,0,4.4],[5.2,7.3,4.4],.12,'#84654a');beam([5.2,7.25,4.4],[2.9,7.25,3.8],.12,'#947751');beam([5.1,0,4.4],[5.2,6.2,4.4],.06,'#765a46');}
 // Trees
 for(let i=0;i<10;i++){let x=-15+i*3.25,z=i%2===0?10.5:-10.5;beam([x,0,z],[x,1.8,z],.15,'#6b5c3d');for(let j=0;j<3;j++)box(x,1.5+j*.42,z,1.75-j*.3,.62,1.75-j*.3,'#54785c')}
}
function compile(type,src){let s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s}
const prg=gl.createProgram();gl.attachShader(prg,compile(gl.VERTEX_SHADER,'attribute vec3 a;attribute vec3 c;uniform mat4 mat;varying vec3 col;void main(){gl_Position=mat*vec4(a,1.);col=c;}'));gl.attachShader(prg,compile(gl.FRAGMENT_SHADER,'precision mediump float;varying vec3 col;void main(){gl_FragColor=vec4(col,1.);}'));gl.linkProgram(prg);if(!gl.getProgramParameter(prg,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prg));const buf=gl.createBuffer(),a=gl.getAttribLocation(prg,'a'),c=gl.getAttribLocation(prg,'c'),mat=gl.getUniformLocation(prg,'mat');gl.useProgram(prg);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.disable(gl.CULL_FACE);
function resize(){let rect=canvas.getBoundingClientRect(),dpr=Math.min(2,devicePixelRatio||1),scale=Math.min(1,2100/(rect.width*dpr),1500/(rect.height*dpr)),w=Math.max(1,Math.round(rect.width*dpr*scale)),h=Math.max(1,Math.round(rect.height*dpr*scale));if(w!==canvas.width||h!==canvas.height){canvas.width=w;canvas.height=h}}
function draw(){resize();mvp=cam();drawWorld();gl.viewport(0,0,canvas.width,canvas.height);gl.clearColor(.57,.68,.65,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(V),gl.DYNAMIC_DRAW);gl.vertexAttribPointer(a,3,gl.FLOAT,false,24,0);gl.vertexAttribPointer(c,3,gl.FLOAT,false,24,12);gl.enableVertexAttribArray(a);gl.enableVertexAttribArray(c);gl.uniformMatrix4fv(mat,false,new Float32Array(mvp));gl.drawArrays(gl.TRIANGLES,0,V.length/6);
 for(const m of MATERIAL){const s=SOURCES[m],pos=project([s[0],1.6,s[2]]),el=$(m==='stone'?'quarry-label':m+'-label');el.style.left=pos[0]/canvas.width*100+'%';el.style.top=pos[1]/canvas.height*100+'%';el.style.display=pos[2]>=1?'none':'';}}
function updateStatus(){const p=phaseNow();$('ph').textContent=p<0?'竣工 / 水車稼働':`${String(p+1).padStart(2,'0')} / ${phases[p].name}`;$('note').textContent=p<0?'すべての職人が撤収し、水車が回転しています':phases[p].note;}
// Camera; capture gestures and prevent browser scroll / selection.
const fingers=new Map();let drag=null,pinch=null,ignore=0;
canvas.addEventListener('contextmenu',e=>e.preventDefault());canvas.addEventListener('dragstart',e=>e.preventDefault());canvas.addEventListener('selectstart',e=>e.preventDefault());
canvas.addEventListener('pointerdown',e=>{if(e.cancelable)e.preventDefault();try{canvas.setPointerCapture(e.pointerId)}catch{}fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(fingers.size===1)drag={x:e.clientX,y:e.clientY,bx:e.clientX,by:e.clientY,pan:e.shiftKey||e.button===2};else if(fingers.size===2){const p=[...fingers.values()];pinch={dist:Math.hypot(p[0].x-p[1].x,p[0].y-p[1].y),radius};drag=null;}},{passive:false});
canvas.addEventListener('pointermove',e=>{if(!fingers.has(e.pointerId))return;if(e.cancelable)e.preventDefault();fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(fingers.size===2){const p=[...fingers.values()],dis=Math.hypot(p[0].x-p[1].x,p[0].y-p[1].y);if(pinch&&dis>8)radius=Math.max(9,Math.min(48,pinch.radius*pinch.dist/dis));return;}if(!drag)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.hypot(e.clientX-drag.bx,e.clientY-drag.by)>6)ignore=performance.now()+250;if(drag.pan){const s=radius/650;center[0]+=(-Math.sin(yaw)*dx+Math.cos(yaw)*dy*.28)*s;center[2]+=(Math.cos(yaw)*dx+Math.sin(yaw)*dy*.28)*s;center[1]+=dy*s*.5;}else{yaw+=dx*.008;pitch=Math.max(.13,Math.min(1.4,pitch+dy*.006))}drag.x=e.clientX;drag.y=e.clientY;},{passive:false});
function release(e){fingers.delete(e.pointerId);drag=null;if(fingers.size<2)pinch=null;}canvas.addEventListener('pointerup',release);canvas.addEventListener('pointercancel',release);canvas.addEventListener('lostpointercapture',release);
canvas.addEventListener('wheel',e=>{if(e.cancelable)e.preventDefault();radius=Math.max(9,Math.min(48,radius*Math.exp(e.deltaY*(e.deltaMode?.021:.0012))))},{passive:false});
canvas.addEventListener('click',e=>{if(performance.now()<ignore)return;const r=canvas.getBoundingClientRect(),xx=(e.clientX-r.left)/r.width*canvas.width,yy=(e.clientY-r.top)/r.height*canvas.height;let best=30,found=-1;for(const w of workers){let p=project([w.pos[0],w.pos[1]+1,w.pos[2]]),d=Math.hypot(p[0]-xx,p[1]-yy);if(d<best){best=d;found=w.id;}}selected=found;});
$('focus').onclick=()=>{zoomed=!zoomed;radius=zoomed?14.5:23;center=zoomed?[1.1,3.8,0]:[.5,3.1,.2];$('focus').textContent=zoomed?'現場全体':'建物を拡大'};$('struct').onclick=()=>{seeRoof=!seeRoof;$('struct').textContent=seeRoof?'屋根を戻す':'屋根を透かす'};
let last=0,lastStatus=0;function tick(now){if(!last)last=now;const dt=Math.min(.05,(now-last)/1000);last=now;if(played&&!gl.isContextLost()){let sim=dt*speed,count=Math.max(1,Math.ceil(sim/.12));for(let i=0;i<count;i++)update(sim/count);}else if(waterOn)time+=dt*1.5;if(!gl.isContextLost())draw();if(now-lastStatus>160){updateStatus();lastStatus=now}requestAnimationFrame(tick)}
window.__watermill={get state(){return{done:tasks.filter(t=>t.state==='done').length,total:tasks.length,phase:phaseNow(),phaseName:phases[phaseNow()]?.name||'竣工',played,finished,speed,workerN,stock:{...stock},delivered:{...delivered},used:{...used},inTransit:{...inTransit},recover,waterOn,workers:workers.map(w=>({id:w.id,mode:w.mode,task:w.task?.id,mat:w.mat,pos:w.pos,load:w.load})),balance:Object.fromEntries(MATERIAL.map(m=>[m,delivered[m]-used[m]-stock[m]-inTransit[m]]))}},get tasks(){return tasks},get phases(){return phases},seekTo,init,update,draw,setPlaying(v){if(finished&&v)seekTo(0);played=!!v},setSpeed(v){speed=+v},setWorkers(v){workerN=Math.max(1,Math.min(10,+v));if(workerN>workers.length)while(workers.length<workerN)addWorker(workers.length);else for(const w of workers)w.retire=w.id>=workerN;},verify(){return{balance:window.__watermill.state.balance,allDone:tasks.every(t=>t.state==='done'),finished,waterOn,scaffolds:[...scaffolds],recover}}};
init();requestAnimationFrame(tick);
})();