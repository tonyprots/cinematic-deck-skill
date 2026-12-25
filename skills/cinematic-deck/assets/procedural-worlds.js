// WebGL 2 stage studies. Each factory owns one canvas. Absolute time is in seconds.
(() => {
  'use strict'

  const vertex = `#version 300 es
  void main() {
    vec2 corner = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
    gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
  }`

  const fragment = `#version 300 es
  precision highp float;
  uniform vec2 resolution;
  uniform float seconds;
  uniform int act;
  out vec4 pixel;

  const float PI = 3.14159265;
  const float farPlane = 80.;
  const vec3 cool = vec3(.58,.83,1.);
  const vec3 warm = vec3(1.,.60,.30);
  float sat(float x) { return clamp(x,0.,1.); }
  float beat(float a,float b) { return smoothstep(a,b,seconds); }
  float sq(float x) { return x*x; }
  // "Hash without Sine" (c) 2014 David Hoskins, MIT licence, https://www.shadertoy.com/view/4djSRW
  float hash(vec2 p) {
    vec3 a = fract(vec3(p.xyx) * vec3(.1031,.11369,.13787));
    a += dot(a,a.yzx + 19.19);
    return fract((a.x+a.y)*a.z);
  }
  float noise(vec2 p) {
    vec2 i=floor(p), f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
               mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
  }
  mat2 rotate(float a) { return mat2(cos(a),-sin(a),sin(a),cos(a)); }
  float belt() { return -1.75*beat(13.2,19.3); }
  float spin() { return seconds*1.5 + max(0.,seconds-10.)*max(0.,seconds-10.)*.065; }
  float feed() { return .23*sin(spin()*.63); }
  struct Hit { float t; int m; vec3 n; vec3 p; };
  Hit miss() { return Hit(farPlane,0,vec3(0,1,0),vec3(0.)); }
  void accept(inout Hit h,float t,int m,vec3 n,vec3 p) {
    if(t>.002 && t<h.t) h=Hit(t,m,n,p);
  }
  // Торец и стенка имеют независимые нормали. Сквозное отверстие сохраняется и при взгляде сбоку.
  void ring(inout Hit h,vec3 ro,vec3 rd,vec3 center,float outer,float inner,float height,int m) {
    vec3 p=ro-center;
    float b=dot(p.xz,rd.xz), a=dot(rd.xz,rd.xz), c=dot(p.xz,p.xz);
    for(int side=0;side<2;side++) {
      float radius=side==0?outer:inner;
      if(radius<.0001) break;
      float d=b*b-a*(c-radius*radius);
      if(d<0.) continue;
      float t=(-b+(side==0?-1.:1.)*sqrt(d))/max(a,.00001);
      vec3 q=p+t*rd;
      if(abs(q.y)<=height && t>.002 && t<h.t) {
        vec3 wall=normalize(vec3(q.x,0,q.z))*(side==0?1.:-1.);
        float roundness=smoothstep(height-min(.024,height*.36),height,abs(q.y));
        accept(h,t,m,normalize(wall+vec3(0,sign(q.y)*roundness*.9,0)),q);
      }
    }
    if(abs(rd.y)>.0001) {
      float up=rd.y<0.?1.:-1.;
      float t=(up*height-p.y)/rd.y;
      vec3 q=p+t*rd;
      float radius=length(q.xz);
      if(radius<=outer && radius>=inner) {
        float bevel=min(.024,height*.42);
        float edge=smoothstep(outer-bevel,outer,radius);
        if(inner>.001) edge-=1.-smoothstep(inner,inner+bevel,radius);
        vec3 normal=normalize(vec3(q.x/max(.01,radius)*edge,up,q.z/max(.01,radius)*edge));
        accept(h,t,m,normal,q);
      }
    }
  }
  void boxHit(inout Hit h,vec3 ro,vec3 rd,vec3 center,vec3 size,int m) {
    vec3 p=ro-center, inv=1./(rd+vec3(1e-8));
    vec3 a=(-size-p)*inv, b=(size-p)*inv, lo=min(a,b), hi=max(a,b);
    float t=max(lo.x,max(lo.y,lo.z));
    if(t>min(hi.x,min(hi.y,hi.z)) || t<=.002 || t>=h.t) return;
    vec3 q=p+t*rd, n=vec3(0.);
    if(lo.x>=lo.y && lo.x>=lo.z) n.x=-sign(rd.x);
    else if(lo.y>=lo.z) n.y=-sign(rd.y);
    else n.z=-sign(rd.z);
    vec3 distanceToEdge=size-abs(q);
    vec3 rounding=1.-smoothstep(vec3(0.),vec3(.034),distanceToEdge);
    accept(h,t,m,normalize(n+sign(q)*rounding*.90),q);
  }
  void shaft(inout Hit h,vec3 ro,vec3 rd,vec3 start,vec3 end,float radius,int m) {
    vec3 axis=normalize(end-start), q=ro-start;
    vec3 ray=rd-axis*dot(rd,axis), radial=q-axis*dot(axis,q);
    float a=dot(ray,ray), b=dot(ray,radial), c=dot(radial,radial)-radius*radius;
    float d=b*b-a*c;
    float span=length(end-start), tilt=dot(rd,axis);
    if(d>=0. && a>.00001) {
      float t=(-b-sqrt(d))/a, u=dot(q+t*rd,axis);
      if(t>.002 && t<h.t && u>0. && u<span)
        accept(h,t,m,normalize(radial+t*ray),q+t*rd);
    }
    if(abs(tilt)>.00001) {
      float face=tilt<0.?span:0., t=(face-dot(q,axis))/tilt;
      vec3 offset=q+t*rd-axis*face;
      if(dot(offset,offset)<radius*radius)
        accept(h,t,m,axis*(tilt<0.?1.:-1.),q+t*rd);
    }
  }
  void bead(inout Hit h,vec3 ro,vec3 rd,vec3 center,float radius,int m) {
    vec3 q=ro-center;
    float b=dot(q,rd), d=b*b-dot(q,q)+radius*radius;
    if(d<0.) return;
    float t=-b-sqrt(d);
    accept(h,t,m,normalize(q+rd*t),q+rd*t);
  }

  void reader(inout Hit h,vec3 ro,vec3 rd) {
    float slide=belt();
    boxHit(h,ro,rd,vec3(.2,.10,0),vec3(2.95,.20,1.29),2);
    boxHit(h,ro,rd,vec3(.2,.032,0),vec3(2.954,.018,1.294),3);
    boxHit(h,ro,rd,vec3(.22,.315,0),vec3(2.8,.055,.83),12);
    for(int k=0;k<2;k++) {
      float z=k==0?-.64:.64;
      shaft(h,ro,rd,vec3(-2.65,.438,z),vec3(2.80,.438,z),.064,3);
    }
    boxHit(h,ro,rd,vec3(slide+.88,.48,0),vec3(1.80,.071,.56),2);
    ring(h,ro,rd,vec3(slide,.578,0),.83,0.,.047,4);
    ring(h,ro,rd,vec3(slide,.638,0),.796,0.,.027,5);
    ring(h,ro,rd,vec3(slide+1.75,.575,0),.76,0.,.047,4);
    ring(h,ro,rd,vec3(slide+1.75,.657,0),.71,0.,.058,6);
    // Три независимые лапки удерживают стекло на высоте над предметным столиком.
    for(int j=0;j<3;j++) {
      float angle=float(j)*2.*PI/3.+.22;
      vec2 v=vec2(cos(angle),sin(angle));
      vec3 axis=vec3(v.x*1.15,.775,v.y*1.15);
      ring(h,ro,rd,axis,.108,0.,.43,2);
      ring(h,ro,rd,axis+vec3(0,.34,0),.126,0.,.095,7);
      ring(h,ro,rd,axis+vec3(0,.50,0),.056,0.,.082,3);
      vec3 start=axis+vec3(0,.54,0);
      shaft(h,ro,rd,start,start-vec3(v.x*.17,.045,v.y*.17),.055,4);
    }
    ring(h,ro,rd,vec3(0,1.232,0),1.143,1.018,.033,4);
    ring(h,ro,rd,vec3(0,1.187,0),1.14,1.075,.018,7);
    ring(h,ro,rd,vec3(0,1.268,0),1.122,1.066,.008,3);
    for(int j=0;j<4;j++) {
      vec3 foot=vec3(float(j%2)*4.91-2.27,.314,float(j/2)*1.95-.975);
      ring(h,ro,rd,foot,.096,0.,.019,3);
    }
  }
  void gauge(inout Hit h,vec3 ro,vec3 rd,vec3 center,float r) {
    vec3 p=(ro-center).xzy, d=rd.xzy;
    Hit local=miss();
    ring(local,p,d,vec3(0),r,0.,.076,7);
    ring(local,p,d,vec3(0,.077,0),r*.965,r*.88,.022,3);
    ring(local,p,d,vec3(0,.088,0),r*.89,0.,.008,10);
    if(local.t<h.t) h=Hit(local.t,local.m,local.n.xzy,local.p/r);
  }
  void polishing(inout Hit h,vec3 ro,vec3 rd) {
    boxHit(h,ro,rd,vec3(.89,-.02,-.05),vec3(3.99,.24,1.23),2);
    boxHit(h,ro,rd,vec3(.89,.224,-.05),vec3(3.97,.022,1.17),12);
    boxHit(h,ro,rd,vec3(.89,.11,-.05),vec3(3.994,.012,1.234),3);
    // Два шпинделя и контрольное гнездо стоят на одной чугунной плите.
    ring(h,ro,rd,vec3(-1.57,.316,0),.99,0.,.07,7);
    ring(h,ro,rd,vec3(-1.57,.51,0),.85,0.,.185,2);
    ring(h,ro,rd,vec3(-1.57,.711,0),.96,0.,.056,4);
    ring(h,ro,rd,vec3(-1.57,.779,0),.90,.80,.038,7);
    ring(h,ro,rd,vec3(-1.57,.805,0),.81,0.,.032,8);
    float wheel=1.16;
    ring(h,ro,rd,vec3(wheel,.35,0),1.09,0.,.10,2);
    ring(h,ro,rd,vec3(wheel,.48,0),.59,0.,.16,3);
    ring(h,ro,rd,vec3(wheel,.697,0),1.13,0.,.121,7);
    ring(h,ro,rd,vec3(wheel,.813,0),1.132,0.,.026,4);
    ring(h,ro,rd,vec3(wheel,.855,0),1.098,0.,.032,9);
    vec3 work=vec3(wheel+feed()-.15,.929,-.12+.10*cos(spin()*.63));
    ring(h,ro,rd,work,.542,0.,.052,6);
    ring(h,ro,rd,work+vec3(0,.087,0),.36,0.,.053,4);
    ring(h,ro,rd,work+vec3(0,.165,0),.154,0.,.07,7);
    vec3 post=vec3(.20,0.,-.91), link=work+vec3(0,.30,0);
    ring(h,ro,rd,post+vec3(0,.76,0),.14,0.,.52,2);
    ring(h,ro,rd,post+vec3(0,1.255,0),.181,0.,.078,4);
    shaft(h,ro,rd,post+vec3(0,1.31,0),link,.076,3);
    shaft(h,ro,rd,work+vec3(0,.12,0),link,.077,3);
    // Манометр и тонкая тяга — видимая механическая связь между замером и кругом.
    vec3 dial=vec3(-.37,1.42,-.77);
    shaft(h,ro,rd,vec3(-.36,.30,-.77),dial,.068,3);
    gauge(h,ro,rd,dial,.377);
    float sampleWave=.5+.5*cos(spin()*.63);
    vec3 heel=vec3(-1.84,1.045+.042*sampleWave,-.61);
    vec3 probe=vec3(-1.75+.055*sin(spin()*.63),.853+.028*sampleWave,-.235);
    shaft(h,ro,rd,heel,vec3(-.37,1.17,-.77),.041,4);
    shaft(h,ro,rd,heel,probe,.021,3);
    bead(h,ro,rd,probe,.024,16);
    ring(h,ro,rd,vec3(3.89,.37,0),.87,0.,.126,7);
    ring(h,ro,rd,vec3(3.89,.551,0),.78,0.,.082,4);
    ring(h,ro,rd,vec3(3.89,.65,0),.746,0.,.045,14);
    // Болты и шлицевые головки ловят свет на фаске станины.
    for(int k=0;k<5;k++) {
      float x=-2.77+float(k)*1.81;
      ring(h,ro,rd,vec3(x,.262,1.025),.065,0.,.018,3);
    }
  }
  Hit world(vec3 ro,vec3 rd) {
    Hit h=miss();
    if(rd.y<-.0001) {
      float t=(-.255-ro.y)/rd.y;
      accept(h,t,1,vec3(0,1,0),ro+t*rd);
    }
    if(act==0) reader(h,ro,rd);
    else polishing(h,ro,rd);
    return h;
  }
  // Пересечение двух шаровых поверхностей, обрезанное двенадцатью оптическими гранями.
  Hit glass(vec3 ro,vec3 rd) {
    vec3 p=ro-vec3(0,1.30,0);
    float enter=-farPlane, leave=farPlane;
    vec3 normal=vec3(0,1,0);
    for(int i=0;i<2;i++) {
      vec3 center=vec3(0,(i==0?-1.:1.)*2.33,0);
      vec3 q=p-center;
      float b=dot(q,rd), d=b*b-dot(q,q)+2.59*2.59;
      if(d<0.) return miss();
      float near=-b-sqrt(d), away=-b+sqrt(d);
      if(near>enter) { enter=near; normal=normalize(q+rd*near); }
      leave=min(leave,away);
    }
    for(int j=0;j<12;j++) {
      float a=(float(j)+.5)*2.*PI/12.;
      vec3 n=vec3(cos(a),0,sin(a));
      float rate=dot(rd,n), gap=1.017-dot(p,n);
      if(abs(rate)<.00001) { if(gap<0.) return miss(); continue; }
      float t=gap/rate;
      if(rate<0. && t>enter) { enter=t;normal=n; }
      if(rate>0.) leave=min(leave,t);
    }
    if(enter>leave || enter<.002) return miss();
    return Hit(enter,15,normal,p+enter*rd);
  }
  float rect(vec2 p,vec2 size,float feather) {
    vec2 d=abs(p)-size;
    return 1.-smoothstep(-feather,feather,max(d.x,d.y));
  }
  // Отражения двух прямоугольных софтбоксов и матового окна мастерской.
  vec3 studio(vec3 v,float rough) {
    vec3 c=vec3(.007,.012,.015)+vec3(.095,.13,.158)*sat(v.y*.57+.46);
    vec3 V=normalize(v);
    float left=rect(vec2(V.x+.64,V.z-.12),vec2(.096,.50),.026+rough*.35)*smoothstep(.16,.50,V.y);
    float white=rect(vec2(V.x-.14,V.z+.61),vec2(.58,.105),.019+rough*.38)*smoothstep(.05,.38,V.y);
    float edge=rect(vec2(V.x-.86,V.y-.18),vec2(.15,.23),.02+rough*.24)*smoothstep(-.5,-.06,-V.z);
    float bar=rect(vec2(V.x+.22,V.y-.05),vec2(.38,.012),.009+rough*.20)*smoothstep(.6,.8,V.z);
    float ceiling=exp(-8.*sq(V.x+.54)-12.*sq(V.z+.19))*smoothstep(.23,.75,V.y);
    float copperCard=exp(-16.*sq(V.x-.28)-30.*sq(V.z-.71))*smoothstep(.08,.38,V.y);
    return c+cool*(left*2.4+white*2.7+bar*2.0+ceiling*.88)+warm*(edge*2.7+copperCard*.90);
  }
  float flecks(vec2 p,float scale) {
    vec2 v=p*scale, id=floor(v), center=vec2(hash(id),hash(id+47.))*.74+.13;
    return (1.-smoothstep(.025,.115,length(fract(v)-center)))*smoothstep(.70,.97,hash(id+2.));
  }
  float scuffs(vec2 p) {
    vec2 q=rotate(.53)*p;
    float first=noise(q*vec2(5.,390.));
    q=rotate(-.77)*p;
    float second=noise(q*vec2(8.,210.));
    return smoothstep(.67,.94,first)*.75+smoothstep(.76,.96,second)*.50;
  }
  float hairline(vec2 p) {
    float seam=p.x-(-.12+.20*p.y+.07*sin(p.y*10.)+.016*sin(p.y*46.));
    float taper=1.-smoothstep(.31,.56,abs(p.y+.05));
    float main=exp(-abs(seam)*196.)*taper;
    float branch=exp(-abs(seam-.26*(p.y+.12)-.025*sin(p.y*27.))*250.)*
                 smoothstep(-.21,-.1,p.y)*(1.-smoothstep(.10,.22,p.y));
    return max(main,branch*.78);
  }
  float periodic(float v) { return abs(fract(v+.5)-.5); }
  // Гравировка на лимбе: прямые сегменты выбиты в одной плоскости с рисками.
  float segment(vec2 q,vec2 a,vec2 b,float width) {
    vec2 v=b-a; float u=clamp(dot(q-a,v)/dot(v,v),0.,1.);
    return 1.-smoothstep(width,width+.018,length(q-a-u*v));
  }
  float numeral(vec2 q,int value) {
    if(max(abs(q.x),abs(q.y))>1.1) return 0.;
    int bits=value==0?63:value==2?91:value==4?102:value==6?125:value==8?127:111;
    vec2 a=vec2(-.40,.78),b=vec2(.40,.78),c=vec2(.40,0),d=vec2(.40,-.78),e=vec2(-.40,-.78),f=vec2(-.40,0);
    float ink=0.;
    if((bits&1)!=0) ink=max(ink,segment(q,a,b,.072));
    if((bits&2)!=0) ink=max(ink,segment(q,b,c,.072));
    if((bits&4)!=0) ink=max(ink,segment(q,c,d,.072));
    if((bits&8)!=0) ink=max(ink,segment(q,d,e,.072));
    if((bits&16)!=0) ink=max(ink,segment(q,e,f,.072));
    if((bits&32)!=0) ink=max(ink,segment(q,f,a,.072));
    if((bits&64)!=0) ink=max(ink,segment(q,f,c,.072));
    return ink;
  }
  vec3 backdrop(vec3 rd) {
    float dusk=sat(rd.y+.42);
    float bloom=exp(-8.*sq(rd.x+.53)-14.*sq(rd.y-.05))*smoothstep(-.5,.2,-rd.z);
    return vec3(.008,.014,.022)+dusk*vec3(.012,.018,.027)+vec3(.022,.041,.053)*bloom;
  }
  vec3 shade(Hit h,vec3 ro,vec3 rd) {
    if(h.m==0) return backdrop(rd);
    vec3 p=h.p, pos=ro+rd*h.t, n=h.n, view=-rd;
    vec2 uv=p.xz;
    float rad=length(uv), theta=atan(uv.y,uv.x), top=abs(n.y);
    float grain=noise(uv*vec2(42.,150.)+p.y*135.);
    float scrape=scuffs(uv);
    float rim=pow(1.-sat(dot(n,view)),3.);
    float side=.5+.5*cos(theta*84.);
    vec3 base=vec3(.035,.045,.050);
    float metal=.68, rough=.34, emission=0.;
    vec3 lightInk=vec3(0.);
    if(h.m==1) {
      float pool=exp(-.07*(sq(pos.x-.4)+sq(pos.z+.3)));
      vec3 floorColor=mix(vec3(.010,.015,.019),vec3(.05,.065,.071),pool);
      float shadow=exp(-.40*sq(pos.z)-.050*sq(pos.x-.5));
      vec3 bench=floorColor*(.91-.75*shadow)*(.91+.14*noise(pos.xz*16.))+
        vec3(.025,.030,.032)*exp(-sq(pos.z+1.8)*1.4)*pool;
      return mix(bench,backdrop(rd),smoothstep(4.,18.,h.t));
    }
    if(h.m==2 || h.m==12 || h.m==7) {
      base=h.m==2?vec3(.048,.056,.061):h.m==12?vec3(.15,.172,.178):vec3(.10,.105,.101);
      rough=h.m==12?.33:.25;
      float heightStripe=.5+.5*sin(p.y*320.);
      float knurl=pow(.5+.5*cos(theta*125.+p.y*26.),2.);
      if(top<.4) {
        base*=h.m==7?.47+.64*knurl:.87+.2*heightStripe;
        if(h.m==7) n=normalize(n+vec3(-n.z,0,n.x)*sin(theta*125.+p.y*26.)*.17);
      }
      base*=.85+.22*grain+.14*scrape;
      if(h.m==12 && act==0 && top>.8) {
        float rule=1.-smoothstep(.010,.023,periodic((pos.x+.4)*10.));
        base+=vec3(.21)*rule*smoothstep(.64,.71,abs(pos.z));
      }
      if(h.m==12 && act==1 && top>.8) {
        vec2 board=vec2(pos.x+.13,pos.z-.10)*2.8;
        vec2 q=fract(board+.5)-.5;
        float screw=length(q);
        float countersink=1.-smoothstep(.10,.135,screw);
        float driver=abs(q.x+.32*q.y);
        base*=1.-.69*countersink;
        base+=vec3(.23,.25,.26)*exp(-sq((screw-.134)/.016))*(.5+.5*q.y/max(screw,.005));
        base*=1.-.65*(1.-smoothstep(.005,.020,driver))*countersink;
      }
    }
    if(h.m==3 || h.m==4 || h.m==5) {
      base=h.m==3?vec3(.62,.72,.76):h.m==4?vec3(.63,.36,.139):vec3(.82,.36,.17);
      metal=.92; rough=h.m==5?.25:.21;
      float lathe=.5+.5*sin(rad*570.+noise(uv*18.)*1.8);
      if(h.m==3 && rad<.076 && top>.8) {
        float slot=abs(uv.x*.64+uv.y*.77);
        base*=1.-.72*(1.-smoothstep(.002,.005,slot))*(1.-smoothstep(.034,.048,rad));
      }
      float patina=noise(uv*7.5)+.39*noise(uv*26.);
      base*=.71+.18*lathe+.25*patina-.17*scrape;
      if(top>.55 && rad>.006) n=normalize(n+vec3(uv.x,0,uv.y)/rad*
        (.012*sin(rad*400.)+.009*sin(rad*227.))+.008*vec3(grain,0,-grain));
      if(h.m==4 && act==0 && rad>1.035 && top>.85) {
        float tick=1.-smoothstep(.035,.095,periodic(theta*120./(2.*PI)));
        float major=1.-smoothstep(.035,.11,periodic(theta*24./(2.*PI)));
        float marks=tick*smoothstep(1.095-major*.035,1.105-major*.035,rad);
        base*=1.-marks*.84;
      }
      if(h.m==5 && top>.8) {
        vec2 q=rotate(-.26)*uv;
        float focus=beat(2.8,8.);
        float interval=mix(.0005,.030,focus);
        float distance=min(abs(q.x-interval),abs(q.x+interval));
        float cut=exp(-sq(distance/mix(.031,.010,focus)))* (1.-smoothstep(.36,.415,abs(q.y)));
        float edge=exp(-sq((distance-.014)/.004))*focus*(1.-smoothstep(.36,.415,abs(q.y)));
        base=mix(base,vec3(.047,.035,.024),cut*.96)+edge*vec3(.32,.14,.048);
        float ringMark=exp(-abs(rad-.66)*280.);
        float scale=(1.-smoothstep(.015,.075,periodic(theta*72./(2.*PI))))*
          smoothstep(.60,.65,rad)*(1.-smoothstep(.678,.693,rad));
        base*=1.-max(ringMark*.34,scale*.70);
        float caustic=exp(-sq((rad-.52-.04*sin(theta*3.+.4))/.022));
        base+=vec3(.27,.133,.053)*caustic;
      }
    }
    if(h.m==6 || h.m==8 || h.m==14) {
      rough=.12; metal=.48;
      vec2 q=uv;
      float radius=h.m==8?.81:h.m==14?.746:.71;
      float wet=smoothstep(radius*.85,radius*.99,rad);
      base=vec3(.045,.104,.096)+vec3(.10,.30,.26)*wet;
      if(top>.6) {
        n=normalize(n+vec3(uv.x*.34,0.,uv.y*.34));
        float damage=hairline(q);
        if(h.m==6 && act==0) {
          float angle=atan(q.y,q.x);
          float phase=rad*rad*6.9+.22*sin(angle*2.)+.15*q.y;
          vec3 fringe=.50+.50*cos(2.*PI*phase+vec3(.1,.85,1.37));
          base+=vec3(.13,.23,.21)*fringe*(.75-.45*wet);
          lightInk+=damage*vec3(.83,.58,.36);
        } else if(h.m==8 || h.m==14) {
          q+=vec2(.12,-.045);
          float flaw=h.m==8?1.:.035;
          float phase=dot(q,q)*(h.m==8?10.8:8.)+
            flaw*(.39*exp(-9.*dot(q-vec2(.22,.14),q-vec2(.22,.14)))+.12*sin(q.x*9.+q.y*2.4));
          float depth=exp(-1.13*rad*rad);
          float interference=pow(.5+.5*cos(2.*PI*phase),2.4);
          vec3 film=.5+.5*cos(2.*PI*phase*vec3(.926,.998,1.050)+vec3(.02,.31,.53));
          vec3 sodium=vec3(.72,.396,.11)*interference;
          vec3 fringe=mix(sodium,film*vec3(.25,.51,.56),.4+rad*.12);
          base=vec3(.037,.064,.074)+fringe*depth;
          lightInk+=fringe*.095*depth+damage*.19*flaw*vec3(.9,.68,.46);
        } else {
          float residue=noise(q*26.)*noise(q*84.);
          base+=vec3(.16,.23,.21)*smoothstep(.24,.68,residue);
        }
      } else {
        base+=vec3(.055,.28,.22)*(.5+.5*cos(p.y*251.));
        emission=.12;
      }
    }
    if(h.m==9) {
      vec2 q=rotate(spin())*uv;
      float groove=min(periodic(q.x*5.8),periodic(q.y*5.8));
      float cell=smoothstep(.015,.085,groove);
      float wash=noise(q*vec2(15.,19.))*noise(q*60.);
      float rings=.5+.5*sin(rad*271.+noise(q*11.)*2.);
      base=mix(vec3(.031,.049,.052),vec3(.24,.209,.17),cell)*(.68+.35*rings);
      float wetFlow=.5+.5*sin(rad*34.+5.*atan(q.y,q.x)+6.*noise(q*4.));
      base=mix(base,vec3(.47,.48,.40),smoothstep(.21,.58,wash)*(.35+.32*wetFlow));
      n=normalize(n+vec3(cos(theta)*.10,0.,sin(theta)*.10)*wetFlow+
        vec3(.024*(noise(q*78.)-.5),0.,.024*(noise(q*82.+45.)-.5)));
      lightInk+=vec3(.2,.24,.23)*flecks(q,67.)+vec3(.075,.093,.085)*pow(wetFlow,7.)*cell;
      rough=.21; metal=.44;
    }
    if(h.m==10) {
      vec2 q=p.xz; float r=length(q), angle=atan(q.y,q.x);
      float ticks=(1.-smoothstep(.035,.095,periodic(angle*45./(2.*PI))))*
        smoothstep(.70,.77,r)*(1.-smoothstep(.84,.88,r));
      float major=(1.-smoothstep(.023,.07,periodic(angle*9./(2.*PI))))*
        smoothstep(.62,.69,r)*(1.-smoothstep(.85,.88,r));
      float needle=.65+.31*sin(spin()*.63);
      vec2 rotated=rotate(needle)*q;
      float hand=(1.-smoothstep(.012,.029,abs(rotated.x)))*smoothstep(-.12,-.07,rotated.y)*
        (1.-smoothstep(.65,.723,rotated.y));
      float digits=0.;
      for(int k=0;k<5;k++) {
        float phi=2.75-float(k)*.63;
        vec2 center=.54*vec2(cos(phi),sin(phi));
        digits=max(digits,numeral((q-center)/.118,k*2));
      }
      base=mix(vec3(.83,.753,.565)*(.99+.02*grain),vec3(.019,.026,.025),max(max(ticks,major),max(digits,1.-smoothstep(.055,.095,r))));
      base=mix(base,vec3(.49,.068,.028),hand);
      lightInk+=base*.18; rough=.56; metal=.13;
    }
    if(h.m==16) {base=vec3(.42,.031,.022);lightInk=vec3(.13,.008,.002);rough=.10;metal=.65;}
    vec3 light=normalize(vec3(-2.2,4.7,2.8)-pos), opposing=normalize(vec3(.68,.54,-.48));
    float a=max(0.,dot(n,light)), b=max(0.,dot(n,opposing));
    vec3 bounced=studio(reflect(rd,n),rough);
    float ao=.65+.35*smoothstep(.24,.80,pos.y);
    float glint=pow(max(0.,dot(n,normalize(view+opposing))),mix(24.,130.,1.-rough));
    Hit shadow=world(pos+n*.007,light);
    float shadeKey=shadow.t<5.?.27+.18*smoothstep(.04,2.,shadow.t):1.;
    float spot=.70+.30*exp(-.24*sq(pos.z)-.14*sq(pos.x-.25));
    vec3 diffuse=base*(.125+1.04*a*shadeKey+.20*b)*mix(1.,.60,metal);
    vec3 specular=bounced*mix(vec3(.20),base,metal)*(.46+.26*(1.-rough)+.50*rim);
    return ((diffuse+specular*mix(.70,1.,shadeKey)+warm*glint*.57+base*emission)*ao+lightInk)*spot;
  }
  vec3 optical(vec3 ro,vec3 rd,Hit lens) {
    vec3 p=ro+rd*lens.t,n=lens.n;
    float cosine=sat(dot(-rd,n));
    float fres=.042+.958*pow(1.-cosine,5.);
    float r=length(lens.p.xz),facet=1.-smoothstep(.01,.25,abs(n.y));
    vec3 entry=refract(rd,n,1./1.53);
    float thick=max(.04,.51-.39*r*r);
    float advance=thick/max(.22,abs(entry.y));
    vec3 inside=p+entry*advance;
    vec3 bottom=normalize(vec3(-inside.x*.41,1.,-inside.z*.41));
    vec3 back=refract(entry,bottom,1.53);
    if(dot(back,back)<.01) back=reflect(entry,-bottom);
    // Полевой компонент составного объектива возвращает главный луч к оптической оси.
    float field=1.-smoothstep(.82,1.07,r);
    vec3 chief=normalize(vec3(-lens.p.x*.51,-1.,-lens.p.z*.51));
    back=normalize(mix(back,chief,field*.82));
    inside=mix(inside,vec3(lens.p.x*.78,1.10,lens.p.z*.78),field*.69);
    Hit image=world(inside,back);
    vec3 transmitted=shade(image,inside,back);
    vec3 reflection=studio(reflect(rd,n),.035);
    vec3 absorption=exp(-vec3(.41,.12,.100)*advance);
    float edge=smoothstep(.72,1.05,r);
    vec3 col=mix(transmitted*absorption,reflection,sat(fres+.12*edge));
    float bevel=smoothstep(.95,1.03,r)*(.26+.74*facet);
    vec3 spectrum=.55+.45*cos(vec3(0.,1.8,3.3)+14.*r+3.*atan(lens.p.z,lens.p.x));
    col+=bevel*(cool*.15+spectrum*.16);
    float dust=flecks(lens.p.xz,18.)+.3*flecks(lens.p.xz,54.);
    col+=vec3(.16,.17,.16)*dust+scuffs(lens.p.xz)*.010;
    return col;
  }
  void camera(out vec3 eye,out vec3 target,out float focal,out float offset) {
    if(act==0) {
      float first=beat(0.,9.2), second=beat(7.,17.7), third=beat(18.,24.);
      eye=mix(vec3(-1.08,2.64,2.58),vec3(-.48,3.22,1.97),first);
      eye=mix(eye,vec3(.24,3.35,1.01),second);
      eye=mix(eye,vec3(.43,3.04,.74),third);
      target=mix(vec3(.02,1.06,-.04),vec3(.02,.91,-.01),first);
      target=mix(target,vec3(.02,1.00,.02),second);
      focal=mix(1.42,1.53,first)+.03*second+.02*third;offset=.245-.055*second;
    } else {
      float draw=beat(0.,13.), cross=beat(7.,23.), finish=beat(20.,29.);
      target=mix(vec3(-1.54,.80,.01),vec3(-1.30,.77,-.01),draw);
      target=mix(target,vec3(1.21,.85,-.03),cross);
      target=mix(target,vec3(3.37,.70,.0),finish);
      vec3 delta=mix(vec3(.08,1.22,1.44),vec3(.25,2.05,3.34),draw);
      delta=mix(delta,vec3(.23,2.06,3.05),cross);
      delta=mix(delta,vec3(2.18,1.91,2.88),finish);
      eye=target+delta;
      focal=mix(1.47,1.31,draw)-.08*finish;offset=mix(.20,.075,cross);
    }
  }
  void main() {
    vec2 uv=(gl_FragCoord.xy-resolution*.5)/resolution.y;
    vec3 eye,target;float focal,offset;
    camera(eye,target,focal,offset);
    vec3 front=normalize(target-eye),right=normalize(cross(front,vec3(0,1,0))),up=cross(right,front);
    float ratio=resolution.x/resolution.y;
    vec3 rd=normalize(front*focal+(uv.x-offset*min(1.,ratio/1.5))*right+uv.y*up);
    Hit h=world(eye,rd);
    vec3 col=shade(h,eye,rd);
    if(act==0) {
      Hit lens=glass(eye,rd);
      if(lens.t<h.t) { col=optical(eye,rd,lens);h.t=lens.t; }
    }
    vec2 frame=uv/vec2(ratio,1.);
    float vignette=1.-.37*smoothstep(.20,.69,length(frame));
    float grain=hash(gl_FragCoord.xy+floor(seconds*12.)*.17)-.5;
    col=max(col*vignette,0.);
    col=1.-exp(-col*1.50);
    col=pow(col,vec3(.78,.79,.80))+grain*.011;
    float focus=length(eye-target)-(act==0?.24:.02);
    float blur=sat((abs(h.t-focus)-.15)*(act==0?.56:.40));
    pixel=vec4(col,blur);
  }`

  const develop = `#version 300 es
  precision highp float;
  uniform sampler2D negative;
  uniform vec2 resolution;
  out vec4 pixel;
  void main() {
    vec2 uv=gl_FragCoord.xy/resolution;
    vec4 center=texture(negative,uv);
    float radius=center.a*center.a*min(8.,resolution.y*.0088);
    vec3 sum=center.rgb*2., bloom=vec3(0.);
    for(int i=0;i<12;i++) {
      float ix=float(i)+.5, angle=ix*2.39996323;
      vec2 direction=vec2(cos(angle),sin(angle))*sqrt(ix/12.);
      sum+=texture(negative,uv+direction*radius/resolution).rgb;
      vec3 lamp=texture(negative,uv+direction*9./resolution).rgb;
      bloom+=max(lamp-.55,0.);
    }
    vec3 col=sum/14.+bloom/12.*vec3(.14,.097,.08);
    pixel=vec4(col,1.);
  }`

  function compile(gl, type, source) {
    const shader = gl.createShader(type)
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader))
    return shader
  }

  window.makeOptical = function makeOptical(canvas) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' })
    if (!gl) throw new Error('Для оптического стенда требуется WebGL 2.')
    function createProgram(source) {
      const program = gl.createProgram()
      gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, vertex))
      gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, source))
      gl.linkProgram(program)
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program))
      return program
    }
    const program = createProgram(fragment), film = createProgram(develop),
      target = gl.createFramebuffer(), texture = gl.createTexture(),
      filmSize = gl.getUniformLocation(film, 'resolution')
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.bindFramebuffer(gl.FRAMEBUFFER, target)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0)
    const size = gl.getUniformLocation(program, 'resolution'),
      time = gl.getUniformLocation(program, 'seconds'),
      scene = gl.getUniformLocation(program, 'act')
    let storedWidth = 0, storedHeight = 0
    return function render(name, elapsed) {
      const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight
      gl.bindTexture(gl.TEXTURE_2D, texture)
      if (storedWidth !== w || storedHeight !== h) {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
        storedWidth = w
        storedHeight = h
      }
      gl.bindTexture(gl.TEXTURE_2D, null)
      gl.bindFramebuffer(gl.FRAMEBUFFER, target)
      gl.useProgram(program)
      gl.viewport(0, 0, w, h)
      gl.uniform2f(size, w, h)
      gl.uniform1f(time, elapsed)
      gl.uniform1i(scene, name === 'reader' ? 0 : 1)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.useProgram(film)
      gl.bindTexture(gl.TEXTURE_2D, texture)
      gl.uniform2f(filmSize, w, h)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }
  }
})()

