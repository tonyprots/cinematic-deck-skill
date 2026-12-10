// Meter-scale study: one panel, successive doublings, two decisions at one camera pose.
// Offline WebGL 2. draw(p, limit=p) uses p and limit in [0,1]. No scene assets required.
globalThis.createReplicationField = function createReplicationField(canvas, materialImage=null) {
  const gl = canvas.getContext('webgl2', {alpha:false, antialias:true, depth:true});
  if (!gl) return null;
  const programs=[], buffers=[], arrays=[], textures=[];
  const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
  const mix=(a,b,t)=>a+(b-a)*t;
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const sub=(a,b)=>a.map((v,i)=>v-b[i]);
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const unit=a=>{const n=Math.hypot(...a)||1;return a.map(x=>x/n)};
  let seed=86751;
  function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
  function makeProgram(v,f){
    const program=gl.createProgram();
    for(const [type,source] of [[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]]){
      const sh=gl.createShader(type);gl.shaderSource(sh,'#version 300 es\nprecision highp float;\n'+source);
      gl.compileShader(sh);
      if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(sh));
      gl.attachShader(program,sh);gl.deleteShader(sh);
    }
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(program));
    programs.push(program);
    const u={};
    for(let i=0;i<gl.getProgramParameter(program,gl.ACTIVE_UNIFORMS);i++){
      const name=gl.getActiveUniform(program,i).name;u[name]=gl.getUniformLocation(program,name);
    }
    return {program,u};
  }
  function geometry(data,stride,attributes,index){
    const vao=gl.createVertexArray();arrays.push(vao);gl.bindVertexArray(vao);
    const vertex=gl.createBuffer();buffers.push(vertex);gl.bindBuffer(gl.ARRAY_BUFFER,vertex);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW);
    let offset=0;
    attributes.forEach((size,i)=>{gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,size,gl.FLOAT,false,stride*4,offset*4);offset+=size});
    if(index){const b=gl.createBuffer();buffers.push(b);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,b);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint32Array(index),gl.STATIC_DRAW)}
    return {vao,count:index?index.length:data.length/stride,indexed:!!index};
  }
  // Tileable relief at three scales. Stamp bowls, brighter rims and ejecta into the same data.
  const size=512, mask=size-1, area=size*size;
  const hmap=new Float32Array(area), marks=new Float32Array(area);
  const noises=Array.from({length:7},(_,i)=>{const n=4<<i;return {n,grid:Float32Array.from({length:n*n},random)}});
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    let val=0,amp=.31;
    for(const {n,grid} of noises){
      const gx=x*n/size,gy=y*n/size,ix=Math.floor(gx),iy=Math.floor(gy);
      const fx=gx-ix,fy=gy-iy,tx=fx*fx*(3-2*fx),ty=fy*fy*(3-2*fy);
      const sample=(dx,dy)=>grid[((iy+dy)&(n-1))*n+((ix+dx)&(n-1))];
      val+=amp*(mix(mix(sample(0,0),sample(1,0),tx),mix(sample(0,1),sample(1,1),tx),ty)-.5);
      amp*=.55;
    }
    hmap[y*size+x]=val;
  }
  for(const [count,lo,hi] of [[9,28,70],[75,7,22],[430,2,9],[950,.8,3]]){
    for(let j=0;j<count;j++){
      const cx=random()*size,cy=random()*size,r=lo+(hi-lo)*random()**2,rotation=random()*6.28;
      for(let y=Math.floor(cy-r*1.5);y<=cy+r*1.5;y++)for(let x=Math.floor(cx-r*1.5);x<=cx+r*1.5;x++){
        const dx=(x-cx)/r,dy=(y-cy)/r,angle=Math.atan2(dy,dx);
        const radius=Math.hypot(dx,dy)*(1+.035*Math.sin(5*angle+rotation)+.018*Math.cos(9*angle));
        if(radius>1.45)continue;
        const k=(y&mask)*size+(x&mask),rim=Math.exp(-((radius-1)**2)/.017);
        hmap[k]+=(.65*rim-.86*Math.max(0,1-radius**2))*r/size;
        marks[k]+=.19*rim-.08*Math.exp(-radius*radius*3)+.045*Math.cos(7*angle+rotation)*rim;
      }
    }
  }
  const packed=new Uint8Array(area*4);
  for(let i=0;i<area;i++){
    packed[4*i]=255*clamp(.5+hmap[i]*1.4);packed[4*i+1]=255*clamp(.48+hmap[i]*.55+marks[i]+(random()-.5)*.13);
    packed[4*i+2]=Math.floor(random()*256);packed[4*i+3]=255;
  }
  const soil=gl.createTexture();textures.push(soil);gl.bindTexture(gl.TEXTURE_2D,soil);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,size,size,0,gl.RGBA,gl.UNSIGNED_BYTE,packed);
  gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  const photo=gl.createTexture();textures.push(photo);gl.bindTexture(gl.TEXTURE_2D,photo);
  if(materialImage)gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,materialImage);
  else gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,size,size,0,gl.RGBA,gl.UNSIGNED_BYTE,packed);
  gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  const camera=`
    uniform vec3 eye,front,rightward,upward;
    uniform vec2 lens,clipZ,res;
    vec4 projectWorld(vec3 p){
      vec3 v=p-eye;float z=dot(v,front);
      return vec4(dot(v,rightward)/lens.x,dot(v,upward)/lens.y,
        (clipZ.y+clipZ.x)/(clipZ.y-clipZ.x)*z-2.*clipZ.y*clipZ.x/(clipZ.y-clipZ.x),z);
    }`;
  const common=`
    uniform sampler2D soil;
    const vec3 sun=vec3(-.737,.347,-.580);
    vec3 film(vec3 c){return pow(clamp(1.-exp(-max(vec3(0),c)*1.28),0.,1.),vec3(.4545));}


    uniform float playhead,productionLimit;
    mat2 turn(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
    vec3 articulated(vec3 world,inout vec3 normal){
      vec3 pos=world;
      vec2 relative=pos.xz-vec2(224.,-202.);
      if(max(abs(relative.x),abs(relative.y))<38.){
        float a=.86*smoothstep(.47,.57,min(playhead,productionLimit));
        pos.xz=vec2(224.,-202.)+turn(a)*relative;
        normal.xz=turn(a)*normal.xz;
      }
      relative=pos.xz-vec2(52.,-49.);
      if(relative.x> -6. && relative.x<12. && abs(relative.y)<3.7){
        float phase=smoothstep(.37,.45,min(playhead,productionLimit));
        // Boom and scoop rise as the panel front reaches the machine.
        if(relative.x>2.05&&abs(relative.y)<2.25&&pos.y>1.4){
          vec2 hinge=vec2(54.,3.);
          pos.xy=hinge+turn(.24*phase)*(pos.xy-hinge);
          normal.xy=turn(.24*phase)*normal.xy;
        }
        pos.x+=2.5*phase;
      }
      return pos;
    }
    uniform sampler2D shadowDepth;
    uniform vec3 shadowCenter;
    uniform float shadowSize;
    vec3 lightCoords(vec3 pos){
      vec3 lx=normalize(cross(vec3(0,1,0),sun));
      vec3 ly=cross(sun,lx),d=pos-shadowCenter;
      return vec3(dot(d,lx),dot(d,ly),-dot(d,sun)/4.)/shadowSize;
    }
    float visibility(vec3 pos,vec3 normal){
      vec3 q=lightCoords(pos)*.5+.5;
      if(max(abs(q.x-.5),abs(q.y-.5))>.499||q.z<=0.||q.z>=1.)return 1.;
      float bias=.00012+.00039*(1.-abs(dot(normal,sun)));
      float sum=0.;
      for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++)
        sum+=step(q.z-bias,texture(shadowDepth,q.xy+vec2(x,y)/1536.).r);
      return mix(1.,sum/9.,smoothstep(0.,.025,min(min(q.x,1.-q.x),min(q.y,1.-q.y))));
    }
    float hills(vec2 p,float stepSize){
      float r=length(p);float m=smoothstep(13.,95.,r);
      vec2 uv=p/5200.+vec2(.23,.61);float big=textureLod(soil,uv,max(0.,log2(stepSize*512./5200.))).r-.5;
      float small=textureLod(soil,p/360.+vec2(.33,.76),max(0.,log2(stepSize*512./360.))).r-.5;
      float valley=smoothstep(220.,1200.,r);
      float rim=exp(-pow((length(p-vec2(-850.,-1450.))-690.)/110.,2.));
      return -.00000028782*dot(p,p)+m*((big*300.+small*8.)*valley+rim*118.)
        +smoothstep(3000.,18000.,r)*(textureLod(soil,p/93700.+vec2(.18,.73),max(0.,log2(stepSize*512./93700.))).r-.5)*3700.;
    }
    float hash(vec2 p){return fract(sin(dot(mod(p,1024.),vec2(37.17,74.23)))*19751.71);}
    float distBox(vec2 p,vec2 halfSize){vec2 q=abs(p)-halfSize;return length(max(q,0.))+min(max(q.x,q.y),0.);}
`;
  const sky=makeProgram(`const vec2 p[3]=vec2[3](vec2(-1,-1),vec2(3,-1),vec2(-1,3));void main(){gl_Position=vec4(p[gl_VertexID],.999999,1);}`,
    camera+common+`out vec4 outColor;
    void main(){
      vec2 uv=gl_FragCoord.xy/res*2.-1.;vec3 dir=normalize(front+uv.x*lens.x*rightward+uv.y*lens.y*upward);
      vec2 eq=vec2(atan(dir.x,dir.z),asin(dir.y));vec2 st=eq*340.,q=fract(st)-.5,cell=floor(st);
      float star=step(.984,hash(cell))*(1.-smoothstep(.018,.32,length(q)))*hash(cell+9.);
      vec3 c=vec3(.0011,.0022,.005)+vec3(.48,.55,.67)*star;
      vec3 e=normalize(vec3(.27,.082,-1.));vec3 ex=normalize(cross(e,vec3(0,1,0))),ey=cross(ex,e);
      vec2 a=vec2(dot(dir,ex),dot(dir,ey))/.021;float rr=dot(a,a);
      if(dot(dir,e)>.99&&rr<1.){
        vec3 n=ex*a.x+ey*a.y-e*sqrt(1.-rr);vec2 xy=vec2(atan(n.z,n.x)/6.2831,asin(n.y)/3.1416);
        float land=texture(soil,xy*2.+.3).r;float cl=texture(soil,xy*3.+.66).r+texture(soil,xy*10.+.3).r*.25;
        vec3 earth=mix(vec3(.003,.115,.41),vec3(.18,.25,.12),smoothstep(.48,.53,land));
        earth=mix(earth,vec3(.90,.89,.81),smoothstep(.59,.72,cl));
        float day=smoothstep(-.18,.58,dot(n,sun));
        c=earth*(.044+day*.83)+vec3(.015,.08,.16)*pow(rr,4.)*day;
      }
      outColor=vec4(film(c),1.);
    }`);
  const ground=makeProgram(camera+common+`
    layout(location=0) in vec2 polar; uniform vec2 radial;
    out vec3 wp,groundN;
    void main(){float r=radial.x*(exp(polar.x*radial.y)-1.);
      vec2 p=eye.xz+vec2(cos(polar.y),sin(polar.y))*r;float eps=max(.035,r*.025);wp=vec3(p.x,hills(p,eps),p.y);groundN=normalize(vec3(hills(p-vec2(eps,0),eps)-hills(p+vec2(eps,0),eps),2.*eps,hills(p-vec2(0,eps),eps)-hills(p+vec2(0,eps),eps)));
      gl_Position=projectWorld(wp);}`,
    camera+common+`    float lineGrid(vec2 p,float w){
      vec2 deriv=max(fwidth(p),vec2(.0001)),d=abs(fract(p+.5)-.5);
      vec2 line=1.-smoothstep(vec2(w),vec2(w)+deriv,d);
      return max(line.x*(1.-smoothstep(.24,.7,deriv.x)),line.y*(1.-smoothstep(.24,.7,deriv.y)));
    }
    uniform float generation;uniform sampler2D photo;in vec3 wp,groundN;out vec4 outColor;
    void main(){
      vec2 p=wp.xz,local=vec2(p.x,-p.y);float dist=length(wp-eye),foot=max(length(fwidth(p)),.0001);
      vec3 geo=normalize(groundN);
      float wide=clamp(exp2(floor(log2(max(.4,foot*18.)))) ,.4,1900.);
      vec2 uv=p/(wide*12.)+.418;float delta=.0025;
      float dx=texture(soil,uv+vec2(delta,0)).r-texture(soil,uv-vec2(delta,0)).r;
      float dz=texture(soil,uv+vec2(0,delta)).r-texture(soil,uv-vec2(0,delta)).r;
      vec3 norm=normalize(geo+vec3(-dx*5.5,0.,-dz*5.5));
      float grit=texture(soil,p*.53+vec2(.12,.61)).g;float mid=texture(soil,p/290.+.21).g;
      float maria=texture(soil,p/23400.+vec2(.4,.12)).r;
      float occ=visibility(wp,geo);float ambient=.045+.064*max(norm.y,0.);float direct=max(dot(norm,sun),0.)*occ;
      vec3 stone=mix(vec3(.19,.165,.15),vec3(.47,.46,.44),clamp(.46+(grit-.50)*1.7+(mid-.50)*1.4+(maria-.5)*2.5,0.,1.));
      // Blend nested photographic areas before a tiling edge is exposed; the geometry stays fixed.
      float lv=clamp(log2(max(foot,.0002)*1254./3.2)/4.,0.,5.);
      float layer=floor(lv),freq=1./(17.*exp2(4.*layer));
      float pa=texture(photo,p*freq+vec2(.248,.63)+layer*.17).r;
      float pb=texture(photo,p*(freq/16.)+vec2(.248,.63)+(layer+1.)*.17).r;
      float tone=mix(pa,pb,smoothstep(.27,.83,fract(lv)));
      float grain=texture(photo,p/223.+vec2(.13,.61)).r;
      float rock=texture(photo,p/2350.+vec2(.89,.19)).r;
      float continent=texture(photo,p/29200.+vec2(.31,.39)).r;
      vec3 col=stone*(ambient+direct*1.31)*pow(max(.035,tone*1.65),1.43);
      col*=clamp(.84+.86*(grain-.42)+1.07*(rock-.42)+.81*(continent-.42),.32,1.74);
      // Contact occlusion from the survey lander and a trail of boot impressions.
      vec2 shadow=(p-vec2(-5.9,-4.8));float castShadow=exp(-dot(shadow-vec2(.8,.7),shadow-vec2(.8,.7))*.38);
      col*=1.-.70*castShadow;
      if(local.x<.15&&dist<320.){
        float k=floor((local.y+.1)/.58);vec2 boot=vec2(local.x+.63+.11*cos(k*3.14159),mod(local.y+.1,.58)-.27);
        boot=mat2(.970,.243,-.243,.970)*boot;
        float d=length(boot/vec2(.104,.176)),heel=1.-smoothstep(.75,1.,d);
        float cleat=smoothstep(.14,.48,abs(fract(boot.y*34.+abs(boot.x)*17.)-.5));
        if(k>=-3.&&k<=9.)col*=1.-.66*heel*(.32+.68*cleat);
      }
      float g=min(generation,30.),whole=floor(g+.00001),f=fract(g);
      vec2 oldSize=exp2(vec2(ceil(whole*.5),floor(whole*.5)));
      vec2 nextSize=oldSize*(mod(whole,2.)<.5?vec2(2,1):vec2(1,2));
      vec2 extending=mix(oldSize,nextSize,smoothstep(.03,.95,f));
      float edge=distBox(local-extending*.5,extending*.5);
      float maskPanel=1.-smoothstep(-foot*.6,foot*.6,edge);
      float under=distBox(local-vec2(.18,-.10)-extending*.5,extending*.5);
      float shadowFoot=(1.-smoothstep(-foot,foot,under))*(1.-maskPanel);
      col*=1.-.78*shadowFoot;
      if(maskPanel>.0001){
        vec2 cell=fract(local),cid=floor(local);
        float seams=lineGrid(local,.014),wires=lineGrid(local*6.,.018)*(1.-seams);
        float bus=lineGrid(local*vec2(32.,1.),.034)*(1.-smoothstep(.019,.064,foot));
        float district=lineGrid(local/64.,.013)*smoothstep(.11,2.,foot);
        float blocks=lineGrid(local/2048.,.014)*smoothstep(4.,60.,foot);
        vec3 plates=mix(vec3(.022,.070,.113),vec3(.095,.19,.222),texture(soil,local/34.+.41).r);
        float born=max(0.,max(2.*ceil(log2(max(1.,cid.x+1.)))-1.,2.*ceil(log2(max(1.,cid.y+1.)))));
        float settling=1.-smoothstep(.3,2.1,g-born);
        float rake=dot(local/max(extending.x,extending.y),vec2(.67,-.58));
        float ribbon=exp(-pow((rake-.52+.17*sin(g*.49))/.09,2.));
        float facet=foot<1.?hash(cid):texture(soil,local/2100.+vec2(.3,.5)).g;
        plates*=.44+.52*facet;
        plates=mix(plates,vec3(.080,.15,.32),settling*.48);
        plates+=vec3(.42,.29,.12)*ribbon*(.19+.81*settling);
        float grazing=pow(1.-clamp(dot(normalize(eye-wp),norm),0.,1.),3.);
        plates+=vec3(.10,.17,.22)*grazing;
        plates=mix(plates,vec3(.41,.47,.49),seams*.72);
        plates=mix(plates,vec3(.37,.23,.067),clamp(wires*.56+bus*.25,0.,.8));
        float trunk=min(1.,district*.87+blocks*.9);
        plates=mix(plates,vec3(.092,.081,.060),trunk);
        float transport=lineGrid((local+vec2(3.4,2.8))/64.,.003)*smoothstep(.11,2.,foot);
        plates+=vec3(.73,.43,.16)*transport;
        // Independent cells catch different portions of the sky as the structure unfolds.
        plates+=vec3(.35,.56,.68)*pow(max(ribbon,0.),5.)*(.09+.24*facet);
        float aligned=1.-smoothstep(.018,.15,abs(rake-.08+.12*sin(g*.37)+(facet-.5)*.23));
        plates+=vec3(.94,.67,.31)*aligned*smoothstep(15.,26.,g)*(.30+.45*facet);
        if(cid.x==0.&&cid.y==0.){
          float corner=1.-smoothstep(.20,.22,cell.x+cell.y);
          plates=mix(plates,vec3(1.05,.51,.075),corner);
          float screw=1.-smoothstep(.007,.011,length(cell-vec2(.045)));
          plates=mix(plates,vec3(.2,.21,.21),screw);
        }
        float reach=abs(mod(whole,2.)<.5?local.x-extending.x:local.y-extending.y);
        float joining=(1.-smoothstep(0.,max(.08,.04*max(extending.x,extending.y)),reach))*sin(f*3.14159);
        plates+=vec3(.76,.36,.073)*joining;
        float glint=pow(max(dot(reflect(-sun,norm),normalize(eye-wp)),0.),48.);
        plates+=vec3(1.2,.93,.61)*glint;
        col=mix(col,plates*(.22+.78*occ),maskPanel);
      }
      outColor=vec4(film(col),1.);
    }`);
  const solid=makeProgram(camera+common+`
    layout(location=0) in vec3 pos;layout(location=1) in vec3 normal;layout(location=2) in vec3 material;
    out vec3 N,P,C;void main(){vec3 n=normal;P=articulated(pos,n);P.y+=hills(P.xz,.8);N=n;C=material;gl_Position=projectWorld(P);}`,
    camera+common+`in vec3 N,P,C;out vec4 outColor;
    void main(){vec3 n=normalize(N),dir=normalize(eye-P);float d=max(0.,dot(n,sun));
      float spec=pow(max(0.,dot(normalize(dir+sun),n)),28.);
      float foil=texture(soil,P.xy*2.+P.zy*.8).g;
      float occ=visibility(P,n);
      vec2 surface=(abs(n.y)>.7 ? P.xz : abs(n.x)>.7 ? P.zy : P.xy);
      vec2 scaled=surface*vec2(1.25,.74);
      vec2 da=max(fwidth(scaled),vec2(.0001));
      vec2 dist=abs(fract(scaled+.5)-.5);
      vec2 gap=(1.-smoothstep(vec2(.004),vec2(.006)+da,dist))*(1.-smoothstep(vec2(.05),vec2(.38),da));
      float seams=max(gap.x,gap.y);
      float variation=texture(soil,surface*.093+vec2(.21,.54)).g;
      float dirt=texture(soil,surface*.86+vec2(.57,.64)).g;
      float fres=pow(1.-max(dot(dir,n),0.),4.);
      vec3 albedo=C*(.74+.48*variation)*mix(1.,.45,seams);
      vec3 c=albedo*(.043+.072*max(n.y,0.)+1.5*d*occ)*(.72+.66*foil);
      c+=vec3(.82,.71,.56)*spec*occ*(.37+.73*dirt);
      c+=vec3(.09,.10,.14)*(.35+.65*n.y*n.y)*fres;
      outColor=vec4(film(c),1.);}`);
  const shadowPass=makeProgram(common+`
    layout(location=0) in vec3 pos;
    void main(){vec3 n=vec3(0,1,0),p=articulated(pos,n);p.y+=hills(p.xz,.8);gl_Position=vec4(lightCoords(p),1.);}`,
    'void main(){}');
  const shadowMap=gl.createTexture();textures.push(shadowMap);gl.bindTexture(gl.TEXTURE_2D,shadowMap);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT24,1536,1536,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);
  for(const key of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,key,gl.NEAREST);
  for(const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE);
  const lightTarget=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,lightTarget);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,shadowMap,0);
  gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);
  if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw new Error('Incomplete shadow target');
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  const grid=[],indices=[],rings=140,angular=228;
  for(let i=0;i<=rings;i++)for(let j=0;j<=angular;j++){
    grid.push(i/rings,j/angular*Math.PI*2);
    if(i<rings&&j<angular){const a=i*(angular+1)+j,b=a+angular+1;indices.push(a,b,a+1,a+1,b,b+1)}
  }
  const landscape=geometry(grid,2,[2],indices);
  const shape=[];
  function triangle(a,b,c,color){
    const n=unit(cross(sub(b,a),sub(c,a)));
    for(const pt of [a,b,c])shape.push(...pt,...n,...color);
  }
  function rod(a,b,r0,r1,color,facets=12,foil=false){
    const axis=unit(sub(b,a)),side=unit(cross(axis,Math.abs(axis[1])>.92?[1,0,0]:[0,1,0])),other=cross(axis,side);
    const ring=(v,r,j)=>v.map((x,k)=>x+r*(side[k]*Math.cos(j/facets*6.2831853)+other[k]*Math.sin(j/facets*6.2831853)));
    for(let j=0;j<facets;j++){
      const aa=ring(a,r0,j),ab=ring(a,r0,j+1),ba=ring(b,r1,j),bb=ring(b,r1,j+1);
      const tint=foil?color.map(v=>v*(.75+random()*.43)):color;
      triangle(aa,ab,ba,tint);triangle(ab,bb,ba,tint);triangle(b,ba,bb,color);triangle(a,ab,aa,color);
    }
  }
  const silver=[.64,.67,.68],gold=[.83,.47,.105],graphite=[.11,.12,.13];
  const hub=[-5.9,0,-4.8];
  const L=(x,y,z)=>[x+hub[0],y,z+hub[2]];
  rod(L(0,.75,0),L(0,1.73,0),1.03,.87,gold,12,true);
  rod(L(0,1.68,0),L(0,2.05,0),.84,.47,graphite,10);
  rod(L(0,2.05,0),L(0,2.4,0),.41,.3,silver,9,true);
  for(let i=0;i<4;i++){
    const a=(i+.5)*Math.PI/2,x=Math.cos(a),z=Math.sin(a),leg=L(x*1.8,.09,z*1.8);
    rod(L(.75*x,1.25,.75*z),leg,.055,.045,silver,7);
    rod(L(.53*x-.42*z,.85,.53*z+.42*x),leg,.032,.022,gold,6);
    rod(L(.53*x+.42*z,.85,.53*z-.42*x),leg,.032,.022,gold,6);
    rod(leg,L(x*1.8,.026,z*1.8),.12,.25,silver,12);
    for(let k=0;k<4;k++)rod(L(x*(.55+k*.07),1.45,z*(.55+k*.07)),L(x*(.55+k*.07),1.65,z*(.55+k*.07)),.03,.03,silver,6);
  }
  rod(L(-.43,1.4,-.26),L(-.55,3.35,-.3),.048,.028,silver);
  rod(L(-.55,3.35,-.3),L(-.85,3.63,-.45),.05,.49,gold,24);
  rod(L(-.60,3.42,-.34),L(-.80,3.97,-.46),.021,.016,silver,8);
  for(let i=0;i<6;i++){const x=-.63+i*.24;rod(L(x,.97,.9),L(x,1.48,.82),.052,.052,graphite,7)}
  // Survey flags and rocks supply human and landscape-scale units.
  for(let i=0;i<4;i++){const x=-1.5-i*.65,z=-1.8+i*.40;rod([x,0,z],[x,.52,z],.012,.012,silver,5);
    triangle([x,.52,z],[x+.19,.48,z+.04],[x,.38,z],[.93,.42,.08]);}
  for(let i=0;i<105;i++){
    const ang=random()*6.28318,rad=1.4+random()**1.4*35,x=Math.cos(ang)*rad,z=Math.sin(ang)*rad;
    if(x>-.2&&z<.2||Math.hypot(x+5.9,z+4.8)<2.4)continue;
    const sz=.038+random()**3*.46,pts=[];
    for(let j=0;j<7;j++){const a=j/7*6.28318,r=sz*(.75+random()*.4);pts.push([x+r*Math.cos(a),.006,z+r*.7*Math.sin(a)])}
    const top=[x+sz*.16,sz*(.28+random()*.7),z-sz*.1];
    for(let j=0;j<7;j++)triangle(pts[j],top,pts[(j+1)%7],[.31,.29,.27]);
  }
  // The founding module has thickness, held-down edges and four visible screw heads.
  for(const [a,b] of [[ [.01,.021,-.01],[.99,.021,-.01] ],[[.01,.021,-.99],[.99,.021,-.99]],
                       [[.01,.021,-.01],[.01,.021,-.99]],[[.99,.021,-.01],[.99,.021,-.99]]]){
    rod(a,b,.012,.012,silver,6);
  }
  for(const x of [.037,.963])for(const z of [-.037,-.963])rod([x,.009,z],[x,.033,z],.014,.012,graphite,8);
  // Clusters of pressure vessels, connecting conduits, survey masts and cranes
  // remain in place as the viewpoint passes the scale of a workshop and a settlement.
  function workshop(x,z,scale){
    const v=(a,b,c)=>[x+a*scale,b*scale,z+c*scale];
    for(let j=0;j<3;j++){
      const k=j*2.6;
      rod(v(k,1.18,-2.9),v(k,1.18,3.2),.98*scale,.98*scale,[.66,.64,.57],16);
      for(let m=-2;m<=3;m++)rod(v(k,1.18,m),v(k,1.18,m+.10),1.018*scale,1.018*scale,silver,16);
      rod(v(k,1.18,-3.55),v(k,1.18,-2.9),.46*scale,.98*scale,gold,16);
      rod(v(k,1.18,3.2),v(k,1.18,3.55),.98*scale,.46*scale,graphite,12);
      for(const m of [-2,2])rod(v(k,.10,m),v(k,.84,m),.24*scale,.30*scale,graphite,8);
    }
    rod(v(0,.82,1),v(5.3,.82,1),.38*scale,.38*scale,gold,12);
    const top=v(-1.1,8.3,-1.4);
    for(const m of [-1,1])for(const n of [-1,1]){
      rod(v(-1.1+m*1.1,.12,-1.4+n*1.1),top,.058*scale,.023*scale,silver,6);
    }
    for(let h=1;h<7;h++)rod(v(-1.5,h,-1.45),v(-.72,h+.6,-1.45),.030*scale,.028*scale,gold,5);
    rod(top,v(-1.1,8.8,-1.4),.12*scale,.39*scale,gold,12);
  }
  workshop(-9,-13,1);workshop(-22,-39,1.8);workshop(-21,-72,1.9);
  for(let j=0;j<12;j++) workshop(-76-(j%3)*30,-140-Math.floor(j/3)*28,2.4);
  for(let j=0;j<15;j++) workshop(-158-(j%5)*42,-650-Math.floor(j/5)*75,3.6);
  // A service gantry crosses the line of sight during the rise past workshop scale.
  for(let j=0;j<7;j++){
    const x=-2+j*3.1,z=57+j*.23;
    rod([x,14,z],[x+3.1,14,z+.23],.11,.11,gold,7);
    rod([x,15.25,z],[x+3.1,15.25,z+.23],.09,.09,silver,7);
    rod([x,14,z],[x+3.1,15.25,z+.23],.061,.061,gold,5);
    rod([x,15.25,z],[x+3.1,14,z+.23],.061,.061,gold,5);
    if(j===0||j===6)for(const dz of [-1.2,1.2])rod([x,.14,z+dz],[x,14,z],.21,.145,silver,8);
  }
  // Grounded units along the advancing front. Every object has a distinct silhouette
  // and a feature at human scale that the following station can retain.
  const terra=[.65,.205,.055],cream=[.84,.79,.64],glass=[.058,.19,.255];
  function box(cx,cy,cz,w,h,d,color){
    const v=(i,j,k)=>[cx+i*w/2,cy+j*h/2,cz+k*d/2];
    const faces=[
      [v(-1,1,-1),v(-1,1,1),v(1,1,1),v(1,1,-1)],
      [v(-1,-1,-1),v(-1,1,-1),v(1,1,-1),v(1,-1,-1)],
      [v(1,-1,1),v(1,1,1),v(-1,1,1),v(-1,-1,1)],
      [v(1,-1,-1),v(1,1,-1),v(1,1,1),v(1,-1,1)],
      [v(-1,-1,1),v(-1,1,1),v(-1,1,-1),v(-1,-1,-1)]
    ];
    for(const [a,b,c,d] of faces){triangle(a,b,c,color);triangle(a,c,d,color)}
  }
  function crawler(x,z) {
    box(x,1.6,z,9.2,2.0,4.9,terra);box(x-.9,3.3,z,4.9,1.6,4.2,cream);
    box(x-1.6,4.9,z+.82,2.60,1.80,2.1,graphite);box(x-1.6,4.99,z+1.91,2.25,1.28,.14,glass);
    box(x-1.6,5.94,z+.8,3.2,.2,2.55,silver);
    for(const side of [-1,1]){
      box(x,1.0,z+side*2.65,8.5,1.2,.78,graphite);
      for(let i=0;i<7;i++){
        rod([x-3.45+i*1.14,1.08,z+side*2.62],[x-3.45+i*1.14,1.08,z+side*3.12],.75,.75,graphite,12);
        rod([x-3.45+i*1.14,1.08,z+side*3.14],[x-3.45+i*1.14,1.08,z+side*3.22],.44,.44,terra,12);
      }
      for(let i=0;i<19;i++)box(x-4.2+i*.465,.3,z+side*2.86,.32,.32,1.17,silver);
      for(let i=0;i<5;i++)rod([x-3+i*1.5,2.2,z+side*2.1],[x-3+i*1.5,3.43,z+side*2.1],.05,.05,silver,5);
      rod([x-3,3.43,z+side*2.1],[x+3,3.43,z+side*2.1],.062,.062,gold,6);
    }
    const a=[x+2,3,z],b=[x+4.3,8,z],c=[x+9.5,3,z-.8];
    rod(a,b,.57,.42,terra,6);rod(b,c,.44,.33,terra,6);
    rod([x+.1,3.2,z+.39],[x+4.01,7.5,z+.39],.18,.14,silver,8);
    box(x+9.8,2.4,z-.8,1.8,1.35,3.1,gold);
    for(let i=0;i<6;i++)rod([x+10.3,2.3,z-2+i*.47],[x+11,1.5,z-2+i*.47],.14,.03,silver,5);
  }
  function dish(x,z,diameter,orient){
    const size=diameter,baseY=size*.39,R=size/2,cos=Math.cos(orient),sin=Math.sin(orient);
    const g=(u,h,v)=>[x+u*cos-v*sin,h,z+u*sin+v*cos];
    const p=(r,a)=>{
      const u=r*Math.cos(a),v=r*Math.sin(a),depth=r*r/(size*1.59);
      return g(u,baseY+.70*v+.71*depth,-.71*v+.70*depth);
    };
    const pi2=2*Math.PI;
    const pivot=g(0,baseY*.84,0),feed=g(0,baseY+.30*size,.29*size);
    for(const k of [-1,1]){
      const foot=g(k*.17*size,.3,-.07*size);rod(foot,pivot,size*.045,size*.034,cream,10);
      rod(g(k*.20*size,.4,.10*size),g(k*.06*size,baseY*.70,0),size*.019,size*.013,gold,8);
    }
    rod(g(0,.12,0),g(0,size*.078,0),.24*size,.235*size,graphite,28);
    rod(g(0,size*.08,0),g(0,size*.105,0),.237*size,.215*size,cream,28);
    for(let k=0;k<40;k++){
      const a=pi2*k/40,b=pi2*(k+1)/40;
      for(let j=0;j<7;j++){
        const r1=R*j/7,r2=R*(j+1)/7;
        const tint=cream.map(n=>n*(.81+.19*random()));
        triangle(p(r1,a),p(r2,a),p(r2,b),tint);triangle(p(r1,a),p(r2,b),p(r1,b),tint);
        if(j===6)rod(p(r2,a),p(r2,b),size*.003,size*.003,graphite,5);
        if(k%4===0)rod(p(r1,a),p(r2,a),size*.0021,size*.0021,silver,5);
      }
      if(k%10===0)rod(p(R*.83,a),feed,size*.005,size*.005,graphite,5);
    }
    rod(feed,[feed[0],feed[1]+size*.018,feed[2]],size*.023,size*.014,gold,9);
  }
  crawler(52,-49);workshop(41,-68,1.1);workshop(29,-54,.9);
  dish(224,-202,54,-.4);dish(138,-160,18,.45);dish(295,-294,23,-.65);
  for(let k=0;k<8;k++)workshop(185+(k%4)*14,-239-Math.floor(k/4)*18,1.2);
  // The town is built around a pressurised ring; ribs and airlocks make its size legible.
  const townX=711,townZ=-750;
  function ringStation(cx,cz,R){
    const n=48,pt=a=>[cx+R*Math.cos(a),12,cz+R*Math.sin(a)];
    for(let i=0;i<n;i++){
      const a=i/n*Math.PI*2,b=(i+1)/n*Math.PI*2;
      rod(pt(a),pt(b),9,9,i%4===0?gold:cream,10);
      if(i%3===0){
        rod(pt(a),[cx+R*Math.cos(a),.4,cz+R*Math.sin(a)],2.1,2.5,graphite,7);
        const end=[cx+(R+22)*Math.cos(a),6.2,cz+(R+22)*Math.sin(a)];
        rod(pt(a),end,4.1,3.2,silver,10);
      }
    }
    for(const a of [0,Math.PI/2,Math.PI,Math.PI*1.5]){
      rod(pt(a),[cx,11,cz],4.9,4.9,cream,10);
    }
    rod([cx,2,cz],[cx,24,cz],16,14,graphite,24);
    rod([cx,24,cz],[cx,37,cz],15,2,glass,24);
  }
  ringStation(townX,townZ,94);
  for(let i=0;i<18;i++)workshop(townX-165+i%6*21,townZ-159-Math.floor(i/6)*31,1.8);
  dish(townX+137,townZ-66,48,.18);

  const objects=geometry(shape,9,[3,3,3]);
  const empty=gl.createVertexArray();arrays.push(empty);
  let last,playhead=0,productionLimit=1;

    // A single journey visits landmarks ahead of the growing front. At two stations the
    // camera watches the front arrive; at the next station a familiar silhouette recedes.
    const stationKeys=[
      // time, target X/Y/Z, lens distance, yaw, pitch and vertical field of view
      [0,     .46,.03,-.50,      1.5, -26,18,45],
      [.14,   1.7,.18,-2.2,      5.1, -47,19,47],
      [.21,  -3.8,1.1,-4.3,      9.2, -72,14,47],
      [.28,   6.1,.7,-6.4,        34, -37,20,48],
      [.335, 12.0,2.1,-16,        69, -32,17,50],
      [.39,   52,3.1,-46,         36,  38,12,50],
      [.43,   53,3.1,-48,         34,  56,12,50],
      [.485, 108,6,-110,         228,  15,25,46],
      [.54,  225,14,-201,        106,  48,16,45],
      [.58,  229,16,-207,        116,  65,18,45],
      [.625, 312,12,-306,        952,  41,26,46],
      [.68,  692,31,-731,        390,  54,18,48],
      [.719, 748,31,-745,        414,  77,17,48],
      [.78, 1330,38,-1740,      6900,  44,37,47],
      [.84, 2640,56,-3150,     19100,  27,30,49],
      [.90, 4500,98,-5890,     28300,  18,32,48],
      [1,  15100,380,-15300,   73800,  13,40,45]
    ];

  function poseAt(p){
    const stops=stationKeys;
    function sampleStops(channel,log=false){
      let i=0;while(i+2<stops.length&&p>stops[i+1][0])i++;
      const a=stops[i],b=stops[i+1],dt=b[0]-a[0],u=clamp((p-a[0])/dt);
      const at=k=>log?Math.log(stops[k][channel]):stops[k][channel];
      const slope=k=>{
        if(k===0||k===stops.length-1)return 0;
        const l=(at(k)-at(k-1))/(stops[k][0]-stops[k-1][0]);
        const r=(at(k+1)-at(k))/(stops[k+1][0]-stops[k][0]);
        return l*r<=0?0:2*l*r/(l+r);
      };
      const v=mix(at(i),at(i+1),u*u*(3-2*u))+dt*(slope(i)*u*(1-u)*(1-u)-slope(i+1)*u*u*(1-u));
      return log?Math.exp(v):v;
    }
    const target=[sampleStops(1),sampleStops(2),sampleStops(3)];
    const distance=sampleStops(4,true),yaw=sampleStops(5)*Math.PI/180,
      pitch=sampleStops(6)*Math.PI/180,fov=sampleStops(7);
    const eye=target.map((v,i)=>v+distance*[Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)][i]);

    const front=unit(sub(target,eye)),right=unit(cross(front,[0,1,0])),up=cross(right,front);
    const lensY=Math.tan(fov*Math.PI/360);
    return {eye,front,right,up,lensY,target};
  }
  function prepare(shader,pose){
    gl.useProgram(shader.program);const u=shader.u;
    if(u.playhead)gl.uniform1f(u.playhead,playhead);
    if(u.productionLimit)gl.uniform1f(u.productionLimit,productionLimit);
    if(u.shadowCenter)gl.uniform3fv(u.shadowCenter,pose.target);
    if(u.shadowSize)gl.uniform1f(u.shadowSize,Math.max(3.8,Math.hypot(...sub(pose.target,pose.eye))*.78));
    if(u.shadowDepth)gl.uniform1i(u.shadowDepth,2);
    if(u.eye)gl.uniform3fv(u.eye,pose.eye);
    if(u.front)gl.uniform3fv(u.front,pose.front);
    if(u.rightward)gl.uniform3fv(u.rightward,pose.right);
    if(u.upward)gl.uniform3fv(u.upward,pose.up);
    if(u.res)gl.uniform2f(u.res,canvas.width,canvas.height);
    if(u.lens)gl.uniform2f(u.lens,pose.lensY*canvas.width/canvas.height,pose.lensY);
    if(u.clipZ)gl.uniform2f(u.clipZ,Math.max(.025,pose.eye[1]*.0008),500000);
    if(u.soil)gl.uniform1i(u.soil,0);if(u.photo)gl.uniform1i(u.photo,1);
  }
  return {
    draw(progress,capProgress=progress){
      const p=clamp(progress);playhead=p;productionLimit=clamp(capProgress);last=poseAt(p);
      gl.viewport(0,0,canvas.width,canvas.height);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,soil);
      gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,photo);gl.activeTexture(gl.TEXTURE0);
      gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,null);
      gl.bindFramebuffer(gl.FRAMEBUFFER,lightTarget);gl.viewport(0,0,1536,1536);
      gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.clear(gl.DEPTH_BUFFER_BIT);
      prepare(shadowPass,last);gl.bindVertexArray(objects.vao);gl.drawArrays(gl.TRIANGLES,0,objects.count);
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.bindTexture(gl.TEXTURE_2D,shadowMap);
      gl.activeTexture(gl.TEXTURE0);gl.viewport(0,0,canvas.width,canvas.height);
      gl.clear(gl.DEPTH_BUFFER_BIT);gl.disable(gl.DEPTH_TEST);
      prepare(sky,last);gl.bindVertexArray(empty);gl.drawArrays(gl.TRIANGLES,0,3);
      gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);prepare(ground,last);
      const core=Math.max(.03,last.eye[1]*.038);
      const radius=Math.min(410000,7500+Math.sqrt(3474800*(last.eye[1]+80))*1.16);
      gl.uniform2f(ground.u.radial,core,Math.log1p(radius/core));
      gl.uniform1f(ground.u.generation,30*Math.min(p,clamp(capProgress)));gl.bindVertexArray(landscape.vao);
      gl.drawElements(gl.TRIANGLES,landscape.count,gl.UNSIGNED_INT,0);
      if(last.eye[1]<90000){prepare(solid,last);gl.bindVertexArray(objects.vao);gl.drawArrays(gl.TRIANGLES,0,objects.count)}
    },
    project(point){
      if(!last)return null;const d=sub(point,last.eye),z=dot(d,last.front);
      if(z<=0)return null;const k=canvas.height/(2*z*last.lensY);
      return {x:canvas.width/2+dot(d,last.right)*k,y:canvas.height/2-dot(d,last.up)*k};
    },
    dispose(){gl.deleteFramebuffer(lightTarget);arrays.forEach(v=>gl.deleteVertexArray(v));buffers.forEach(v=>gl.deleteBuffer(v));
      programs.forEach(v=>gl.deleteProgram(v));textures.forEach(v=>gl.deleteTexture(v));}
  };
};
