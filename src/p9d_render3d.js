
/* ---------------------------- SHADERS ---------------------------- */
const GLSL = {};
GLSL.litVS = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; layout(location=2) in vec3 aCol; layout(location=3) in float aMat; layout(location=4) in vec2 aUV;
uniform mat4 uVP;
out vec3 vW; out vec3 vN; out vec3 vC; out float vM; out vec2 vUV;
void main(){ vW=aPos; vN=aNrm; vC=aCol; vM=aMat; vUV=aUV; gl_Position=uVP*vec4(aPos,1.0); }`;
GLSL.litFS = `#version 300 es
precision highp float;
in vec3 vW; in vec3 vN; in vec3 vC; in float vM; in vec2 vUV;
uniform vec3 uCam; uniform float uTime; uniform vec3 uAmb; uniform float uWet; uniform float uFogD; uniform vec3 uFogC; uniform float uFlash;
uniform vec3 uAmbG; uniform vec3 uSunDir; uniform vec3 uSunC; uniform float uDay; uniform float uNeonK; uniform float uWinK; uniform vec3 uFocus;
uniform vec4 uLP[20]; uniform vec3 uLC[20]; uniform int uNL;
uniform sampler2D uRefl; uniform vec2 uRes; uniform float uReflK; uniform float uRain; uniform float uReflAmt; uniform float uReal;
out vec4 oColor;
#ifdef ULTRA
precision highp sampler2DShadow;
uniform sampler2DShadow uSunMap; uniform mat4 uSunVP; uniform vec2 uSunPx; uniform float uSunK;
// how much of the sun (or moon) reaches this point: 1 = fully lit
float sunLit(vec3 p){
  vec3 s=(uSunVP*vec4(p,1.0)).xyz*0.5+0.5;
  vec2 e=min(s.xy,1.0-s.xy); float edge=clamp(min(e.x,e.y)*14.0,0.0,1.0);
  if(edge<=0.0||s.z>=1.0) return 1.0;
  float r=uSunPx.x*0.9, z=s.z-uSunPx.y;      // each sample is itself smoothed by the graphics card
  float a=texture(uSunMap,vec3(s.xy+vec2(-r,-r),z))+texture(uSunMap,vec3(s.xy+vec2(r,-r),z))+texture(uSunMap,vec3(s.xy+vec2(-r,r),z))+texture(uSunMap,vec3(s.xy+vec2(r,r),z));
  return mix(1.0,a*0.25,edge);
}
#endif
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(hash(i),hash(i+vec2(1.0,0.0)),f.x),mix(hash(i+vec2(0.0,1.0)),hash(i+vec2(1.0,1.0)),f.x),f.y); }
float sdCap(vec2 p, vec2 a, vec2 b, float r){ vec2 pa=p-a, ba=b-a; float h=clamp(dot(pa,ba)/dot(ba,ba),0.0,1.0); return length(pa-ba*h)-r; }
float personSD(vec2 p, float px, float hgt){ float w=hgt*0.15; float body=sdCap(p,vec2(px,hgt*0.1+w),vec2(px,hgt*0.6),w); float head=length(p-vec2(px,hgt*0.76))-hgt*0.105; return min(body,head); }
vec3 roomShade(float type, float hs, vec3 o, vec3 d, vec3 sz, float tm){
  vec3 dd=d; if(abs(dd.x)<1e-4) dd.x=1e-4; if(abs(dd.y)<1e-4) dd.y=1e-4; dd.z=max(dd.z,1e-3);
  float tx=((dd.x>0.0?sz.x:0.0)-o.x)/dd.x, ty=((dd.y>0.0?sz.y:0.0)-o.y)/dd.y, tz=(sz.z-o.z)/dd.z;
  float t=min(min(tx,ty),tz); vec3 p=o+dd*t;
  vec3 wallC, lightC;
  if(type<0.5){ wallC=vec3(0.45,0.55,0.72); lightC=vec3(0.82,0.92,1.0); }
  else if(type<1.5){ wallC=vec3(0.66,0.4,0.2); lightC=vec3(1.0,0.72,0.38); }
  else if(type<2.5){ wallC=vec3(0.58,0.46,0.4); lightC=vec3(1.0,0.8,0.55); }
  else if(type<3.5){ wallC=vec3(0.32,0.08,0.38); lightC=mix(vec3(1.0,0.1,0.65),vec3(0.2,0.6,1.0),0.5+0.5*sin(tm*1.7+hs*20.0)); }
  else { wallC=vec3(0.72,0.76,0.82); lightC=vec3(0.95,0.98,1.0); }
  float yk=0.55+0.5*p.y/sz.y, dk=p.z/sz.z;
  vec3 col;
  if(t==tz){
    col=wallC*lightC*yk;
    if(type<0.5){
      if(p.y<3.4) col=wallC*0.22;
      for(int k=0;k<2;k++){ float mx=sz.x*(0.3+0.4*float(k)); if(abs(p.x-mx)<1.6&&p.y>3.4&&p.y<5.6) col=vec3(0.2,0.65,1.0)*(0.8+0.3*sin(tm*3.0+hs*40.0+float(k))); }
    } else if(type<1.5){
      if(p.y<3.6) col=vec3(0.3,0.15,0.07)*lightC;
      if(abs(p.y-6.6)<0.2||abs(p.y-9.2)<0.2) col*=0.3;
      float cx=floor(p.x/1.3); float hb=hash(vec2(cx,hs*9.0));
      if(p.y>6.9&&p.y<8.8&&abs(fract(p.x/1.3)-0.5)<0.2&&hb>0.3) col=mix(col,vec3(hb,1.0-hb,0.6)*1.1,0.9);
      for(int k=0;k<3;k++){ float lx=sz.x*(0.2+0.3*float(k)); col+=lightC*smoothstep(1.1,0.2,length(p.xy-vec2(lx,sz.y-1.6)))*1.3; }
    } else if(type<2.5){
      if(abs(p.x-sz.x*0.5)<2.4&&p.y>3.0&&p.y<5.6) col=vec3(0.2,0.45,1.0)*(0.7+0.5*hash(vec2(floor(tm*8.0),hs)));
      if(p.y<2.6) col*=0.4;
      if(p.x<1.2||p.x>sz.x-1.2) col=vec3(0.5,0.15,0.22)*0.7*lightC;
    } else if(type<3.5){
      col+=lightC*pow(max(0.0,sin(p.x*1.3+tm*2.5+hs*10.0)),8.0)*0.9;
      col+=vec3(1.0)*smoothstep(1.4,0.0,length(p.xy-vec2(sz.x*0.5,sz.y-2.0)))*0.8;
      if(p.y<3.3) col=wallC*0.2;
    } else {
      float row=p.y/3.3; float ic=floor(p.x/1.0); float hi=hash(vec2(ic,floor(row)+hs*10.0));
      float inRow=step(0.2,fract(row))*step(fract(row),0.85);
      col=mix(wallC*0.45,vec3(hi,fract(hi*7.0),fract(hi*13.0))*1.15,step(0.3,hi)*inRow);
    }
    if(type<3.5){
      float np=floor(hash(vec2(hs*31.0,7.0))*3.3);
      for(int k=0;k<3;k++){
        if(float(k)>=np) break;
        float px=sz.x*(0.18+0.64*hash(vec2(hs*13.0+float(k),3.0)));
        if(type>2.5) px+=sin(tm*2.5+float(k)*2.1+hs*9.0)*0.7;
        float hg=sz.y*(type<0.5?0.62:(type<1.5?0.5:(type<2.5?0.58:0.66)));
        float sd=personSD(p.xy,px,hg);
        col=mix(col,vec3(0.012,0.01,0.018)+lightC*0.07,smoothstep(0.14,-0.14,sd));
      }
    }
    col*=1.0-0.35*dk;
  } else if(t==ty){
    if(dd.y>0.0){ float pan=step(abs(p.x-sz.x*0.5),sz.x*0.2)*step(abs(p.z-sz.z*0.5),sz.z*0.34); col=lightC*(0.3+1.1*pan); if(type>2.5&&type<3.5) col=lightC*0.5; }
    else {
      col=wallC*lightC*0.4;
      if(type>0.5&&type<1.5){ vec2 tc=vec2(sz.x*0.5,sz.z*0.5); col=mix(col,vec3(0.5,0.28,0.12)*1.2,smoothstep(1.5,1.2,length(p.xz-tc))); col+=vec3(1.0,0.7,0.3)*smoothstep(0.4,0.0,length(p.xz-tc))*1.3; }
      col*=1.0-0.3*dk;
    }
  } else {
    col=wallC*lightC*yk*(0.7-0.4*dk);
  }
  return col;
}
vec3 tintOf(float k0){ float k=floor(fract(k0)*4.0); if(k<0.5) return vec3(1.0,0.78,0.45); if(k<1.5) return vec3(0.25,0.9,1.0); if(k<2.5) return vec3(1.0,0.3,0.7); return vec3(0.75,0.85,1.0); }
void main(){
  if(uReflK<0.5 && vW.y<0.6) discard;
  vec3 N=normalize(vN); vec3 V=normalize(uCam-vW);
  float m=floor(vM+0.001); float seed=floor((vM-m)*1000.0+0.5)/1000.0;
  vec3 base=vC; float spec=0.06, shin=12.0, fres=0.0; vec3 emis=vec3(0.0); bool lit=true; vec3 dayOv=vec3(-1.0);
  if(m<0.5){ }
  else if(m<1.5){ spec=0.95; shin=70.0; fres=0.7; }
  else if(m<2.5){ lit=false; emis=base*uNeonK; if(uReal>0.5){ float lu=dot(base,vec3(0.3,0.59,0.11)); vec3 muted=mix(vec3(lu),base,0.5); emis=mix(muted*0.95*uNeonK,muted*0.5,uDay); } }
  else if(m<3.5){ base*=0.5; spec=1.3; shin=110.0; fres=1.0; }
  else if(m<4.5){ float n=hash(floor(vW.xz*0.5)); base*=0.92+0.16*n; spec=0.85*uWet+0.1; shin=34.0; fres=0.6*uWet;
    if(uReal>0.5){
      if(dot(vC,vec3(0.3,0.59,0.11))>0.45){ base=vC*0.62; dayOv=vC*vec3(0.86,0.84,0.8); }      // lane paint stays paint
      else{
        float aa=clamp(1.0-fwidth(vW.x)*0.6,0.0,1.0);
#ifdef ULTRA
        float grain=(vnoise(vW.xz*1.7)-0.5)*1.2*aa;      // smooth grit: at full resolution the square kind shows
#else
        float grain=(hash(floor(vW.xz*1.6))-0.5)*aa;
#endif
        float patchy=vnoise(vW.xz*0.012)-0.5, seam=vnoise(vW.xz*0.07)-0.5;
        float a=1.0+grain*0.18+patchy*0.2+seam*0.12;
        base=vec3(0.072,0.082,0.112)*a; dayOv=vec3(0.215,0.215,0.225)*a;
      }
    }
  }
  else if(m<5.5){ spec=0.12+0.4*uWet; shin=22.0; fres=0.18*uWet;
    float gr=vC.g-max(vC.r,vC.b);
    if(uReal>0.5 && gr<0.015){      // pavement slabs (grass and planting keep their own colour)
      vec2 q=vW.xz/11.0, fq=abs(fract(q)-0.5); float fw=max(fwidth(q.x),fwidth(q.y));
      float joint=smoothstep(0.5-0.045-fw,0.5-0.02,max(fq.x,fq.y))*clamp(1.0-fw*5.0,0.0,1.0);
      float a=(0.9+0.2*hash(floor(q)))*(1.0-0.3*joint)*(0.95+0.1*vnoise(vW.xz*0.2));
      base=vec3(0.15,0.15,0.155)*a; dayOv=vec3(0.47,0.455,0.43)*a;
    }
  }
  else if(m<6.5){
    vec2 cw=vec2(12.0,20.0); vec2 cell=floor(vUV/cw); vec2 f=fract(vUV/cw);
    vec2 pw=fwidth(vUV)/cw; float lod=smoothstep(0.14,0.5,max(pw.x,pw.y));
    pw=min(pw,vec2(0.5));
    float h=hash(cell+seed*91.0); float h2=hash(cell*1.7+seed*13.0); float h3=hash(cell*3.1+seed*7.7);
    base*=mix(0.9+0.22*hash(cell),1.0,lod); spec=0.25; shin=30.0;
    vec3 wall=vec3(0.0); float masonry=0.0;
    if(uReal>0.5){
      float k=floor(fract(seed*7.31)*7.0);
      wall = k<1.0?vec3(0.47,0.23,0.16) : k<2.0?vec3(0.68,0.56,0.39) : k<3.0?vec3(0.5,0.49,0.47) : k<4.0?vec3(0.76,0.72,0.64) : k<5.0?vec3(0.25,0.33,0.42) : k<6.0?vec3(0.55,0.33,0.22) : vec3(0.36,0.4,0.37);
      float fine=clamp(1.0-max(fwidth(vUV.x),fwidth(vUV.y))*0.9,0.0,1.0);
      if(k<1.0||k>4.5&&k<6.0){ float row=vUV.y/1.5; vec2 bk=vec2(vUV.x/4.2+0.5*mod(floor(row),2.0),row); float mortar=max(step(fract(bk.y),0.16),step(fract(bk.x),0.07)); wall*=mix(1.0,(0.86+0.28*hash(floor(bk)))*(1.0+0.45*mortar),fine); masonry=1.0; }
      else if(k<4.0){ wall*=1.0+(hash(floor(vUV*0.8))-0.5)*0.12*fine; masonry=1.0; }
      wall*=0.9+0.2*hash(vec2(seed*19.0,3.0));
      wall*=1.0-0.16*smoothstep(3.0,0.0,abs(mod(vUV.y-30.0,20.0)-1.2))*step(30.0,vUV.y)*masonry;    // floor ledges
      base=wall*0.2; dayOv=wall;
    }
    float flavor=fract(seed*13.7);
    vec3 dirv=normalize(vW-uCam); vec3 Nw=normalize(vN);
    vec3 dpx=dFdx(vW), dpy=dFdy(vW); vec2 dux=dFdx(vUV), duy=dFdy(vUV);
    float det=dux.x*duy.y-dux.y*duy.x; if(abs(det)<1e-8) det=1e-8;
    vec3 Tu=normalize((dpx*duy.y-dpy*dux.y)/det+vec3(1e-6));
    vec3 dRoom=vec3(dot(dirv,Tu),dirv.y,-dot(dirv,Nw));
    float streak=pow(max(0.0,sin(vUV.x*0.13+vUV.y*0.09)),14.0)*0.12;
    if(vUV.y<30.0){
      vec2 cs=vec2(24.0,30.0); float sc=floor(vUV.x/cs.x); float fs=fract(vUV.x/cs.x);
      float r=hash(vec2(sc,seed*57.0));
      float stype=r<0.42?1.0:(r<0.72?4.0:3.0);
      float inS=smoothstep(0.07-pw.x,0.07+pw.x,fs)*(1.0-smoothstep(0.93-pw.x,0.93+pw.x,fs))*smoothstep(4.0-pw.y*20.0,4.0+pw.y*20.0,vUV.y)*(1.0-smoothstep(26.0-pw.y*20.0,26.0+pw.y*20.0,vUV.y));
      vec3 detail=vec3(0.0);
      if(inS>0.01&&lod<0.95){
        vec3 o=vec3((fs-0.07)/0.86*20.6,(vUV.y-4.0)/22.0*22.0,0.0);
        detail=roomShade(stype,fract(r*17.0+seed),o,dRoom,vec3(20.6,22.0,16.0),uTime)*0.95*inS;
        detail*=1.0-0.8*smoothstep(0.012,0.0,abs(fs-0.5));
        detail+=uFogC*0.6*streak*inS;
      }
      float sign=step(26.0,vUV.y)*step(vUV.y,28.4)*step(0.1,fs)*step(fs,0.9);
      detail+=tintOf(seed*7.0+sc*0.37)*sign*1.1;
      emis=mix(detail,tintOf(seed*7.0)*0.22,lod)*uNeonK; base*=0.55;
    } else {
      float ix=smoothstep(0.14-pw.x,0.14+pw.x,f.x)*(1.0-smoothstep(0.86-pw.x,0.86+pw.x,f.x));
      float iy=smoothstep(0.16-pw.y,0.16+pw.y,f.y)*(1.0-smoothstep(0.8-pw.y,0.8+pw.y,f.y));
      float inWin=ix*iy;
      float on=step(0.38,h);
      float ty=(flavor<0.45)?(h3<0.78?0.0:(h3<0.9?1.0:4.0)):((flavor<0.75)?((cell.y<3.0&&h3<0.5)?1.0:(h3<0.6?3.0:(h3<0.85?2.0:0.0))):(h3<0.55?2.0:(h3<0.7?3.0:(h3<0.85?1.0:0.0))));
      vec3 detail=vec3(0.0);
      if(inWin>0.01&&lod<0.95){
        vec3 o=vec3((f.x-0.14)/0.72*8.64,(f.y-0.16)/0.64*12.8,0.0);
        vec3 room=roomShade(ty,h2,o,dRoom,vec3(8.64,12.8,10.0),uTime);
        float lit=on*(0.75+0.5*h2)+(1.0-on)*0.035;
        detail=room*lit*inWin;
        detail*=1.0-0.85*smoothstep(0.018,0.0,abs((f.x-0.14)/0.72-0.5));
        detail+=(uFogC*0.8+vec3(0.1,0.16,0.3))*streak*inWin;
      }
      vec3 avg=tintOf(seed*3.0+h3)*0.2*on;
      if(uReal>0.5){      // fewer, warmer lit windows and painted frames
        float warm=dot(detail,vec3(0.3,0.59,0.11)); detail=mix(detail,warm*vec3(1.18,0.98,0.72),0.55)*(h2>0.3?1.0:0.25); avg=mix(avg,vec3(dot(avg,vec3(0.33)))*vec3(1.1,0.95,0.72),0.75)*0.75;
        float frame=(1.0-inWin)*smoothstep(0.075,0.0,min(min(abs(f.x-0.11),abs(f.x-0.89)),min(abs(f.y-0.13),abs(f.y-0.83))))*(1.0-lod);
        dayOv=mix(mix(wall,vec3(0.72,0.71,0.68),frame*masonry),vec3(0.09,0.13,0.19),inWin*(1.0-lod)*0.9);
        dayOv=mix(dayOv,mix(wall,vec3(0.12,0.16,0.22),0.42),lod);
      }
      emis=mix(detail,avg,lod)*uWinK;
      base=mix(base*0.82,vec3(0.02,0.03,0.06),inWin*(1.0-lod)*0.85);
      spec=mix(0.25,1.0,inWin*(1.0-lod)); shin=mix(30.0,90.0,inWin); fres=0.9*inWin*(1.0-lod);
    }
  }
  else if(m<7.5){
    N=normalize(vec3(sin(vW.x*0.09+uTime*1.3)*0.12+sin(vW.z*0.13-uTime)*0.09,1.0,cos(vW.z*0.11+uTime*1.1)*0.12+cos(vW.x*0.07+uTime*0.8)*0.07));
    spec=1.4; shin=70.0; fres=1.0;
  }
  else if(m<8.5){
    vec2 g=vUV/vec2(7.0,12.0); vec2 cell=floor(g); vec2 f=fract(g);
    float h=hash(cell+seed*50.0), h2=hash(cell+vec2(7.1,3.3)+seed*31.0);
    float stroke=step(0.42,h)*step(0.18,f.x)*step(f.x,0.82)*step(0.1,f.y)*step(f.y,0.9)*step(abs(f.x-0.5),0.12+0.22*h2);
    float bar=step(0.6,h2)*step(0.4,f.y)*step(f.y,0.62)*step(0.1,f.x)*step(f.x,0.9);
    lit=false; emis=base*(0.14+1.3*clamp(stroke+bar,0.0,1.0))*uNeonK;
  }
  else if(m<9.5){ spec=0.18; shin=18.0; }
  else {      // street life: matte paint and canvas (10) and leaves (11); the colour given is the daylight colour
    spec=0.02; shin=8.0; float k=1.0;
    if(m>10.5){
      vec3 a=uFocus-uCam; float t=clamp(dot(vW-uCam,a)/max(dot(a,a),1.0),0.0,0.9);
      float dc=distance(vW,uCam), thin=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715))));   // fine, even dither
      if(vW.y>9.0 && ((length(vW-uCam-a*t)<17.0 && thin<0.82) || thin<(68.0-dc)/10.0)) discard;   // never a wall of leaves in your face
      float aa=clamp(1.0-fwidth(vW.x)*0.4,0.0,1.0);
      if(vW.y<4.0) k=1.0+(vnoise(vW.xz*0.017)-0.5)*0.42+(vnoise(vW.xz*0.085)-0.5)*0.24+(vnoise(vW.xz*0.6)-0.5)*0.34*aa;      // lawns: soft patches
      else k=1.0+(vnoise(vec2(vW.x+vW.y*1.7,vW.z-vW.y*1.3)*0.42)-0.5)*0.7*aa;
    }
    base=vC*0.42*k; dayOv=vC*k;
  }
  if(lit && uDay>0.001){
    // lift the night-dark palette into daylight albedo
    vec3 dl=pow(max(base,vec3(0.0)),vec3(0.56))*1.2;
    if(m>3.5&&m<4.5) dl=vec3(0.40,0.405,0.43)*(0.9+0.2*hash(floor(vW.xz*0.5)));
    else if(m>4.5&&m<5.5){ vec3 pl=pow(max(base,vec3(0.0)),vec3(0.55))*1.05; float gr=base.g-max(base.r,base.b); dl=mix(pl,vec3(dot(pl,vec3(0.3,0.59,0.11))),mix(0.6,0.08,smoothstep(0.008,0.04,gr)))*(0.88+0.24*hash(floor(vW.xz*0.25))); dl=min(dl,vec3(0.66)); }
    else if(m>6.5&&m<7.5) dl=vec3(0.05,0.26,0.38);
    else if(m>8.5) dl=pow(max(base,vec3(0.0)),vec3(0.52))*1.2;
    else if(m>0.5&&m<1.5) dl=pow(max(base,vec3(0.0)),vec3(0.82))*0.95;                 // car paint is already lifted: keep its colour
    if(dayOv.x>=0.0) dl=dayOv;
    base=mix(base,dl,uDay);
  }
  vec3 col;
  if(lit){
    float sunV=1.0;
#ifdef ULTRA
    if(uSunK>0.0 && dot(N,uSunDir)>0.0) sunV=mix(1.0,sunLit(vW+normalize(vN)*0.8),uSunK);
#endif
    vec3 diff=mix(uAmbG,uAmb,0.5+0.5*N.y)+uSunC*max(dot(N,uSunDir),0.0)*sunV;
    vec3 sp=vec3(0.0);
    for(int i=0;i<uNL;i++){
      float r=uLP[i].w; if(r<1.0) continue;
      vec3 d=uLP[i].xyz-vW; float dist=length(d); if(dist>=r) continue;
      float att=1.0-dist/r; att*=att; vec3 L=d/dist;
      diff+=uLC[i]*att*max(dot(N,L),0.0);
      vec3 H=normalize(L+V); sp+=uLC[i]*att*pow(max(dot(N,H),0.0),shin);
    }
    sp+=uSunC*pow(max(dot(N,normalize(uSunDir+V)),0.0),shin)*sunV;
    col=base*diff+sp*spec;
    float fr=pow(1.0-max(dot(N,V),0.0),4.0);
    col+=uFogC*2.2*fres*fr;
    if(m>5.5&&m<6.5) col+=mix(uFogC,vec3(0.45,0.66,0.95),0.35)*fres*uDay*(0.42+0.7*fr);   // daylight sky reflected in window glass
    col+=vec3(0.45,0.5,0.8)*uFlash*0.4*(0.4+0.6*N.y)*base;
    col+=emis;
    if(uReflK>0.5 && ((m>3.5&&m<5.5)||(m>6.5&&m<7.5))){
      vec2 suv=gl_FragCoord.xy/uRes;
      float pud=0.0;
      if(m<5.5) pud=smoothstep(0.4,0.68,vnoise(vW.xz*0.012)*0.7+vnoise(vW.xz*0.045)*0.3);
      vec2 rip=vec2(sin(vW.x*0.31+uTime*2.1+vW.z*0.17),cos(vW.z*0.29+uTime*1.8+vW.x*0.13))*(0.0016+0.003*uRain);
      if(m>6.5) rip=N.xz*0.05;
      float rad=(m>6.5?3.0:mix(5.0,1.5,pud));
#ifdef ULTRA
      rad*=1.4;                 // same softness on screen as before, from a sharper mirror image
#endif
      vec2 px=vec2(rad/uRes.x,rad/uRes.y);
      vec3 rc=texture(uRefl,suv+rip).rgb*0.3;
      rc+=texture(uRefl,suv+rip+vec2(px.x,0.0)).rgb*0.14+texture(uRefl,suv+rip-vec2(px.x,0.0)).rgb*0.14;
      rc+=texture(uRefl,suv+rip+vec2(0.0,px.y*3.0)).rgb*0.14+texture(uRefl,suv+rip-vec2(0.0,px.y*3.0)).rgb*0.14;
      rc+=texture(uRefl,suv+rip+vec2(0.0,px.y*7.0)).rgb*0.07+texture(uRefl,suv+rip-vec2(0.0,px.y*7.0)).rgb*0.07;
      float fr2=pow(1.0-clamp(V.y,0.0,1.0),2.0);
      float R=(m<5.5)?mix(0.24,0.82,pud)*uWet:0.9;
      if(m>4.5&&m<5.5) R*=0.3;
      float k=clamp(R*(0.42+0.58*fr2)*1.2,0.0,0.93)*uReflAmt;
      col=mix(col*(1.0-0.3*pud),rc*1.2,k);
    }
  } else col=emis;
  float fd=length(uCam-vW); float f=1.0-exp(-fd*fd*uFogD*uFogD);
  col=mix(col,uFogC,f*(lit?1.0:0.82));
  oColor=vec4(col,1.0);
}`;
GLSL.fxVS = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec4 aCol;
uniform mat4 uVP; out vec4 vCol; out vec3 vW;
void main(){ vCol=aCol; vW=aPos; gl_Position=uVP*vec4(aPos,1.0); }`;
GLSL.fxFS = `#version 300 es
precision highp float;
in vec4 vCol; in vec3 vW; uniform vec3 uCam; uniform float uFogD; uniform float uAdd; out vec4 oColor;
void main(){ float fd=length(uCam-vW); float f=1.0-exp(-fd*fd*uFogD*uFogD); vec4 c=vCol;
  if(uAdd>0.5){ oColor=vec4(c.rgb*c.a*(1.0-f),1.0); } else { c.a*=(1.0-f*0.9); oColor=c; } }`;
