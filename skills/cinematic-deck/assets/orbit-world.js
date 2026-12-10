// A clean-room study of a continuous surface-to-orbit shot. Draw into a
// separate canvas so slides and their text can keep their own compositor.
globalThis.createOrbitWorld = function createOrbitWorld(canvas) {
  const gl = canvas.getContext('webgl2', {alpha:false, antialias:false, depth:false});
  if (!gl) return null;
  const vertex = `#version 300 es
  const vec2 p[3]=vec2[3](vec2(-1,-1),vec2(3,-1),vec2(-1,3));
  void main(){gl_Position=vec4(p[gl_VertexID],0,1);}`;
  const fragment = `#version 300 es
  precision highp float;
  uniform vec2 resolution;
  uniform float phase;
  uniform sampler2D grain;
  out vec4 pixel;
  const vec3 sun=vec3(-.8076,.4523,.3788);
  float smoothRange(float a,float b,float x){return smoothstep(a,b,x);}
  mat3 spin(){return mat3(.80,-.36,-.48,.00,.80,-.60,.60,.48,.64);}
  float noise3(vec3 p){
    vec3 cell=floor(p),f=fract(p);f=f*f*(3.-2.*f);
    vec2 uv=cell.xy+vec2(37.,17.)*cell.z+f.xy+.5;
    return mix(textureLod(grain,uv/256.,0.).r,textureLod(grain,(uv+vec2(37,17))/256.,0.).r,f.z);
  }
  float fbm(vec3 p){
    float s=0.,a=.53;mat3 rot=spin();
    for(int i=0;i<5;i++){s+=a*noise3(p);p=rot*p*2.07+vec3(3.1,8.,2.7);a*=.49;}
    return s;
  }
  vec2 sphere(vec3 eye,vec3 rd,float r){
    float b=dot(eye,rd),h=b*b-dot(eye,eye)+r*r;
    if(h<0.)return vec2(1e4,-1.);h=sqrt(h);return vec2(-b-h,-b+h);
  }
  float geography(vec3 n){
    vec3 warp=vec3(noise3(n*6.+4.),noise3(n*7.-3.),noise3(n*5.+17.))-.5;
    return fbm(n*4.7+warp*.72+vec3(13.,9.,20.));
  }
  float cloud(vec3 n,float drift){
    vec3 q=n*10.+vec3(3.,6.,2.);
    float band=noise3(q*.54);
    q+=vec3(noise3(q+8.),noise3(q-12.),noise3(q+33.))*.93;
    float v=fbm(q+vec3(drift*.21,0,0))+.15*(band-.5);
    return smoothstep(.475,.70,v);
  }
  float stars(vec3 rd){
    vec2 st=vec2(atan(rd.x,rd.z),asin(clamp(rd.y,-1.,1.)))*610.;
    vec2 grid=floor(st),pt=fract(st)-.5;
    vec2 rnd=textureLod(grain,(grid+.5)/256.,0.).rg;
    return float(rnd.r>.972)*(1.-smoothstep(.02,.31,length(pt+(rnd-.5)*.45)))*pow(rnd.g,3.);
  }
  vec3 sky(vec3 rd){
    float sp=max(dot(sun,rd),0.);
    return vec3(.0008,.0012,.003)+stars(rd)*vec3(.54,.60,.72)+
        vec3(1.,.70,.37)*(pow(sp,100.)*.21+pow(sp,1500.)*.65);
  }
  vec3 surface(vec3 n,vec3 eye,vec3 rd,float elapsed){
    float land=geography(n);
    float shore=smoothstep(.473,.494,land),height=clamp((land-.49)*5.,0.,1.);
    float sunH=dot(n,sun),day=smoothstep(-.075,.16,sunH);
    float ridge=1.-abs(2.*noise3(n*88.+noise3(n*24.)*3.)-1.);
    float detail=fbm(n*67.+vec3(9.));
    vec3 ground=mix(vec3(.095,.145,.102),vec3(.32,.235,.135),smoothstep(.30,.74,detail));
    ground*=.66+.66*ridge;
    ground=mix(ground,vec3(.64,.67,.66),smoothstep(.54,.82,height+.22*ridge));
    vec3 water=mix(vec3(.013,.052,.079),vec3(.029,.16,.175),smoothstep(.39,.49,land));
    vec3 c=mix(water,ground,shore);
    float grazing=1.-max(0.,dot(-rd,n));
    float spec=pow(max(dot(reflect(-sun,n),-rd),0.),84.);
    c=c*(.055+max(sunH,0.)*1.28)+water*.20*(1.-shore);
    c+=vec3(1.,.82,.48)*spec*(1.-shore)*(.25+.75*detail);
    c+=vec3(.10,.24,.26)*(1.-shore)*pow(grazing,4.)*day;
    float shade=cloud(normalize(n+sun*.016),elapsed);
    c*=1.-shade*.58*day;
    float night=1.-smoothstep(-.12,.10,sunH);
    float towns=smoothstep(.54,.67,fbm(n*61.))*smoothstep(.34,.72,noise3(n*520.));
    c+=vec3(1.08,.38,.076)*towns*shore*night*(.3+.7*smoothstep(.10,.95,phase));
    return c;
  }
  void main(){
    vec2 uv=(gl_FragCoord.xy-.5*resolution)/resolution.y;
    float rise=smoothRange(.06,.92,phase);
    float altitude=exp(mix(log(.029),log(2.30),rise));
    float bearing=mix(-.72,.49,smoothRange(0.,1.,phase));
    vec3 outward=normalize(vec3(sin(bearing),.19+.16*rise,cos(bearing)));
    vec3 eye=outward*(1.+altitude);
    vec3 side=normalize(cross(vec3(0,1,0),outward));
    vec3 localUp=normalize(cross(outward,side));
    vec3 forward=normalize(mix(side*.80+localUp*.30-outward*.37,-outward+side*.14,rise));
    vec3 right=normalize(cross(forward,mix(outward,localUp,rise)));
    vec3 up=normalize(cross(right,forward));
    vec3 rd=normalize(forward+right*uv.x*1.0+up*uv.y*1.0);
    vec2 landHit=sphere(eye,rd,1.);
    bool groundHit=landHit.x>0.&&landHit.x<1e3;
    vec3 result=sky(rd);
    if(groundHit){vec3 n=normalize(eye+rd*landHit.x);result=surface(n,eye,rd,phase);}
    // Several lit slices form a shell. Parallax, the curved leading edge and
    // differences in density disclose its thickness on the low pass.
    for(int layer=0;layer<5;layer++){
      float h=float(layer)/4.;
      vec2 clouds=sphere(eye,rd,1.009+h*.010);
      if(clouds.x<=0.||clouds.x>=min(1000.,landHit.x))continue;
      vec3 cn=normalize(eye+rd*clouds.x);
      float cell=cloud(cn,phase);
      float tufts=fbm(cn*96.+vec3(h*.46,phase*.36,2.));
      float body=cell+(tufts-.50)*.46-abs(h-.45)*.47;
      float density=smoothstep(.18,.72,body)*.46;
      if(density<.002)continue;
      float lit=dot(cn,sun),neighbor=cloud(normalize(cn+sun*.008),phase);
      float edge=clamp((cell-neighbor)*2.8,-.35,.48);
      vec3 color=mix(vec3(.034,.055,.09),vec3(.83,.81,.77),smoothstep(-.12,.65,lit));
      color*=(.48+.65*h+.55*edge+.24*(tufts-.4));
      color+=vec3(.4,.23,.10)*max(0.,edge)*smoothstep(-.1,.3,lit);
      result=mix(result,color,density);
    }
    vec2 air=sphere(eye,rd,1.033);
    float start=max(0.,air.x),finish=min(air.y,groundHit?landHit.x:1e4);
    if(finish>start){
      float stepLen=(finish-start)/10.,transmit=1.;
      vec3 scatter=vec3(0);
      for(int i=0;i<10;i++){
        vec3 p=eye+rd*(start+(float(i)+.5)*stepLen);
        float h=max(0.,length(p)-1.),mu=dot(normalize(p),sun);
        float optical=exp(-h/.0055)*stepLen*11.;
        float day=smoothstep(-.12,.13,mu);
        vec3 haze=mix(vec3(.16,.31,.72),vec3(.86,.38,.15),1.-smoothstep(-.025,.19,mu));
        scatter+=transmit*(1.-exp(-optical))*haze*day;
        transmit*=exp(-optical);
      }
      result=result*transmit+scatter;
    }
    result=1.-exp(-max(result,0.)*1.5);
    pixel=vec4(pow(result,vec3(1./2.2)),1.);
  }`;

  function shader(type,source) {
    const out=gl.createShader(type);
    gl.shaderSource(out,source);gl.compileShader(out);
    if(!gl.getShaderParameter(out,gl.COMPILE_STATUS)){
      const message=gl.getShaderInfoLog(out);gl.deleteShader(out);throw new Error(message);
    }
    return out;
  }
  const vs=shader(gl.VERTEX_SHADER,vertex),fs=shader(gl.FRAGMENT_SHADER,fragment);
  const program=gl.createProgram();
  gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);
  gl.deleteShader(vs);gl.deleteShader(fs);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  const texture=gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D,texture);
  let seed=42;
  const texels=new Uint8Array(256*256*2);
  for(let i=0;i<texels.length;i++){seed=(Math.imul(1664525,seed)+1013904223)>>>0;texels[i]=seed>>>24;}
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RG8,256,256,0,gl.RG,gl.UNSIGNED_BYTE,texels);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  const vao=gl.createVertexArray();
  const loc=n=>gl.getUniformLocation(program,n);
  const resolution=loc('resolution'),phase=loc('phase'),grain=loc('grain');
  return {
    draw(progress){
      gl.viewport(0,0,canvas.width,canvas.height);gl.useProgram(program);gl.bindVertexArray(vao);
      gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture);gl.uniform1i(grain,0);
      gl.uniform2f(resolution,canvas.width,canvas.height);gl.uniform1f(phase,Math.max(0,Math.min(1,progress)));
      gl.drawArrays(gl.TRIANGLES,0,3);
    },
    dispose(){gl.deleteVertexArray(vao);gl.deleteTexture(texture);gl.deleteProgram(program);}
  };
};