;
// Два физических масштаба. Вода, геометрия, схема и материалы строятся при запуске.
window.makeOcean = function makeOcean(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: true, preserveDrawingBuffer: true })
  if (!gl) throw new Error('Для моря требуется WebGL 2')

  const common = `
    precision highp float;
    precision highp int;
    uniform vec3 eye, rightV, upV, forwardV;
    uniform vec2 size;
    uniform float lens, clockTime;
    uniform int scene, mirror;
    uniform sampler2D grain;
    const float PI = 3.14159265359;
    float ns(vec2 p){return textureLod(grain,(p+.5)/256.,0.).r;}
    float fb(vec2 p){return .54*ns(p)+.26*ns(p*2.07+13.)+.13*ns(p*4.31+31.)+.07*ns(p*8.74);}
    vec4 projectPoint(vec3 position){
      vec3 q=position-eye;
      float z=dot(q,forwardV), nearZ=.055, farZ=420.;
      return vec4(dot(q,rightV)*lens*size.y/size.x,dot(q,upV)*lens,
        ((farZ+nearZ)*z-2.*farZ*nearZ)/(farZ-nearZ),z);
    }
    float shelter(vec2 p){
      float wallZ=-1.25-.36*p.x;
      return smoothstep(-.70,2.8,p.x)*smoothstep(-.25,1.55,wallZ-p.y);
    }
    float pulse(vec2 p){
      float front=5.9-(clockTime-5.1)*.78;
      float delta=p.y-front-.06*sin(1.5*p.x);
      float shadow=smoothstep(-.45,.68,p.x)*(1.-smoothstep(-1.2,.7,p.y));
      return exp(-delta*delta*1.24)*(1.-.93*shadow);
    }
    float waterH(vec2 p){
      if(scene==0){
        float tail=clockTime-12.8, impact=exp(-pow((tail-.45)*.76,2.));
        float rip=.014*sin(p.x*2.+p.y*2.7+clockTime*1.6)+.009*sin(dot(p,vec2(6.,-2.))-clockTime);
        return rip+.67*pulse(p)+impact*.13*sin(p.y*4.+tail*3.)*exp(-.9*abs(p.y))*smoothstep(-.4,1.5,p.x);
      }
      float hush=1.-.92*shelter(p);
      float a=dot(p,vec2(.34,.92))*.61+clockTime*.96+.28*sin(p.x*.29);
      float b=dot(p,vec2(.81,.37))*1.12+clockTime*1.19;
      return hush*(.38*sin(a)+.075*sin(2.*a-.74)+.14*sin(b)+.055*sin(dot(p,vec2(-1.09,1.31))+clockTime*1.63));
    }
    float fall(){return smoothstep(12.4,15.1,clockTime);}
    vec3 beacon(){return vec3(-.4,4.12,-1.12);}
    vec3 shafts(vec3 origin,vec3 end){
      vec3 ray=end-origin;float d=min(length(ray),8.);
      vec3 sum=vec3(0.);
      for(int j=0;j<4;j++){
        vec3 q=origin+ray*((float(j)+.42)/4.);
        vec2 projected=q.xz+vec2(-.63,.48)*q.y;
        float bands=ns(projected*vec2(1.39,3.27)+vec2(clockTime*.060,.0));
        sum+=vec3(.028,.071,.070)*pow(bands,5.)*d*.25;
      }
      return sum;
    }
  `
  const triangleVertex = `#version 300 es
    void main(){vec2 a=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(a*2.-1.,0.,1.);}`
  const skyFragment = `#version 300 es
    ${common}
    out vec4 color;
    void main(){
      vec2 uv=(2.*gl_FragCoord.xy-size)/size.y;
      vec3 ray=normalize(forwardV+(uv.x*rightV+uv.y*upV)/lens);
      if(mirror==1)ray.y=-ray.y;
      float y=ray.y;
      vec3 c;
      if(scene==0){
        c=mix(vec3(.040,.062,.076),vec3(.009,.015,.025),clamp(y+.17,0.,1.));
      }else{
        float warm=pow(max(0.,dot(ray,normalize(vec3(-.58,.05,-.81)))),5.);
        c=mix(vec3(.28,.36,.43)+warm*vec3(.37,.12,.014),vec3(.040,.073,.119),smoothstep(-.02,.56,y));
        vec2 cloud=ray.xz/max(.075,y+.075)*1.52+vec2(18.+clockTime*.031,31.);
        float n=fb(cloud*2.7), billow=fb(cloud*6.2+vec2(n*2.6,0.));
        float cover=smoothstep(.31,.71,n*.73+billow*.27)*smoothstep(-.026,.065,y);
        float rim=clamp(2.8*(fb(cloud*2.7+vec2(.44,.18))-n),0.,1.);
        vec3 cloudColor=mix(vec3(.085,.12,.156),vec3(.32,.345,.365)+warm*vec3(.26,.095,.017),rim);
        c=mix(c,cloudColor,cover*.94);
        float ridge=.016+.040*fb(atan(ray.x,ray.z)*vec2(22.,.3)+9.);
        c=mix(c,vec3(.094,.15,.19),.77*(1.-smoothstep(ridge-.001,ridge+.001,y)));
        c=mix(c,vec3(.073,.116,.145),1.-smoothstep(-.03,-.004,y));
        // Сноп маяка виден в соляной дымке над горизонтом.
        vec3 ori=eye;if(mirror==1)ori.y=-ori.y;
        vec3 l=beacon()-ori;
        float angle=clockTime*.38+.6;
        vec3 dir=normalize(vec3(cos(angle),-.027,sin(angle)));
        float denom=max(.006,1.-pow(dot(ray,dir),2.));
        float t=(dot(l,ray)-dot(l,dir)*dot(ray,dir))/denom;
        float b=dot(ori+ray*t-beacon(),dir);
        float distanceTo=length(ori+ray*t-(beacon()+b*dir));
        float cone=exp(-pow(distanceTo/(.07+.062*max(b,0.)),2.))*exp(-.075*max(b,0.))*smoothstep(0.,1.,b)*step(0.,t);
        c+=vec3(.74,.59,.34)*cone*.54;
        float sun=max(0.,dot(ray,normalize(vec3(-.61,.045,-.79))));
        c+=vec3(.38,.17,.035)*pow(sun,95.);
      }
      color=vec4(c,1.);
    }`
  const solidVertex = `#version 300 es
    ${common}
    layout(location=0) in vec3 position;
    layout(location=1) in vec3 normal;
    layout(location=2) in vec3 tint;
    layout(location=3) in float material;
    out vec3 world, face, pigment;
    flat out int mat;
    void main(){
      vec3 p=position;face=normal;mat=int(material+.01);pigment=tint;
      if(mat==7){
        float a=-fall()*1.01;
        p.y+=.72;p.yz=mat2(cos(a),sin(a),-sin(a),cos(a))*p.yz;p.y-=.72;
        face.yz=mat2(cos(a),sin(a),-sin(a),cos(a))*face.yz;
      }
      if(mat==8||mat==9||mat==14){
        if(mat==14)p.z+=.071*sin(clockTime*4.+p.x*17.)*clamp((p.x-6.1)*3.,0.,1.);
        p.z-=3.26;
        vec2 rel=p.xz-vec2(6.85,-5.26);
        float h=waterH(vec2(6.85,-5.26));
        p.y+=h+.042*sin(clockTime*1.7+rel.x)*rel.x+.025*sin(clockTime+rel.y)*rel.y;
      }
      world=p;
      if(mirror==1)p.y=-p.y;
      gl_Position=projectPoint(p);
    }`
  const solidFragment = `#version 300 es
    ${common}
    in vec3 world, face, pigment;
    flat in int mat;
    out vec4 color;
    float line(float x,float thick){float a=abs(fract(x-.5)-.5);return 1.-smoothstep(thick,thick+max(fwidth(x),.002),a);}
    float digit(vec2 p,int n){
      const int bars[10]=int[10](63,6,91,79,102,109,125,7,127,111);
      const vec2 ctr[7]=vec2[7](vec2(0,.8),vec2(.36,.40),vec2(.36,-.40),vec2(0,-.8),vec2(-.36,-.40),vec2(-.36,.40),vec2(0,0));
      float dist=2.;
      for(int i=0;i<7;i++){
        if((bars[n] & (1<<i))==0)continue;
        vec2 shape=i==0||i==3||i==6?vec2(.28,.055):vec2(.052,.33);
        dist=min(dist,length(max(abs(p-ctr[i])-shape,0.)));
      }
      return 1.-smoothstep(.017,.05+fwidth(p.y)*.3,dist);
    }
    void main(){
      if(mirror==1 && world.y<-.21)discard;
      vec3 n=normalize(face), surface=pigment,p=world;
      float range=length(eye-p);
      vec2 uv=abs(n.y)>.7?p.xz:abs(n.z)>.6?p.xy:p.zy;
      float grit=fb(uv*vec2(4.6,5.1));
      float tiny=ns(uv*55.);
      vec3 light=normalize(scene==0?vec3(-.43,.88,.45):vec3(-.64,.49,-.57));
      float diffuse=max(0.,dot(n,light));
      vec3 c=surface*(scene==0?(.41+.67*diffuse):(.57+.57*diffuse));
      if(mat==1||mat==7){
        c*=.74+.29*grit+.15*tiny;
        c*=1.-.19*smoothstep(.71,.91,ns(uv*104.+9.));
        c*=1.-.36*exp(-abs(p.y-.04)*4.4);
        c+=vec3(.044,.057,.059)*pow(max(0.,dot(reflect(-light,n),normalize(eye-p))),34.);
      }else if(mat==2){
        float edge=max(line(uv.x*1.2,.013),line(uv.y*1.2,.013));
        float blend=clamp(fwidth(uv.x)*1.6+fwidth(uv.y)*1.6,0.,1.);
        c*=1.-edge*.37*(1.-blend);
        float caustic=abs(sin(p.x*3.8+sin(p.z*3.+clockTime*.8))+.84*sin(p.z*3.2+sin(p.x*2.1-clockTime*.68)));
        c+=vec3(.14,.27,.24)*exp(-caustic*8.)*(.63+.37*sin(p.x*2.1+p.z));
        float shade=exp(-2.9*abs(p.z+.24))*smoothstep(.1,.65,abs(p.x))*(1.-smoothstep(3.24,3.72,abs(p.x)));
        c*=1.-.48*shade;
      }else if(mat==3){
        c=pigment*(1.04+.15*sin(p.y*57.));
      }else if(mat==4){
        c*=.77+.34*grit+.12*tiny;
        float wet=1.-smoothstep(-.2,.6,p.y);
        c=mix(c,c*.53+vec3(.045,.058,.058)*diffuse,wet);
      }else if(mat==5){
        c*=.83+.27*grit+.075*tiny;
        float plank=line(uv.y*8.6,.019);c*=1.-plank*.19;
        float grime=fb(uv*vec2(3.3,.67));c*=.89+.17*grime;
      }else if(mat==6){
        float tile=line(uv.x*6.+floor(uv.y*5.)*.5,.045)*.23+line(uv.y*5.,.045)*.30;
        c*=.87+.22*grit-tile;
      }else if(mat==8){
        float paint=fb(vec2(uv.x*2.1,uv.y*20.));
        float seam=line(p.y*21.,.022);
        c*=.77+.30*paint+.075*tiny-.16*seam;
        c+=vec3(.06,.074,.071)*pow(max(0.,dot(reflect(-light,n),normalize(eye-p))),19.);
      }else if(mat==9){
        c=pigment*(.64+.43*pow(1.-max(0.,dot(normalize(eye-p),n)),2.));
        c+=vec3(.07,.10,.11)*smoothstep(.27,.72,grit);
      }else if(mat==12){
        // Чертежи проектных вариантов на внутреннем световом столе.
        vec2 t=vec2(p.x*1.18,p.y*1.6),cell=floor(t),a=fract(t)-.5;
        float index=(cell.x+7.)+10.*(cell.y-1.);
        if(index>3.+floor(clockTime*3.6))discard;
        float frame=step(max(abs(a.x)/.462,abs(a.y)/.46),1.);
        float grid=max(line(t.x*9.,.015),line(t.y*8.,.015));
        float k=fract(sin(dot(cell,vec2(86.,25.)))*745.32);
        float h=-.13+.20*exp(-pow((a.x-.02)*4.,2.))+.07*sin(a.x*(15.+9.*k));
        float graph=1.-smoothstep(.007,.017+fwidth(t.y),abs(a.y-h));
        c=mix(vec3(.026,.047,.055),vec3(.075,.16,.16)+vec3(.21,.57,.51)*graph+.04*grid,frame);
      }else if(mat==13){
        float y=p.y+1.,x=p.x-2.97;
        float band=mod(floor(y*10.),2.)*step(abs(x+.048),.029);
        c=mix(vec3(.84,.80,.64),vec3(.63,.158,.099),band);
        float tick=(1.-smoothstep(.04,.12,fract(y*20.)))*step(x,-.012);
        c=mix(c,vec3(.086,.101,.096),tick);
        vec2 letter=vec2((x-.035)/.047,(fract(y*5.)-.5)/.22);
        int mark=int(mod(floor(y*5.)+20.,10.));
        c=mix(c,vec3(.105,.126,.116),digit(letter,mark));
        c*=.90+.09*grit+.045*tiny;
        c+=vec3(.13,.13,.103)*pow(max(0.,dot(reflect(-light,n),normalize(eye-p))),35.);
      }
      if(scene==0){
        if(p.y<.05 && mat!=2 && abs(p.x)<4.24 && abs(p.z)<6.2)c+=vec3(.025,.065,.06)*(1.+sin(p.x*8.+sin(p.z*4.+clockTime)));
        c+=vec3(.018,.028,.031)*clamp(n.y+.3,0.,1.);
        c=mix(c,vec3(.035,.058,.071),1.-exp(-.011*range));
      }else{
        float lightPool=exp(-.095*length(p.xz-vec2(7.,-8.)));
        c+=surface*vec3(.15,.069,.01)*lightPool;
        c=mix(c,vec3(.20,.265,.30),1.-exp(-.009*range));
      }
      if(eye.y<waterH(eye.xz)&&mirror==0){
        vec3 tr=exp(-min(range,18.)*vec3(.34,.15,.12));
        c=c*tr+vec3(.023,.19,.20)*(1.-tr)+shafts(eye,p);
      }
      color=vec4(c,1.);
    }`
  const waterVertex = `#version 300 es
    ${common}
    layout(location=0) in vec2 position;
    out vec3 world;
    void main(){world=vec3(position.x,waterH(position),position.y);gl_Position=projectPoint(world);}`
  const waterFragment = `#version 300 es
    ${common}
    uniform sampler2D transmitted,reflected;
    in vec3 world;
    out vec4 color;
    float rip(vec2 p,float f){
      float k=scene==0?1.42:.78;
      float amp=scene==0?.018:mix(.043,.010,shelter(p));
      vec2 v=p*k;
      float drift=clockTime*.75;
      float a=sin(dot(v,vec2(4.7,2.6))+drift*2.2+1.6*ns(v*1.8));
      float b=sin(dot(v,vec2(-4.7,8.4))+drift*2.9+1.9*ns(v*3.6));
      float c=sin(dot(v,vec2(15.2,10.6))-drift*4.3+2.0*ns(v*6.1));
      return amp*(a+.43*b*(1.-smoothstep(.06,.23,f))+.23*c*(1.-smoothstep(.025,.13,f)));
    }
    void main(){
      vec2 p=world.xz,uv=gl_FragCoord.xy/size;
      float distanceTo=length(eye-world),foot=distanceTo/size.y;
      float e=max(.012,foot*.56);
      vec2 ax=vec2(e,0.);
      float hx=waterH(p+ax.xy)-waterH(p-ax.xy)+rip(p+ax.xy,foot)-rip(p-ax.xy,foot);
      float hz=waterH(p+ax.yx)-waterH(p-ax.yx)+rip(p+ax.yx,foot)-rip(p-ax.yx,foot);
      vec3 n=normalize(vec3(-hx,2.*e,-hz)),i=normalize(world-eye);
      bool wet=eye.y<waterH(eye.xz);
      if(wet)n=-n;
      float cosine=clamp(dot(n,-i),0.,1.);
      float fres=.038+.87*pow(1.-cosine,4.4);
      vec2 bend=vec2(dot(n,rightV),dot(n,upV)-dot(vec3(0.,wet?-1.:1.,0.),upV));
      vec2 off=bend*(scene==0?.050:.045)/(1.+.019*distanceTo);
      vec3 below=texture(transmitted,clamp(uv-off,.002,.998)).rgb;
      vec3 above=texture(reflected,clamp(uv+off*1.7,.002,.998)).rgb;
      vec3 tint=scene==0?vec3(.02,.22,.218):vec3(.031,.123,.156);
      float deep=scene==0?.37:.70;
      vec3 c=mix(mix(below,tint,deep),above,fres);
      vec3 light=normalize(scene==0?vec3(-.36,.82,.46):vec3(-.55,.24,-.8));
      float glint=max(0.,dot(reflect(i,n),light));
      c+=vec3(.98,.77,.45)*(pow(glint,65.)*.43+pow(glint,230.)*.71);
      if(scene==0){
        float crest=pulse(p),nearest=abs(p.y-.04);
        float foam=crest*smoothstep(.38,.72,fb(p*vec2(17.,11.)+clockTime*.57))*.84;
        foam+=exp(-3.6*nearest)*exp(-pow((clockTime-13.2)*.55,2.))*(.4+.6*ns(p*15.));
        c=mix(c,vec3(.78,.89,.85),clamp(foam,0.,.92));
        float meniscus=exp(-11.*min(abs(abs(p.x)-4.2),abs(abs(p.y)-6.0)));
        c+=vec3(.11,.19,.17)*meniscus;
      }else{
        float crest=smoothstep(.26,.55,world.y)*(1.-shelter(p));
        float barrier=exp(-1.75*abs(p.y-(-1.25-.36*p.x)))*smoothstep(-2.,-.2,p.x)*(1.-smoothstep(7.,10.,p.x));
        float streak=fb(p*vec2(7.,3.)+vec2(clockTime*.41,clockTime*.12));
        float filaments=abs(sin(p.x*10.+p.y*6.+ns(p*8.)*5.)+sin(p.y*10.+ns(p*5.)*4.));
        float lace=exp(-filaments*4.5);
        float foam=smoothstep(.38,.70,streak)*(crest*.75+barrier*(.31+.19*sin(clockTime+p.x)))*(.44+lace*.82);
        c=mix(c,vec3(.69,.79,.81),min(.92,foam));
        float distanceHaze=1.-exp(-distanceTo*.0078);
        c=mix(c,vec3(.22,.29,.32),distanceHaze);
      }
      if(wet){
        vec3 bendRay=refract(i,n,1.333);
        float internal=step(dot(bendRay,bendRay),.01);
        c=mix(below*.76+vec3(.015,.079,.09),above*.65+vec3(.02,.11,.12),internal*.92);
        c+=vec3(.06,.12,.11)*pow(1.-cosine,2.)+shafts(eye,world);
      }
      color=vec4(c,1.);
    }`
  const glassFragment = `#version 300 es
    ${common}
    in vec3 world, face, pigment;
    flat in int mat;
    out vec4 color;
    void main(){
      float v=pow(1.-abs(dot(normalize(eye-world),normalize(face))),2.);
      float wet=1.-smoothstep(-.1,.18,world.y);
      float smudge=ns(world.xz*vec2(4.,16.)+world.y*12.);
      color=vec4(mix(vec3(.10,.32,.34),vec3(.48,.72,.73),v),.024+.11*v+.025*wet*smudge);
    }`
  const pointVertex = `#version 300 es
    ${common}
    layout(location=0) in vec3 position;
    layout(location=1) in vec3 tint;
    layout(location=2) in float radius;
    out vec3 pigment;
    flat out int bubble;
    void main(){
      vec3 p=position;bubble=radius<0.?1:0;
      if(bubble==1){
        float phase=fract(p.y+clockTime*(.13+.049*fract(p.x*17.2)));
        p.y=-.93+phase*.91;p.x+=.032*sin(clockTime+p.z*8.);p.z+=.027*cos(clockTime*1.1+p.x*9.);
      }
      if(mirror==1)p.y=-p.y;
      gl_Position=projectPoint(p);gl_PointSize=clamp(abs(radius)*size.y*lens/max(.1,gl_Position.w),1.,115.);
      pigment=tint;
      if(bubble==1){
        if(mirror==1||clockTime<10.)pigment*=0.;
        else pigment*=.56+.44*sin(clockTime*1.44+p.x*7.);
      }
    }`
  const pointFragment = `#version 300 es
    precision highp float;
    precision highp int;
    in vec3 pigment;flat in int bubble;out vec4 color;
    void main(){float r=length(gl_PointCoord-.5)*2.;float a=(exp(-r*r*8.)*.48+exp(-r*r*85.)*.96)*(1.-smoothstep(.55,1.,r));
      if(bubble==1)a=(1.-smoothstep(.08,.24,abs(r-.72)))*(.22+.56*(1.-gl_PointCoord.y));
      color=vec4(pigment*a,1.);}`

  function program(vertexSource, fragmentSource) {
    const handle=gl.createProgram()
    for (const [type, source] of [[gl.VERTEX_SHADER,vertexSource],[gl.FRAGMENT_SHADER,fragmentSource]]) {
      const shader=gl.createShader(type)
      gl.shaderSource(shader,source)
      gl.compileShader(shader)
      if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader))
      gl.attachShader(handle,shader)
      gl.deleteShader(shader)
    }
    gl.linkProgram(handle)
    if (!gl.getProgramParameter(handle,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(handle))
    const names=['eye','rightV','upV','forwardV','size','lens','clockTime','scene','mirror','grain','transmitted','reflected']
    return {handle, ...Object.fromEntries(names.map(name=>[name,gl.getUniformLocation(handle,name)]))}
  }
  const sky=program(triangleVertex,skyFragment), solid=program(solidVertex,solidFragment),
    water=program(waterVertex,waterFragment), glass=program(solidVertex,glassFragment),
    lamps=program(pointVertex,pointFragment), empty=gl.createVertexArray()
  const add=(a,b)=>a.map((x,i)=>x+b[i]), sub=(a,b)=>a.map((x,i)=>x-b[i]),
    scale=(a,r)=>a.map(x=>x*r), cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],
    norm=a=>scale(a,1/(Math.hypot(...a)||1))
  let seed=128372
  function random() {seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
  function texture() {
    const tx=gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D,tx)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR)
    return tx
  }
  const noise=texture(), noiseData=Uint8Array.from({length:65536},()=>Math.floor(random()*256))
  gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,256,256,0,gl.RED,gl.UNSIGNED_BYTE,noiseData)
  function buffer(data,layout,indices) {
    const vao=gl.createVertexArray(), stride=layout.reduce((a,b)=>a+b,0)
    gl.bindVertexArray(vao)
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW)
    let offset=0
    layout.forEach((len,i)=>{
      gl.enableVertexAttribArray(i)
      gl.vertexAttribPointer(i,len,gl.FLOAT,false,stride*4,offset*4)
      offset+=len
    })
    if(indices){
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer())
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint32Array(indices),gl.STATIC_DRAW)
    }
    return {vao,count:indices?indices.length:data.length/stride}
  }
  const colors={
    steel:[.19,.29,.33], bright:[.48,.58,.56], ink:[.037,.055,.067], ivory:[.78,.75,.63],
    brass:[.62,.42,.20], orange:[.77,.24,.085], tile:[.36,.47,.46], stone:[.40,.40,.35],
    beam:[.92,.95,.83], amber:[1,.66,.27], wood:[.34,.21,.125]
  }
  function builder() {
    const vertices=[], glasswork=[], lights=[]
    function tri(a,b,c,col,mat=0,into=vertices){
      const normal=norm(cross(sub(b,a),sub(c,a)))
      for (const p of [a,b,c]) into.push(...p,...normal,...col,mat)
    }
    function quad(a,b,c,d,col,mat=0,into=vertices) {
      tri(a,b,c,col,mat,into);tri(a,c,d,col,mat,into)
    }
    function box(x,y,z,w,h,d,col,mat=0){
      const p=[[x-w/2,y-h/2,z-d/2],[x+w/2,y-h/2,z-d/2],[x+w/2,y+h/2,z-d/2],[x-w/2,y+h/2,z-d/2],
        [x-w/2,y-h/2,z+d/2],[x+w/2,y-h/2,z+d/2],[x+w/2,y+h/2,z+d/2],[x-w/2,y+h/2,z+d/2]]
      for(const f of [[0,3,2,1],[4,5,6,7],[0,4,7,3],[1,2,6,5],[3,7,6,2],[0,1,5,4]])
        quad(...f.map(i=>p[i]),col,mat)
    }
    function cylinder(a,b,r,s,col,mat=0,count=10){
      const axis=norm(sub(b,a)),u=norm(cross(axis,Math.abs(axis[1])>.9?[1,0,0]:[0,1,0])),v=cross(axis,u)
      const radial=i=>add(scale(u,Math.cos(i*2*Math.PI/count)),scale(v,Math.sin(i*2*Math.PI/count)))
      for(let i=0;i<count;i++){
        const q=radial(i),n=radial(i+1),a0=add(a,scale(q,r)),a1=add(a,scale(n,r)),b0=add(b,scale(q,s)),b1=add(b,scale(n,s))
        quad(a0,a1,b1,b0,col,mat);tri(b,b0,b1,col,mat);tri(a,a1,a0,col,mat)
      }
    }
    function rock(x,y,z,r,h,d,col) {
      const rings=[],count=7, offset=random()*5
      for(const [level,factor] of [[-.5,.74],[-.13,1],[.27,.84],[.51,.46]]){
        const row=[]
        for(let j=0;j<count;j++){
          const theta=offset+j*2*Math.PI/count, k=factor*(.84+.29*random())
          row.push([x+k*r*Math.cos(theta),y+h*(level+.12*(random()-.5)),z+k*d*Math.sin(theta)])
        }
        rings.push(row)
      }
      for(let k=0;k<3;k++)for(let j=0;j<count;j++){
        const l=(j+1)%count
        quad(rings[k][l],rings[k][j],rings[k+1][j],rings[k+1][l],scale(col,.83+.34*random()),4)
      }
      for(let j=1;j<count-1;j++)tri(rings[3][0],rings[3][j+1],rings[3][j],col,4)
    }
    const glow=(p,col,r)=>lights.push(...p,...col,r)
    const finish=()=>({solid:buffer(vertices,[3,3,3,1]),glass:buffer(glasswork,[3,3,3,1]),lights:buffer(lights,[3,3,1])})
    return {tri,quad,box,cylinder,rock,glow,finish,glasswork}
  }
  function basinWorld(){
    const g=builder(),{box,quad,cylinder,glow}=g,c=colors
    box(0,-1.12,0,8.62,.20,12.52,c.tile,2)
    box(0,-1.32,0,9.05,.17,12.86,c.ink)
    box(0,-2.12,1,34,.16,40,[.15,.18,.18],1)
    box(0,3.8,-8.7,35,13,.22,[.13,.175,.18])
    box(-9,3.7,0,.15,12,32,[.094,.13,.145])
    box(0,7.0,-1,34,.12,34,[.14,.17,.17])
    for(let j=0;j<18;j++){
      const x=-8.6+j*.58
      box(x,.50,-8.40,.040,2.0,.09,[.23,.29,.28])
    }
    for(let j=0;j<12;j++){
      const z=-5.6+j*.97
      box(4.77,-1.53,z,.91,.046,.071,c.steel)
      box(-4.77,-1.53,z,.91,.046,.071,c.steel)
    }
    // Профиль жёсткости, зажимы и кромка стекла дают резервуару настоящий масштаб.
    for(const side of [-1,1]){
      const x=side*4.24
      box(x,-1.00,0,.16,.17,12.65,c.steel)
      box(x,.90,0,.046,.040,12.47,[.50,.70,.65],3)
      quad([x,-1.0,-6.2],[x,-1.,6.2],[x,.89,6.2],[x,.89,-6.2],c.steel,0,g.glasswork)
      for(let z=-6.2;z<=6.21;z+=3.1){
        box(x,-.08,z,.085,1.94,.10,c.steel)
        box(x,.80,z,.14,.13,.16,c.bright)
        box(x,-1.62,z,.14,.90,.12,c.steel)
        for(const y of [-.79,.69])cylinder([x-.074,y,z],[x+.074,y,z],.033,.033,c.brass,0,6)
      }
    }
    for(const z of [-6.20,6.20]){
      box(0,.90,z,8.52,.047,.046,[.48,.69,.65],3)
      quad([-4.23,-1.,z],[4.23,-1.,z],[4.23,.89,z],[-4.23,.89,z],c.steel,0,g.glasswork)
      box(0,-1.02,z,8.64,.12,.13,c.steel)
    }
    // Два независимых стенда занимают одну поперечную створку волнового поля.
    for(const x of [-2.0,1.92]){
      box(x,-.93,.10,3.12,.16,1.58,c.bright,1)
      for(const side of [-1,1])box(x+side*1.3,-.84,.10,.13,.13,1.66,c.brass)
    }
    for(let j=0;j<5;j++){
      const x=-3.33+j*.64
      box(x,-.09,0,.60,1.30,.27,[.66,.37,.21],7)
      box(x,.564,0,.60,.035,.29,[.80,.57,.30],7)
      box(x,-.45,.156,.46,.033,.036,c.brass,7)
      cylinder([x-.24,-.73,0],[x+.24,-.73,0],.095,.095,c.ink)
    }
    const concrete=[.61,.64,.56]
    for(const [row,z] of [[0,-.31],[1,.27]]){
      for(let j=0;j<5;j++){
        const x=.57+j*.57+.12*row
        cylinder([x,-.67,z],[x+.035,.47,z+.09],.184,.15,concrete,1,6)
        cylinder([x-.23,-.42,z+.26],[x+.21,.22,z-.22],.145,.168,concrete,1,5)
        cylinder([x+.26,-.35,z+.23],[x-.18,.22,z-.18],.15,.16,[.57,.60,.53],1,5)
      }
    }
    // Репер измерения, с размеченной эмалью и скобой, опущен до самого дна.
    box(2.97,.12,1.55,.16,2.29,.085,c.ivory,13)
    cylinder([2.97,-.98,1.55],[2.97,-.80,1.55],.22,.18,c.steel,0,14)
    box(2.98,.88,1.55,.20,.065,.13,c.brass)
    for(const y of [-.75,.05,.94])cylinder([2.916,y,1.575],[2.916,y,1.612],.013,.013,c.brass,0,8)
    for(let j=0;j<110;j++){
      const x=-.37+3.52*random(),z=-.75+3.67*random()
      glow([x,random(),z],[.43,.56,.53],-(.006+.013*random()))
    }
    for(let j=0;j<23;j++){
      const x=-3.77+j*.34
      box(x,-.05,5.84,.285,1.58,.092,[.21,.28,.26],1)
      box(x,.60,5.84,.30,.06,.16,c.brass)
    }
    cylinder([-4.09,.83,5.84],[4.09,.83,5.84],.062,.062,c.bright,0,14)
    for(let k=0;k<3;k++){
      const x=-6.8+k*6.3
      box(x,3.30,-8.35,.17,7.3,.2,c.ink)
      box(x,6.40,-.7,.17,.27,18,c.ink)
      for(let j=0;j<3;j++){
        const z=-6.+j*5
        box(x+1.,5.91,z,3.1,.12,.24,c.ink)
        box(x+1.,5.82,z,2.92,.045,.15,[.81,.91,.84],3)
      }
    }
    box(.9,2.53,-8.39,12.4,3.75,.17,c.steel)
    box(.9,2.54,-8.225,12.15,3.47,.05,[.15,.32,.29],12)
    box(-5.7,-.68,-6.87,4.62,.14,1.9,c.wood,1)
    box(5.1,-.56,-7.08,3.84,.14,1.58,c.wood,1)
    for(let k=0;k<6;k++){
      const x=-6.6+k*.60
      box(x,-.40,-6.91,.46,.40,.54,k%2?c.steel:c.ink)
      box(x,-.32,-6.63,.31,.16,.014,[.24,.54,.49],3)
      glow([x+.16,-.43,-6.61],c.amber,.17)
    }
    for(const x of [-6.0,5.8]){
      for(const z of [-6.3,-7.38])box(x,-1.39,z,.11,1.28,.11,c.steel)
      cylinder([x,-.54,-6.84],[x,.43,-6.84],.038,.038,c.bright)
      cylinder([x,.43,-6.84],[x-.55,.70,-6.71],.034,.034,c.bright)
      cylinder([x-.55,.64,-6.71],[x-.55,.74,-6.71],.17,.085,c.ink)
    }
    for(let j=0;j<7;j++){
      const x=4.86+j*.27
      box(x,-.38,-6.96,.18,.30,.32,[.33,.39,.35])
      cylinder([x,-.23,-6.96],[x,-.10,-6.96],.040,.03,c.brass)
    }
    // Медный подвесной свет и шнуры лабораторных станций.
    for(const x of [-5.3,5.75]){
      cylinder([x,5.8,-5.72],[x,3.72,-5.72],.016,.016,c.ink)
      cylinder([x,3.38,-5.72],[x,3.72,-5.72],.46,.11,c.brass,0,20)
      cylinder([x,3.36,-5.72],[x,3.39,-5.72],.39,.40,c.amber,3,20)
      glow([x,3.34,-5.72],[.81,.46,.16],1.6)
    }
    return g.finish()
  }
  function shoreWorld(){
    const g=builder(),{box,tri,quad,cylinder,rock,glow}=g,c=colors
    const slate=[.20,.23,.23], land=[.205,.225,.19]
    // Ломаная береговая линия и три террасы жилой застройки.
    function quay(x){return -8.55+.76*Math.sin(x*.30)+.5*Math.sin(x*.12-2.)}
    for(let x=-34;x<39;x+=1.5){
      const l=quay(x),r=quay(x+1.5)
      quad([x,-1.9,l],[x+1.5,-1.9,r],[x+1.5,.80,r],[x,.80,l],[.26,.28,.255],4)
      quad([x,.8,l],[x+1.5,.8,r],[x+1.5,.8,-38],[x,.8,-38],land,4)
      quad([x,.85,l+.055],[x+1.5,.85,r+.055],[x+1.5,.85,r-.32],[x,.85,l-.32],slate)
    }
    for(let k=0;k<3;k++){
      const z=-14.8-k*6.3, h=1.77+k*1.33
      box(2,(h-.8)/2+.8,z-3,71,h-.8,6.3,land,4)
    }
    const houses=[[.59,.45,.32],[.62,.59,.48],[.33,.405,.40],[.39,.31,.26],[.49,.53,.48],[.56,.42,.36]],
      roofs=[[.27,.19,.156],[.17,.20,.218],[.31,.235,.195],[.215,.232,.23]]
    function house(x,y,z,w,h,d){
      const col=houses[Math.floor(random()*houses.length)], roof=roofs[Math.floor(random()*roofs.length)],
        end=z+d*.5, left=x-w*.53,right=x+w*.53, top=y+h, pitch=w*(.22+.12*random())
      box(x,y+h*.5,z,w,h,d,col,5)
      tri([left,top,end],[right,top,end],[x,top+pitch,end],col,5)
      tri([right,top,z-d*.5],[left,top,z-d*.5],[x,top+pitch,z-d*.5],col,5)
      quad([left,top,z-d*.56],[left,top,z+d*.56],[x,top+pitch,z+d*.56],[x,top+pitch,z-d*.56],roof,6)
      quad([x,top+pitch,z-d*.56],[x,top+pitch,z+d*.56],[right,top,z+d*.56],[right,top,z-d*.56],roof,6)
      box(x-w*.28,top+pitch*.75,z-d*.14,.16,pitch*.8+.28,.19,[.29,.23,.20],5)
      box(x-w*.28,top+pitch*1.15+.12,z-d*.14,.21,.07,.23,c.ink)
      const floors=h>2.15?2:1,count=w>2.05?3:2
      for(let k=0;k<floors;k++)for(let j=0;j<count;j++){
        const wx=x+w*((j+.5)/count-.5), wy=y+(k+.54)*h/floors,
          ww=Math.min(.40,w/count*.55),hh=Math.min(.53,h/floors*.49)
        box(wx,wy,end+.018,ww+.08,hh+.08,.055,[.13,.146,.139])
        const lit=random()>.36, ambient=lit?[.91,.57+.19*random(),.25+.13*random()]:[.15,.205,.22]
        box(wx,wy,end+.05,ww,hh,.026,ambient,lit?3:0)
        box(wx,wy,end+.068,.026,hh,.015,[.23,.25,.22])
        box(wx,wy+.02,end+.068,ww,.022,.015,[.25,.26,.23])
        box(wx,wy-hh*.5-.043,end+.062,ww+.11,.047,.09,[.43,.405,.32])
        if(random()>.63)for(const s of [-1,1])box(wx+s*(ww*.5+.07),wy,end+.047,.104,hh*.97,.036,[.20,.26,.23])
        if(lit&&random()>.54)glow([wx,wy,end+.10],[.40,.24,.09],.88)
      }
      if(random()>.35){
        box(x+w*.5+.008,y+h*.60,z,.035,.36,.27,[.63,.48,.29],3)
        box(x,y+.40,end+.04,.29,.80,.07,[.19,.23,.23])
      }
      if(random()>.66){
        cylinder([x,top+pitch,z],[x,top+pitch+.48,z],.012,.009,c.steel)
        cylinder([x-.11,top+pitch+.38,z],[x+.14,top+pitch+.38,z],.011,.011,c.steel)
      }
    }
    for(let row=0;row<3;row++){
      let x=-25.5+random()*2.
      while(x<30){
        const w=1.38+random()*1.73,d=1.50+random()*1.1, z=-11.3-row*5.55-random()*1.75
        house(x,.83+row*1.44,z,w,1.05+random()*1.82,d)
        x+=w+.58+random()*1.1
      }
    }
    // Колокольня и портовый склад нарушают мерный ряд двускатных крыш.
    const bellX=-7.3,bellZ=-22.
    box(bellX,4.5,bellZ,1.20,5.25,1.16,[.52,.49,.402],5)
    box(bellX,6.96,bellZ,1.39,.22,1.37,[.28,.30,.28])
    box(bellX,7.39,bellZ,.91,.71,.91,[.24,.266,.25])
    for(const s of [-1,1])for(const r of [-1,1])box(bellX+.50*s,7.43,bellZ+.50*r,.105,.84,.105,[.55,.50,.41])
    cylinder([bellX,7.80,bellZ],[bellX,9.37,bellZ],.88,.07,[.235,.31,.285],6,8)
    cylinder([bellX,9.36,bellZ],[bellX,9.79,bellZ],.03,.018,c.brass,0,8)
    cylinder([bellX,6.38,bellZ+.60],[bellX,6.38,bellZ+.65],.27,.27,[.72,.64,.45],3,18)
    box(bellX+.055,6.39,bellZ+.66,.14,.035,.02,c.ink)
    box(bellX,6.46,bellZ+.66,.03,.17,.02,c.ink)
    const shedX=14.80,shedZ=-10.28
    box(shedX,1.81,shedZ,4.65,2.02,1.83,[.34,.31,.255],5)
    for(let j=0;j<4;j++){
      const x=shedX-2.32+j*1.16
      quad([x,2.81,shedZ-1.],[x,2.81,shedZ+1.],[x+.92,3.35,shedZ+1.],[x+.92,3.35,shedZ-1.],[.26,.30,.30],6)
      quad([x+.92,3.35,shedZ-1.],[x+.92,3.35,shedZ+1.],[x+1.15,2.81,shedZ+1.],[x+1.15,2.81,shedZ-1.],[.44,.50,.48],1)
      box(x+.52,2.20,shedZ+.92,.68,.47,.025,[.75,.58,.30],3)
      box(x+.51,2.21,shedZ+.947,.033,.48,.02,c.ink)
    }
    // Дальние холмы сплошной формой, поверх них нерегулярный частокол сосен.
    for(let z=-34;z>=-65;z-=9){
      const height=x=>4.5+2.0*Math.sin(x*.10+z*.065)+1.33*Math.cos(x*.25-z*.16)+(-z-34)*.115
      for(let x=-77;x<81;x+=2.8){
        const a=height(x),b=height(x+2.8)
        quad([x,.3,z],[x+2.8,.3,z],[x+2.8,b,z],[x,a,z],[.17,.22,.212],4)
        if(random()>.28){
          const h=.48+random()*.96
          tri([x-.28,a-.08,z+.08],[x+.29,a-.08,z+.08],[x,a+h,z+.08],[.12,.169,.16],4)
        }
      }
    }
    // Защитный мол набран из разнокалиберного камня; наружный откос принимает волну.
    for(let j=0;j<91;j++){
      const x=-1.37+14.5*random(),base=-1.25-.36*x,side=(random()-.5)*1.0
      const s=.33+random()*.46
      rock(x,.04+random()*.27,base+side,s,.45+random()*.68,s*(.63+random()*.54),scale(slate,.8+.45*random()))
    }
    for(let j=0;j<28;j++){
      const x=-1.35+j*.50,z=-1.25-.36*x
      box(x,.53,z,.58,.18,.74,[.31,.32,.29],1)
    }
    for(let j=0;j<21;j++){
      const a=random()*Math.PI*2.,s=Math.sqrt(random())*1.29
      rock(-.40+Math.cos(a)*s,.22,-1.12+Math.sin(a)*s,.54,.83,.55,slate)
    }
    const lx=-.4,lz=-1.12
    const tower=(y0,y1,r,s,col,mat=1)=>cylinder([lx,y0,lz],[lx,y1,lz],r,s,col,mat,28)
    tower(.37,.74,.90,.76,[.41,.40,.35])
    tower(.73,1.71,.55,.48,[.78,.73,.62])
    tower(1.71,2.30,.48,.44,[.54,.205,.143])
    tower(2.30,3.21,.44,.37,[.82,.78,.67])
    tower(3.21,3.53,.37,.35,[.54,.205,.143])
    tower(3.52,3.64,.63,.62,c.ink)
    tower(3.64,3.73,.57,.53,[.38,.35,.28])
    tower(3.73,4.30,.33,.33,[.64,.50,.28],3)
    tower(4.30,4.37,.55,.54,c.ink)
    tower(4.37,4.74,.57,.06,[.30,.19,.13])
    tower(4.74,4.96,.027,.012,c.brass)
    box(lx,.99,lz+.515,.22,.48,.04,c.ink)
    box(lx,2.79,lz+.421,.12,.24,.03,[.15,.22,.24])
    for(let k=0;k<12;k++){
      const a=k*Math.PI/6,v=[Math.cos(a),Math.sin(a)],next=[Math.cos(a+.525),Math.sin(a+.525)]
      cylinder([lx+v[0]*.53,3.62,lz+v[1]*.53],[lx+v[0]*.53,3.92,lz+v[1]*.53],.012,.012,c.ink)
      cylinder([lx+v[0]*.53,3.91,lz+v[1]*.53],[lx+next[0]*.53,3.91,lz+next[1]*.53],.018,.018,c.ink)
      if(k%2===0)cylinder([lx+v[0]*.34,3.73,lz+v[1]*.34],[lx+v[0]*.34,4.31,lz+v[1]*.34],.028,.023,c.ink)
    }
    glow([lx,4.08,lz+.22],[1,.73,.35],1.9)
    for(let x=-20;x<28;x+=4.9){
      const z=quay(x)-.14
      cylinder([x,.84,z],[x,2.47,z],.047,.029,c.ink)
      cylinder([x,2.43,z],[x,2.57,z+.27],.032,.024,c.ink)
      box(x,2.54,z+.29,.19,.07,.22,[.9,.68,.41],3)
      glow([x,2.5,z+.29],[.88,.52,.19],.89)
      cylinder([x+.53,.81,z+.13],[x+.53,1.04,z+.13],.085,.079,c.ink)
    }
    for(let j=0;j<28;j++){
      const x=-10.8+j*.91,z=quay(x)-.24
      if(j%4!==0 && j%4!==1)continue
      const h=.19+random()*.17,w=.32+random()*.20
      box(x,.84+h*.5,z,w,h,.37,j%3?c.wood:[.26,.38,.32],1)
      box(x,.85+h,z,w+.02,.031,.39,[.42,.35,.25],1)
      for(const sign of [-1,1])box(x+sign*w*.29,.84+h*.5,z+.192,.039,h,.022,c.ink)
    }
    for(let k=0;k<8;k++){
      const x=-2.80+k*.28,z=quay(x)+.38+k*.11
      box(x,.71-k*.13,z,.33,.27,1.09,[.39,.38,.33],1)
    }
    // Деревянный пирс с кнехтами и сходней ведёт к маломерному катеру.
    for(let j=0;j<25;j++){
      const z=-7.7+j*.16
      box(8.98,.52,z,1.08,.12,.143,[.37+random()*.07,.28,.195],1)
      if(j%9===0)for(const x of [8.50,9.45])cylinder([x,-1.02,z],[x,.72,z],.093,.082,c.wood,1)
    }
    const bollards=[[8.49,-4.03],[8.52,-5.51],[9.43,-4.03]]
    for(const [x,z] of bollards){
      cylinder([x,.53,z],[x,.85,z],.10,.086,c.wood,1)
      cylinder([x,.84,z],[x,.89,z],.101,.101,c.bright,1)
    }
    for(let j=0;j<6;j++){
      const x1=7.68+j*.135,x2=x1+.135,u=j/6,v=(j+1)/6
      cylinder([x1,.51-.19*Math.sin(Math.PI*u),-5.14+1.11*u],[x2,.51-.19*Math.sin(Math.PI*v),-5.14+1.11*v],.013,.013,c.brass)
    }
    const hoistX=11.85,hoistZ=-7.75
    cylinder([hoistX,.85,hoistZ],[hoistX,3.45,hoistZ],.08,.061,c.wood,1)
    cylinder([hoistX,3.37,hoistZ],[hoistX-1.24,3.72,hoistZ+.47],.073,.045,c.wood,1)
    cylinder([hoistX,2.23,hoistZ],[hoistX-.97,3.61,hoistZ+.39],.037,.037,c.ink)
    cylinder([hoistX-1.24,3.72,hoistZ+.47],[hoistX-1.24,1.58,hoistZ+.47],.011,.011,c.ink)
    cylinder([hoistX-1.24,1.58,hoistZ+.47],[hoistX-1.24,1.11,hoistZ+.47],.028,.33,[.30,.33,.23],1,9)
    const hull=(x,y,z)=>[6.85+x,y,-2.+z]
    const stations=[[-1.54,.025,.22],[-1.06,.48,.13],[.00,.57,.10],[1.02,.47,.12],[1.37,.29,.18]]
    for(let j=0;j<stations.length-1;j++){
      const [x,w,r]=stations[j],[u,v,s]=stations[j+1]
      for(const side of [-1,1]){
        quad(hull(x,-.18,side*w*.51),hull(u,-.18,side*v*.51),hull(u,.18+s,side*v),hull(x,.18+r,side*w),[.16,.315,.32],8)
        quad(hull(x,.16+r,side*w),hull(u,.16+s,side*v),hull(u,.29+s,side*v),hull(x,.29+r,side*w),[.80,.58,.31],8)
        quad(hull(x,.29+r,side*w),hull(u,.29+s,side*v),hull(u,.34+s,side*v),hull(x,.34+r,side*w),[.81,.78,.62],8)
      }
      quad(hull(x,.23+r,-w),hull(x,.23+r,w),hull(u,.23+s,v),hull(u,.23+s,-v),c.wood,8)
    }
    box(7.11,.60,-2.0,1.02,.59,.72,[.77,.70,.54],8)
    box(7.11,.93,-2.0,1.14,.085,.85,[.70,.34,.15],8)
    for(const ax of [-.27,.20]){
      box(7.11+ax,.69,-1.632,.32,.22,.020,[.23,.36,.35],9)
      box(7.11+ax,.69,-1.616,.023,.22,.016,c.brass,8)
    }
    box(6.597,.69,-2.0,.016,.23,.55,[.23,.37,.365],9)
    cylinder(hull(-.90,.40,0),hull(-.78,1.76,0),.041,.025,c.wood,8)
    cylinder(hull(-.81,1.58,0),hull(-.29,1.59,0),.024,.017,c.brass,8)
    cylinder(hull(-.78,1.74,0),hull(.68,.39,.27),.009,.009,c.ink,8)
    cylinder(hull(-.78,1.74,0),hull(-1.47,.39,0),.009,.009,c.ink,8)
    box(7.47,1.03,-2.1,.13,.23,.13,c.ink,8)
    tri(hull(-.78,1.72,0),hull(-.22,1.66,.08),hull(-.78,1.50,0),[.78,.27,.13],14)
    for(const s of [-1,1]){
      for(const x of [-1.13,-.68,.78,1.23]){
        const width=x>1?.35:.46
        cylinder(hull(x,.40,s*width),hull(x,.59,s*width),.012,.012,c.brass,8)
      }
      cylinder(hull(-1.13,.59,s*.46),hull(-.68,.59,s*.46),.014,.014,c.brass,8)
      cylinder(hull(.78,.59,s*.46),hull(1.23,.59,s*.35),.014,.014,c.brass,8)
    }
    for(let j=0;j<18;j++){
      const a=j*2*Math.PI/18,b=(j+1)*2*Math.PI/18
      cylinder(hull(.52+.125*Math.cos(a),.55+.125*Math.sin(a),.39),
        hull(.52+.125*Math.cos(b),.55+.125*Math.sin(b),.39),.034,.034,j%5<2?c.ivory:c.orange,8,7)
    }
    for(let j=0;j<4;j++){
      const z=-.21+j*.135
      box(5.98,.42,-2+z,.45,.032,.08,[.53,.43,.28],8)
      cylinder(hull(-1.02,.50,z),hull(-.60,.50,z+.08),.014,.014,[.40,.39,.26],8)
    }
    return g.finish()
  }
  function grid(scene){
    const xx=scene?222:138,zz=scene?192:164,points=[],indices=[]
    for(let j=0;j<=zz;j++){
      const t=j/zz*2.-1.,z=scene?(t*18+t*Math.abs(t)*Math.abs(t)*64):t*6.18
      for(let i=0;i<=xx;i++){
        const q=i/xx*2.-1.,x=scene?q*21+q*Math.abs(q)*Math.abs(q)*95:q*4.23
        points.push(x,z)
        if(i<xx&&j<zz){
          const a=j*(xx+1)+i
          indices.push(a,a+xx+1,a+1,a+1,a+xx+1,a+xx+2)
        }
      }
    }
    return buffer(points,[2],indices)
  }
  const scenes=[basinWorld(),shoreWorld()], surfaces=[grid(0),grid(1)]
  const refraction=texture(),reflection=texture(),reflectionDepth=gl.createRenderbuffer(),mirrorFbo=gl.createFramebuffer()
  for(const tx of [refraction,reflection]){
    gl.bindTexture(gl.TEXTURE_2D,tx)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
  }
  let w0=0,h0=0
  function resize(w,h){
    if(w===w0&&h===h0)return
    for(const tx of [refraction,reflection]){
      gl.bindTexture(gl.TEXTURE_2D,tx)
      const opaque=tx===refraction
      gl.texImage2D(gl.TEXTURE_2D,0,opaque?gl.RGB8:gl.RGBA8,w,h,0,opaque?gl.RGB:gl.RGBA,gl.UNSIGNED_BYTE,null)
    }
    gl.bindRenderbuffer(gl.RENDERBUFFER,reflectionDepth)
    gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,w,h)
    gl.bindFramebuffer(gl.FRAMEBUFFER,mirrorFbo)
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,reflection,0)
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,reflectionDepth)
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Неполный буфер отражения')
    gl.bindFramebuffer(gl.FRAMEBUFFER,null)
    w0=w;h0=h
  }
  const tracks=[[
    [0,-7.6,5.4,9.6,-.20,.15,-1.55,48],[5.5,-5.0,4.87,7.9,-.1,-.22,-.87,49],
    [10.2,-1.2,4.0,7.05,.0,-.17,-.09,49],[14.3,1.13,2.62,5.53,.42,-.10,-.35,54],
    [18.2,2.45,.46,3.38,1.14,.01,-.22,62],[20.7,2.77,-.38,2.62,1.55,-.09,-.26,65],
    [23.7,2.63,-.29,1.63,1.36,-.16,-.50,62],[27,2.40,.59,1.62,.15,-.05,-.69,58]
  ],[
    [0,-10.2,1.48,10.8,.25,1.77,-3.7,53],[4.8,-7.4,1.17,7.6,.55,1.50,-3.0,56],
    [9.4,-4.45,1.97,6.25,1.06,1.82,-3.35,55],[13.8,1.49,2.69,4.05,3.48,1.37,-5.8,56],
    [18.8,5.22,1.10,-3.95,6.94,.57,-5.31,63],[21.2,9.85,2.48,2.19,6.18,1.10,-6.20,57],
    [24,11.93,3.81,6.91,4.95,1.39,-5.59,58]
  ]]
  function cameraAt(track,t){
    let i=0
    while(i<track.length-2&&t>track[i+1][0])i++
    const a=track[i],b=track[i+1],prev=track[Math.max(0,i-1)],next=track[Math.min(track.length-1,i+2)],
      dt=b[0]-a[0],u=Math.min(1,Math.max(0,(t-a[0])/dt)),u2=u*u,u3=u*u*u
    return a.slice(1).map((value,j)=>{
      const k=j+1,m0=(b[k]-prev[k])/(b[0]-prev[0])*dt,m1=(next[k]-a[k])/(next[0]-a[0])*dt
      return (2*u3-3*u2+1)*value+(u3-2*u2+u)*m0+(-2*u3+3*u2)*b[k]+(u3-u2)*m1
    })
  }
  return function draw(sceneName,time,width=canvas.width,height=canvas.height){
    const scene=sceneName==='shore'?1:0,w=width,h=height
    resize(w,h)
    const path=cameraAt(tracks[scene],time),eye=path.slice(0,3),target=path.slice(3,6),lens=1/Math.tan(path[6]*Math.PI/360),
      forward=norm(sub(target,eye)),right=norm(cross(forward,[0,1,0])),up=cross(right,forward),world=scenes[scene]
    gl.viewport(0,0,w,h)
    gl.disable(gl.CULL_FACE)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D,noise)
    let reflectedPass=0
    function use(p){
      gl.useProgram(p.handle)
      gl.uniform3fv(p.eye,eye);gl.uniform3fv(p.forwardV,forward);gl.uniform3fv(p.rightV,right);gl.uniform3fv(p.upV,up)
      gl.uniform2f(p.size,w,h);gl.uniform1f(p.lens,lens);gl.uniform1f(p.clockTime,time)
      gl.uniform1i(p.scene,scene);gl.uniform1i(p.mirror,reflectedPass);gl.uniform1i(p.grain,0)
    }
    function drawLamps(){
      gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);gl.depthMask(false)
      use(lamps);gl.bindVertexArray(world.lights.vao);gl.drawArrays(gl.POINTS,0,world.lights.count)
      gl.depthMask(true);gl.disable(gl.BLEND)
    }
    function drawEnvironment(fbo,reflect){
      reflectedPass=reflect
      gl.bindFramebuffer(gl.FRAMEBUFFER,fbo)
      gl.clearDepth(1);gl.depthMask(true);gl.disable(gl.BLEND);gl.clear(gl.DEPTH_BUFFER_BIT)
      gl.disable(gl.DEPTH_TEST);use(sky);gl.bindVertexArray(empty);gl.drawArrays(gl.TRIANGLES,0,3)
      gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL)
      use(solid);gl.bindVertexArray(world.solid.vao);gl.drawArrays(gl.TRIANGLES,0,world.solid.count)
      drawLamps()
    }
    drawEnvironment(mirrorFbo,1)
    drawEnvironment(null,0)
    gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,refraction)
    gl.copyTexSubImage2D(gl.TEXTURE_2D,0,0,0,0,0,w,h)
    gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,reflection)
    use(water);gl.uniform1i(water.transmitted,1);gl.uniform1i(water.reflected,2)
    gl.bindVertexArray(surfaces[scene].vao);gl.drawElements(gl.TRIANGLES,surfaces[scene].count,gl.UNSIGNED_INT,0)
    if(scene===0){
      gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false)
      use(glass);gl.bindVertexArray(world.glass.vao);gl.drawArrays(gl.TRIANGLES,0,world.glass.count)
      gl.depthMask(true);gl.disable(gl.BLEND)
    }
    gl.bindVertexArray(null);gl.activeTexture(gl.TEXTURE0)
  }
}

