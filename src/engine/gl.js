// WebGL2 レンダラ。静的メッシュは一度だけ転送し、施工状態は頂点シェーダが時刻から判定する。
import { Mesh, boxPts, beamPts, mat4, norm, sub, cross, mul, add, clamp } from './geom.js';

const PLACE = `
uniform vec2 uT; // 秒は32bitに収まらないので 4096秒単位と端数に分ける
bool place(inout vec3 p, vec3 hi, vec3 lo, vec2 aux){
  vec3 d=(uT.x-hi)*4096.+(uT.y-lo); if(d.x<0.||d.z>=0.) return false;
  float k=clamp(d.x/max(d.x-d.y,1e-3),0.,1.);
  if(aux.x>0.){ float q=1.-k; p.y+=q*q*aux.x; } else p.y=aux.y+(p.y-aux.y)*k;
  return true;
}`;
const PERSON = `
layout(location=5) in vec4 iPos; layout(location=6) in vec4 iRot; layout(location=7) in vec4 iCol;
vec3 rx(vec3 p,float y0,float a){ float c=cos(a),s=sin(a); p.y-=y0; p=vec3(p.x,c*p.y-s*p.z,s*p.y+c*p.z); p.y+=y0; return p; }
void person(inout vec3 p, inout vec3 n, float part){
  if(part>=5.){ if(abs(iRot.w-part+4.)>.5) p=vec3(0.,1.,0.); part=4.; } // 手道具は右手と一緒に動く
  float ph=iRot.y, pose=iRot.z, sw=sin(ph), a=0.;
  if(part==1.) a=pose==1.||pose==2.?sw*.55:.0; if(part==2.) a=pose==1.||pose==2.?-sw*.55:.0;
  if(part==3.) a=pose==1.?-sw*.5:pose==2.?-1.25:pose==3.?-1.35:pose==4.?0.:-1.05-.55*sw;
  if(part==4.) a=pose==1.?sw*.5:pose==2.?-1.25:pose==3.?-1.35:pose==4.?0.:-1.05-.55*sin(ph+.6);
  if(part==1.||part==2.){ p=rx(p,.86,a); n=rx(n,0.,a); } if(part==3.||part==4.){ p=rx(p,1.4,a); n=rx(n,0.,a); }
  float lean=pose==2.?.38:pose==0.?.16+.1*sw:.03; if(part==0.||part>=3.){ p=rx(p,.86,lean); n=rx(n,0.,lean); }
  p*=iPos.w; float c=cos(iRot.x),s=sin(iRot.x); mat2 m=mat2(c,-s,s,c); p.xz=m*p.xz; n.xz=m*n.xz; p+=iPos.xyz;
}`;
const VS = (person, depth) => `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos; layout(location=1) in vec4 aNrm; layout(location=2) in vec2 aUV; layout(location=3) in vec4 aCol; layout(location=4) in vec2 aAux;
${person ? PERSON : 'layout(location=5) in vec3 aHi; layout(location=6) in vec3 aLo;' + PLACE}
uniform mat4 uVP; out vec3 vP;
${depth ? '' : 'out vec3 vN; out vec2 vUV; out vec3 vC; flat out int vM;'}
void main(){ vec3 p=aPos,n=aNrm.xyz;
${person ? 'person(p,n,aAux.x);' : 'if(!place(p,aHi,aLo,aAux)){ gl_Position=vec4(2.,2.,2.,1.); return; }'}
vP=p; ${depth ? '' : `vN=n; vUV=aUV; vC=aCol.rgb; vM=int(aCol.a*255.+.5);${person ? 'vC=aAux.y==1.?iCol.rgb:aAux.y==2.?iCol.rgb*.45:aAux.y==3.?vec3(iCol.a,iCol.a*.86,iCol.a*.5):aCol.rgb; vM=0;' : ''}`}
gl_Position=uVP*vec4(p,1.); }`;
const CUT = `uniform vec4 uCut; uniform float uCutR; void cut(vec3 p){ if(dot(p,uCut.xyz)>uCut.w&&max(abs(p.x),abs(p.z))<uCutR) discard; }`;
const FS_DEPTH = `#version 300 es
precision highp float; in vec3 vP; ${CUT} void main(){ cut(vP); }`;
const NOISE = `
float h1(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float s=0.,a=.5; for(int i=0;i<4;i++){ s+=a*vn(p); p=mat2(1.6,1.2,-1.2,1.6)*p; a*=.5; } return s; }`;
const SKY = `
uniform vec3 uSun,uSkyLo,uSkyHi,uGlow;
vec3 sky(vec3 d){ float y=max(d.y,0.); vec3 c=mix(uSkyLo,uSkyHi,pow(y,.55)); float s=max(dot(d,uSun),0.); return c+uGlow*(pow(s,6.)*.09+pow(s,350.)*1.6); }`;
const TONE = `vec3 tone(vec3 c){ c*=.98; c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14); return pow(clamp(c,0.,1.),vec3(1./2.2)); }`;
const FS = ground => `#version 300 es
precision highp float; precision highp int; precision highp sampler2DShadow;
in vec3 vP; ${ground ? '' : 'in vec3 vN; in vec2 vUV; in vec3 vC; flat in int vM;'}
out vec4 o; uniform vec3 uEye; uniform float uClock,uFog,uVisR; uniform mat4 uSM,uAM; uniform sampler2DShadow uShadow,uVis; uniform float uTexel,uHatch,uNight,uWet,uSnow,uBare; uniform vec3 uSunC,uAmb,uGnd; uniform vec4 uLeaf,uGrass,uLamp[8]; uniform int uLamps;
${CUT}${NOISE}${SKY}${TONE}
${ground ? 'uniform vec4 uPit[16]; uniform int uPits; uniform vec2 uRing; uniform vec4 uSite; uniform vec3 uG1,uG2,uDirt; uniform vec4 uStream; uniform int uCity;' : ''}
float aa(float d,float w,float px){ return 1.-smoothstep(w-px,w+px,d); }
// 目地つきの組積: x=セル乱数, y=目地の濃さ
vec2 course(vec2 uv,float w,float h,float j){
  float r=floor(uv.y/h); uv.x+=mod(r,2.)*w*.5+h1(vec2(r,3.))*w*.18; vec2 c=vec2(floor(uv.x/w),r), f=vec2(fract(uv.x/w)*w,fract(uv.y/h)*h);
  float d=min(min(f.x,w-f.x),min(f.y,h-f.y)), px=length(fwidth(uv))*.7; float fade=clamp(1.-px/(h*.45),0.,1.);
  return vec2(mix(.5,h1(c+.5),fade), aa(d,j,px)*fade);
}
vec2 cells(vec2 p){ vec2 i=floor(p),f=fract(p); float a=9.,b=9.,id=0.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y); vec2 r=g+vec2(h1(i+g),h1(i+g+57.))*.8+.1-f; float d=dot(r,r); if(d<a){b=a;a=d;id=h1(i+g+11.);} else if(d<b)b=d; } return vec2(id,sqrt(b)-sqrt(a)); }
float shade(sampler2DShadow s,vec4 q,float r,int n){ vec3 c=q.xyz*.5+.5; if(any(lessThan(c,vec3(0.)))||any(greaterThan(c,vec3(1.)))) return 1.;
  float a=0.,t=h1(gl_FragCoord.xy)*6.283; for(int i=0;i<n;i++){ float k=sqrt((float(i)+.5)/float(n))*r, g=float(i)*2.39996+t; a+=texture(s,vec3(c.xy+vec2(cos(g),sin(g))*k,c.z)); } return a/float(n); }
void main(){
  ${ground ? '' : 'cut(vP);'} vec3 V=normalize(uEye-vP); float dist=length(uEye-vP);
${ground ? `
  vec3 N=vec3(0,1,0),C; float gloss=0.;
  bool keep=dot(vP,uCut.xyz)>uCut.w; // 断面表示で取り除いた側は地面を残す
  if(!keep) for(int i=0;i<uPits;i++){ vec4 q=uPit[i]; if(vP.x>q.x&&vP.x<q.y&&vP.z>q.z&&vP.z<q.w) discard; }
  if(!keep&&uRing.x>0.&&dot(vP.xz/uRing,vP.xz/uRing)<1.) discard;
  float f=fbm(vP.xz*.05), g=fbm(vP.xz*.9);
  C=mix(mix(uG1,uG2,smoothstep(.25,.75,f*.6+g*.4)),uGrass.rgb,uGrass.a)*(.8+.4*g);
  vec2 q=abs(vP.xz-uSite.xy)-uSite.zw; float e=length(max(q,0.))+min(max(q.x,q.y),0.); float m=min(uSite.z,uSite.w);
  C=mix(C,uDirt*(.78+.42*g),1.-smoothstep(-m*.12,m*.3,e+(f-.5)*m*.6));
  if(uCity==1){ vec2 s=mod(vP.xz+vec2(uSite.z+58.,uSite.w+58.),vec2(2.*uSite.z+116.,2.*uSite.w+116.)); vec2 ps=vec2(2.*uSite.z+116.,2.*uSite.w+116.);
    vec2 r=min(s,ps-s); float road=min(r.x,r.y); vec3 rc=mix(vec3(.16),vec3(.1),g*.5); float line=step(abs(road),.18)*step(.5,fract((r.x<r.y?vP.z:vP.x)*.1)); rc=mix(rc,vec3(.7),line);
    vec3 pv=vec3(.33,.32,.3)*(.85+.25*g); if(e>2.) C=road<11.?rc:road<16.?pv:mix(pv,uG1,.35); }
  if(uStream.w>0.){ float d=abs(vP.x-uStream.x-sin(vP.z*.11)*uStream.y); float w=uStream.w; if(vP.z<uStream.z){} C=mix(C,vec3(.23,.2,.14),1.-smoothstep(w,w+1.2,d));
    if(d<w){ float rp=fbm(vec2(vP.x*1.6,vP.z*.8-uClock*1.3)); N=normalize(vec3((rp-.5)*.35,1.,(fbm(vP.xz*1.4+vec2(0.,-uClock*1.2))-.5)*.35)); C=vec3(.045,.12,.12); gloss=1.; } }
