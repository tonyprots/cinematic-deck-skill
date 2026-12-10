// Original water-column study. Distances are metres, local time is in seconds.
// The gauge and the camera query the same swell field as the water intersection.
globalThis.createTideWorld = function createTideWorld(canvas, floorImage) {
  const gl = canvas.getContext('webgl2', {alpha:false, depth:false, antialias:false});
  if (!gl) return null;
  const vertex = `#version 300 es
  void main(){
    vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
    gl_Position=vec4(p*2.-1.,0.,1.);
  }`;
  const fragment = `#version 300 es
  precision highp float;
  uniform sampler2D noiseMap, floorMap;
  uniform vec2 dimensions;
  uniform vec3 eye, focus, sunlight;
  uniform float elapsed, field, bank;
  out vec4 fragment;
  float noise(vec2 p) { return textureLod(noiseMap,(p+.5)/256.,0.).r; }
  float strata(vec2 p) {
    return .5*noise(p)+.27*noise(p*2.13)+.14*noise(p*4.37)+.09*noise(p*8.99);
  }
  float swell(vec2 p) {
    float main=dot(p,vec2(.46,.89))*.71-elapsed*1.31;
    float crossWave=dot(p,vec2(-.82,.57))*1.16-elapsed*1.59;
    return .22*sin(main)+.044*sin(2.*main+.58)+.115*sin(crossWave)+
      .032*sin(dot(p,vec2(1.9,.6))+elapsed*1.76);
  }
  float ripples(vec2 p,float footprint) {
    float r=0.;
    for(int i=0;i<5;i++){
      float k=exp2(float(i))*.95;
      float visible=1.-smoothstep(.15,.75,k*footprint);
      vec2 a=vec2(cos(float(i)*2.47+.28),sin(float(i)*2.47+.28));
      r+=visible*.034/k*sin(dot(a,p)*k*3.+elapsed*sqrt(k)*2.4+3.*noise(p*k*.38+a));
    }
    return r;
  }
  const float farLimit=500.;
  float surfaceDistance(vec3 origin, vec3 ray, bool underwater) {
    float orientation=underwater?-1.:1.;
    float base=orientation*(origin.y-swell(origin.xz));
    if(base<.0005)return .0005;
    // Clip the search to the full vertical envelope of the four swell terms.
    float t=0.;
    const float ceiling=.414;
    if((origin.y>ceiling && ray.y>=0.) || (origin.y < -ceiling && ray.y<=0.)) return farLimit;
    if(abs(ray.y)>.0001 && abs(origin.y)>ceiling)
      t=max(0.,(sign(origin.y)*ceiling-origin.y)/ray.y);
    float maxSlope=.60;
    for(int i=0;i<76;i++){
      vec3 p=origin+ray*t;
      float gap=orientation*(p.y-swell(p.xz));
      if(gap<max(.0012,t*.00024))return t;
      float rate=max(.002,-orientation*ray.y+maxSlope*length(ray.xz));
      t+=max(.001,gap/rate);
      if(t>=farLimit || (p.y*orientation>ceiling && ray.y*orientation>=0.))break;
    }
    // At the horizon, subpixel swell converges to a flat interface.
    float mean=-origin.y/ray.y;
    return (mean>55. && mean<farLimit)?mean:farLimit;
  }
  vec3 surfaceNormal(vec2 p,float d){
    float footprint=max(.006,d/dimensions.y),e=max(.005,footprint*.45);
    vec2 a=vec2(e,0);
    float x=swell(p+a.xy)-swell(p-a.xy)+ripples(p+a.xy,footprint)-ripples(p-a.xy,footprint);
    float z=swell(p+a.yx)-swell(p-a.yx)+ripples(p+a.yx,footprint)-ripples(p-a.yx,footprint);
    return normalize(vec3(-x,2.*e,-z));
  }
  vec3 air(vec3 dir) {
    float y=max(0.,dir.y),mu=max(0.,dot(dir,sunlight));
    vec3 horizon=vec3(.43,.51,.58)+vec3(.30,.095,.012)*pow(mu,3.);
    vec3 zenith=vec3(.095,.258,.465);
    vec3 c=mix(horizon,zenith,smoothstep(.0,.74,y));
    vec2 clouds=dir.xz/max(.08,dir.y+.075)*2.+vec2(43.,9.);
    float density=smoothstep(.46,.73,strata(clouds));
    float edge=clamp(strata(clouds+sunlight.xz*.55)-strata(clouds),-.28,.28);
    c=mix(c,vec3(.89,.78,.68)*(.78-edge*1.7),density*smoothstep(-.01,.15,dir.y));
    c+=vec3(1.,.66,.31)*(.23*pow(mu,14.)+.72*pow(mu,145.)+2.4*smoothstep(.99975,.99994,mu));
    float az=atan(dir.x,dir.z);
    vec2 horizonUV=15.*vec2(sin(az),cos(az))+vec2(63.,32.);
    float ridge=.010+.061*strata(horizonUV)+.012*strata(horizonUV*3.7);
    float island=smoothstep(-.8,.15,sin(az*3.+.7));ridge*=island;
    float line=(1.-smoothstep(ridge-.001,ridge+.001,dir.y))*island;
    return mix(c,vec3(.28,.35,.39)*(1.+.17*strata(horizonUV*7.+dir.y*23.)),line*.84);
  }

  // Shape of a single yellow mooring instrument. The pressure loggers, cable
  // and anchor stay below the waterline while the collar follows the waves.
  float cylinder(vec3 p,float radius,float halfHeight){
    vec2 d=abs(vec2(length(p.xz),p.y))-vec2(radius,halfHeight);
    return min(max(d.x,d.y),0.)+length(max(d,0.));
  }
  vec2 closer(vec2 a,vec2 b){return a.x<b.x?a:b;}
  float capsule(vec3 p,vec3 a,vec3 b,float r){
    vec3 axis=b-a;return length(p-a-axis*clamp(dot(p-a,axis)/dot(axis,axis),0.,1.))-r;
  }
  float seaFloor(vec2 xz);
  vec2 gauge(vec3 p){
    float lift=swell(vec2(0));
    vec3 q=p-vec3(0,lift,0);
    vec2 m=vec2(length(vec2(length(q.xz)-.53,(q.y+.04)*1.33))-.23,1.);
    m=closer(m,vec2(cylinder(q-vec3(0,.07,0),.48,.13),2.));
    m=closer(m,vec2(cylinder(q-vec3(0,.82,0),.082,.84),3.));
    m=closer(m,vec2(cylinder(q-vec3(0,1.60,0),.145,.11),4.));
    m=closer(m,vec2(cylinder(q-vec3(0,1.74,0),.18,.025),2.));
    for(int i=0;i<3;i++){
      float a=float(i)*2.094+.16;
      vec2 v=vec2(cos(a),sin(a));
      m=closer(m,vec2(capsule(q,vec3(v.x*.5,.18,v.y*.5),vec3(v.x*.08,.94,v.y*.08),.023),2.));
    }
    float slack=sin(clamp(-p.y/5.35,0.,1.)*3.14159);
    vec3 cable=p-vec3(.33*slack,-2.64,.18*slack);
    m=closer(m,vec2(cylinder(cable,.036,2.72+lift*.2),5.));
    for(int i=0;i<3;i++){
      float n=float(i),h=-1.23-n*1.25;
      vec2 xz=vec2(.33,.18)*sin(-h/5.35*3.14159);
      vec3 body=p-vec3(xz.x,h,xz.y);
      m=closer(m,vec2(cylinder(body,.132,.30),6.));
      m=closer(m,vec2(cylinder(body-vec3(0,.22,0),.146,.045),2.));
      m=closer(m,vec2(cylinder(body+vec3(0,.22,0),.146,.045),2.));
    }
    m=closer(m,vec2(cylinder(p-vec3(0,seaFloor(vec2(0.))+.145,0),.62,.29),7.));
    return m;
  }
  vec3 traceGauge(vec3 o,vec3 r,float limit){
    // Intersect a conservative vertical cylinder before querying small fittings.
    vec2 a=o.xz,b=r.xz;float k=dot(b,b),along=dot(a,b);
    float disc=along*along-k*(dot(a,a)-.94*.94);
    if(disc<0. || k<.00001)return vec3(farLimit,0,0);
    float t=max(.012,(-along-sqrt(disc))/k),end=min(limit,(-along+sqrt(disc))/k);
    for(int i=0;i<88;i++){
      if(t>end)break;
      vec2 shape=gauge(o+r*t);
      if(shape.x<max(.001,t*.00036))return vec3(t,shape.y,1.);
      t+=max(.001,shape.x*.80);
    }
    return vec3(farLimit,0,0);
  }
  vec3 painted(vec3 point,vec3 ray,float mat,bool wet){
    vec2 e=vec2(.002,0.);
    vec3 n=normalize(vec3(gauge(point+e.xyy).x-gauge(point-e.xyy).x,
                         gauge(point+e.yxy).x-gauge(point-e.yxy).x,
                         gauge(point+e.yyx).x-gauge(point-e.yyx).x));
    float tex=strata(point.xy*28.+point.z*vec2(16.,21.));
    vec3 albedo=vec3(.58,.22,.015);
    if(mat==1.) {
      albedo=mix(vec3(.65,.27,.014),vec3(.18,.073,.017),smoothstep(.63,.8,tex));
      float angle=atan(point.z,point.x);
      float joint=smoothstep(.932,.96,cos(4.*angle));
      albedo=mix(albedo,vec3(.055,.066,.062),joint);
    }
    if(mat==2.)albedo=vec3(.27,.34,.35);
    if(mat==3.)albedo=mix(vec3(.76,.70,.58),vec3(.58,.12,.052),step(.52,fract((point.y-swell(vec2(0)))*2.1)));
    if(mat==4.)albedo=vec3(1.,.26,.025);
    if(mat==5.)albedo=vec3(.09,.10,.075)*(1.+.39*sin(point.y*150.+atan(point.z,point.x)*7.));
    if(mat==6.){
      float h=fract((-point.y-1.23)/1.25+.5)-.5;
      float theta=atan(point.z-.18*sin(-point.y/5.35*3.14159),point.x-.33*sin(-point.y/5.35*3.14159));
      float pits=smoothstep(.64,.77,strata(vec2(theta*29.,point.y*190.)));
      albedo=mix(vec3(.59,.255,.018),vec3(.14,.11,.085),pits);
      float sleeve=smoothstep(.035,.038,abs(h))*(1.-smoothstep(.133,.137,abs(h)));
      float plaque=sleeve*smoothstep(.17,.20,cos(theta-1.15));
      albedo=mix(albedo,vec3(.063,.087,.084),plaque);
      float grooves=step(.52,fract((theta+.8)*14.))*smoothstep(.40,.65,cos(theta-1.25));
      albedo=mix(albedo,vec3(.66,.68,.55),plaque*grooves*(1.-smoothstep(.007,.025,abs(abs(h)-.079))));
      float rivet=smoothstep(.984,.997,cos((theta+.4)*6.))*(1.-smoothstep(.004,.011,abs(abs(h)-.165)));
      albedo=mix(albedo,vec3(.64,.68,.67),rivet);
    }
    if(mat==7.)albedo=vec3(.19,.20,.13);
    float light=max(0.,dot(n,sunlight));
    float glare=pow(max(0.,dot(reflect(-sunlight,n),-ray)),mat==2.?80.:32.);
    vec3 col=albedo*(.38+1.12*light)*(.86+.23*tex)+vec3(1.,.81,.47)*glare*.48;
    if(wet){
      float bands=sin(point.x*9.+point.z*6.+elapsed*1.8+2.3*sin(point.y*3.+elapsed));
      col*=vec3(.61,.88,.76)*(.83+.32*pow(max(0.,bands),6.));
    }
    return col;
  }
  float seaFloor(vec2 xz){
    float bank=strata(xz*.38+39.);
    float knoll=pow(max(0.,1.1-abs(xz.x+2.8+.7*sin(xz.y*.7))*.56),2.);
    return -5.74+.40*strata(xz*1.33)+.38*bank+.37*knoll;
  }
  float floorDistance(vec3 o,vec3 r){
    if(r.y>=-.012)return farLimit;
    float t=max(.018,(-4.65-o.y)/r.y);
    for(int i=0;i<28;i++){
      vec3 p=o+r*t;
      float gap=p.y-seaFloor(p.xz);
      if(gap<.012)return t;
      t+=max(.012,gap/(abs(r.y)+.65));
      if(t>=farLimit)break;
    }
    float last=(seaFloor(o.xz+r.xz*t)-o.y)/r.y;
    return last>.01?last:farLimit;
  }
  float lightNet(vec2 p){
    vec2 q=p*3.45;
    for(int i=0;i<2;i++){
      q+=vec2(sin(q.y*.71+elapsed*.49),sin(q.x*.81-elapsed*.41))*.82;
      q=mat2(.8,-.6,.6,.8)*q;
    }
    float cell=abs(sin(q.x)+sin(q.y));
    return .65*exp(-17.*cell)+.23*exp(-7.*abs(cos(q.x*.84)-sin(q.y*.92)));
  }
  vec4 kelpLayer(vec3 o,vec3 r,float row,float limit){
    float rowId=mod(row,67.);
    float z=row*1.30+.45*noise(vec2(rowId,46.));
    float t=(z-o.z)/r.z;
    if(t<.02 || t>limit || t>23.)return vec4(0);
    vec3 p=o+r*t;
    float col=floor(p.x/1.35),seed=noise(vec2(col*7.,rowId*19.));
    vec2 root=vec2((col+.23+.53*seed)*1.35,z);
    float height=(.28+2.12*seed*seed)*smoothstep(.74,1.50,length(root));
    if(height<.025)return vec4(0);
    float y=(p.y-seaFloor(root))/height;
    if(y<=0. || y>=1.)return vec4(0);
    float front=0.,rib=0.,shine=0.;
    for(int i=0;i<5;i++){
      float blade=float(i),angle=blade*2.39+seed*9.;
      float localH=y/(.65+.35*sin(angle+1.2)*sin(angle+1.2));
      if(localH>=1.)continue;
      float sway=height*(.10*sin(elapsed*.83+seed*4.+localH*4.)+.12)*localH;
      float bend=.22*height*cos(angle)*pow(localH,.72);
      float mid=root.x+bend+sway;
      float width=height*(.004+.061*pow(max(.001,sin(localH*3.14159)),.78)*(.62+.38*abs(cos(angle+localH*4.))));
      width*=.81+.19*sin(localH*52.+angle);
      float across=(p.x-mid)/width;
      float alpha=1.-smoothstep(.83,1.05,abs(across));
      if(alpha>front){
        front=alpha;rib=1.-smoothstep(.015,.105,abs(across));
        shine=.53+.26*across+.23*cos(angle+localH*3.)+.11*noise(vec2(localH*72.,across*9.));
      }
    }
    vec3 bladeColor=mix(vec3(.083,.086,.015),vec3(.35,.21,.031),clamp(shine,0.,1.));
    bladeColor*=.67+.33*y+.45*lightNet(p.xz+p.y*.38);
    bladeColor+=rib*vec3(.055,.043,.01);
    vec3 T=exp(-vec3(.34,.15,.108)*t);
    return vec4(bladeColor*T+vec3(.010,.088,.094)*(1.-T),front);
  }
  vec3 throughWater(vec3 o,vec3 r,float limit,vec3 background){
    float d=min(limit,floorDistance(o,r));
    vec3 solid=traceGauge(o,r,d);
    vec3 deep=vec3(.010,.088,.094);
    vec3 col=background;
    if(solid.z>.5){d=solid.x;col=painted(o+r*d,r,solid.y,true);}
    else if(d<min(limit,farLimit)){
      vec3 p=o+r*d;
      vec2 uv=p.xz*.46;
      vec3 sand=textureLod(floorMap,uv,clamp(log2(max(1.,d*1.4)),0.,6.)).rgb;
      vec3 n=normalize(vec3(seaFloor(p.xz-vec2(.04,0))-seaFloor(p.xz+vec2(.04,0)),.08,seaFloor(p.xz-vec2(0,.04))-seaFloor(p.xz+vec2(0,.04))));
      col=pow(sand,vec3(2.1))*(.79+.46*dot(n,sunlight)+1.05*lightNet(p.xz))+.009;
      col*=.56+.44*smoothstep(.18,1.48,length(p.xz));
    }
    vec3 transmission=exp(-vec3(.34,.15,.108)*min(d,farLimit));
    col=col*transmission+deep*(1.-transmission);
    // Compose depth-ordered fronds and a small in-scattering integral.
    if(abs(r.z)>.07){
      float start=floor(o.z/1.30);
      for(int j=14;j>=-1;j--){
        float row=start+sign(r.z)*float(j);
        vec4 blade=kelpLayer(o,r,row,d);col=mix(col,blade.rgb,blade.a);
      }
    }
    float travel=min(d,13.);
    for(int i=0;i<5;i++){
      float stepD=(float(i)+.45)*travel/5.;
      vec3 p=o+r*stepD;
      vec2 beam=p.xz-sunlight.xz*(p.y/max(.18,sunlight.y))*.55;
      float rays=pow(noise(beam*vec2(1.1,3.3)+elapsed*.09),5.);
      col+=vec3(.014,.026,.025)*rays*travel/5.*exp(-stepD*.30);
    }
    return col;
  }
  vec3 throughAir(vec3 o,vec3 r,float limit){
    vec3 solid=traceGauge(o,r,limit);
    if(solid.z>.5)return painted(o+r*solid.x,r,solid.y,false);
    return air(r);
  }
  void main(){
    vec2 uv=(gl_FragCoord.xy-.5*dimensions)/dimensions.y;
    vec3 f=normalize(focus-eye),right=normalize(cross(f,vec3(0,1,0)));
    vec3 up=normalize(cross(right,f));
    uv=mat2(cos(bank),-sin(bank),sin(bank),cos(bank))*uv;
    vec3 ray=normalize(f+2.*tan(.5*field)*(right*uv.x+up*uv.y));
    vec3 lens=eye+ray*.15/dot(ray,f);
    bool wet=lens.y<swell(lens.xz);
    float wave=surfaceDistance(lens,ray,wet);
    vec3 gaugeHit=traceGauge(lens,ray,wave);
    vec3 color;
    if(gaugeHit.z>.5 && !wet){
      color=painted(lens+gaugeHit.x*ray,ray,gaugeHit.y,wet);
      if(wet){vec3 tr=exp(-vec3(.34,.15,.108)*gaugeHit.x);color=color*tr+vec3(.010,.088,.094)*(1.-tr);}
    } else if(wave>=farLimit)color=wet?throughWater(lens,ray,farLimit,vec3(.010,.088,.094)):air(ray);
    else {
      vec3 p=lens+ray*wave,n=surfaceNormal(p.xz,wave)*(wet?-1.:1.);
      if(dot(n,ray)>-.0001)n=normalize(n-ray*(dot(n,ray)+.002));
      float ratio=wet?1.333:(1./1.333);
      vec3 bent=refract(ray,n,ratio),bounce=reflect(ray,n);
      float F=.0204+.9796*pow(1.-max(0.,-dot(ray,n)),5.);
      if(dot(bent,bent)<.1)F=1.;
      if(wet){
        vec3 a=(F<1.)?throughAir(p+bent*.018,bent,farLimit):vec3(0.);
        color=mix(a,throughWater(p+bounce*.018,bounce,farLimit,vec3(.010,.088,.094)),F);
        color=throughWater(lens,ray,wave,color);
      } else {
        color=mix(throughWater(p+bent*.018,bent,farLimit,vec3(.010,.088,.094)),throughAir(p+bounce*.018,bounce,farLimit),F);
        float mu=max(0.,dot(bounce,sunlight));
        color+=vec3(1.,.76,.45)*pow(mu,250.)*(.28+1.3*F);
        float foam=(1.-smoothstep(.05,.28,abs(length(p.xz)-.68)))*smoothstep(.48,.76,strata(p.xz*32.+elapsed*.93));
        color=mix(color,vec3(.78,.83,.78),foam*.77);
        color=mix(color,air(vec3(ray.x,.005,ray.z)),1.-exp(-wave*.003));
      }
    }
    color=max(vec3(0.),color)*1.13;
    color=clamp(color*(2.51*color+.03)/(color*(2.43*color+.59)+.14),0.,1.);
    fragment=vec4(pow(color,vec3(1./2.2)),1.);
  }`;
  function compile(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
    return shader;
  }
  const program = gl.createProgram();
  for (const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]) {
    const shader=compile(type,source);
    gl.attachShader(program,shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  const names=['dimensions','eye','focus','sunlight','elapsed','field','bank','noiseMap','floorMap'];
  const uniform=Object.fromEntries(names.map(name=>[name,gl.getUniformLocation(program,name)]));
  const vao=gl.createVertexArray(),texture=gl.createTexture();
  let seed=7193;
  const noise=new Uint8Array(256*256);
  for (let i=0;i<noise.length;i++) {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    noise[i]=seed>>>24;
  }
  gl.bindTexture(gl.TEXTURE_2D,texture);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,256,256,0,gl.RED,gl.UNSIGNED_BYTE,noise);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  const floor=gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D,floor);
  if (floorImage) gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB8,gl.RGB,gl.UNSIGNED_BYTE,floorImage);
  else gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB8,1,1,0,gl.RGB,gl.UNSIGNED_BYTE,new Uint8Array([116,121,96]));
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  return {
    draw({seconds,eye,focus,field=52,roll=0,sun=[-.46,.22,-.86]}) {
      gl.viewport(0,0,canvas.width,canvas.height);
      gl.useProgram(program);gl.bindVertexArray(vao);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture);
      gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,floor);gl.uniform1i(uniform.floorMap,1);
      gl.uniform1i(uniform.noiseMap,0);gl.uniform2f(uniform.dimensions,canvas.width,canvas.height);
      gl.uniform3fv(uniform.eye,eye);gl.uniform3fv(uniform.focus,focus);
      const magnitude=Math.hypot(...sun);
      gl.uniform3fv(uniform.sunlight,sun.map(value=>value/magnitude));
      gl.uniform1f(uniform.elapsed,seconds);gl.uniform1f(uniform.field,field*Math.PI/180);
      gl.uniform1f(uniform.bank,roll*Math.PI/180);gl.drawArrays(gl.TRIANGLES,0,3);
    },
    dispose(){gl.deleteTexture(floor);gl.deleteTexture(texture);gl.deleteVertexArray(vao);gl.deleteProgram(program);}
  };
};