GLSL.ptVS = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in float aSize; layout(location=2) in vec4 aCol;
uniform mat4 uVP; uniform float uPx; uniform float uMaxPt; out vec4 vCol; out vec3 vW;
void main(){ vCol=aCol; vW=aPos; gl_Position=uVP*vec4(aPos,1.0); gl_PointSize=clamp(aSize*uPx/max(gl_Position.w,1.0),1.0,uMaxPt); vCol.a*=smoothstep(30.0,140.0,gl_Position.w); }`;
GLSL.ptFS = `#version 300 es
precision highp float;
in vec4 vCol; in vec3 vW; uniform vec3 uCam; uniform float uFogD; out vec4 oColor;
void main(){ float d=length(gl_PointCoord-0.5)*2.0; float a=clamp(1.0-d,0.0,1.0); a=a*a*(3.0-2.0*a);
  float fd=length(uCam-vW); float f=1.0-exp(-fd*fd*uFogD*uFogD);
  float k=a*vCol.a*(1.0-f*0.85); oColor=vec4(vCol.rgb*k,k); }`;
GLSL.fsVS = `#version 300 es
out vec2 vP; out vec2 vUv;
void main(){ vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2)); vP=p*2.0-1.0; vUv=p; gl_Position=vec4(vP,1.0,1.0); }`;
GLSL.skyFS = `#version 300 es
precision highp float;
in vec2 vP; uniform mat4 uInvVP; uniform vec3 uCam; uniform vec3 uFogC; uniform vec3 uZen; uniform vec3 uSun; uniform float uDay; uniform float uTw; uniform float uTime; uniform float uFlash; uniform float uRain; uniform float uReal; out vec4 oColor;
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
void main(){
  vec4 a=uInvVP*vec4(vP,1.0,1.0); vec3 dir=normalize(a.xyz/a.w-uCam); float h=dir.y;
  float nt=1.0-uDay;
  vec3 hor=mix(uFogC+mix(vec3(0.10,0.035,0.11),vec3(0.05,0.025,0.065),uReal),uFogC,uDay); vec3 zen=uZen;
  vec3 col=mix(hor,zen,pow(clamp(h*1.5,0.0,1.0),mix(0.5,0.62,uDay)));
  col+=(vec3(0.38,0.08,0.26)*exp(-abs(h)*8.0)*0.38+vec3(0.0,0.25,0.35)*exp(-abs(h-0.08)*30.0)*0.18)*nt*(1.0-0.85*uReal);
  vec2 sp=dir.xz/(abs(h)+0.25)*70.0; float s=step(0.996,hash(floor(sp)));
  col+=s*0.7*smoothstep(0.08,0.4,h)*(1.0-uRain)*nt;
  vec3 md=normalize(vec3(-0.5,0.34,-0.75)); float dm=dot(dir,md);
  col+=vec3(0.85,0.9,1.0)*smoothstep(0.9993,0.9997,dm)*(1.0-uRain*0.8)*nt;
  col+=vec3(0.14,0.2,0.42)*pow(max(dm,0.0),50.0)*0.5*(1.0-uRain*0.6)*nt;
  // sun: disc, glow, and a warm band along the horizon at sunrise / sunset
  float ds=dot(dir,normalize(uSun)); vec3 sc=mix(vec3(1.0,0.96,0.86),vec3(1.0,0.6,0.28),uTw);
  float vis=(1.0-uRain*0.9);
  col+=sc*smoothstep(0.99935,0.99975,ds)*3.2*vis*step(-0.02,h+0.02*uDay);
  col+=sc*(pow(max(ds,0.0),18.0)*0.28+pow(max(ds,0.0),260.0)*0.9)*vis*uDay;
  col+=vec3(1.0,0.52,0.26)*uTw*exp(-abs(h)*5.5)*(0.2+0.8*pow(max(ds,0.0),2.0))*(1.0-uRain*0.7);
  col=mix(col,col+vec3(0.12,0.1,0.06),uDay*exp(-abs(h)*3.0)*0.35);       // haze near the horizon
  // clouds
  float cl=noise(dir.xz/(abs(h)+0.2)*3.0+uTime*0.01)*noise(dir.xz/(abs(h)+0.2)*7.0-uTime*0.015);
  vec3 nc=hor*0.8+vec3(0.03,0.02,0.05);
  vec3 dc=mix(mix(vec3(0.86,0.9,0.97),vec3(1.0,0.99,0.97),0.4+0.6*cl),vec3(0.5,0.53,0.58),clamp(uRain*1.2,0.0,1.0));
  dc=mix(dc,dc*vec3(1.0,0.82,0.7),uTw*0.8);
  float cov=mix(0.5+uRain,mix(0.95,1.5,uRain),uDay);
  col=mix(col,mix(nc,dc,uDay),clamp(cl*cov*smoothstep(-0.05,0.3,h),0.0,mix(0.85,0.92,uDay)));
  col+=vec3(0.4,0.45,0.75)*uFlash*0.5;
  oColor=vec4(col,1.0);
}`;
GLSL.brightFS = `#version 300 es
precision highp float;
in vec2 vUv; uniform sampler2D uTex; uniform vec2 uTexel; uniform float uThr; out vec4 o;
void main(){ vec3 c=(texture(uTex,vUv+uTexel*vec2(-0.5,-0.5)).rgb+texture(uTex,vUv+uTexel*vec2(0.5,-0.5)).rgb+texture(uTex,vUv+uTexel*vec2(-0.5,0.5)).rgb+texture(uTex,vUv+uTexel*vec2(0.5,0.5)).rgb)*0.25;
  float l=max(c.r,max(c.g,c.b)); float k=smoothstep(uThr,1.0,l); o=vec4(c*k*1.1,1.0); }`;
GLSL.blurFS = `#version 300 es
precision highp float;
in vec2 vUv; uniform sampler2D uTex; uniform vec2 uDir; out vec4 o;
void main(){ vec3 c=texture(uTex,vUv).rgb*0.2270270270;
  c+=texture(uTex,vUv+uDir*1.3846153846).rgb*0.3162162162; c+=texture(uTex,vUv-uDir*1.3846153846).rgb*0.3162162162;
  c+=texture(uTex,vUv+uDir*3.2307692308).rgb*0.0702702703; c+=texture(uTex,vUv-uDir*3.2307692308).rgb*0.0702702703; o=vec4(c,1.0); }`;
GLSL.compFS = `#version 300 es
precision highp float;
in vec2 vUv; uniform sampler2D uScene; uniform sampler2D uBloom; uniform vec4 uTint; uniform float uTime; uniform float uBloomK; uniform float uDay; uniform float uGamma; out vec4 o;
#ifdef ULTRA
uniform vec2 uStep;      // one screen pixel, in texture coordinates
#endif
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
void main(){
  vec2 d=vUv-0.5;
#ifdef ULTRA
  // contrast-adaptive sharpening instead of the lens fringe: edges get crisper, flat areas are left alone
  vec3 e=texture(uScene,vUv).rgb;
  vec3 p0=texture(uScene,vUv-vec2(0.0,uStep.y)).rgb, p1=texture(uScene,vUv-vec2(uStep.x,0.0)).rgb, p2=texture(uScene,vUv+vec2(uStep.x,0.0)).rgb, p3=texture(uScene,vUv+vec2(0.0,uStep.y)).rgb;
  vec3 mn=min(e,min(min(p0,p1),min(p2,p3))), mx=max(e,max(max(p0,p1),max(p2,p3)));
  vec3 w=sqrt(clamp(min(mn,1.0-mx)/max(mx,vec3(1e-4)),0.0,1.0))*-0.17;
  vec3 s=clamp(((p0+p1+p2+p3)*w+e)/(1.0+4.0*w),0.0,1.0);
  const float GRAIN=0.008;
#else
  float ca=0.0035*dot(d,d);
  vec3 s=vec3(texture(uScene,vUv+d*ca*2.0).r,texture(uScene,vUv).g,texture(uScene,vUv-d*ca*2.0).b);
  const float GRAIN=0.025;
#endif
  vec3 b=texture(uBloom,vUv).rgb;
  vec3 c=s+b*uBloomK;
  c=c/(1.0+c*0.16); c=pow(c,vec3(uGamma));
  float l=dot(c,vec3(0.299,0.587,0.114)); c=mix(vec3(l),c,1.2+0.26*uDay);
  vec3 k=clamp(c,0.0,1.0); c=mix(c,k*k*(3.0-2.0*k),0.28*uDay);      // daylight gets more punch
  c*=mix(vec3(0.97,0.99,1.05),vec3(1.03,1.0,0.95),uDay);
  float v=smoothstep(1.0,0.2,length(d*vec2(1.2,1.0))); c*=mix(mix(0.62,0.8,uDay),1.0,v);
  c=mix(c,uTint.rgb,uTint.a);
  c+=(hash(vUv*vec2(1920.0,1080.0)+uTime)-0.5)*GRAIN;
  o=vec4(c,1.0);
}`;

function compileShader(gl, type, src) {
  const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('Shader compile: ' + gl.getShaderInfoLog(s) + '\n' + src.split('\n').slice(0, 3).join('|'));
  return s;
}
function makeProgram(gl, vs, fs, names) {
  const p = gl.createProgram();
  gl.attachShader(p, compileShader(gl, gl.VERTEX_SHADER, vs)); gl.attachShader(p, compileShader(gl, gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('Program link: ' + gl.getProgramInfoLog(p));
  const u = {};
  for (const n of names) u[n] = gl.getUniformLocation(p, n);
  return { p, u };
}

/* ---------------------------- LIGHTING ---------------------------- */
class LightingEngine {
  constructor() { this.items = []; this.LP = new Float32Array(80); this.LC = new Float32Array(60); this.n = 0; }
  begin() { this.items.length = 0; }
  add(x, y, z, r, c, i) { this.items.push({ x, y, z, r, c, i, s: 0 }); }
  pack(fx, fz) {
    const it = this.items;
    for (const l of it) l.s = l.i * l.r / (140 + Math.hypot(l.x - fx, l.z - fz));
    it.sort((a, b) => b.s - a.s);
    this.LP.fill(0); this.LC.fill(0); this.n = Math.min(20, it.length);
    for (let k = 0; k < Math.min(20, it.length); k++) {
      const l = it[k];
      this.LP[k * 4] = l.x; this.LP[k * 4 + 1] = l.y; this.LP[k * 4 + 2] = l.z; this.LP[k * 4 + 3] = l.r;
      this.LC[k * 3] = l.c[0] * l.i; this.LC[k * 3 + 1] = l.c[1] * l.i; this.LC[k * 3 + 2] = l.c[2] * l.i;
    }
  }
}

/* ---------------------------- RENDERER ---------------------------- */
const LIT_UNIFORMS = ['uVP', 'uCam', 'uTime', 'uAmb', 'uWet', 'uFogD', 'uFogC', 'uFlash', 'uLP', 'uLC', 'uRefl', 'uRes', 'uReflK', 'uRain', 'uAmbG', 'uSunDir', 'uSunC', 'uDay', 'uNeonK', 'uWinK', 'uFocus', 'uReflAmt', 'uNL', 'uReal'];
const COMP_UNIFORMS = ['uScene', 'uBloom', 'uTint', 'uTime', 'uBloomK', 'uDay', 'uGamma'];
const SUN_UNIFORMS = ['uSunMap', 'uSunVP', 'uSunPx', 'uSunK'];
const sunShadowK = (E) => clamp((E.shadowK - 0.12) / 0.7, 0, 1);    // how strong true shadows are: none at night or under heavy cloud
const SUN_HALF = 1150;                                                    // half the width of the area that gets true shadows
const ultraSrc = (src) => src.replace('#version 300 es\n', '#version 300 es\n#define ULTRA\n');
const DEPTH_FS = `#version 300 es
precision mediump float;
void main(){}`;
const LC_WARM = [1, 0.8, 0.55], LC_CYAN = [0.15, 0.9, 1], LC_WHITE = [1, 0.97, 0.9], LC_RED = [1, 0.12, 0.2], LC_BLUE = [0.2, 0.4, 1], LC_MAG = [1, 0.1, 0.6], LC_VIO = [0.7, 0.2, 1], LC_GRN = [0.1, 1, 0.55], LC_AMB = [1, 0.7, 0.1], LC_ORG = [1, 0.5, 0.1];
const COLOR_CACHE = new Map();
function cachedRgb(h) { let c = COLOR_CACHE.get(h); if (!c) { c = h && h[0] === '#' && h.length === 7 ? hexRgb(h) : [1, 1, 1]; COLOR_CACHE.set(h, c); } return c; }
const TINT_KEY = { magenta: LC_MAG, violet: LC_VIO, cyan: LC_CYAN, amber: LC_AMB, orange: LC_ORG, red: LC_RED, blue: LC_BLUE, green: LC_GRN, white: LC_WHITE, warm: LC_WARM };

// view-frustum culling helpers (world-space AABB vs the 6 clip planes of a view-projection matrix)
function frustumPlanes(m, out) {
  out = out || new Float32Array(24);
  const row = (r) => [m[r], m[4 + r], m[8 + r], m[12 + r]], r0 = row(0), r1 = row(1), r2 = row(2), r3 = row(3);
  const set = (k, a, s) => { out[k] = r3[0] + s * a[0]; out[k + 1] = r3[1] + s * a[1]; out[k + 2] = r3[2] + s * a[2]; out[k + 3] = r3[3] + s * a[3]; };
  set(0, r0, 1); set(4, r0, -1); set(8, r1, 1); set(12, r1, -1); set(16, r2, 1); set(20, r2, -1);
  return out;
}
function boxInFrustum(P, x0, y0, z0, x1, y1, z1) {
  for (let k = 0; k < 24; k += 4) {
    const a = P[k], b = P[k + 1], c = P[k + 2], d = P[k + 3];
    if (a * (a > 0 ? x1 : x0) + b * (b > 0 ? y1 : y0) + c * (c > 0 ? z1 : z0) + d < 0) return false;   // even the most inside corner is outside
  }
  return true;
}
class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'default', preserveDrawingBuffer: false });
    if (!gl) throw new Error('WebGL2 is not available in this browser.');
    this.gl = gl;
    this.W = 0; this.H = 0; this.dpr = 1; this.pw = 0; this.ph = 0;
    this.q = { maxDpr: 1.5, scale: 1, msaa: 4, refl: true, dist: 2600, shadows: true };   // replaced by QualityManager
    // overlay 2D canvas for rain, prompts and floating text
    this.fxCanvas = document.createElement('canvas'); this.fxCanvas.id = 'fxCanvas';
    this.fxCanvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;';
    canvas.parentNode.insertBefore(this.fxCanvas, canvas.nextSibling);
    this.fx2 = this.fxCanvas.getContext('2d');
    this.lighting = new LightingEngine();
    const P = (vs, fs, names) => makeProgram(gl, vs, fs, names);
    this.pLit = P(GLSL.litVS, GLSL.litFS, LIT_UNIFORMS);
    this.pFx = P(GLSL.fxVS, GLSL.fxFS, ['uVP', 'uCam', 'uFogD', 'uAdd']);
    this.pPt = P(GLSL.ptVS, GLSL.ptFS, ['uVP', 'uPx', 'uCam', 'uFogD', 'uMaxPt']);
    this.pSky = P(GLSL.fsVS, GLSL.skyFS, ['uInvVP', 'uCam', 'uFogC', 'uTime', 'uFlash', 'uRain', 'uZen', 'uSun', 'uDay', 'uTw', 'uReal']);
    this.pBright = P(GLSL.fsVS, GLSL.brightFS, ['uTex', 'uTexel', 'uThr']);
    this.pBlur = P(GLSL.fsVS, GLSL.blurFS, ['uTex', 'uDir']);
    this.pComp = P(GLSL.fsVS, GLSL.compFS, COMP_UNIFORMS);
    this.emptyVao = gl.createVertexArray();
    this.actors = new Actors(this);
    // static world
    this.city = new CityMesh(window.__WORLD);
    this.chunkGL = this.city.chunks.map((m, k) => { const g = this.makeStatic(m); g.k = k; m.f = null; return g; }); this.lifeGL = new Map(); this.lifeVer = 0;
    // dynamic buffers
    this.dyn = new MeshBuf(LIT, 60000); this.dynGL = this.makeDyn('lit');
    this.fxA = new MeshBuf(FXS, 20000); this.fxAGL = this.makeDyn('fx');
    this.fxB = new MeshBuf(FXS, 20000); this.fxBGL = this.makeDyn('fx');
    this.ptA = new MeshBuf(8, 4000); this.ptAGL = this.makeDyn('pt');
    this.ptB = new MeshBuf(8, 8000); this.ptBGL = this.makeDyn('pt');
    this.heliTpl = buildHeliTemplate();
    this.skids = new Float32Array(4000 * 5); this.skidN = 0; this.skidHead = 0;
    this.rain = [];
    for (let i = 0; i < 170; i++) this.rain.push({ x: Math.random(), y: Math.random(), s: 0.7 + Math.random() * 0.6, l: 10 + Math.random() * 16 });
    this.hasView = false; this.eye = [0, 0, 0]; this.fwd = [1, 0, 0]; this.vp = null; this.invVP = null;
    this.frame = 0;
    this.resize();
  }

  // hide or bring back one breakable object inside whichever buffers already hold it
  propMesh(p, on) {
    const gl = this.gl;
    const put = (m, rg, far) => {
      if (!m || !m.buf || !rg || !rg[1]) return;
      const data = new MeshBuf(LIT, rg[1]);
      if (on) p.draw(data, far);
      else { data.reserve(rg[1]); collapseVerts(data.f, 0, rg[1], p); data.n = rg[1]; }
      gl.bindBuffer(gl.ARRAY_BUFFER, m.buf);
      gl.bufferSubData(gl.ARRAY_BUFFER, rg[0] * LIT * 4, data.f.subarray(0, rg[1] * LIT));
    };
    if (p.mesh === 'static') put(this.chunkGL[p.k], p.range, false);
    else for (const far of [0, 1]) { const m = this.lifeGL.get(p.k * 2 + far); if (m && m.ranges) put(m, m.ranges.get(p), far); }
    if (this.sun) this.sun.key = '';                 // its shadow goes too
  }

  makeStatic(m) {
    const gl = this.gl, vao = gl.createVertexArray(), buf = gl.createBuffer();
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, m.f.subarray(0, m.n * LIT), gl.STATIC_DRAW);
    this.litAttribs();
    // exact world-space bounds of this chunk's geometry, for frustum culling
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    for (let i = 0, f = m.f; i < m.n; i++) { const k = i * LIT, x = f[k], y = f[k + 1], z = f[k + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; }
    return { vao, buf, n: m.n, bb: m.n ? [x0 - 12, y0 - 12, z0 - 12, x1 + 12, y1 + 12, z1 + 12] : null };
  }
  litAttribs() {
    const gl = this.gl, S = 48;
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, S, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, S, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 3, gl.FLOAT, false, S, 24);
    gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 1, gl.FLOAT, false, S, 36);
    gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 2, gl.FLOAT, false, S, 40);
  }
  makeDyn(kind) {
    const gl = this.gl, vao = gl.createVertexArray(), buf = gl.createBuffer();
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    if (kind === 'lit') this.litAttribs();
    else if (kind === 'fx') { gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 28, 12); }
    else { gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 32, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 32, 12); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 32, 16); }
    return { vao, buf };
  }
  mkTex(w, h) {
    const gl = this.gl, t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }
  get INV_DEPTH() { return this._invD || (this._invD = [this.gl.DEPTH_ATTACHMENT]); }
  get INV_COLOR() { return this._invC || (this._invC = [this.gl.COLOR_ATTACHMENT0]); }
  mkFbo(tex) {
    const gl = this.gl, f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return f;
  }
  resize() {
    const gl = this.gl;
    this.W = Math.max(2, window.innerWidth); this.H = Math.max(2, window.innerHeight);
    const screenDpr = window.devicePixelRatio || 1;
    this.dpr = Math.min(screenDpr, this.q.maxDpr) * this.q.scale;
    if (this.q.ultra) {                  // the screen's own pixels, and twice as many as needed on ordinary screens
      const full = Math.min(Math.max(Math.min(screenDpr, this.q.maxDpr), this.q.minDpr), Math.sqrt(this.q.maxPixels / (this.W * this.H)));
      this.dpr = Math.max(Math.min(screenDpr, 1.5), full * (this.q.res || 1));      // never below what HIGH draws
    }
    this.useVariant();
    this.pw = Math.floor(this.W * this.dpr); this.ph = Math.floor(this.H * this.dpr);
    this.canvas.width = this.pw; this.canvas.height = this.ph;
    this.fxCanvas.width = this.pw; this.fxCanvas.height = this.ph;
    // multisampled scene target
    const samples = Math.min(this.q.msaa, gl.getParameter(gl.MAX_SAMPLES) || 0);
    if (this.msFbo) { gl.deleteFramebuffer(this.msFbo); gl.deleteRenderbuffer(this.msColor); gl.deleteRenderbuffer(this.msDepth); gl.deleteFramebuffer(this.sceneFbo); gl.deleteTexture(this.sceneTex); gl.deleteFramebuffer(this.bloomFboA); gl.deleteFramebuffer(this.bloomFboB); gl.deleteTexture(this.bloomA); gl.deleteTexture(this.bloomB); }
    this.msColor = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, this.msColor); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.RGBA8, this.pw, this.ph);
    this.msDepth = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, this.msDepth); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, this.pw, this.ph);
    this.msFbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.msFbo);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, this.msColor); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.msDepth);
    this.sceneTex = this.mkTex(this.pw, this.ph); this.sceneFbo = this.mkFbo(this.sceneTex);
    // planar reflection target (half resolution)
    if (this.reflFbo) { gl.deleteFramebuffer(this.reflFbo); gl.deleteTexture(this.reflTex); gl.deleteRenderbuffer(this.reflDepth); }
    this.rw = Math.max(2, Math.floor(this.pw * (this.q.reflScale || 0.5))); this.rh = Math.max(2, Math.floor(this.ph * (this.q.reflScale || 0.5)));
    this.reflTex = this.mkTex(this.rw, this.rh); this.reflFbo = this.mkFbo(this.reflTex);
    this.reflDepth = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, this.reflDepth); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, this.rw, this.rh);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.reflFbo); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.reflDepth);
    if (!this.dummyTex) { this.dummyTex = this.mkTex(1, 1); }
    const bs = this.q.ultra ? Math.min(1, 1.5 / this.dpr) : 1;     // keep the glow the same size on screen
    this.bw = Math.max(2, Math.floor(this.pw * bs) >> 2); this.bh = Math.max(2, Math.floor(this.ph * bs) >> 2);
    this.bloomA = this.mkTex(this.bw, this.bh); this.bloomFboA = this.mkFbo(this.bloomA);
    this.bloomB = this.mkTex(this.bw, this.bh); this.bloomFboB = this.mkFbo(this.bloomB);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  // ULTRA uses its own builds of the city, model and final-image shaders; every other level keeps the standard ones
  useVariant() {
    const gl = this.gl, ultra = !!this.q.ultra;
    this.actors.detail = this.q.actorDetail || 1;
    if (!this.std) this.std = { lit: this.pLit, comp: this.pComp, actor: this.actors.prog };
    if (ultra && !this.ultra) {
      this.ultra = {
        lit: makeProgram(gl, GLSL.litVS, ultraSrc(GLSL.litFS), LIT_UNIFORMS.concat(SUN_UNIFORMS)),
        comp: makeProgram(gl, GLSL.fsVS, ultraSrc(GLSL.compFS), COMP_UNIFORMS.concat('uStep')),
        actor: makeProgram(gl, GLSL.actorVS, ultraSrc(GLSL.actorFS), ACTOR_UNIFORMS.concat(SUN_UNIFORMS)),
        depthLit: makeProgram(gl, GLSL.litVS, DEPTH_FS, ['uVP']),
        depthActor: makeProgram(gl, GLSL.actorVS, DEPTH_FS, ['uVP', 'uB'])
      };
    }
    const set = ultra ? this.ultra : this.std;
    this.pLit = set.lit; this.pComp = set.comp; this.actors.prog = set.actor;
    // the shadow map only exists while it's in use
    const want = ultra ? Math.min(this.q.sunMap, gl.getParameter(gl.MAX_TEXTURE_SIZE)) : 0;
    if (this.sun && this.sun.size !== want) { for (const m of [this.sun.city, this.sun.all]) { gl.deleteFramebuffer(m.fbo); gl.deleteTexture(m.tex); } this.sun = null; }
    if (want && !this.sun) {
      // two maps: the city's shadows, redrawn only now and then, and a copy with today's people and vehicles added
      const make = () => {
        const tex = gl.createTexture(); gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, want, want);
        for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
        const fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tex, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
        gl.bindTexture(gl.TEXTURE_2D, null);
        return { tex, fbo };
      };
      this.sun = { city: make(), all: make(), size: want, vp: null, key: '', ver: -1, at: 0, planes: new Float32Array(24) };
      gl.activeTexture(gl.TEXTURE0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
  }

  // false if the graphics card could not provide the buffers (too little memory)
  buffersOk() {
    const gl = this.gl;
    const ok = [this.msFbo, this.sun && this.sun.city.fbo, this.sun && this.sun.all.fbo].every((f) => { if (!f) return true; gl.bindFramebuffer(gl.FRAMEBUFFER, f); return gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE; });
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return ok && gl.getError() !== gl.OUT_OF_MEMORY;
  }

  // Shadows as seen from the sun. The city barely changes, so its shadows are kept and redrawn only when the
  // window over the ground moves on, the sun has crept or new street furniture appears; only the people and
  // vehicles are drawn every frame.
  sunPass(env) {
    const gl = this.gl, S = this.sun, sd = env.E.sunDir;
    this.sunK = 0.92 * sunShadowK(env.E);
    if (this.sunK < 0.03) {          // the moon's shadows only darkened the night, so there are none
      this.sunK = 0; S.key = ''; S.dir = null; S.vp = S.vp || new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
      gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, S.all.tex); gl.activeTexture(gl.TEXTURE0);
      return;
    }
    const hold = (v) => Math.round(v * 250) / 250;                                   // the sun moves in small steps
    let dx = hold(sd[0]), dy = hold(sd[1]), dz = hold(sd[2]); const dl = Math.hypot(dx, dy, dz) || 1; dx /= dl; dy /= dl; dz /= dl;
    const D = S.dir;          // keep the direction already drawn for a little while, unless the sun has jumped
    if (D && this.frame - S.at < 30 && Math.abs(dx - D[0]) + Math.abs(dy - D[1]) + Math.abs(dz - D[2]) < 0.05) { dx = D[0]; dy = D[1]; dz = D[2]; }
    const cx = env.fx0 + env.cyw * 500, cz = env.fz0 + env.syw * 500;                // a little ahead of the camera
    let rx = -dy, ry = dx; const rl = Math.hypot(rx, ry) || 1; rx /= rl; ry /= rl;  // (0,0,1) x sun
    const ux = -dz * ry, uy = dz * rx, uz = dx * ry - dy * rx;                      // sun x right
    const t = 2 * SUN_HALF / S.size, G = t * Math.round(256 / t);                   // whole texels, so edges never crawl
    const a = cx * rx, b = cx * ux + cz * uz, ia = Math.round(a / G), ib = Math.round(b / G), ic = Math.round((cx * dx + cz * dz) / 800);
    const key = ia + ',' + ib + ',' + ic + ',' + dx + ',' + dy + ',' + dz;
    const redraw = key !== S.key || (this.lifeVer !== S.ver && this.frame - S.at >= 12) || this.frame - S.at >= 90;
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, null); gl.activeTexture(gl.TEXTURE0);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.disable(gl.BLEND); gl.clearDepth(1);
    gl.viewport(0, 0, S.size, S.size); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2);
    if (redraw) {
      S.key = key; S.dir = [dx, dy, dz]; S.ver = this.lifeVer; S.at = this.frame;
      const da = ia * G - a, db = ib * G - b, c = [cx + rx * da + ux * db, ry * da + uy * db, cz + uz * db];
      const view = M4.lookAt(c[0] + dx * 2000, c[1] + dy * 2000, c[2] + dz * 2000, c[0], c[1], c[2], 0, 0, 1);
      const proj = new Float32Array(16); proj[0] = proj[5] = 1 / SUN_HALF; proj[10] = -2 / 3999; proj[14] = -4001 / 3999; proj[15] = 1;
      S.vp = M4.mul(proj, view);
      frustumPlanes(S.vp, S.planes);
      gl.bindFramebuffer(gl.FRAMEBUFFER, S.city.fbo); gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.useProgram(this.ultra.depthLit.p); gl.uniformMatrix4fv(this.ultra.depthLit.u.uVP, false, S.vp);
      const P = S.planes;
      for (let k = 0; k < this.chunkGL.length; k++) {
        const ch = this.chunkGL[k], bb = ch.bb; if (!ch.n || !bb || !boxInFrustum(P, bb[0], bb[1], bb[2], bb[3], bb[4], bb[5])) continue;
        gl.bindVertexArray(ch.vao); gl.drawArrays(gl.TRIANGLES, 0, ch.n);
        const m = this.lifeGL.get(ch.k * 2) || this.lifeGL.get(ch.k * 2 + 1);        // trees, lamp posts, street furniture
        if (m && m.n) { m.used = this.frame; gl.bindVertexArray(m.vao); gl.drawArrays(gl.TRIANGLES, 0, m.n); }
      }
    }
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, S.city.fbo); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, S.all.fbo);
    gl.blitFramebuffer(0, 0, S.size, S.size, 0, 0, S.size, S.size, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, S.all.fbo);
    gl.useProgram(this.ultra.depthLit.p); gl.uniformMatrix4fv(this.ultra.depthLit.u.uVP, false, S.vp);
    this.drawRaw(this.dyn, this.dynGL, gl.TRIANGLES);
    this.actors.drawShadow(this.ultra.depthActor, S.vp, S.planes);
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, S.all.tex); gl.activeTexture(gl.TEXTURE0);
  }
  // tell a program that is in use where the shadows are
  sunUniforms(U, on) {
    const gl = this.gl;
    gl.uniform1i(U.uSunMap, 3); gl.uniformMatrix4fv(U.uSunVP, false, this.sun.vp); gl.uniform2f(U.uSunPx, 1 / this.sun.size, 0.00012); gl.uniform1f(U.uSunK, on ? this.sunK : 0);
  }

  paintSkid(x0, z0, x1, z1) {
    const o = this.skidHead * 5, w = window.__WORLD;
    this.skids[o] = x0; this.skids[o + 1] = z0; this.skids[o + 2] = x1; this.skids[o + 3] = z1;
    this.skids[o + 4] = w.isOnRoad(x1, z1) && this.roadSurface(x1, z1) ? 0.45 : 2.95;
    this.skidHead = (this.skidHead + 1) % 4000; this.skidN = Math.min(4000, this.skidN + 1);
  }
  roadSurface(x, z) {
    for (const c of AVENUE_COORDS) if (Math.abs(x - c) < 50 || Math.abs(z - c) < 50) return true;
    return x < INNER_MIN || x > INNER_MAX || z < INNER_MIN || z > INNER_MAX;
  }
  groundY(x, z) {
    if (this.roadSurface(x, z)) return 0;
    return window.__WORLD.isInAlley(x, z, 0) ? 2.9 : 2.5;
  }

  /* ----- camera projection helpers ----- */
  project(x, y, z) {
    if (!this.vp) return { x: -9999, y: -9999, vis: false, w: -1 };
    const m = this.vp;
    const cx = m[0] * x + m[4] * y + m[8] * z + m[12], cy = m[1] * x + m[5] * y + m[9] * z + m[13], cw = m[3] * x + m[7] * y + m[11] * z + m[15];
    if (cw <= 0.01) return { x: -9999, y: -9999, vis: false, w: cw };
    const nx = cx / cw, ny = cy / cw;
    return { x: (nx * 0.5 + 0.5) * this.W, y: (0.5 - ny * 0.5) * this.H, vis: Math.abs(nx) < 1.15 && Math.abs(ny) < 1.15, w: cw };
  }
  unproject(px, py, planeY) {
    if (!this.invVP) return null;
    const nx = px / this.W * 2 - 1, ny = 1 - py / this.H * 2, m = this.invVP;
    const un = (z) => { const x = m[0] * nx + m[4] * ny + m[8] * z + m[12], y = m[1] * nx + m[5] * ny + m[9] * z + m[13], zz = m[2] * nx + m[6] * ny + m[10] * z + m[14], w = m[3] * nx + m[7] * ny + m[11] * z + m[15]; return [x / w, y / w, zz / w]; };
    const a = un(-1), b = un(1), dy = b[1] - a[1];
    if (Math.abs(dy) < 1e-6) return null;
    const t = (planeY - a[1]) / dy;
    if (t < 0) return null;
    return { x: a[0] + (b[0] - a[0]) * t, z: a[2] + (b[2] - a[2]) * t };
  }

  /* ----- light collection ----- */
  collectLights(g) {
    const L = this.lighting, cam = g.cam, fx = cam.x, fz = cam.y, world = g.world, tm = g.time;
    L.begin();
    const E = this.E, lampK = E.lampK, shopK = 1 - 0.8 * E.day, headK = 1 - 0.82 * E.day;
    const near = (x, z, r) => Math.abs(x - fx) < r && Math.abs(z - fz) < r;
    const lamps = world.lamps;
    for (let i = 0; i < lamps.length; i++) { const l = lamps[i]; if (lampK > 0.08 && !l.off && near(l.x, l.y, 1300)) L.add(l.x, 50, l.y, 300, i % 3 === 0 && Settings.look === 'neon' ? LC_CYAN : LC_WARM, 0.9 * lampK); }
    for (const p of world.chopShops) if (near(p.x, p.y, 1500)) L.add(p.x, 34, p.y, 330, LC_MAG, 1.15 * shopK);
    for (const p of world.blackMarkets) if (near(p.x, p.y, 1500)) L.add(p.x, 34, p.y, 290, LC_VIO, 1.15 * shopK);
    for (const p of world.safehouses) if (near(p.x, p.y, 1500)) L.add(p.x, 30, p.y, 300, LC_GRN, 0.95 * shopK);
    if (g.street) g.street.lights(L, near, E);
    for (const m of g.missions.markers) if (near(m.x, m.y, 1500)) L.add(m.x, 36, m.y, Math.min(420, m.r + 220), TINT_KEY[m.color === '#ff2a4b' ? 'red' : m.color === '#ffbe00' ? 'amber' : m.color === '#00ff88' ? 'green' : m.color === '#ff007f' ? 'magenta' : 'cyan'], 0.95);
    for (const v of g.vehicles) {
      if (!near(v.x, v.y, 1400)) continue;
      const fxv = Math.cos(v.angle), fzv = Math.sin(v.angle), pl = v === g.player.inVehicle || v === g.attractCar;
      if (v.destroyed) { if (v.wreckAge < 14) L.add(v.x, 18, v.y, 150, LC_ORG, 0.8); continue; }
      const gy = (v.vgy || 0);
      L.add(v.x + fxv * 85, gy + 14, v.y + fzv * 85, pl ? 320 : 230, LC_WHITE, (pl ? 1.25 : 0.85) * headK);
      if (pl) L.add(v.x + fxv * 170, gy + 18, v.y + fzv * 170, 300, LC_WHITE, 0.9 * headK);
      L.add(v.x, gy + 8, v.y, 100, cachedRgb(v.accent), 0.7 * E.nightK);
      if (v.brake > 0 || pl) L.add(v.x - fxv * 40, gy + 12, v.y - fzv * 40, 90, LC_RED, v.brake > 0 ? 1.1 : 0.4);
      if (v.sirenOn) { const ph = Math.floor(tm * 8 + v.id) % 2; L.add(v.x, 38, v.y, 320, ph ? LC_RED : LC_BLUE, 1.3); }
      if (v.nitroActive && v.nitro > 0 && v.throttle > 0) L.add(v.x - fxv * 50, 10, v.y - fzv * 50, 160, LC_CYAN, 1.2);
    }
    for (const f of g.flashes) L.add(f.x, 32, f.y, f.r * 1.4, TINT_KEY[f.key] || LC_ORG, clamp(f.life / f.max, 0, 1) * 1.7);
    for (const b of g.bullets) if (near(b.x, b.y, 1000)) L.add(b.x, 14, b.y, 110, b.owner === 'cop' ? LC_RED : (b.kind === 'emp' ? LC_VIO : (b.kind === 'grenade' ? LC_AMB : LC_MAG)), 1);
    for (const m of g.police.missiles) L.add(m.x, 20, m.y, 160, LC_ORG, 1.2);
    for (const lz of world.lasers) if (lz.active && near(lz.x1, lz.y1, 900)) L.add((lz.x1 + lz.x2) / 2, 14, (lz.y1 + lz.y2) / 2, 150, LC_RED, 1.1);
    const h = g.police.heli;
    if (h) L.add(h.lx, 40, h.ly, 300, LC_WHITE, h.disabled > 0 || h.leaving ? 0.15 : 1.5);
    let n = 0;
    for (const pr of g.particles.list) { if (pr.kind === 'fire' && pr.size > 6 && n < 5 && near(pr.x, pr.y, 900)) { L.add(pr.x, 20, pr.y, 130, LC_ORG, 0.9 * clamp(pr.life / pr.max, 0, 1)); n++; } }
    const pl = g.player;
    if (!pl.inVehicle && !pl.dead && g.state !== 'attract') L.add(pl.x, 30, pl.y, 150, LC_WHITE, 0.55 * E.nightK);
    if (g.police.wantedLevel > 0 && g.police.losActive) { const ph = Math.floor(tm * 4) % 2; L.add(pl.pos.x, 40, pl.pos.y, 220, ph ? LC_RED : LC_BLUE, 0.4); }
  }

  /* ----- per-frame dynamic geometry ----- */
  addPt(buf, x, y, z, size, c, a) {
    buf.reserve(1);
    const f = buf.f, o = buf.n * 8;
    f[o] = x; f[o + 1] = y; f[o + 2] = z; f[o + 3] = size; f[o + 4] = c[0]; f[o + 5] = c[1]; f[o + 6] = c[2]; f[o + 7] = a;
    buf.n++;
  }
  // walk-cycle phase driven by distance actually covered, so feet don't skate
  gait(o, x, y, sp) {
    const d = o._gx === undefined ? 0 : Math.hypot(x - o._gx, y - o._gy);
    o._gx = x; o._gy = y;
    if (d < 45) o._ph = (o._ph || 0) + d * (sp > 0.55 ? 0.2 : 0.34);
    return o._ph || 0;
  }
  queueVehicle(g, v, xf, y) {
    const kind = v.specId, tm = g.time, dead = v.destroyed, pal = this.vpal || (this.vpal = new Float32Array(48));
    const set = (i, c) => { pal[i * 3] = c[0]; pal[i * 3 + 1] = c[1]; pal[i * 3 + 2] = c[2]; };
    const [p1, p2] = vehiclePaint(v);
    const ph = Math.floor(tm * 8 + v.id) % 2, lit = v.sirenOn && !dead;
    [p1, p2, [0.075, 0.1, 0.13], [0.74, 0.76, 0.8], [0.035, 0.035, 0.04], [0.045, 0.047, 0.055],
      dead ? [0.05, 0.05, 0.05] : [1.0, 0.96, 0.86], dead ? [0.08, 0.02, 0.02] : [0.95, 0.05, 0.07],
      lit ? (ph ? [1, 0.08, 0.12] : [0.14, 0.02, 0.03]) : [0.22, 0.03, 0.05], lit ? (ph ? [0.03, 0.05, 0.18] : [0.15, 0.38, 1]) : [0.04, 0.07, 0.28],
      [0.66, 0.68, 0.72], [0.2, 0.22, 0.13], [0.82, 0.82, 0.78], dead ? [0.1, 0.06, 0.02] : [1, 0.55, 0.08], [0.11, 0.075, 0.055], dead ? [0.1, 0.08, 0.03] : [1, 0.75, 0.2]].forEach((c, i) => set(i, c));
    const R = (CarModels.wheels[kind] && CarModels.wheels[kind][0] && CarModels.wheels[kind][0][2]) || 5;
    v.spin = ((v.spin || 0) + clamp((v.forwardSpeed || 0) / R, -17, 17) * g.realDt) % 6.2832;   // capped so spokes never strobe backwards
    const e = this.actors.vehicle(kind, xf, { x: v.x, y, z: v.y, pal, steer: (v.steer || 0) * 0.5, spin: v.spin, turret: (v.turretWorld === undefined ? v.angle : v.turretWorld) - v.angle });
    e.brake = !dead && v.brake > 0.05 ? 1 : 0; e.hit = v.hitFlash > 0 ? 0.35 : 0; e.cloth = 2.2;
    // somebody has to be riding a bike
    if (v.spec.bike && !dead && v.driver) {
      const ride = kind === 'chopper' ? 'chopper' : kind === 'scooter' ? 'scooter' : 'sport';
      const root = xfMul(xf, xfFrom(0, 0, 0, kind === 'scooter' ? -3.4 : -4.0, 0, 0));
      const me = v.driver === 'player';
      v.riderKey = v.riderKey || { id: v.id * 977 + 3 };
      const st = me ? this.actors.styleOf(g.player, PLAYER_LOOK, 'player') : this.actors.styleOf(v.riderKey, makePedLook(), '');
      this.actors.person({ x: v.x, y, z: v.y, yaw: v.angle, h: 21, ride, seat: kind === 'chopper' ? 0.45 : kind === 'scooter' ? 0.545 : 0.555, root, bighead: g.bigHead }, st, 0);
    }
  }
  buildDynamic(g) {
    const cam = g.cam, fx = cam.x, fz = cam.y, world = g.world, tm = g.time, D = this.dyn, A = this.fxA, B = this.fxB, PA = this.ptA, PB = this.ptB;
    const within = (x, z, r) => Math.abs(x - fx) < r && Math.abs(z - fz) < r;
    const E = this.E, ex0 = this.eye[0], ez0 = this.eye[2], fwx = this.fwd[0], fwz = this.fwd[2];
    const seen = (x, z, r) => within(x, z, r) && ((x - ex0) * fwx + (z - ez0) * fwz) > -260;
    // ----- skid decals
    for (let i = 0; i < this.skidN; i++) {
      const o = i * 5, x0 = this.skids[o], z0 = this.skids[o + 1], x1 = this.skids[o + 2], z1 = this.skids[o + 3], y = this.skids[o + 4];
      if (Math.abs(x1 - fx) > 1700 || Math.abs(z1 - fz) > 1700) continue;
      const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz) || 1, nx = -dz / l, nz = dx / l;
      fxQuad(A, [x0 + nx * 3.4, y, z0 + nz * 3.4], [x1 + nx * 3.4, y, z1 + nz * 3.4], [x1 - nx * 3.4, y, z1 - nz * 3.4], [x0 - nx * 3.4, y, z0 - nz * 3.4], [0.0, 0.9, 1.0, 0.05]);
      fxQuad(A, [x0 + nx * 1.9, y + 0.05, z0 + nz * 1.9], [x1 + nx * 1.9, y + 0.05, z1 + nz * 1.9], [x1 - nx * 1.9, y + 0.05, z1 - nz * 1.9], [x0 - nx * 1.9, y + 0.05, z0 - nz * 1.9], [0.0, 0.0, 0.01, 0.55]);
    }
    // ----- vehicles
    for (const v of g.vehicles) {
      if (!seen(v.x, v.y, 1900) && v !== g.player.inVehicle) continue;
      const spec = v.spec, dead = v.destroyed;
      const tgtY = v.sunk ? -7 : this.groundY(v.x, v.y);
      v.vgy = v.vgy === undefined ? tgtY : v.vgy + (tgtY - v.vgy) * 0.35;
      const fsp = v.forwardSpeed || 0;
      // body roll follows real lateral load (outward lean in corners), pitch follows real longitudinal accel
      const trR = clamp(-(v.latAcc || 0) * 0.000085 + (v.lateralSpeed || 0) * 0.0003, -0.12, 0.12);
      const trP = clamp((v.lonAcc || 0) * 0.00016, -0.05, 0.035);
      v.visR = (v.visR || 0) + (trR - (v.visR || 0)) * 0.14; v.visP = (v.visP || 0) + (trP - (v.visP || 0)) * 0.12;
      let lift = 0, airPitch = 0;
      if (v.airTimer > 0) { lift = (v.airScale - 1) / 0.35 * 70; airPitch = Math.cos(Math.PI * clamp(1 - v.airTimer / 1.15, 0, 1)) * -0.14; }
      const kind = v.specId;
      const bike = !!spec.bike, lean = bike ? clamp(v.steer * clamp(Math.abs(fsp) / 500, 0, 1) * -0.5 + (v.visR || 0) * 2, -0.7, 0.7) : v.visR;
      const xf = xfFrom(v.angle, v.visP + airPitch + (dead ? 0.03 : 0), lean, v.x, v.vgy + lift, v.y);
      this.queueVehicle(g, v, xf, v.vgy + lift);
      const L = spec.width / 2, Wd = spec.length / 2, cy0 = v.vgy;
      // blob shadow
      if (v.airTimer > 0 || !dead || true) {
        const sh = 1 - Math.min(0.6, lift / 140);
        const sk = this.q.ultra ? 0 : E.shadowK, soft = this.q.ultra ? 1 - 0.45 * sunShadowK(E) : 1;   // ULTRA casts true shadows: keep only the contact patch
        const sox = -E.sun[0] * 9 * sk, soz = -E.sun[2] * 9 * sk;   // shadow slides away from the sun
        fxGroundRect(A, v.x + sox, v.y + soz, cy0 + 0.5, L + 5, Wd + 5, v.angle, [0, 0, 0.02, 0.28 * sh * soft * (1 - 0.25 * E.day)]);
        fxGroundRect(A, v.x + sox * 0.5, v.y + soz * 0.5, cy0 + 0.55, L + 1, Wd + 1, v.angle, [0, 0, 0.02, 0.38 * sh * soft]);
      }
      if (dead) continue;
      // neon underglow pool (the NEON NIGHTS look; your own garage kit works in both)
      const ac = cachedRgb(v.accent);
      if (E.nightK > 0.05 && Settings.look === 'neon') fxDisc(B, v.x, v.y, cy0 + 0.7 + lift * 0.02, Math.max(L, Wd) * 1.15, 14, [ac[0], ac[1], ac[2], 0.38 * E.nightK], [ac[0], ac[1], ac[2], 0]);
      const fxv = Math.cos(v.angle), fzv = Math.sin(v.angle), rx = -fzv, rz = fxv, hy = v.vgy + lift + (kind === 'mule' ? 12 : 6.2);
      for (const s of (bike ? [0] : [-1, 1])) {
        this.addPt(PB, v.x + fxv * (L - 1) + rx * s * Wd * 0.55, hy, v.y + fzv * (L - 1) + rz * s * Wd * 0.55, bike ? 14 : 17, [1, 0.97, 0.9], 0.6 * (1 - 0.8 * E.day));
        this.addPt(PB, v.x - fxv * (L - 1) + rx * s * Wd * 0.6, hy + 1.5, v.y - fzv * (L - 1) + rz * s * Wd * 0.6, v.brake > 0 ? 28 : 14, [1, 0.1, 0.18], (v.brake > 0 ? 0.9 : 0.5) * (1 - 0.35 * E.day));
      }
      if (v.lightFlash > 0 && Math.floor(tm * 6) % 2 === 0) this.addPt(PB, v.x + fxv * L, hy, v.y + fzv * L, 90, [0, 0.9, 1], 0.9);
      if (spec.siren && v.sirenOn) {
        const ph = Math.floor(tm * 8 + v.id) % 2, ry = (CAR_SPECS[kind] ? CAR_SPECS[kind].roof : 18) + 1.5;
        this.addPt(PB, v.x, ry + lift + v.vgy + 3, v.y, 70, ph ? [1, 0.1, 0.2] : [0.15, 0.35, 1], 0.95);
      }
      if (v.disabled > 0 || v.tiresPopped > 0) { if (Math.random() < 0.3) this.addPt(PB, v.x + (Math.random() - 0.5) * 30, 12, v.y + (Math.random() - 0.5) * 18, 24, [0.7, 0.3, 1], 0.9); }
    }
    // ----- sun shadows: each nearby building casts the convex hull of its footprint swept along the shadow direction
    if (E.shadowK > 0.02 && this.q.shadows && !this.q.ultra) {
      const hx = -E.sun[0], hz = -E.sun[2], hl = Math.hypot(hx, hz) || 1, cot = hl / Math.max(0.22, E.sun[1]), dx = hx / hl, dz = hz / hl;
      const col = [0.015, 0.025, 0.07, 0.4 * E.shadowK], sy = 2.75;
      for (const b of world.spatial.queryRect(fx - 1300, fz - 1300, 2600, 2600)) {
        if (b.type !== 'building' || !b.height || b.height < 16) continue;
        const len = Math.min(420, b.height * cot), ox = dx * len, oz = dz * len;
        if (!seen(b.x + b.w / 2, b.y + b.h / 2, 700 + len)) continue;
        const x0 = b.x, z0 = b.y, x1 = b.x + b.w, z1 = b.y + b.h;
        const pts = [[x0, z0], [x1, z0], [x1, z1], [x0, z1], [x0 + ox, z0 + oz], [x1 + ox, z0 + oz], [x1 + ox, z1 + oz], [x0 + ox, z1 + oz]];
        pts.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
        const cr = (o, a, c) => (a[0] - o[0]) * (c[1] - o[1]) - (a[1] - o[1]) * (c[0] - o[0]), lo = [], up = [];
        for (const p of pts) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
        for (let i = pts.length - 1; i >= 0; i--) { const p = pts[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
        lo.pop(); up.pop(); const H = lo.concat(up);
        for (let i = 1; i < H.length - 1; i++) fxQuad(A, [H[0][0], sy, H[0][1]], [H[i][0], sy, H[i][1]], [H[i + 1][0], sy, H[i + 1][1]], [H[i + 1][0], sy, H[i + 1][1]], col);
      }
    }
    // ----- data shards: spinning crystals with a soft beacon
    if (g.birds) g.birds.draw(D, seen);
    if (g.world.props) g.world.props.draw(D, seen);
    if (g.shards && g.state !== 'attract') for (const s of g.shards.list) {
      if (g.shards.got.has(s.id) || !seen(s.x, s.y, 1500)) continue;
      const gy = this.groundY(s.x, s.y) + 13 + Math.sin(tm * 2.2 + s.id) * 2.5, sp = tm * 1.8 + s.id;
      const C = [0.75, 0.35, 1], C2 = [0.45, 0.9, 1];
      boxL(D, xfFrom(sp, 0.62, 0.62, s.x, gy, s.y), 0, 0, 0, 3.6, 3.6, 3.6, C, 2);
      boxL(D, xfFrom(-sp * 1.3, 0.3, 0.9, s.x, gy, s.y), 0, 0, 0, 2.2, 2.2, 2.2, C2, 2);
      this.addPt(PB, s.x, gy, s.y, 46, C, 0.75);
      fxBeam(B, s.x, s.y, gy - 10, gy + 140, 2.2, 6, [C[0], C[1], C[2], 0.35], [C[0], C[1], C[2], 0]);
      if (E.day > 0.05) fxBeam(A, s.x, s.y, gy - 10, gy + 120, 2, 6, [C[0], C[1], C[2], 0.35 * E.day], [C[0], C[1], C[2], 0]);
      fxRing(B, s.x, s.y, this.groundY(s.x, s.y) + 0.6, 10, 13, 20, [C[0], C[1], C[2], 0.5]);
    }
    // ----- humans
    const pl = g.player;
    if (!pl.inVehicle && !pl.dead && g.state !== 'attract') {
      const spd = Math.hypot(pl.vx, pl.vy), gy = pl.swimming ? -6 : this.groundY(pl.x, pl.y);
      pl.vgy = pl.vgy === undefined ? gy : pl.vgy + (gy - pl.vgy) * 0.35;
      const wp = WEAPONS[pl.cur], melee = wp.type === 'melee';
      for (const a of pl.afterimages) this.addPt(PB, a.x, 14, a.y, 38, [0, 0.9, 1], clamp(a.life / 0.4, 0, 1) * 0.55);
      pl.bodyYaw = pl.bodyYaw === undefined ? pl.aim : pl.bodyYaw;
      const trigger = Input.mouseDown || Input.fireBtn || Input.aimStick;
      pl.aimT = trigger ? 1.4 : Math.max(0, (pl.aimT || 0) - g.realDt);
      const fire = pl.aimT > 0 || pl.swing > 0, mv = Math.atan2(pl.vy, pl.vx);
      const tgtYaw = (fire || spd < 25) ? pl.aim : mv;
      pl.bodyYaw += angleDiff(pl.bodyYaw, tgtYaw) * (1 - Math.exp(-9 * g.realDt));
      const sp = Math.min(1, spd / 300);
      this.actors.person({ x: pl.x, y: pl.vgy, z: pl.y, yaw: pl.bodyYaw, phase: this.gait(pl, pl.x, pl.y, sp), speed: sp, h: 21.5, t: tm, gun: true, melee, rifle: wp.id === 'smg', aim: !melee && pl.aimT > 0, swing: pl.swing, tumble: pl.tuckT > 0 ? (pl.tuckT / 0.35) * 6.28 : 0, sink: pl.swimming, bighead: g.bigHead },
        this.actors.styleOf(pl, PLAYER_LOOK, 'player'), pl.hitFlash > 0 ? 0.5 : 0);
      fxDisc(A, pl.x, pl.y, pl.vgy + 0.5, 8.5, 14, [0, 0, 0.02, 0.5], [0, 0, 0.02, 0]);
      if (pl.swing > 0) {
        const f = 1 - pl.swing / 0.2;
        for (let i = 0; i < 6; i++) { const aa = pl.aim - 1.1 + f * 0.9 + i * 0.22; this.addPt(PB, pl.x + Math.cos(aa) * 34, 16, pl.y + Math.sin(aa) * 34, 24, [0, 0.95, 1], 0.9 - f * 0.6); }
      }
      if (pl.dashT > 0) this.addPt(PB, pl.x, 14, pl.y, 60, [0, 0.9, 1], 0.5);
    }
    for (const p of g.peds) {
      if (!seen(p.x, p.y, 1200)) continue;
      const gy = this.groundY(p.x, p.y), sp = p.dead ? 0 : (p.fleeTimer > 0 ? 1 : 0.42);
      p.look = p.look || makePedLook();
      this.actors.person({ x: p.x, y: gy, z: p.y, yaw: p.angle, phase: this.gait(p, p.x, p.y, sp), speed: Math.hypot(p.vx || 0, p.vy || 0) < 6 && p.fleeTimer <= 0 ? 0 : sp, h: 20 * (p.look.hgt || 1), t: tm + p.x, dead: p.dead, umbrella: !p.dead && p.look.umb && g.weather.rain > 0.3 && p.fleeTimer <= 0, bighead: g.bigHead },
        this.actors.styleOf(p, p.look, ''), 0);
      if (!p.dead) fxDisc(A, p.x, p.y, gy + 0.5, 7, 12, [0, 0, 0.02, 0.45], [0, 0, 0.02, 0]);
    }
    for (const c of g.footCops) {
      if (!seen(c.x, c.y, 1300)) continue;
      const gy = this.groundY(c.x, c.y), sp = c.dead ? 0 : Math.min(1, Math.hypot(c.vx, c.vy) / 170), role = c.army ? 'army' : (c.swat ? 'swat' : 'police');
      this.actors.person({ x: c.x, y: gy, z: c.y, yaw: c.angle, phase: this.gait(c, c.x, c.y, sp), speed: sp, h: c.army || c.swat ? 22 : 21, t: tm + c.y, gun: true, rifle: c.swat || c.army, aim: !c.dead, dead: c.dead, bighead: g.bigHead },
        this.actors.styleOf(c, c.army ? ARMY_LOOK : (c.swat ? SWAT_LOOK : POLICE_LOOK), role), c.hitFlash > 0 ? 0.5 : 0);
      if (!c.dead) { const ph = Math.floor(tm * 8) % 2; this.addPt(PB, c.x, 25, c.y, 12, ph ? [1, 0.1, 0.2] : [0.15, 0.35, 1], 0.7); fxDisc(A, c.x, c.y, gy + 0.5, 8, 12, [0, 0, 0.02, 0.48], [0, 0, 0.02, 0]); }
    }
    for (const a of g.animals) {
      if (!seen(a.x, a.y, 1000)) continue;
      const fly = a.state === 'fly', gy = this.groundY(a.x, a.y), sp = Math.hypot(a.vx, a.vy) / 100;
      addAnimal(D, { kind: a.kind, x: a.x, y: gy, z: a.y, yaw: a.angle, phase: a.flap, speed: Math.min(1, sp), color: a.color, color2: a.color2, collar: a.collar, dead: a.dead && !a.gone, fly, h: a.h, flap: a.flap, t: tm + a.x * 0.01 });
      if (!a.dead && !fly) fxGroundRect(A, a.x, a.y, gy + 0.5, a.kind === 'dog' ? 9 : 6, 4, a.angle, [0, 0, 0.02, 0.25]);
    }
    // ----- terminals glow, lasers
    for (const t of world.terminals) if (within(t.x, t.y, 1300)) {
      this.addPt(PB, t.x, 17, t.y, 38, t.hacked ? [0, 0.8, 1] : [0.1, 1, 0.55], 0.7);
      if (t.progress > 0) fxRing(B, t.x, t.y, 4, 14, 17, 18, [0.1, 1, 0.55, 1.0 * clamp(t.progress, 0, 1)]);
    }
    for (const lz of world.lasers) {
      if (!within(lz.x1, lz.y1, 1200)) continue;
      if (lz.active) {
        fxWall(B, lz.x1, lz.y1, lz.x2, lz.y2, 3.5, 26, [1, 0.15, 0.25, 0.9], [1, 0.05, 0.15, 0.25]);
        fxWall(B, lz.x1, lz.y1, lz.x2, lz.y2, 13, 15, [1, 0.8, 0.85, 1], [1, 0.8, 0.85, 1]);
        this.addPt(PB, lz.x1, 14, lz.y1, 34, [1, 0.2, 0.3], 0.9); this.addPt(PB, lz.x2, 14, lz.y2, 34, [1, 0.2, 0.3], 0.9);
      } else fxWall(B, lz.x1, lz.y1, lz.x2, lz.y2, 13, 14.2, [1, 0.15, 0.25, 0.12], [1, 0.15, 0.25, 0.12]);
    }
    // ----- static glows near the camera: lamps, signals, signs, lanterns
    const LH = this.city.lampHeads;
    if (E.lampK > 0.08) for (let i = 0; i < LH.length; i++) { const l = LH[i]; if (!l.off && within(l[0], l[2], 1500)) this.addPt(PB, l[0], l[1], l[2], 30, [l[3], l[4], l[5]], 0.7 * E.lampK); }
    const gv = world.trafficAxisGreen(true, tm);
    for (const s of this.city.signalPos) if (!s.off && within(s[0], s[2], 1100)) { const green = s[3] ? gv : !gv; this.addPt(PB, s[0], s[1] + 3, s[2], 15, green ? [0.1, 1, 0.45] : [1, 0.1, 0.15], 1); }
    for (const s of this.city.signGlows) if (within(s[0], s[2], 1500)) this.addPt(PB, s[0], s[1], s[2], s[6] * 0.8, [s[3], s[4], s[5]], s[7] * 0.6 * E.neonK);
    for (const s of this.city.lanternGlows) if (within(s[0], s[2], 900)) this.addPt(PB, s[0], s[1], s[2], 12, [s[3], s[4], s[5]], 0.7 * E.lampK);
    // ----- pads: pulsing rings & beams
    const pulse = 0.65 + 0.35 * Math.sin(tm * 3);
    for (const p of world.chopShops) if (within(p.x, p.y, 1800)) { fxGroundRect(B, p.x, p.y, 4.1, 80, 80, 0, [1, 0.1, 0.55, 0.14 * pulse]); fxBeam(B, p.x, p.y, 4, 150, 3, 8, [1, 0.15, 0.6, 0.6], [1, 0.15, 0.6, 0]); }
    for (const p of world.blackMarkets) if (within(p.x, p.y, 1800)) { fxRing(B, p.x, p.y, 3.8, 66, 71, 36, [0.7, 0.2, 1, 0.55 * pulse]); fxDisc(B, p.x, p.y, 3.7, 70, 24, [0.6, 0.15, 1, 0.12], [0.6, 0.15, 1, 0.05]); fxBeam(B, p.x, p.y, 4, 130, 3, 8, [0.7, 0.2, 1, 0.55], [0.7, 0.2, 1, 0]); }
    for (const p of world.safehouses) if (within(p.x, p.y, 1800)) { fxRing(B, p.x, p.y, 3.7, 86, 92, 40, [0, 1, 0.5, 0.5 * pulse]); fxDisc(B, p.x, p.y, 3.6, 90, 24, [0, 1, 0.5, 0.1], [0, 1, 0.5, 0.04]); fxBeam(B, p.x, p.y, 4, 160, 4, 8, [0, 1, 0.5, 0.45], [0, 1, 0.5, 0]); }
    // ----- mission markers
    for (const m of g.missions.markers) {
      if (!within(m.x, m.y, 4200)) continue;
      const c = cachedRgb(m.color), r = m.r * (0.93 + 0.07 * pulse);
      // fade the tall beam as the camera gets inside it, so standing by a marker doesn't wash the screen out
      const near = clamp((Math.hypot(m.x - this.eye[0], m.y - this.eye[2]) - 60) / 260, 0.12, 1);
      let bk = 1 - 0.6 * E.day;                                                               // additive light washes out against a bright sky
      fxRing(B, m.x, m.y, 3.4, r - 3.5, r, 40, [c[0], c[1], c[2], 0.85 * bk]);
      fxDisc(B, m.x, m.y, 3.3, r, 28, [c[0], c[1], c[2], 0.14 * bk], [c[0], c[1], c[2], 0.05 * bk]);
      const bw = (m.beacon ? Math.min(14, r * 0.22) : Math.min(8, r * 0.1)) * (m.tracked ? 1.5 : 1);
      bk *= near;
      fxBeam(B, m.x, m.y, 3, m.beacon ? 520 : 300, bw, 10, [c[0], c[1], c[2], 0.5 * bk], [c[0], c[1], c[2], 0]);
      fxBeam(B, m.x, m.y, 3, m.beacon ? 520 : 300, bw * 0.4, 8, [c[0] * 0.6 + 0.4, c[1] * 0.6 + 0.4, c[2] * 0.6 + 0.4, 0.22 * bk], [c[0], c[1], c[2], 0]);
      this.addPt(PB, m.x, 40, m.y, r * 1.2, [c[0], c[1], c[2]], 0.28 * E.nightK);
      if (E.day > 0.04) {   // daylight: additive light vanishes against the sky, so draw solid translucent versions too
        fxBeam(A, m.x, m.y, 3, m.beacon ? 520 : 300, bw * 0.8, 10, [c[0], c[1], c[2], 0.3 * E.day * near], [c[0], c[1], c[2], 0.0]);
        fxRing(A, m.x, m.y, 3.6, r - 4.5, r, 40, [c[0], c[1], c[2], 0.8 * E.day]);
      }
    }
    // ----- GPS route ribbon
    if (g.gps.route && g.gps.route.length > 1) {
      const R = g.gps.route, off = (tm * 60) % 40;
      for (let i = 0; i < R.length - 1; i++) {
        const a = R[i], b = R[i + 1], l = Math.hypot(b.x - a.x, b.y - a.y);
        if (l < 1 || (Math.abs(a.x - fx) > 2600 && Math.abs(b.x - fx) > 2600) || (Math.abs(a.y - fz) > 2600 && Math.abs(b.y - fz) > 2600)) continue;
        const ux = (b.x - a.x) / l, uz = (b.y - a.y) / l, yaw = Math.atan2(uz, ux);
        for (let d = off - 40; d < l; d += 40) {
          const d0 = Math.max(0, d), d1 = Math.min(l, d + 22);
          if (d1 <= d0) continue;
          const cxm = a.x + ux * (d0 + d1) / 2, czm = a.y + uz * (d0 + d1) / 2;
          if (Math.abs(cxm - fx) > 2400 || Math.abs(czm - fz) > 2400) continue;
          fxGroundRect(B, cxm, czm, 1.2, (d1 - d0) / 2, 4.5, yaw, [0, 0.95, 1, 0.7]);
        }
      }
    }
    if (g.street) g.street.render3d(this, B, A, PB, within, pulse, tm, E);
    if (g.gps.wp) { const w = g.gps.wp; fxBeam(B, w.x, w.y, 0, 600, 6, 10, [1, 1, 1, 0.6], [1, 1, 1, 0]); fxRing(B, w.x, w.y, 1.5, 24, 30 + 5 * pulse, 28, [1, 1, 1, 0.9]); }
    // ----- bullets / explosives
    for (const b of g.bullets) {
      if (!within(b.x, b.y, 1500)) continue;
      const col = b.owner === 'cop' ? [1, 0.25, 0.3] : cachedRgb(b.color);
      if (b.kind === 'grenade' || b.kind === 'emp') { this.addPt(PB, b.x, 14, b.y, 22, col, 1); this.addPt(PB, b.x, 14, b.y, 48, col, 0.35); continue; }
      const n = Math.hypot(b.vx, b.vy) || 1, ux = b.vx / n, uz = b.vy / n, tl = 30;
      fxQuad(B, [b.x - uz * 0.9, 14, b.y + ux * 0.9], [b.x + uz * 0.9, 14, b.y - ux * 0.9], [b.x + uz * 0.9 - ux * tl, 14, b.y - ux * 0.9 - uz * tl], [b.x - uz * 0.9 - ux * tl, 14, b.y + ux * 0.9 - uz * tl], [col[0], col[1], col[2], 1], [col[0], col[1], col[2], 1], [col[0], col[1], col[2], 0], [col[0], col[1], col[2], 0]);
      fxQuad(B, [b.x, 15, b.y], [b.x, 13, b.y], [b.x - ux * tl, 13, b.y - uz * tl], [b.x - ux * tl, 15, b.y - uz * tl], [col[0], col[1], col[2], 1], [col[0], col[1], col[2], 1], [col[0], col[1], col[2], 0], [col[0], col[1], col[2], 0]);
      this.addPt(PB, b.x, 14, b.y, 16, col, 0.9);
    }
    // ----- helicopter, searchlight, missiles
    const h = g.police.heli;
    if (h) {
      const alt = 440, T = xfFrom(h.angle, -0.08 + Math.min(0.12, Math.hypot(h.vx, h.vy) * 0.0003), Math.sin(h.rotor * 0.05) * 0.03, h.x, alt, h.y);
      appendTpl(D, this.heliTpl, T, 1.7, [1, 1, 1], [1, 0.2, 0.3], false);
      for (let k = 0; k < 4; k++) { const bx = xfFrom(h.angle + h.rotor + k * 1.5708, 0, 0, h.x, alt + 22, h.y); boxL(D, bx, 34, 0, 0, 34, 0.3, 2.4, [0.1, 0.1, 0.13], 1); }
      fxDisc(A, h.x, h.y, alt + 22, 72, 22, [0.7, 0.8, 0.95, 0.1], [0.7, 0.8, 0.95, 0.02]);
      this.addPt(PB, h.x, alt - 8, h.y, 90, [1, 0.2, 0.3], 0.7 * (Math.floor(tm * 3) % 2));
      if (!h.leaving && h.disabled <= 0) {
        const seg = 16;
        for (let i = 0; i < seg; i++) {
          const a0 = i / seg * 6.2832, a1 = (i + 1) / seg * 6.2832;
          const p0 = [h.lx + Math.cos(a0) * 140, 1.5, h.ly + Math.sin(a0) * 140], p1 = [h.lx + Math.cos(a1) * 140, 1.5, h.ly + Math.sin(a1) * 140];
          pushF(B, h.x, alt - 6, h.y, [0.8, 0.9, 1, 0.22]); pushF(B, p0[0], p0[1], p0[2], [0.8, 0.9, 1, 0.045]); pushF(B, p1[0], p1[1], p1[2], [0.8, 0.9, 1, 0.045]);
        }
        fxDisc(B, h.lx, h.ly, 1.6, 140, 28, [0.85, 0.92, 1, 0.3], [0.85, 0.92, 1, 0.08]);
        fxRing(B, h.lx, h.ly, 1.7, 136, 141, 40, [0.9, 0.95, 1, 0.7]);
      }
      if (h.tele > 0) {
        const fl = 0.5 + 0.5 * Math.sin(tm * 40);
        fxWall(B, h.x, h.y, h.aimX, h.aimY, 1.5, 3.5, [1, 0.1, 0.2, 0.9 * fl], [1, 0.1, 0.2, 0.9 * fl]);
        fxRing(B, h.aimX, h.aimY, 1.8, 30 * (0.7 + h.tele * 0.3), 36 * (0.7 + h.tele * 0.3), 28, [1, 0.1, 0.2, 0.95]);
        fxBeam(B, h.aimX, h.aimY, 0, 200, 3, 8, [1, 0.1, 0.2, 0.6], [1, 0.1, 0.2, 0]);
      }
    }
    for (const m of g.police.missiles) {
      boxL(D, xfFrom(m.angle, 0, 0, m.x, 24, m.y), 0, 0, 0, 9, 1.8, 1.8, [0.7, 0.72, 0.78], 1); boxL(D, xfFrom(m.angle, 0, 0, m.x, 24, m.y), -9.5, 0, 0, 1.5, 1.4, 1.4, [1, 0.6, 0.15], 2);
      this.addPt(PB, m.x - Math.cos(m.angle) * 12, 24, m.y - Math.sin(m.angle) * 12, 36, [1, 0.6, 0.2], 1);
    }
    // ----- particles
    for (const p of g.particles.list) {
      if (!within(p.x, p.y, 1900)) continue;
      const age = 1 - p.life / p.max, a = clamp(p.life / p.max, 0, 1), c = cachedRgb(p.color);
      if (p.kind === 'ring') {
        const gy = this.groundY(p.x, p.y) + 1.2, col = [c[0], c[1], c[2], a * 0.8];
        fxRing(p.add ? B : A, p.x, p.y, gy, Math.max(0.5, p.size - 1.4), p.size + 0.6, 14, col);
      } else if (p.h0 !== undefined) {                              // thrown up by something breaking: rises and falls
        const t = p.max - p.life, hy = Math.max(3, p.h0 + p.vh * t - p.fall * t * t);
        if (p.kind === 'spark') this.addPt(PB, p.x, hy, p.y, 5, c, a);
        else if (p.kind === 'water') this.addPt(PA, p.x, hy, p.y, p.size + age * 7, c, a * 0.75);
        else this.addPt(PA, p.x, hy, p.y, p.size, c, Math.min(1, a * 2.5));
      } else if (p.kind === 'spark') this.addPt(PB, p.x, 8 + age * 6, p.y, 6, c, a);
      else if (p.kind === 'fire') this.addPt(PB, p.x, 8 + age * 30, p.y, p.size * 2.6, c, a * 0.9);
      else if (p.kind === 'smoke') this.addPt(PA, p.x, 12 + age * 46, p.y, p.size * 4.5, c, a * 0.5);
      else this.addPt(PA, p.x, 5 + age * 2, p.y, 3.2, c, a);
    }
  }

  /* ----- frame ----- */
  render(g) {
    const gl = this.gl, cam = g.cam, W = this.W, H = this.H, tm = g.time, wx = g.weather;
    this.frame++;
    // camera matrices
    const yaw = cam.yaw, cyw = Math.cos(yaw), syw = Math.sin(yaw);
    const sh = cam.trauma * cam.trauma;
    const cd = cam.useDist || cam.dist, ex = cam.x - cyw * cd + cam.shakeX * 0.4, ey = cam.height + cam.shakeY * 0.3, ez = cam.y - syw * cd + cam.shakeX * 0.2;
    const tx = cam.x + cyw * cam.look, ty = cam.ty, tz = cam.y + syw * cam.look;
    const proj = M4.perspective(cam.fov * Math.PI / 180, W / H, 4, 7500);
    const view = M4.lookAt(ex, ey, ez, tx, ty, tz, 0, 1, 0);
    this.vp = M4.mul(proj, view); this.invVP = M4.invert(this.vp); this.eye = [ex, ey, ez]; this.fwd = [cyw, 0, syw]; this.hasView = true;
    const rain = wx.rain, flash = wx.flash, E = this.E = g.tod.env(rain, flash);
    this.collectLights(g);
    this.lighting.pack(cam.x, cam.y);
    this.dyn.clear(); this.fxA.clear(); this.fxB.clear(); this.ptA.clear(); this.ptB.clear(); this.actors.begin();
    this.buildDynamic(g);

    const fogC = E.fogC, fogD = E.fogD * Math.pow(Math.max(1, 2600 / this.q.dist), 0.85) * (this.q.fogK || 1);   // shorter draw distance -> thicker fog hides the edge
    const env = { fogC, fogD, rain, flash, tm, cyw, syw, fov: cam.fov, fx0: cam.x, fz0: cam.y, E };
    // upload this frame's dynamic geometry once; both passes reuse it
    this.uploadDyn(this.dyn, this.dynGL); this.uploadDyn(this.fxA, this.fxAGL); this.uploadDyn(this.fxB, this.fxBGL); this.uploadDyn(this.ptA, this.ptAGL); this.uploadDyn(this.ptB, this.ptBGL);
    gl.disable(gl.CULL_FACE);
    if (this.q.ultra) this.sunPass(env);
    // ---- pass 1: mirrored scene for wet-road / canal reflections ----
    const MIR = new Float32Array([1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
    const vpR = M4.mul(this.vp, MIR), invR = M4.invert(vpR);
    if (this.q.refl) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.reflFbo); gl.viewport(0, 0, this.rw, this.rh);
    gl.clearColor(fogC[0], fogC[1], fogC[2], 1); gl.clearDepth(1); gl.depthMask(true); gl.disable(gl.BLEND);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.dummyTex);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    this.drawLit(vpR, env, 0);
    this.drawSky(invR, [this.eye[0], -this.eye[1], this.eye[2]], env);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false);
    this.drawAdditive(vpR, env);
    gl.depthMask(true); gl.disable(gl.BLEND);
    if (gl.invalidateFramebuffer) gl.invalidateFramebuffer(gl.FRAMEBUFFER, this.INV_DEPTH);   // depth is done with: don't store it
    }
    // ---- pass 2: the real scene ----
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.msFbo); gl.viewport(0, 0, this.pw, this.ph);
    gl.clearColor(fogC[0], fogC[1], fogC[2], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.reflTex);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    this.drawLit(this.vp, env, 1);
    this.drawSky(this.invVP, this.eye, env);
    // decals (alpha)
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    gl.useProgram(this.pFx.p); gl.uniformMatrix4fv(this.pFx.u.uVP, false, this.vp); gl.uniform3fv(this.pFx.u.uCam, this.eye); gl.uniform1f(this.pFx.u.uFogD, fogD); gl.uniform1f(this.pFx.u.uAdd, 0);
    this.drawRaw(this.fxA, this.fxAGL, gl.TRIANGLES);
    gl.useProgram(this.pPt.p); gl.uniformMatrix4fv(this.pPt.u.uVP, false, this.vp); gl.uniform3fv(this.pPt.u.uCam, this.eye); gl.uniform1f(this.pPt.u.uFogD, fogD);
    gl.uniform1f(this.pPt.u.uPx, this.ph / (2 * Math.tan(cam.fov * Math.PI / 360))); gl.uniform1f(this.pPt.u.uMaxPt, this.maxPt());
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.drawRaw(this.ptA, this.ptAGL, gl.POINTS);
    gl.blendFunc(gl.ONE, gl.ONE);
    this.drawAdditive(this.vp, env);
    gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
    gl.activeTexture(gl.TEXTURE0);
    if (gl.invalidateFramebuffer) gl.invalidateFramebuffer(gl.FRAMEBUFFER, this.INV_DEPTH);   // 4x MSAA depth: never read again
    // resolve MSAA
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.msFbo); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.sceneFbo);
    gl.blitFramebuffer(0, 0, this.pw, this.ph, 0, 0, this.pw, this.ph, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    if (gl.invalidateFramebuffer) gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, this.INV_COLOR);  // multisampled colour is resolved now
    // bloom
    gl.bindVertexArray(this.emptyVao);
    gl.viewport(0, 0, this.bw, this.bh);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomFboA); gl.useProgram(this.pBright.p);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.sceneTex); gl.uniform1i(this.pBright.u.uTex, 0); const bk = this.q.ultra ? Math.max(1, this.pw / (4 * this.bw)) : 1; gl.uniform2f(this.pBright.u.uTexel, bk / this.pw, bk / this.ph); gl.uniform1f(this.pBright.u.uThr, E.bloomThr);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.useProgram(this.pBlur.p); gl.uniform1i(this.pBlur.u.uTex, 0);
    for (let it = 0; it < 2; it++) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomFboB); gl.bindTexture(gl.TEXTURE_2D, this.bloomA); gl.uniform2f(this.pBlur.u.uDir, (1.4 + it) / this.bw, 0); gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomFboA); gl.bindTexture(gl.TEXTURE_2D, this.bloomB); gl.uniform2f(this.pBlur.u.uDir, 0, (1.4 + it) / this.bh); gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    // composite
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.pw, this.ph);
    gl.useProgram(this.pComp.p);
    if (this.q.ultra) { const k = Math.max(1, this.dpr / (window.devicePixelRatio || 1)); gl.uniform2f(this.pComp.u.uStep, k / this.pw, k / this.ph); }
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.sceneTex); gl.uniform1i(this.pComp.u.uScene, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.bloomA); gl.uniform1i(this.pComp.u.uBloom, 1);
    const pl = g.player; let tint = [0, 0, 0, 0];
    if (g.state === 'dead') tint = [0.25, 0, 0.03, 0.55];
    else if (pl.hitFlash > 0) tint = [1, 0.05, 0.12, pl.hitFlash * 1.1];
    else if (pl.hp < 30 && g.state === 'playing') tint = [1, 0, 0.1, 0.1 + 0.07 * Math.sin(tm * 6)];
    else if (g.slowTimer > 0) tint = [0, 0.9, 1, 0.07];
    gl.uniform4fv(this.pComp.u.uTint, tint); gl.uniform1f(this.pComp.u.uTime, (this.frame % 600) * 0.017); gl.uniform1f(this.pComp.u.uGamma, E.gamma); gl.uniform1f(this.pComp.u.uBloomK, E.bloomK * (Settings.look === 'real' ? 0.8 - 0.18 * E.day : 1)); gl.uniform1f(this.pComp.u.uDay, E.day);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.activeTexture(gl.TEXTURE0);
    this.drawOverlay(g);
  }
  uploadDyn(buf, gb) {
    if (!buf.n) return;
    const gl = this.gl;
    gl.bindVertexArray(gb.vao); gl.bindBuffer(gl.ARRAY_BUFFER, gb.buf);
    gl.bufferData(gl.ARRAY_BUFFER, buf.f.subarray(0, buf.n * buf.stride), gl.STREAM_DRAW);
  }
  drawRaw(buf, gb, mode) {
    if (!buf.n) return;
    const gl = this.gl;
    gl.bindVertexArray(gb.vao); gl.drawArrays(mode, 0, buf.n);
  }
  maxPt() { return this.q.ultra ? 150 * Math.max(1, this.dpr / 1.5) : 150; }     // biggest glow sprite, in pixels
  drawSky(invVP, camPos, env) {
    const gl = this.gl, P = this.pSky;
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(false); gl.useProgram(P.p);   // drawn at the far plane, behind everything
    gl.uniformMatrix4fv(P.u.uInvVP, false, invVP); gl.uniform3fv(P.u.uCam, camPos); gl.uniform3fv(P.u.uFogC, env.fogC);
    gl.uniform1f(P.u.uTime, env.tm); gl.uniform1f(P.u.uFlash, env.flash); gl.uniform1f(P.u.uRain, env.rain); gl.uniform1f(P.u.uReal, Settings.look === 'real' ? 1 : 0);
    const E = env.E; gl.uniform3fv(P.u.uZen, E.zen); gl.uniform3fv(P.u.uSun, E.sun); gl.uniform1f(P.u.uDay, E.day); gl.uniform1f(P.u.uTw, E.tw);
    gl.bindVertexArray(this.emptyVao); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.depthMask(true);
  }
  drawLit(vp, env, reflK) {
    const gl = this.gl, U = this.pLit.u, E = env.E;
    gl.useProgram(this.pLit.p);
    gl.uniformMatrix4fv(U.uVP, false, vp); gl.uniform3fv(U.uCam, this.eye); gl.uniform1f(U.uTime, env.tm);
    gl.uniform3fv(U.uAmb, E.amb); gl.uniform3fv(U.uAmbG, E.ambG); gl.uniform3fv(U.uSunDir, E.sunDir); gl.uniform3fv(U.uSunC, E.lightC);
    gl.uniform1f(U.uDay, E.day); gl.uniform1f(U.uNeonK, E.neonK); gl.uniform1f(U.uWinK, E.winK); gl.uniform3f(U.uFocus, env.fx0, 14, env.fz0);
    gl.uniform1f(U.uWet, E.wet); gl.uniform1f(U.uFogD, env.fogD); gl.uniform3fv(U.uFogC, env.fogC); gl.uniform1f(U.uFlash, env.flash);
    gl.uniform1f(U.uReal, Settings.look === 'real' ? 1 : 0);
    if (this.q.ultra) this.sunUniforms(U, reflK > 0);
    gl.uniform1i(U.uRefl, 2); gl.uniform2f(U.uRes, this.pw, this.ph); gl.uniform1f(U.uReflK, reflK); gl.uniform1f(U.uRain, env.rain); gl.uniform1f(U.uReflAmt, this.q.refl ? 1 : 0);
    const P = frustumPlanes(vp, this.fpl || (this.fpl = new Float32Array(24))), vis = this.visList || (this.visList = []);
    vis.length = 0;
    for (let j = 0; j < NCH; j++) for (let i = 0; i < NCH; i++) {
      const ch = this.chunkGL[j * NCH + i]; if (!ch.n) continue;
      const cx = i * CHUNK + CHUNK / 2, cz = j * CHUNK + CHUNK / 2, dx = cx - env.fx0, dz = cz - env.fz0, d = Math.hypot(dx, dz);
      if (d > (reflK ? this.q.dist + 700 : (this.q.mirrorDist || this.q.dist))) continue;
      if (d > 1200 && (dx * env.cyw + dz * env.syw) < -900) continue;
      const bb = ch.bb; if (!this.noCull && bb && !boxInFrustum(P, bb[0], bb[1], bb[2], bb[3], bb[4], bb[5])) continue;   // entirely off-screen: skip
      ch.d = bb ? Math.hypot(Math.max(bb[0] - this.eye[0], 0, this.eye[0] - bb[3]), Math.max(bb[2] - this.eye[2], 0, this.eye[2] - bb[5])) : d;
      vis.push(ch);
    }
    vis.sort((a, b) => a.d - b.d);   // front to back: hidden pixels are rejected before their lighting is computed
    let budget = this.q.ultra ? 3 : 2;   // street-life chunks made per frame, apart from the ones right beside you
    for (const ch of vis) {
      this.useLights(U, ch.bb); gl.bindVertexArray(ch.vao); gl.drawArrays(gl.TRIANGLES, 0, ch.n);
      if (!reflK && ch.d > 500) continue;                               // the wet-road mirror only needs what's close
      const far = ch.d > (this.q.lifeFar || 1300) ? 1 : 0, key = ch.k * 2 + far;           // simpler shapes in the distance
      let m = this.lifeGL.get(key);
      if (m === undefined) {
        if (ch.d <= 450 || budget > 0) { budget--; const buf = this.city.chunkLife(ch.k, far); m = buf.n ? this.makeStatic(buf) : { n: 0 }; m.ranges = buf.ranges; this.lifeGL.set(key, m); this.lifeVer++; }
        else if (!(m = this.lifeGL.get(key ^ 1))) continue;             // show the other version until this one is made
      }
      m.used = this.frame;
      if (m.n) { gl.bindVertexArray(m.vao); gl.drawArrays(gl.TRIANGLES, 0, m.n); }
    }
    if (this.lifeGL.size > (this.q.ultra ? 180 : 72)) for (const [k, m] of this.lifeGL) if (m.used < this.frame - 90) { if (m.n) { gl.deleteBuffer(m.buf); gl.deleteVertexArray(m.vao); } this.lifeGL.delete(k); }
    this.useLights(U, null);
    this.drawRaw(this.dyn, this.dynGL, gl.TRIANGLES);
    this.actors.draw(vp, env, reflK);
  }
  // upload only the lights whose sphere reaches this box (the rest contribute exactly zero there)
  useLights(U, bb) {
    const gl = this.gl, L = this.lighting, LP = L.LP, LC = L.LC, P = this.clp || (this.clp = new Float32Array(80)), C = this.clc || (this.clc = new Float32Array(60));
    let k = 0;
    for (let i = 0; i < L.n; i++) {
      const x = LP[i * 4], y = LP[i * 4 + 1], z = LP[i * 4 + 2], r = LP[i * 4 + 3];
      if (bb && !this.noCull) {
        const dx = x < bb[0] ? bb[0] - x : (x > bb[3] ? x - bb[3] : 0), dy = y < bb[1] ? bb[1] - y : (y > bb[4] ? y - bb[4] : 0), dz = z < bb[2] ? bb[2] - z : (z > bb[5] ? z - bb[5] : 0);
        if (dx * dx + dy * dy + dz * dz >= r * r) continue;
      }
      P[k * 4] = x; P[k * 4 + 1] = y; P[k * 4 + 2] = z; P[k * 4 + 3] = r;
      C[k * 3] = LC[i * 3]; C[k * 3 + 1] = LC[i * 3 + 1]; C[k * 3 + 2] = LC[i * 3 + 2];
      k++;
    }
    gl.uniform1i(U.uNL, k);
    if (k) { gl.uniform4fv(U.uLP, P, 0, k * 4); gl.uniform3fv(U.uLC, C, 0, k * 3); }
  }
  drawAdditive(vp, env) {
    const gl = this.gl;
    gl.useProgram(this.pFx.p); gl.uniformMatrix4fv(this.pFx.u.uVP, false, vp); gl.uniform3fv(this.pFx.u.uCam, this.eye); gl.uniform1f(this.pFx.u.uFogD, env.fogD); gl.uniform1f(this.pFx.u.uAdd, 1);
    this.drawRaw(this.fxB, this.fxBGL, gl.TRIANGLES);
    gl.useProgram(this.pPt.p); gl.uniformMatrix4fv(this.pPt.u.uVP, false, vp); gl.uniform3fv(this.pPt.u.uCam, this.eye); gl.uniform1f(this.pPt.u.uFogD, env.fogD);
    gl.uniform1f(this.pPt.u.uPx, this.ph / (2 * Math.tan(env.fov * Math.PI / 360))); gl.uniform1f(this.pPt.u.uMaxPt, this.maxPt());
    this.drawRaw(this.ptB, this.ptBGL, gl.POINTS);
  }

  /* ----- 2D overlay: rain, labels, prompts, floating text ----- */
  drawOverlay(g) {
    const c = this.fx2, W = this.W, H = this.H, dpr = this.dpr;
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
    const rain = g.weather.rain;
    if (rain > 0.03) {
      const n = Math.floor(170 * rain), skew = 0.16 + g.weather.wind * 0.12;
      const dyk = this.E ? this.E.day : 0; c.strokeStyle = 'rgba(' + Math.round(170 - 70 * dyk) + ',' + Math.round(205 - 70 * dyk) + ',' + Math.round(255 - 60 * dyk) + ',' + (0.2 + 0.22 * rain + 0.12 * dyk) + ')'; c.lineWidth = 1.1; c.beginPath();
      for (let i = 0; i < n; i++) {
        const r = this.rain[i];
        r.y += (1100 + 700 * r.s) * g.realDt * r.s / H; r.x += skew * (1100 + 700 * r.s) * g.realDt * r.s / W * 0.4;
        if (r.y > 1.05) { r.y = -0.05; r.x = Math.random(); }
        if (r.x > 1.05) r.x -= 1.1;
        const x = r.x * W, y = r.y * H;
        c.moveTo(x, y); c.lineTo(x + skew * r.l * 1.6, y + r.l * 1.6);
      }
      c.stroke();
      if (Math.random() < rain * 30 * g.realDt) {
        const a = Math.random() * 6.28, d = 150 + Math.random() * 700;
        g.particles.add({ x: g.cam.x + Math.cos(a) * d, y: g.cam.y + Math.sin(a) * d, vx: 0, vy: 0, life: 0.35, size: 1, color: '#9ac8ff', kind: 'ring', grow: 24, add: false, drag: 0 });
      }
    }
    c.textAlign = 'center';
    c.font = 'bold 12px Courier New, monospace';
    for (const m of g.missions.markers) {
      if (!m.label || g.panel === 'photo') continue;
      const p = this.project(m.x, m.beacon ? 190 : 60, m.y);
      if (!p.vis) continue;
      const d = Math.hypot(m.x - g.cam.x, m.y - g.cam.y), s = clamp(1.3 - d / 3500, 0.7, 1.1);
      c.font = 'bold ' + Math.round(12 * s) + 'px Courier New, monospace';
      c.fillStyle = 'rgba(3,6,14,0.7)'; const tw = c.measureText(m.label).width + 12; c.fillRect(p.x - tw / 2, p.y - 12, tw, 18);
      c.fillStyle = m.color; c.fillText(m.label, p.x, p.y + 1);
      if (!m.beacon) continue;
    }
    if (g.street) g.street.overlay(c, this, W, H);

    // navigation: diamond over the tracked target, or an arrow on the screen edge pointing to it
    const nt = g.state === 'playing' && g.panel !== 'photo' && g.navTarget ? g.navTarget() : null;
    if (nt) {
      const cam = g.cam, dx = nt.x - cam.x, dz = nt.y - cam.y, dist = Math.hypot(dx, dz), col = nt.key === 'wp' ? '#ffffff' : '#ffbe00';
      const pr = this.project(nt.x, 90, nt.y), label = Math.round(dist / PX_PER_M) + ' m';
      c.font = 'bold 12px Courier New, monospace'; c.textAlign = 'center';
      if (pr.vis && pr.w > 0 && pr.y > 40 && pr.y < H - 40) {
        c.fillStyle = col; c.beginPath(); c.moveTo(pr.x, pr.y - 12); c.lineTo(pr.x + 9, pr.y - 24); c.lineTo(pr.x, pr.y - 36); c.lineTo(pr.x - 9, pr.y - 24); c.closePath(); c.fill();
        c.fillStyle = 'rgba(3,6,14,0.75)'; c.fillRect(pr.x - 26, pr.y - 56, 52, 16); c.fillStyle = col; c.fillText(label, pr.x, pr.y - 44);
      } else {
        const ang = Math.atan2(dz, dx) - cam.yaw, sx = Math.sin(ang), sy = -Math.cos(ang), mx = W / 2 - 54, my = H / 2 - 70;
        const k = Math.min(Math.abs(sx) > 1e-4 ? mx / Math.abs(sx) : 1e9, Math.abs(sy) > 1e-4 ? my / Math.abs(sy) : 1e9);
        const ax = W / 2 + sx * k, ay = H / 2 + sy * k;
        c.save(); c.translate(ax, ay); c.rotate(Math.atan2(sy, sx) + Math.PI / 2);
        c.fillStyle = col; c.shadowColor = col; c.shadowBlur = 12; c.beginPath(); c.moveTo(0, -16); c.lineTo(13, 12); c.lineTo(0, 6); c.lineTo(-13, 12); c.closePath(); c.fill();
        c.restore(); c.shadowBlur = 0;
        c.fillStyle = 'rgba(3,6,14,0.75)'; c.fillRect(ax - 26, ay + 18 * (sy > 0 ? -1.9 : 1.1), 52, 16); c.fillStyle = col; c.fillText(label, ax, ay + 18 * (sy > 0 ? -1.9 : 1.1) + 12);
      }
    }
    // touch aiming reticle: dashed aim line + ring while the FIRE pad is held (drawn in screen space along the projected aim direction)
    if ((Input.fireBtn || Input.aimStick) && g.state === 'playing') {
      const pl = g.player, org = pl.inVehicle || pl, a = pl.aim, oy = (org.vgy || 0) + 16;
      const p0 = this.project(org.x, oy, org.y), pr = this.project(org.x + Math.cos(a) * 30, oy, org.y + Math.sin(a) * 30);
      if (p0.vis && pr.w > 0) {
        let dx = pr.x - p0.x, dy = pr.y - p0.y, len = Math.hypot(dx, dy);
        if (len < 6) { dx = 0; dy = pr.w > p0.w ? -1 : 1; len = 1; }       // aiming straight along the view axis
        const L = Math.min(300, Math.max(150, H * 0.3)), p1x = p0.x + dx / len * L, p1y = p0.y + dy / len * L;
        c.save(); c.strokeStyle = Input.aimStick ? '#ffbe00' : '#00f5ff'; c.fillStyle = c.strokeStyle; c.globalAlpha = 0.9; c.lineWidth = 2.5; c.setLineDash([9, 8]);
        c.shadowColor = c.strokeStyle; c.shadowBlur = 8;
        c.beginPath(); c.moveTo(p0.x + dx / len * 34, p0.y + dy / len * 34); c.lineTo(p1x, p1y); c.stroke(); c.setLineDash([]);
        c.beginPath(); c.arc(p1x, p1y, 13, 0, 6.283); c.stroke(); c.beginPath(); c.arc(p1x, p1y, 3, 0, 6.283); c.fill(); c.restore();
      }
    }
    c.font = 'bold 13px Courier New, monospace';
    if (g.prompt && g.state === 'playing') {
      const p = this.project(g.prompt.x, 40, g.prompt.y);
      if (p.vis) {
        const ptxt = kt(g.prompt.text), tw = c.measureText(ptxt).width + 16;
        c.fillStyle = 'rgba(5,8,18,0.82)'; c.fillRect(p.x - tw / 2, p.y - 15, tw, 22);
        c.strokeStyle = '#00f5ff'; c.lineWidth = 1; c.strokeRect(p.x - tw / 2, p.y - 15, tw, 22);
        c.fillStyle = '#e8fbff'; c.fillText(ptxt, p.x, p.y + 1);
      }
    }
    for (const f of g.floaters) {
      const a = clamp(f.life / f.max, 0, 1), p = this.project(f.x, 36 + (1 - a) * 40, f.y);
      if (!p.vis) continue;
      c.globalAlpha = Math.min(1, a * 2);
      c.fillStyle = 'rgba(0,0,0,0.65)'; c.fillText(f.text, p.x + 1, p.y + 1);
      c.fillStyle = f.color; c.fillText(f.text, p.x, p.y);
    }
    c.globalAlpha = 1;
  }
}