` : `
  // 裏面が見えるのは切断された部材だけ。視線と切断面の交点を座標にして平坦な断面色で塗る
  if(!gl_FrontFacing&&uCut.w<9e8){ vec3 q=uEye+(vP-uEye)*(uCut.w-dot(uEye,uCut.xyz))/dot(vP-uEye,uCut.xyz);
    if(max(abs(q.x),abs(q.z))<uCutR){ vec3 c=pow(vC,vec3(2.2)); float s=step(.5,fract((q.x+q.y+q.z)*uHatch)); c=mix(c,vec3(.55,.2,.12),.35)*(.62+.1*s)*(vM==12?.8:1.); o=vec4(tone(c),1.); return; } }
  vec3 N=normalize(vN)*(gl_FrontFacing?1.:-1.); vec3 C=pow(vC,vec3(2.2)); vec2 uv=vUV; float gloss=0.,spec=0.,lit=0.; float px=length(fwidth(uv));
  float g=fbm(uv*2.3+3.), big=vM==1||vM==4||vM==16?fbm(vP.xz*.13+vP.y*.17):0.; vec3 T=normalize(abs(N.y)>.98?vec3(1,0,0):cross(vec3(0,1,0),N)); vec3 B=cross(N,T);
  if(vM==1){ vec2 c=course(uv,.72,.34,.013); C*=.82+.26*c.x+.16*(g-.5); C*=.9+.2*big; C=mix(C,C*.5,c.y*.8); }
  else if(vM==2){ vec2 c=cells(uv*vec2(2.6,3.4)); float fd=clamp(1.-px*3.,0.,1.); C*=mix(.92,.7+.5*c.x,fd); C=mix(C,vec3(.42,.37,.3)*.75,(1.-smoothstep(.04,.14,c.y))*fd*.8); C*=.85+.3*g; }
  else if(vM==19){ vec2 q=uv*vec2(.85,1.1); q.x+=.12*vn(q*2.); vec2 c=cells(q); float fd=clamp(1.-px*1.2,0.,1.); C*=mix(.9,.62+.62*c.x,fd); C*=1.-.72*(1.-smoothstep(.02,.1,c.y))*fd; C*=.78+.44*fbm(uv*3.); }
  else if(vM==3){ float r=fbm(vec2(uv.x*.9,uv.y*22.)); float fd=clamp(1.-px*9.,0.,1.); C*=mix(.9,.66+.5*r,fd)*(.9+.2*h1(floor(vec2(uv.y*3.,1.)))); }
  else if(vM==4){ C*=.93+.12*g; C*=1.-.08*big; }
  else if(vM==5){ vec2 c=course(uv,.23,.075,.006); C*=.72+.5*c.x; C=mix(C,vec3(.5,.46,.4),c.y*.75); }
  else if(vM==6||vM==15){ float w=vM==6?.3:.2,h=vM==6?.27:.17; float fd=clamp(1.-px/(w*.5),0.,1.); vec2 id=floor(uv/vec2(w,h)); float u=fract(uv.x/w)*2.-1.,v=fract(uv.y/h);
    if(vM==6){ float rib=smoothstep(.45,.0,abs(u)); N=normalize(N+T*u*1.1*step(abs(u),.42)*fd*2.); C*=mix(.86,.62+.5*rib,fd); } else { float j=aa(1.-abs(u),.08,px*8.); C*=1.-.5*j*fd; }
    C*=mix(.94,.78+.36*h1(id),fd); C*=1.-.5*smoothstep(.16,.0,v)*fd; spec=vM==6?.35:.06; }
  else if(vM==7){ vec2 c=course(uv,.32,.2,.01); C*=.7+.55*c.x; C*=1.-.6*c.y; spec=.18; }
  else if(vM==8){ C*=.86+.2*g; C*=.93+.14*fbm(vec2(uv.x*1.2,uv.y*.2)); vec2 f=abs(fract(uv/vec2(1.8,.9))-.5); C*=1.-.1*step(.488,max(f.x,f.y))*clamp(1.-px*4.,0.,1.); }
  else if(vM==9){ C*=.9+.16*g; spec=.25; }
  else if(vM==10){ vec3 R=reflect(-V,N); R=normalize(R+vec3(h1(floor(uv/vec2(1.5,4.2)))-.5,h1(floor(uv/vec2(1.5,4.2))+9.)-.5,0.)*.035); float F=.22+.78*pow(1.-max(dot(N,V),0.),4.); vec3 rf=sky(normalize(vec3(R.x,abs(R.y)+.02,R.z)));
    if(R.y<.02) rf*=.55; vec2 id=floor(uv/vec2(1.5,4.2)); C=mix(C*.16*(.8+.5*h1(id)),rf*.8,clamp(F+.12,0.,1.)); gloss=2.; }
  else if(vM==12){ C*=.72+.5*g; C*=.9+.2*fbm(vec2(uv.x*.7,uv.y*3.)); }
  else if(vM==13){ float r=fbm(vec2(uv.x*2.2,uv.y*1.2)-vec2(0.,uClock*1.8)); N=normalize(N+(r-.5)*.5*(T+B)); C*=.45+.5*r; spec=.9; vec3 R=reflect(-V,N); C=mix(C,sky(vec3(R.x,abs(R.y),R.z)),.35); C+=smoothstep(.62,.75,r)*.35; }
  else if(vM==14){ vec2 c=cells(uv*3.4); vec3 k=c.x<.3?vec3(.06,.13,.42):c.x<.52?vec3(.42,.05,.06):c.x<.7?vec3(.5,.36,.08):c.x<.86?vec3(.07,.3,.16):vec3(.3,.42,.5); C=k*(.4+.35*C)*step(.06,c.y); spec=.6; }
  else if(vM==16){ vec2 c=course(uv,1.5,.72,.03); C*=.76+.36*c.x+.2*(g-.5); C*=.88+.24*big; C=mix(C,C*.45,c.y*.75); }
  else if(vM==17){ C*=.9+.12*g; spec=.5; }
  else if(vM==20){ C*=.8+.3*g; }
  else if(vM==21){ vec2 id=floor(uv/vec2(3.2,3.8)); float on=vC.r>.95?1.:step(.52,h1(id+floor(vP.xz*.03)*7.+.5)); lit=uNight*on; if(vC.r<=.95) C=mix(C,vec3(1.,.62,.27),lit); }
  else if(vM==22){ if(uBare>0.&&vn(uv*4.)<uBare) discard; C=mix(C,uLeaf.rgb*(.7+.6*g),uLeaf.a); C*=.9+.2*g; }
  else if(vM==23){ C*=.9+.14*g; C*=1.-.1*smoothstep(.5,.62,fbm(uv*vec2(.5,1.6)+7.)); spec=.12; }
  else C*=.94+.1*g;