;
(() => {
  'use strict'

  const vertex = `#version 300 es
  precision highp float;
  void main(){
    vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));
    gl_Position=vec4(p*2.-1.,0.,1.);
  }`
  const shared = `
  precision highp float;
  uniform vec2 res;
  uniform float t;
  uniform int scene;
  uniform vec3 sun;
  uniform sampler2D randomMap;
  const float PI=3.14159265;
  float sat(float x){return clamp(x,0.,1.);}
  // "Hash without Sine" (c) 2014 David Hoskins, MIT licence, https://www.shadertoy.com/view/4djSRW
  float hash(vec2 p){
    vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
    q+=dot(q,q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
  }
  float noise(vec2 p){
    vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
    return texture(randomMap,(i+f+.5)/256.).r;
  }
  float fb(vec2 p){
    float v=0.,a=.54;
    mat2 turn=mat2(.84,.54,-.54,.84);
    for(int i=0;i<5;i++){v+=noise(p)*a;p=turn*p*2.08+18.4;a*=.49;}
    return v;
  }
  float ridge(float x){return 1.-abs(2.*x-1.);}
  float segment(vec2 p,vec2 a,vec2 b){
    vec2 d=b-a;
    return length(p-a-d*clamp(dot(p-a,d)/dot(d,d),0.,1.));
  }
  mat2 rotate(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
  vec3 expose(vec3 c){return 1.-exp(-max(c,vec3(0)));}
  `
  const background = `#version 300 es
  ` + shared + `
  out vec4 frag;
  float grain(vec2 p,float scale){
    vec2 cell=floor(p*scale),f=fract(p*scale);
    float d1=8.,d2=8.;
    for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
      vec2 j=vec2(x,y), ij=cell+j;
      vec2 c=vec2(hash(ij),hash(ij+71.63));
      vec2 r=j+.15+.7*c-f;
      float d=dot(r,r);
      if(d<d1){d2=d1;d1=d;}else{d2=min(d,d2);}
    }
    return smoothstep(.013,.20,d2-d1);
  }
  vec3 stars(vec2 p,float scale,float threshold,float bright,float time){
    vec2 cell=floor(p*scale),f=fract(p*scale);
    vec4 r=texture(randomMap,(cell+.5)/256.);
    float allowed=smoothstep(threshold,threshold+.03,r.b);
    vec2 d=f-(.18+.64*r.rg);
    float s=.018+.059*pow(r.a,6.);
    float h=length(d), pix=max(.012,scale/res.y*.60);
    float core=exp(-2.0*h*h/(s*s+pix*pix))*s*s/(s*s+pix*pix);
    float halo=exp(-h/(s*2.6))*.085;
    vec3 color=mix(vec3(.56,.72,1.),vec3(1.,.80,.61),r.g*r.g);
    return color*(core+halo)*allowed*bright*(.8+.2*sin(time*.61+r.g*52.));
  }
  vec3 galaxy(vec2 p,float power,float clock){
    vec2 g=rotate(-.43)*(p-vec2(.02,-.015));
    g.y+=.065*sin(g.x*2.4)+.05*(fb(g*3.3)-.5);
    float d=abs(g.y), wide=exp(-d*d/.048), middle=exp(-d*d/.009);
    float grainCloud=fb(g*vec2(5.4,11.)+vec2(18.,1.));
    vec2 warp=vec2(fb(g*3.3+9.),fb(g*6.-4.));
    float clouds=fb(g*vec2(6.,18.)+warp*3.);
    float dark=fb(g*vec2(7.5,25.)+warp*4.6);
    float channel=g.y+.022+.046*sin(g.x*6.2)+.115*(dark-.5);
    float lane=exp(-abs(channel)*43.)+ .52*exp(-abs(channel+.061+.025*sin(g.x*13.))*67.);
    float extinction=exp(-lane*2.4)*mix(.46,1.,smoothstep(.36,.67,dark));
    float structure=wide*(.23+1.45*pow(clouds,2.8))+middle*pow(grainCloud,2.5)*1.65;
    float core=exp(-pow((g.x-.28)/.42,2.));
    vec3 galColor=mix(vec3(.22,.30,.42), vec3(.70,.56,.43), core*.92);
    vec3 c=vec3(.007,.013,.024)+power*(structure*extinction*galColor+
      wide*(1.-extinction)*vec3(.029,.023,.031));
    vec3 pin=stars(p+13.1,32.,.78,1.5,clock)+stars(p-7.2,64.,.87,1.7,clock)+
      stars(p+.69,122.,.82,2.0,clock);
    vec3 dust=stars(g+4.2,198.,.43,3.7,clock)+stars(g-6.,331.,.48,4.2,clock);
    return c+pin*(.45+power*.6)+dust*power*extinction*wide*(.4+grainCloud);
  }
  // Радиус, угол и нормаль задают общую систему координат гранул, пятен и короны.
  vec3 photosphere(vec2 q,float time){
    float r=length(q),z=sqrt(max(0.,1.-r*r));
    vec3 n=normalize(vec3(q,z));
    float lon=atan(n.x,n.z)+time*.008, lat=asin(n.y);
    vec2 s=vec2(lon,lat);
    float curl=fb(s*4.+vec2(.05*time,3.));
    vec2 drift=s+vec2(fb(s*6.+17.),fb(s*6.-2.))*.12;
    float cells=grain(drift,72.);
    float convection=fb(drift*vec2(29.,24.));
    float plasma=fb(drift*vec2(8.,33.)+vec2(curl*8.,0.));
    float ridges=ridge(noise(drift*vec2(77.,29.)+curl*21.));
    float spot=0.,pen=0.,fac=0.,fibrils=0.;
    for(int i=0;i<4;i++){
      float k=float(i);
      vec2 center=vec2(-.49+k*.34,-.07+.22*sin(k*4.4+.8));
      vec2 off=rotate(.35+k)*((s-center)*vec2(.81,1.17));
      float rag=.65+.62*noise(off*58.+k*7.);
      float d=length(off*vec2(.87,1.2))*rag;
      vec2 companion=off-vec2(.040,-.017);
      float small=length(companion*vec2(.9,1.4))*rag;
      float angle=atan(off.y,off.x);
      float curved=length(off*vec2(.67,1.))+.013*sin(2.*angle+8.*d);
      float flux=exp(-dot(off,off)*31.);
      float field=fb(vec2(curved*125.+curl*2.,angle*6.+4.*curved));
      fibrils+=flux*(field-.39);
      spot+=exp(-d*d/(.00036+.00022*sin(k*2.)))+.76*exp(-small*small/.00012);
      pen+=exp(-d*d/.0019)*(.71+.46*field)+.59*exp(-small*small/.0006);
      fac+=exp(-d*d/.012)*ridges;
    }
    float lum=(.44+.62*pow(z,.75))*(.46+cells*.24+convection*.40+plasma*.56+.15*ridges+.43*fibrils);
    vec3 c=mix(vec3(.94,.19,.039),vec3(2.76,1.68,.66),sat(lum*1.08-.22));
    c*=lum*(1.-.75*sat(spot))*(1.-.29*sat(pen))+.08*fac;
    float brim=exp(-abs(1.-r)*95.);
    return c+vec3(.95,.27,.035)*brim;
  }
  float loopArc(float a,float h,float at,float span,float top,float phase){
    float x=atan(sin(a-at),cos(a-at))/span;
    if(abs(x)>1.)return 0.;
    float roof=top*pow(max(0.,1.-x*x),.59)*(.89-.21*x);
    float strands=0.;
    for(int i=0;i<4;i++){
      float k=float(i);
      float y=roof*(.58+k*.14)+.008*noise(vec2(x*15.+k*3.,phase*.4))+.007*sin(x*7.+k*.7+phase);
      float filament=exp(-abs(h-y)/(.0029+.0008*k));
      float trail=noise(vec2(x*(26.+k)+phase*.9,k*6.));
      strands+=filament*(.18+.92*trail)+.085*exp(-abs(h-y)/.016)*trail;
    }
    return strands*sqrt(max(0.,1.-abs(x)))*(.58+.52*noise(vec2(x*31.+phase,h*73.)));
  }
  vec3 solar(vec2 p,vec3 sky,float time){
    float px=1./res.y,rad=max(.0002,sun.z),r=length(p-sun.xy)/rad;
    vec2 q=(p-sun.xy)/rad;
    float a=atan(q.y,q.x),h=max(0.,r-1.);
    if(r<1.-2.*px/rad)return photosphere(q,time);
    if(r>3.8)return sky;
    vec2 dir=q/max(r,.001);
    vec2 plume=rotate(.086*h*sin(3.*a)+.063*h*h)*dir;
    float rays=fb(plume*7.+vec2(h*.42,time*.012));
    float fil=pow(noise(plume*60.+rays*6.+h*.41),2.);
    float streamer=.5+.5*cos(2.*(a-.32));
    float corona=(.12+.27*rays+.115*fil)*exp(-h*(4.1-1.6*rays-1.15*streamer));
    float spicules=noise(vec2(a*220.,time*.23))*exp(-h*83.);
    vec3 outer=sky+vec3(.69,.31,.115)*corona+vec3(1.3,.27,.026)*
      (.7*exp(-h*44.)+.33*spicules);
    if(h<.29){
      float arc=loopArc(a,h,2.33+.012*sin(time*.16),.15,.17,time*.15)
        +.49*loopArc(a,h,.94,.098,.073,time*.09)
        +.78*loopArc(a,h,-.52,.16,.125,time*.11)+.37*loopArc(a,h,-1.94,.11,.088,time*.1);
      outer+=vec3(1.1,.31,.075)*arc;
    }
    float mask=1.-smoothstep(1.-px/rad,1.+px/rad,r);
    return mix(outer,photosphere(q/max(1.,r),time),mask);
  }
  vec3 pointLight(vec2 p,vec3 col,float size,float energy){
    p/=size;
    float d=length(p);
    float core=1.7*exp(-d*d*2.4)+.56*exp(-d*.82)+.115*exp(-d*.24);
    vec2 a=abs(rotate(.14)*p);
    float spike=exp(-min(a.x,a.y)*6.)*exp(-max(a.x,a.y)*.32);
    return col*(core+.32*spike)*energy;
  }
  vec3 distanceWorld(vec2 p){
    float pull=smoothstep(1.,12.8,t), travel=smoothstep(6.,26.,t);
    vec2 sender=sun.xy,receiver=vec2(.55-.092*travel,.17+.05*travel);
    vec2 skyAt=p*mix(.91,1.03,pull)/mix(1.,1.09,travel)+vec2(-.173*travel,.049*travel);
    vec3 c=galaxy(skyAt,.045+.99*pull,0.)*mix(.57,1.,pull);
    if(sun.z>.004)c=solar(p,c,t+25.);
    c+=pointLight(p-sender,vec3(1.,.63,.32),.0026,.9*pull);
    c+=pointLight(p-receiver,vec3(.66,.82,1.),mix(.0035,.0058,travel),1.2*pull);
    // Гелиопауза видна во время отъезда благодаря сжатию межзвёздной пыли.
    vec2 shell=(p-sender)/max(.03,sun.z*164.);
    float shellDistance=length(shell*vec2(1.3,.83));
    float bow=exp(-abs(shellDistance-1.-.032*(fb(shell*9.)-.5))*78.);
    c+=vec3(.18,.34,.40)*bow*(.43+.6*fb(p*7.))*smoothstep(2.,5.,t)*(1.-smoothstep(12.,16.,t));
    vec2 axis=receiver-sender, norm=normalize(axis);
    float axisLen=length(axis),along=dot(p-sender,norm);
    float across=abs(dot(p-sender,vec2(-norm.y,norm.x)));
    float position=clamp((t-4.)/14.,0.,1.)*axisLen;
    float tail=max(0.,position-along);
    float corridor=exp(-across/(.0012+.0022*tail))*exp(-tail/.14)*
      smoothstep(-.005,.005,along)*smoothstep(-.006,.0,position-along);
    float dust=fb(p*31.+13.);
    float pulse=smoothstep(3.9,4.6,t)*(1.-smoothstep(17.8,19.4,t));
    c+=vec3(1.35,.81,.37)*corridor*pulse*(.15+1.75*dust*dust);
    c+=pointLight(p-(sender+norm*position),vec3(1.,.81,.47),.0037,1.82*pulse);
    float impact=smoothstep(17.45,18.1,t)*(1.-smoothstep(18.2,20.4,t));
    c+=pointLight(p-receiver,vec3(.68,.86,1.),.010,1.9*impact);
    float echoAt=axisLen*(1.-clamp((t-18.4)/13.5,0.,1.));
    float echoTail=max(0.,along-echoAt);
    float echo=exp(-across/.0017-echoTail/.095)*smoothstep(-.004,.001,along-echoAt)*
      smoothstep(-.001,.006,axisLen-along)*smoothstep(18.4,19.,t);
    c+=vec3(.41,.70,1.)*echo*1.20;
    c+=pointLight(p-(sender+norm*echoAt),vec3(.52,.76,1.),.0033,1.22*smoothstep(18.4,19.,t));
    vec2 scattering=rotate(-.58)*(p-receiver);
    float localCloud=fb(scattering*38.+vec2(13.,4.));
    float echoShell=abs(length(scattering*vec2(.71,1.))-.031*sqrt(max(0.,t-18.)));
    float scattered=exp(-echoShell/.011)*pow(sat((localCloud-.34)*2.6),2.);
    c+=vec3(.16,.23,.31)*scattered*smoothstep(18.,19.,t)*(1.-smoothstep(22.,26.,t));
    return c;
  }
  float mountain(float x,float layer){
    float h=.5;
    h+=.26*sin(x*4.1+layer*3.);
    h+=.22*(fb(vec2(x*6.7+layer*3.,layer*1.4))-.5);
    h+=.14*noise(vec2(x*20.,layer*9.));
    return h;
  }
  float box(vec2 q,vec2 halfSize){
    vec2 d=abs(q)-halfSize;
    return length(max(d,0.))+min(max(d.x,d.y),0.);
  }
  float paint(float sdf,float aa){return 1.-smoothstep(-aa,aa,sdf);}
  vec3 observatory(vec2 p,vec3 c,float size){
    vec2 q=p/size;
    float aa=.85/(res.y*size);
    vec3 steel=vec3(.16,.186,.20),black=vec3(.010,.018,.026);
    float curvature=sqrt(max(0.,1.-q.x*q.x));
    float dome=max(length((q-vec2(0.,.24))*vec2(1.,1.05))-1.,.24-q.y);
    vec2 local=vec2(q.x,(q.y-.24)*1.05);
    float nz=sqrt(max(.0001,1.-dot(local,local)));
    vec3 n=normalize(vec3(local,nz));
    float light=max(0.,dot(n,normalize(vec3(-.51,.73,.39))));
    float meridian=atan(n.x,n.z);
    float rib=abs(fract(meridian*2.55+.5)-.5);
    float seams=1.-smoothstep(.007,.021,rib);
    vec3 domeColor=mix(black,steel,light*.80+.10)*(1.-seams*.5);
    domeColor+=vec3(.07,.09,.11)*(1.-smoothstep(.018,.047,rib))*.28;
    domeColor+=vec3(.085,.10,.105)*exp(-abs(dome)*65.)*max(0.,-n.x*.5+n.y);
    c=mix(c,domeColor,paint(dome,aa));
    float slit=abs(q.x-.17+.21*(q.y-.25))-.092;
    float aperture=max(dome,max(slit,.255-q.y));
    c=mix(c,vec3(.011,.019,.025),paint(aperture,aa));
    c+=vec3(.09,.10,.098)*exp(-abs(slit)*140.)*paint(dome,aa);
    float telescope=segment(q,vec2(.17,.38),vec2(.033,.89));
    float bevel=segment(q,vec2(.154,.39),vec2(.017,.90));
    c=mix(c,vec3(.059,.077,.089),paint(telescope-.043,aa)*paint(aperture,aa));
    c+=vec3(.068,.081,.089)*paint(bevel-.006,aa)*paint(aperture,aa);
    float shutter=(1.-smoothstep(.012,.03,abs(fract((q.y-.24)*10.5)-.5)));
    c+=vec3(.037,.047,.056)*shutter*paint(dome,aa)*(1.-paint(aperture,aa))*.6;
    float chimney=box(q-vec2(-.82,-.10),vec2(.19,.31));
    c=mix(c,vec3(.056,.065,.075),paint(chimney,aa));
    float wall=box(q-vec2(0.,-.075),vec2(.957,.315));
    float xLight=.12+.66*pow(1.-sat(.5+.5*q.x),1.5);
    vec3 concrete=vec3(.047,.056,.066)+vec3(.10,.113,.12)*xLight;
    concrete*=.86+.21*fb(q*52.);
    concrete*=1.-.44*exp(-max(0.,.17-q.y)*16.);
    concrete*=.88+.12*max(0.,sin((q.x+.3)*8.));
    c=mix(c,concrete,paint(wall,aa));
    float band=box(q-vec2(0.,.204),vec2(1.015,.049));
    c=mix(c,vec3(.049,.062,.074),paint(band,aa));
    c+=vec3(.11,.13,.14)*paint(box(q-vec2(0.,.241),vec2(1.016,.006)),aa);
    float door=box(q-vec2(-.57,-.214),vec2(.062,.175));
    c=mix(c,vec3(.44,.211,.078)*(.54+.4*sat((q.y+.39)*3.)),paint(door,aa));
    float mullion=box(q-vec2(-.535,-.214),vec2(.005,.175));
    c=mix(c,black,paint(mullion,aa));
    float lamp=length(q-vec2(-.566,-.009));
    c+=vec3(1.,.45,.15)*(.23*exp(-lamp*19.)+1.3*exp(-lamp*119.));
    for(int i=0;i<4;i++){
      vec2 pane=q-vec2(-.21+.198*float(i),-.079);
      float paneMask=paint(box(pane,vec2(.053,.054)),aa);
      c=mix(c,vec3(.022,.033,.043)+vec3(.035,.046,.057)*sat(pane.y*9.+.6),paneMask);
    }
    // Перила на площадке дают человеческий масштаб.
    float handrail=segment(q,vec2(-1.52,-.243),vec2(-.94,-.243));
    for(int i=0;i<5;i++){
      float x=-1.49+float(i)*.138;
      handrail=min(handrail,segment(q,vec2(x,-.407),vec2(x,-.244)));
    }
    c=mix(c,vec3(.12,.125,.121),paint(handrail-.006,aa));
    vec2 human=q-vec2(-1.15,-.402);
    float body=segment(human,vec2(.006,.12),vec2(-.005,.237))-.031;
    body=min(body,length(human-vec2(.003,.278))-.033);
    body=min(body,segment(human,vec2(.005,.14),vec2(.023,.005))-.014);
    body=min(body,segment(human,vec2(-.006,.14),vec2(-.032,.003))-.014);
    body=min(body,segment(human,vec2(-.014,.215),vec2(-.041,.132))-.012);
    c=mix(c,vec3(.012,.015,.018),paint(body,aa));
    c+=vec3(.13,.067,.032)*exp(-abs(body)*130.)*float(human.x>0.)*paint(body,aa);
    return c;
  }
  vec3 nightWorld(vec2 p){
    float lift=smoothstep(.25,10.,t);
    vec2 drift=vec2(.028*lift,-.075*lift);
    vec2 skyAt=rotate(-.81)*(p-drift+vec2(.24,.028))*(.78+.14*lift)+vec2(-1.68,-.77);
    vec3 c=galaxy(skyAt,.44,t*.22);
    c+=vec3(.006,.012,.023);
    vec2 object=vec2(.274,.196)+drift;
    float ingress=smoothstep(4.8,8.3,t),second=smoothstep(9.7,12.9,t);
    float dip=max(.017,1.-.65*ingress-.338*second);
    c+=pointLight(p-object,vec3(1.,.84,.60),.0047,2.4*dip);
    c+=pointLight(p-object-vec2(.063,.039),vec3(.72,.83,1.),.00175,.95);
    c+=pointLight(p-object-vec2(-.104,.052),vec3(.87,.91,1.),.0021,1.0);
    c+=pointLight(p-object-vec2(.099,-.089),vec3(.75,.83,1.),.0019,.91);
    float horizon=-.223-.088*lift;
    float altitude=max(0.,p.y-horizon);
    float haze=exp(-altitude*8.9);
    c=mix(c,vec3(.105,.119,.143)+.029*fb(p*12.),haze*.75);
    c+=vec3(.18,.096,.042)*haze*haze*exp(-pow((p.x+.36)/.42,2.));
    for(int i=0;i<3;i++){
      float k=float(i), y=horizon-.03*k+(.5-mountain(p.x+lift*.017,k+1.))*(.13+.043*k);
      vec3 rock=mix(vec3(.084,.097,.12),vec3(.021,.029,.039),k*.48);
      float ridgeline=(p.y-y)*10.;
      float crag=fb(vec2(p.x*39.+ridgeline*4.5,p.y*73.)+k*22.);
      rock+=vec3(.023)*(fb(vec2(p.x*9.,p.y*29.)+k)-.45);
      rock+=vec3(.052,.055,.06)*pow(max(0.,crag-.35)*2.4,2.)*exp(-abs(ridgeline)*2.7);
      c=mix(c,rock,1.-smoothstep(y-.001,y+.001,p.y));
    }
    float size=mix(.224,.147,lift),base=horizon-.091;
    vec2 center=vec2(.45+lift*.025,base+.405*size);
    c=observatory(p-center,c,size);
    float front=base-.003+.008*noise(vec2(p.x*29.,.5))-.017*(p.x-.4);
    float dirt=fb(p*vec2(19.,64.));
    vec3 ground=vec3(.015,.022,.030)+vec3(.024,.025,.026)*dirt;
    vec2 spill=(p-(center+vec2(-.58*size,-.39*size)))/size;
    ground+=vec3(.17,.075,.024)*exp(-abs(spill.x+spill.y*.65)*7.-abs(spill.y)*8.)*(.38+.85*dirt);
    c=mix(c,ground,1.-smoothstep(front-.0009,front+.0009,p.y));
    return c;
  }
  void main(){
    vec2 p=(gl_FragCoord.xy-.5*res)/res.y;
    vec3 c;
    if(scene==0)c=solar(p,galaxy(p*.91,.045,0.)*.57,t);
    else if(scene==1)c=distanceWorld(p);
    else c=nightWorld(p);
    float vignette=1.-.135*dot(p*vec2(.68,1.),p*vec2(.68,1.));
    c=expose(c)*vignette;
    c+=vec3(hash(gl_FragCoord.xy)-.5)/255.;
    frag=vec4(c,1.);
  }`
  const sailVertex = `#version 300 es
  ` + shared + `
  layout(location=0) in vec2 corner;
  layout(location=1) in vec4 orbit;
  layout(location=2) in vec4 material;
  out vec2 uv;
  flat out vec4 foil;
  flat out float front;
  flat out float hero;
  void main(){
    hero=material.w;
    float a=orbit.x+t*orbit.w;
    float incl=orbit.z;
    vec3 axis=vec3(cos(a),sin(a)*cos(incl),sin(a)*sin(incl));
    vec2 orbitPos=rotate(material.x)*axis.xy;
    float departure=1.-smoothstep(2.,18.,t);
    float perspective=1./max(.34,1.-axis.z*orbit.y*(.033+.21*departure));
    vec2 pos=sun.xy+sun.z*orbit.y*orbitPos*perspective;
    vec2 radial=normalize(orbitPos+vec2(.001));
    vec2 lateral=vec2(-radial.y,radial.x);
    float size=sun.z*material.z*(.87+.16*axis.z)*perspective;
    if(hero<.5) size*=smoothstep(2.3+1.8*material.y,9.+material.y*2.,t);
    vec2 u=lateral*size*.91;
    vec2 v=radial*size*(.09+.65*abs(axis.z));
    float folded=1.-max(abs(corner.x),abs(corner.y));
    float glint=pow(max(0.,sin(a*2.+material.x*1.7+.5)),9.);
    if(hero>.5){
      float dolly=smoothstep(2.7,18.1,t);
      vec2 near=vec2(.084+.019*sin(t*.26),-.043+.016*sin(t*.21));
      pos=mix(near,pos,dolly);
      float focus=.96+.035*cos(t*.39);
      u=mix(vec2(.179,.132)*focus,u,dolly);
      v=mix(vec2(-.132,.089+.012*sin(t*.28))*focus,v,dolly);
      glint=mix(.72+.19*cos(t*.27),glint,dolly);
    }
    vec2 point=pos+u*corner.x+v*corner.y;
    point+=folded*(u*.031-v*.063);
    gl_Position=vec4(point*2.*vec2(res.y/res.x,1.),0.,1.);
    uv=corner;
    front=hero>.5?1.:axis.z;
    foil=vec4(glint,material.y,1.,size);
  }`
  const sailFragment = `#version 300 es
  ` + shared + `
  in vec2 uv;
  flat in vec4 foil;
  flat in float front;
  flat in float hero;
  out vec4 frag;
  float lineInk(vec2 p,vec2 a,vec2 b,float width,float aa){
    return 1.-smoothstep(width-aa,width+aa,segment(p,a,b));
  }
  float panel(vec2 p,vec2 halfSize,float aa){
    vec2 d=abs(p)-halfSize;
    float sdf=length(max(d,0.))+min(max(d.x,d.y),0.);
    return 1.-smoothstep(-aa,aa,sdf);
  }
  vec3 payload(vec2 p,vec3 c,float aa){
    vec2 shift=vec2(.075,-.05);
    float shadow=lineInk(p-shift,vec2(0.),vec2(-.252,.298),.023,aa);
    shadow=max(shadow,panel(rotate(.16)*(p-shift-vec2(-.236,.274)),vec2(.083,.054),aa));
    c*=1.-.64*shadow;
    vec2 head=vec2(-.233,.283);
    float rails=lineInk(p,vec2(-.047,-.01),head+vec2(-.034,-.034),.010,aa);
    rails=max(rails,lineInk(p,vec2(.032,.035),head+vec2(.033,-.025),.009,aa));
    c=mix(c,vec3(.53,.38,.21),rails);
    for(int i=0;i<4;i++){
      float a=float(i)*.24,b=a+.24;
      vec2 l=mix(vec2(-.047,-.01),head+vec2(-.034,-.034),a);
      vec2 r=mix(vec2(.032,.035),head+vec2(.033,-.025),b);
      c=mix(c,vec3(.30,.30,.27),lineInk(p,l,r,.004,aa));
    }
    vec2 h=rotate(-.16)*(p-head);
    c=mix(c,vec3(.22,.22,.195),panel(h-vec2(.012,-.016),vec2(.086,.052),aa));
    c=mix(c,vec3(.48,.47,.40),panel(h,vec2(.081,.044),aa));
    c=mix(c,vec3(.095,.12,.135),panel(h-vec2(-.006,-.012),vec2(.064,.024),aa));
    c+=vec3(.47,.36,.18)*panel(h-vec2(-.002,.037),vec2(.081,.004),aa);
    for(int i=0;i<2;i++){
      vec2 eye=(h-vec2(-.036+.060*float(i),-.006))*vec2(1.,1.35);
      float d=length(eye);
      c=mix(c,vec3(.33,.34,.31),1.-smoothstep(.025-aa,.025+aa,d));
      c=mix(c,vec3(.019,.052,.067),1.-smoothstep(.018-aa,.018+aa,d));
      c+=vec3(.29,.43,.45)*exp(-length(eye-vec2(-.007,.006))/.004);
    }
    return c;
  }
  void main(){
    vec2 p=(gl_FragCoord.xy-.5*res)/res.y;
    float disk=length(p-sun.xy)/sun.z;
    if(front<0. && disk<1.)discard;
    if(foil.z<.003)discard;
    float aa=max(fwidth(uv.x),fwidth(uv.y))*.8;
    vec2 a=abs(uv);
    float diag=abs(a.x-a.y);
    float sector=a.x>a.y?(uv.x>0.?0.:2.):(uv.y>0.?1.:3.);
    vec2 q=rotate(sector*1.57+.32)*uv;
    vec2 tension=vec2(length(uv-vec2(sign(uv.x+.0001),sign(uv.y+.0001))),atan(q.y+.003,q.x+.001));
    float wrinkle=fb(q*vec2(9.,39.)+vec2(foil.y*23.,.8*sin(q.x*4.3)));
    float crease=fb(vec2(tension.x*9.4,tension.y*11.)+wrinkle*.53);
    float broad=.5+.5*cos(q.x*4.3+q.y*5.2+sector*1.5+.17*t+wrinkle*2.);
    float reflection=smoothstep(.34,.89,wrinkle*.42+crease*.39+.39*broad);
    float brightness= (.38+.62*foil.x)*(.54+.36*sqrt(a.x*a.x+a.y*a.y));
    float grazing=sat((.95-disk)*3.);
    float warm=smoothstep(.14,.85,foil.x);
    vec3 cold=mix(vec3(.088,.135,.17),vec3(.25,.33,.37),reflection);
    vec3 hot=mix(vec3(.28,.145,.07),vec3(1.20,.77,.36),reflection);
    vec3 col=mix(cold,hot,warm)*brightness*(.63+.51*hash(vec2(sector,foil.y)));
    float silver=smoothstep(.75,.99,reflection)*(.42+.58*smoothstep(-.8,.7,uv.y));
    col+=vec3(.71,.64,.48)*silver*foil.x;
    float grid=abs(fract(q.x*13.+.5)-.5);
    float seal=1.-smoothstep(.008,.013+aa*9.,grid);
    col*=1.-.22*seal*(1.-smoothstep(.06,.3,aa));
    float hem=1.-smoothstep(.009,.016+aa,1.-max(a.x,a.y));
    float boom=1.-smoothstep(.005,.011+aa*.6,diag);
    vec3 rods=mix(vec3(.115,.115,.111),vec3(.59,.45,.28),sat(uv.x*.6+uv.y*.45+.42));
    col=mix(col,rods,boom*.91);
    col=mix(col,vec3(.60,.41,.21)*(.72+.55*foil.x),hem*.84);
    float hub=length(uv*vec2(1.,1.24));
    col=mix(col,vec3(.053,.061,.065),1.-smoothstep(.056,.059+aa,hub));
    col+=vec3(.90,.60,.30)*exp(-abs(hub-.043)/(aa+.004))*.82;
    float rib=1.-smoothstep(.013,.025+aa,min(abs(uv.x),abs(uv.y)));
    col=mix(col,col*.5, .50*rib);
    float distanceFactor=hero>.5? smoothstep(8.,18.,t):1.;
    col*=mix(1.,.14+.63*(1.-grazing),distanceFactor);
    col+=vec3(1.,.81,.47)*foil.x*foil.x*distanceFactor*.23*(1.-grazing);
    if(hero>.5 && aa<.13) col=payload(uv,col,aa*.64);
    frag=vec4(expose(col),foil.z);
  }`
  function program(gl,vert,frag){
    const result=gl.createProgram()
    for(const [type,source] of [[gl.VERTEX_SHADER,vert],[gl.FRAGMENT_SHADER,frag]]){
      const shader=gl.createShader(type)
      gl.shaderSource(shader,source)
      gl.compileShader(shader)
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader))
      gl.attachShader(result,shader)
      gl.deleteShader(shader)
    }
    gl.linkProgram(result)
    if(!gl.getProgramParameter(result,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(result))
    const names=['res','sun','scene','t','randomMap']
    return { handle:result, uniforms:Object.fromEntries(names.map(key=>[key,gl.getUniformLocation(result,key)])) }
  }
  function random(seed){
    let state=seed>>>0
    return () => {
      state^=state<<13
      state^=state>>>17
      state^=state<<5
      return (state>>>0)/4294967296
    }
  }
  function makeMap(gl){
    const next=random(0x20535452), data=new Uint8Array(256*256*4), texture=gl.createTexture()
    for(let i=0;i<data.length;i++) data[i]=Math.floor(next()*256)
    gl.bindTexture(gl.TEXTURE_2D,texture)
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,256,256,0,gl.RGBA,gl.UNSIGNED_BYTE,data)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.REPEAT)
    return texture
  }
  function makeSwarm(gl){
    const vao=gl.createVertexArray(), next=random(0x52415953), instances=[], quad=[],
      square=[[-1,-1],[1,-1],[1,1],[-1,1]]
    gl.bindVertexArray(vao)
    for(let i=0;i<4;i++) quad.push(0,0,...square[i],...square[(i+1)%4])
    const shapeBuffer=gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER,shapeBuffer)
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(quad),gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0)
    for(let ring=0;ring<7;ring++){
      const count=61+ring*9, radius=1.20+ring*.174, tilt=.39+ring*.039,
        phase=next()*6.28, inclination=1.12+.1*Math.sin(ring*1.8)
      for(let i=0;i<count;i++){
        const angle=phase+Math.PI*2*(i+.12*next())/count
        // Семейства аппаратов занимают лишь части орбит.
        if(Math.sin(angle*2.+ring*.96)+.4*Math.sin(angle*5.-ring*.28)<-.18)continue
        const jitter=(next()-.5)*.024
        instances.push([angle,radius+jitter,inclination+jitter,.018/Math.pow(radius,1.5),
          tilt+jitter,next(),.017+next()*.019,0])
      }
    }
    // Второй слой мельче основных аппаратов и пересекает их орбиты под другим углом.
    for(let ring=0;ring<4;ring++){
      const count=145+ring*17, radius=1.27+ring*.13, phase=next()*6.28
      for(let i=0;i<count;i++){
        const a=phase+(i+.17*next())*Math.PI*2/count
        if(Math.cos(a*2.5-ring*.4)<.07)continue
        instances.push([a,radius+(next()-.5)*.018,1.04+.065*ring,.014/radius,
          -.43-ring*.038,next(),.007+next()*.007,0])
      }
    }
    instances.sort((a,b)=>Math.sin(a[0])-Math.sin(b[0]))
    instances.push([2.13,1.58,1.23,.016,.61,.71,.068,1])
    const orbitBuffer=gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER,orbitBuffer)
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(instances.flat()),gl.STATIC_DRAW)
    for(let index=1;index<=2;index++){
      gl.enableVertexAttribArray(index)
      gl.vertexAttribPointer(index,4,gl.FLOAT,false,32,(index-1)*16)
      gl.vertexAttribDivisor(index,1)
    }
    gl.bindVertexArray(null)
    return {vao,count:instances.length}
  }
  const ease=(a,b,t)=>{
    const x=Math.max(0,Math.min(1,(t-a)/(b-a)))
    return x*x*(3-2*x)
  }
  const mix=(a,b,x)=>a+(b-a)*x
  function sunPosition(scene,t){
    if(scene===0){
      const pull=ease(2.7,18.5,t), drift=ease(0,25,t)
      return [mix(.765,.164,pull)-drift*.025, mix(-.115,.033,pull),mix(.613,.235,pull)]
    }
    const speed=ease(.25,12.9,t)
    const travel=ease(6,26,t)
    return [mix(.139,-.49,speed)-.113*travel,mix(.033,-.169,speed)-.024*travel,.235*Math.exp(-speed*5.6)]
  }
  window.makeCosmos=canvas=>{
    const gl=canvas.getContext('webgl2',{alpha:false,antialias:true,depth:false,preserveDrawingBuffer:true})
    if(!gl)throw new Error('Для космических сцен нужен WebGL 2')
    const back=program(gl,vertex,background), sail=program(gl,sailVertex,sailFragment), skyVao=gl.createVertexArray(),
      texture=makeMap(gl), swarm=makeSwarm(gl), ids={mirror:0,distance:1,night:2}
    return (name,time,width,height)=>{
      const id=ids[name]
      if(id===undefined)return
      const w=canvas.width||width,h=canvas.height||height,sun=sunPosition(id,time)
      gl.viewport(0,0,w,h)
      gl.disable(gl.DEPTH_TEST)
      gl.disable(gl.CULL_FACE)
      gl.disable(gl.SCISSOR_TEST)
      gl.disable(gl.BLEND)
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D,texture)
      function activate(p){
        gl.useProgram(p.handle)
        gl.uniform2f(p.uniforms.res,w,h)
        gl.uniform3fv(p.uniforms.sun,sun)
        gl.uniform1f(p.uniforms.t,time)
        gl.uniform1i(p.uniforms.scene,id)
        gl.uniform1i(p.uniforms.randomMap,0)
      }
      activate(back)
      gl.bindVertexArray(skyVao)
      gl.drawArrays(gl.TRIANGLES,0,3)
      if(id===0 || (id===1 && time<7.7)){
        activate(sail)
        if(id===1)gl.uniform1f(sail.uniforms.t,25+time)
        gl.bindVertexArray(swarm.vao)
        gl.enable(gl.BLEND)
        gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA)
        gl.drawArraysInstanced(gl.TRIANGLES,0,12,swarm.count)
        gl.disable(gl.BLEND)
      }
      gl.bindVertexArray(null)
    }
  }
})()

;