`}
  float nl=max(dot(N,uSun),0.); vec3 off=vP+N*uTexel*1.6;
  float sh=nl>0.?shade(uShadow,uSM*vec4(off,1.),.0011,9):0.; float vis=shade(uVis,uAM*vec4(vP+N*uVisR*.35+vec3(0,uVisR*.12,0),1.),.03,12);
  float fg=1.-exp(-pow(dist*uFog,2.)), up=N.y*.5+.5; vec3 amb=mix(uGnd,uSkyHi*.95+uAmb,up)*(.34+.66*vis);
  if(gloss<.5){ C*=1.-.36*uWet*smoothstep(.2,.8,vis); if(uSnow>0.) C=mix(C,vec3(.78,.82,.88),smoothstep(.0,.35,uSnow-.55*fbm(vP.xz*.35))*smoothstep(.45,.85,N.y)*smoothstep(.45,.8,vis)); }
  ${ground ? 'if(gloss>.5){ vec3 R=reflect(-V,N); float F=.06+.9*pow(1.-max(dot(N,V),0.),4.); C=mix(C,sky(vec3(R.x,abs(R.y),R.z)),F+.12); }' : ''}
  vec3 L=C*(amb*.66+uSunC*nl*sh);
  if(uNight>0.) for(int i=0;i<uLamps;i++){ vec3 d=uLamp[i].xyz-vP; float q=dot(d,d)/(uLamp[i].w*uLamp[i].w); L+=C*vec3(1.,.6,.27)*uNight*1.5*exp(-q*2.5)*(.35+.65*max(dot(N,normalize(d)),0.)); }
  ${ground ? '' : `vec3 H=normalize(V+uSun); if(spec>0.) L+=spec*(pow(max(dot(N,H),0.),36.)*sh*.64*uSunC+.10*uSkyHi*pow(1.-max(dot(N,V),0.),3.)*vis); if(gloss>1.5) L=C*(.55+.45*vis)+uSunC*pow(max(dot(N,H),0.),220.)*sh*1.2; L=mix(L,C*1.5,lit);`}
  L=mix(L,sky(normalize(vec3(-V.x,max(-V.y,.01),-V.z))),clamp(fg,0.,1.));
  o=vec4(tone(L),1.);
}`;
const VS_GROUND = `#version 300 es
precision highp float; layout(location=0) in vec2 a; uniform mat4 uVP; uniform vec3 uG; out vec3 vP; void main(){ vP=vec3(uG.x+a.x*uG.z,0.,uG.y+a.y*uG.z); gl_Position=uVP*vec4(vP,1.); }`;
const VS_SKY = `#version 300 es
precision highp float; layout(location=0) in vec2 a; out vec2 v; void main(){ v=a; gl_Position=vec4(a,.99999,1.); }`;
const FS_SKY = `#version 300 es
precision highp float; in vec2 v; out vec4 o; uniform vec3 uF,uR,uU,uCloudC; uniform float uClock,uCloud,uStars; ${NOISE}${SKY}${TONE}
void main(){ vec3 d=normalize(uF+uR*v.x+uU*v.y); vec3 c=sky(d); if(uStars>0.&&d.y>0.){ vec2 q=vec2(atan(d.x,d.z)*90.,d.y*130.); vec2 k=floor(q); float r=h1(k+3.); if(r>.965){ vec2 e=fract(q)-.5-(vec2(h1(k+11.),h1(k+23.))-.5)*.5; c+=vec3(.8,.87,1.)*uStars*(r-.965)*26.*smoothstep(.16,.0,length(e))*smoothstep(0.,.25,d.y); } } if(d.y>.015){ vec2 q=d.xz/(d.y+.12)*1.3+uClock*.004; float n=fbm(q)+.35*fbm(q*3.1)-.15; float lo=mix(.62,-.1,uCloud); c=mix(c,uCloudC*(.82+.3*n),smoothstep(lo,lo+.37,n)*smoothstep(.015,.22,d.y)*mix(.7,.92,uCloud)); } o=vec4(tone(c),1.); }`;

// 雨・雪・砂。画面の手前に重ねる。
const FS_FALL = `#version 300 es
precision highp float; in vec2 v; out vec4 o; uniform float uClock,uAsp,uPitch; uniform vec4 uFall; uniform vec3 uTint; ${NOISE}
void main(){ vec2 p=vec2(v.x*uAsp,v.y); float a=0.;
  if(uFall.x>0.) for(int i=0;i<4;i++){ float z=float(i), n=34.+z*26.; vec2 q=vec2((p.x+p.y*(.06+.02*z))*n,0.); float k=floor(q.x), r=h1(vec2(k,z+1.)); q.y=p.y*(1.5+z*.6)+uClock*(5.2-z*.5)*(.85+.3*r)+r*40.; float c=h1(vec2(k,floor(q.y))+z*13.), y=fract(q.y); a+=step(1.-.42*uFall.x,c)*smoothstep(.5,.0,abs(fract(q.x)-.5)*3.)*smoothstep(0.,.1,y)*smoothstep(.42,.1,y)*(.3-.045*z); }
  if(uFall.y>0.) for(int i=0;i<6;i++){ float z=float(i), n=5.+z*3.6; vec2 q=p*n+vec2(sin(uClock*.6+z*2.+p.y*2.)*.35+uClock*.25,uClock*(1.5+z*.42)); vec2 k=floor(q), e=fract(q)-.5-(vec2(h1(k+z*7.),h1(k+z*7.+31.))-.5)*.62; a+=step(.45,h1(k+z*19.))*smoothstep(.13+.01*z,.03,length(e))*(.8-.08*z)*uFall.y; }
  if(uFall.z>0.) a+=uFall.z*(.10+.30*fbm(vec2(p.x*1.6-uClock*.9,p.y*2.6+uClock*.05)));
  o=vec4(uTint,clamp(a,0.,.85)); }`;

export class Renderer {
  constructor(canvas) {
    const gl = this.gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
    if (!gl) throw Error('WebGL2');
    this.canvas = canvas; this.quality = 1; this.dyn = new Mesh(8192); this.peopleData = new Float32Array(12 * 1024);
    this.p = { main: this.prog(VS(0, 0), FS(false)), depth: this.prog(VS(0, 1), FS_DEPTH), person: this.prog(VS(1, 0), FS(false)), personD: this.prog(VS(1, 1), FS_DEPTH), ground: this.prog(VS_GROUND, FS(true)), sky: this.prog(VS_SKY, FS_SKY), fall: this.prog(VS_SKY, FS_FALL) };
    this.quad = gl.createVertexArray(); gl.bindVertexArray(this.quad); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const mob = Math.min(screen.width, screen.height) < 700;
    this.sm = this.target(mob ? 2048 : 4096); this.st = this.target(mob ? 2048 : 4096); this.am = this.target(1024); this.held = null; // st: 動かない部材だけの影
    this.stat = this.vao(); this.dynV = this.vao(); this.makePerson(); this.lastShadow = null;
    gl.enable(gl.DEPTH_TEST);
  }
  prog(vs, fs) {
    const gl = this.gl, p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const q = gl.createShader(t); gl.shaderSource(q, s); gl.compileShader(q); if (!gl.getShaderParameter(q, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(q)); gl.attachShader(p, q); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
    const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n.replace('[0]', '')] = gl.getUniformLocation(p, n); }
    return { p, u };
  }
  target(size) {
    const gl = this.gl, tex = gl.createTexture(), fb = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, size, size);
    for (const [k, v] of [[gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tex, 0); gl.drawBuffers([gl.NONE]); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { tex, fb, size };
  }
  vao() {
    const gl = this.gl, v = gl.createVertexArray(), b = {}; gl.bindVertexArray(v);
    const at = (k, loc, n, type, norm) => { b[k] = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b[k]); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, n, type, norm, 0, 0); };
    at('pos', 0, 3, gl.FLOAT, false); at('nrm', 1, 4, gl.BYTE, true); at('uv', 2, 2, gl.FLOAT, false); at('col', 3, 4, gl.UNSIGNED_BYTE, true); at('aux', 4, 2, gl.FLOAT, false);
    b.idx = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b.idx); gl.bindVertexArray(null); return { v, b, n: 0 };
  }
  fill(o, m, usage) {
    const gl = this.gl; gl.bindVertexArray(null);
    for (const [k, w] of [['pos', 3], ['nrm', 4], ['uv', 2], ['col', 4], ['aux', 2]]) { gl.bindBuffer(gl.ARRAY_BUFFER, o.b[k]); gl.bufferData(gl.ARRAY_BUFFER, m[k].subarray(0, m.nv * w), usage); }
    gl.bindVertexArray(o.v); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.idx.subarray(0, m.ni), usage); gl.bindVertexArray(null); o.n = m.ni;
  }
  makePerson() {
    const gl = this.gl, m = new Mesh(600), W = [255, 255, 255], skin = [205, 160, 120];
    const part = (id, role, fn) => { m.drop = id; m.base = role; fn(); };
    part(0, 1, () => m.cyl([0, .84, 0], [0, 1.46, 0], .15, .2, W, 0, 7));
    part(0, 0, () => { m.cyl([0, 1.46, 0], [0, 1.6, .01], .07, .11, skin, 0, 6); m.cyl([0, 1.6, .01], [0, 1.74, .01], .11, .07, skin, 0, 6); });
    part(0, 3, () => m.cyl([0, 1.68, 0], [0, 1.8, 0], .15, .07, W, 0, 7));
    for (const [id, x] of [[1, -.09], [2, .09]]) part(id, 2, () => m.cyl([x, 0, .01], [x, .88, 0], .07, .09, W, 0, 5));
    for (const [id, x] of [[3, -.24], [4, .24]]) { part(id, 1, () => m.cyl([x, 1.08, 0], [x, 1.44, 0], .055, .065, W, 0, 5)); part(id, 0, () => m.cyl([x, .84, 0], [x, 1.08, 0], .045, .05, skin, 0, 5)); }
    // 手道具 (1 槌 2 円匙 3 鏝 4 鋸 5 レンチ)。腕を下げた姿勢の手元から描く
    const wood = [150, 112, 70], iron = [92, 98, 102], H = [.24, .85], b = (c, s, col) => m.hex(boxPts([H[0] + (c[2] || 0), H[1] + c[0], c[1]], s), col, 0), rod = (y0, z0, y1, z1, w, col) => m.hex(beamPts([H[0], H[1] + y0, z0], [H[0], H[1] + y1, z1], w), col, 0);
    part(5, 0, () => { rod(0, -.08, 0, .34, .04, wood); b([-.02, .36], [.11, .24, .11], iron); });
    part(6, 0, () => { rod(.3, .27, -.72, -.63, .04, wood); m.hex(beamPts([H[0], H[1] - .7, -.61], [H[0], H[1] - .94, -.83], .24, .04), iron, 0); });
    part(7, 0, () => { rod(.02, 0, -.12, 0, .04, wood); b([-.24, -.03], [.13, .26, .025], iron); });
    part(8, 0, () => { b([-.04, 0], [.04, .14, .14], wood); b([-.42, -.01], [.015, .64, .12], [176, 182, 184]); });
    part(9, 0, () => { b([-.1, .02], [.09, .26, .12], [214, 160, 40]); b([-.27, .04], [.05, .12, .05], iron); b([-.02, -.08], [.06, .07, .16], iron); });
    this.person = this.vao(); this.fill(this.person, m, gl.STATIC_DRAW); gl.bindVertexArray(this.person.v);
    this.inst = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.inst);
    for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(5 + i); gl.vertexAttribPointer(5 + i, 4, gl.FLOAT, false, 48, i * 16); gl.vertexAttribDivisor(5 + i, 1); }
    gl.bindVertexArray(null);
  }
  load(plan) { this.plan = plan; const gl = this.gl; this.fill(this.stat, plan.mesh, gl.STATIC_DRAW); this.retime(); }
  // 日程の変更時は時刻と描画順だけ送り直す。
  retime() {
    const gl = this.gl, p = this.plan, tm = new Float32Array(p.mesh.nv * 6), ix = new Uint32Array(p.mesh.ni); let k = 0;
    const els = p.els.slice().sort((a, b) => a.t0 - b.t0); this.starts = []; this.counts = [];
    // 動いている区間 [始まり, 終わり, それまでの最も遅い終わり]
    p.busy = []; for (const e of p.els) { if (e.t0 > -1e11) p.busy.push([e.t0, e.t1]); if (e.tr < 1e11) p.busy.push([e.tr, e.tr]); } p.busy.sort((a, b) => a[0] - b[0]); let far = -1e15; for (const q of p.busy) q[2] = far = Math.max(far, q[1]); this.held = null;
    for (const e of els) { const h = [e.t0, e.t1, e.tr].map(v => Math.floor(v / 4096)), q = [...h, e.t0 - h[0] * 4096, e.t1 - h[1] * 4096, e.tr - h[2] * 4096]; for (let i = e.v0; i < e.v1; i++) tm.set(q, i * 6); ix.set(p.mesh.idx.subarray(e.i0, e.i1), k); k += e.i1 - e.i0; this.starts.push(e.t0); this.counts.push(k); }
    gl.bindVertexArray(this.stat.v); this.stat.b.time ||= gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.stat.b.time); gl.bufferData(gl.ARRAY_BUFFER, tm, gl.STATIC_DRAW); for (const j of [0, 1]) { gl.enableVertexAttribArray(5 + j); gl.vertexAttribPointer(5 + j, 3, gl.FLOAT, false, 24, j * 12); }
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW); gl.bindVertexArray(null); this.lastShadow = null;
  }
  // 前に影を描いてから、部材の増減や据え付け中の動きがあったか
  moved(t) {
    const h = this.held, e = this.plan.busy; if (!h || h.t > t) return true; if (h.t === t) return false;
    let lo = 0, hi = e.length; while (lo < hi) { const m = (lo + hi) >> 1; e[m][0] < t ? lo = m + 1 : hi = m; } return lo > 0 && e[lo - 1][2] >= h.t;
  }
  drawStatic(prog, t) {
    const gl = this.gl; gl.useProgram(prog.p); gl.uniform2f(prog.u.uT, Math.floor(t / 4096), t - Math.floor(t / 4096) * 4096); const n = this.upto(t); gl.bindVertexArray(this.stat.v); if (n) gl.drawElements(gl.TRIANGLES, n, gl.UNSIGNED_INT, 0);
  }
  upto(t) { let lo = 0, hi = this.starts.length; while (lo < hi) { const m = (lo + hi) >> 1; this.starts[m] <= t ? lo = m + 1 : hi = m; } return lo ? this.counts[lo - 1] : 0; }
  drawDyn(prog) { const gl = this.gl; if (!this.dynV.n) return; gl.useProgram(prog.p); gl.uniform2f(prog.u.uT, 0, 0); gl.bindVertexArray(this.dynV.v); gl.vertexAttrib3f(5, -2e8, -1e8, 2e8); gl.vertexAttrib3f(6, 0, 0, 0); gl.drawElements(gl.TRIANGLES, this.dynV.n, gl.UNSIGNED_INT, 0); }
  drawGeo(prog, t) { this.drawStatic(prog, t); this.drawDyn(prog); }
  drawPeople(prog) { const gl = this.gl; if (!this.np) return; gl.useProgram(prog.p); gl.bindVertexArray(this.person.v); gl.drawElementsInstanced(gl.TRIANGLES, this.person.n, gl.UNSIGNED_INT, 0, this.np); }
  camera(c) {
    const asp = this.canvas.width / this.canvas.height, cp = Math.cos(c.pitch), d = [Math.sin(c.yaw) * cp, Math.sin(c.pitch), Math.cos(c.yaw) * cp], fov = c.fov || .6, dist = c.dist * Math.max(1, 1.25 / asp);
    const eye = add(c.target, mul(d, dist)); eye[1] = Math.max(eye[1], 1.2);
    const f = norm(sub(c.target, eye)), r = norm(cross(f, [0, 1, 0])), u = cross(r, f), t = Math.tan(fov / 2);
    this.cam = { eye, f, r: mul(r, t * asp), u: mul(u, t), vp: mat4.mul(mat4.persp(fov, asp, Math.max(.3, dist * .02), dist * 4 + this.plan.meta.size * 14), mat4.look(eye, c.target)) };
  }
  project(p) {
    const m = this.cam.vp, w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15];
    return [(m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / w * .5 + .5, .5 - (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / w * .5, w];
  }
  resize() {
    const c = this.canvas, dpr = Math.min(2, devicePixelRatio || 1) * this.quality, w = Math.max(2, Math.round(c.clientWidth * dpr)), h = Math.max(2, Math.round(c.clientHeight * dpr));
    if (w !== c.width || h !== c.height) { c.width = w; c.height = h; }
  }
  render({ t, clock, cam, cut, people, np, air }) {
    const gl = this.gl, M = this.plan.meta, env = M.env; this.resize(); this.camera(cam);
    this.fill(this.dynV, this.dyn, gl.DYNAMIC_DRAW); this.np = np; gl.bindBuffer(gl.ARRAY_BUFFER, this.inst); gl.bufferData(gl.ARRAY_BUFFER, people.subarray(0, np * 12), gl.DYNAMIC_DRAW);
    const R = M.size * 1.02, H = M.height, ctr = [0, H * .35, 0], sun = air.dir, SR = Math.hypot(R, H * .5);
    const cp = cut ? cut : [0, 0, 0, 9e9], key = cp.join(), h0 = this.held, turn = h0 ? Math.hypot(...sun.map((v, i) => v - h0.sun[i])) : 9; this.tick = (this.tick || 0) + 1;
    // 建物の影は、部材が動いたか太陽が回ったときだけ描き直す。動いている間も数コマに一度でよい。
    const wait = this.tick - (h0?.tick ?? -99), fresh = !h0 || h0.key !== key || turn > .05 || h0.t > t || t - h0.t > 60 && wait >= 2 && this.moved(t) || wait >= 4 && (turn > .0008 || this.moved(t));
    const sh = (tg, m, f) => { gl.bindFramebuffer(gl.FRAMEBUFFER, tg.fb); gl.viewport(0, 0, tg.size, tg.size); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 3); for (const q of [this.p.depth, this.p.personD]) { gl.useProgram(q.p); gl.uniformMatrix4fv(q.u.uVP, false, m); gl.uniform4fv(q.u.uCut, cp); gl.uniform1f(q.u.uCutR, M.cutR || 1e6); } f(); gl.disable(gl.POLYGON_OFFSET_FILL); };
    if (fresh) {
      const SM = mat4.mul(mat4.ortho(SR, SR, .1, SR * 4), mat4.look(add(ctr, mul(sun, SR * 2)), ctr)), AM = mat4.mul(mat4.ortho(R, R, .1, H * 1.6 + 60), mat4.look([0, H * 1.4 + 10, 0], [0, 0, 0], [0, 0, -1])), geo = !h0 || h0.key !== key || h0.t > t || this.moved(t);
      sh(this.st, SM, () => { gl.clear(gl.DEPTH_BUFFER_BIT); this.drawStatic(this.p.depth, t); }); if (geo) sh(this.am, AM, () => { gl.clear(gl.DEPTH_BUFFER_BIT); this.drawStatic(this.p.depth, t); });
      this.held = { t, key, sun: sun.slice(), tick: this.tick, SM, AM };
    } else if (h0.t < t && !this.moved(t)) h0.t = t;
    const { SM, AM } = this.held;
    // 人・荷・重機の影だけを毎コマ重ねる
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.st.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.sm.fb); gl.blitFramebuffer(0, 0, this.st.size, this.st.size, 0, 0, this.sm.size, this.sm.size, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    sh(this.sm, SM, () => { this.drawDyn(this.p.depth); this.drawPeople(this.p.personD); });
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.canvas.width, this.canvas.height); gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.sm.tex); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.am.tex);
    const lamps = new Float32Array(32); this.plan.lamps.forEach((l, i) => lamps.set(l, i * 4));
    const lin = h => [1, 3, 5].map(i => (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2);
    for (const q of [this.p.main, this.p.person, this.p.ground, this.p.sky]) {
      const u = q.u; gl.useProgram(q.p); gl.uniformMatrix4fv(u.uVP, false, this.cam.vp); gl.uniform3fv(u.uEye, this.cam.eye); gl.uniform1f(u.uClock, clock); gl.uniform1f(u.uFog, .24 * air.fog / (M.size * 1.6 + cam.dist * .6)); gl.uniformMatrix4fv(u.uSM, false, SM); gl.uniformMatrix4fv(u.uAM, false, AM);
      gl.uniform1f(u.uHatch, 24 / M.size); gl.uniform1i(u.uShadow, 0); gl.uniform1i(u.uVis, 1); gl.uniform1f(u.uTexel, 2 * SR / this.sm.size); gl.uniform1f(u.uVisR, R * .06 > 3 ? 3 : R * .06); gl.uniform4fv(u.uCut, cp); gl.uniform1f(u.uCutR, M.cutR || 1e6); gl.uniform3fv(u.uSun, sun); gl.uniform3fv(u.uSkyLo, air.lo); gl.uniform3fv(u.uSkyHi, air.hi); gl.uniform3fv(u.uGlow, air.glow); gl.uniform3fv(u.uSunC, air.col); gl.uniform3fv(u.uAmb, air.amb); gl.uniform3fv(u.uGnd, air.gnd); gl.uniform1f(u.uNight, air.night); gl.uniform1f(u.uWet, air.wet); gl.uniform1f(u.uSnow, air.cover); gl.uniform1f(u.uBare, air.bare); gl.uniform4fv(u.uLeaf, air.leaf); gl.uniform4fv(u.uGrass, air.grass); gl.uniform4fv(u.uLamp, lamps); gl.uniform1i(u.uLamps, this.plan.lamps.length);
    }
    const g = this.p.ground; gl.useProgram(g.p); gl.uniform3f(g.u.uG, cam.target[0], cam.target[2], M.size * 14 + cam.dist * 3);
    const pits = this.plan.pits.slice(0, 16), pa = new Float32Array(64); pits.forEach((p, i) => pa.set(p, i * 4)); gl.uniform4fv(g.u.uPit, pa); gl.uniform1i(g.u.uPits, pits.length); gl.uniform2fv(g.u.uRing, this.plan.ring || [0, 0]);
    gl.uniform4fv(g.u.uSite, env.site); gl.uniform3fv(g.u.uG1, lin(env.g1)); gl.uniform3fv(g.u.uG2, lin(env.g2)); gl.uniform3fv(g.u.uDirt, lin(env.dirt)); gl.uniform4fv(g.u.uStream, env.stream || [0, 0, 0, 0]); gl.uniform1i(g.u.uCity, env.city ? 1 : 0);
    if (cut) {
      // 切断面が隣の部材の同一面に負けないよう、裏面を後からわずかに手前へ描く
      gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); this.drawGeo(this.p.main, t);
      gl.cullFace(gl.FRONT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-.5, -2); this.drawGeo(this.p.main, t);
      gl.disable(gl.POLYGON_OFFSET_FILL); gl.disable(gl.CULL_FACE);
    } else this.drawGeo(this.p.main, t);
    this.drawPeople(this.p.person);
    gl.useProgram(g.p); gl.bindVertexArray(this.quad); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    const s = this.p.sky; gl.useProgram(s.p); gl.uniform3fv(s.u.uF, this.cam.f); gl.uniform3fv(s.u.uR, this.cam.r); gl.uniform3fv(s.u.uU, this.cam.u); gl.uniform1f(s.u.uCloud, air.cloud); gl.uniform1f(s.u.uStars, air.stars); gl.uniform3fv(s.u.uCloudC, air.cc); gl.depthFunc(gl.LEQUAL); gl.bindVertexArray(this.quad); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    if (air.rain + air.snow + air.dust > .01) { const f = this.p.fall, k = 1 - air.night * .72; gl.useProgram(f.p); gl.uniform1f(f.u.uClock, clock % 1000); gl.uniform1f(f.u.uAsp, this.canvas.width / this.canvas.height); gl.uniform4f(f.u.uFall, air.rain, air.snow, air.dust, 0); gl.uniform3fv(f.u.uTint, (air.dust ? [.8, .62, .4] : air.snow ? [.96, .97, 1] : [.78, .84, .9]).map(v => v * k)); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.disable(gl.DEPTH_TEST); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); }
    gl.bindVertexArray(null);
  }
}
