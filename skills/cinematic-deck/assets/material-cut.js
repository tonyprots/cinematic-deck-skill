// A picture remains attached to a moving physical surface. Coordinates are normalised
// to the flat stage. Positive z comes towards the lens (units of frame width).
globalThis.CinematicMaterialCut = (() => {
  const clamp = v => Math.min(1,Math.max(0,v));
  const ease = v => { const t=clamp(v); return t*t*(3-2*t); };
  const mix = (a,b,t) => a + (b-a)*t;
  function create(canvas, gridX=96, gridY=12) {
    if(!Number.isInteger(gridX)||!Number.isInteger(gridY)||gridX<1||gridY<1||gridX*gridY>65536) {
      throw new RangeError('Use a positive grid of at most 65536 cells');
    }
    const gl=canvas.getContext('webgl2',{alpha:false,antialias:true,depth:true});
    if(!gl)return null;
    const programs=[],buffers=[],arrays=[],textures=[];
    function program(vs,fs) {
      const p=gl.createProgram(); programs.push(p);
      for(const [type,src] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]) {
        const shader=gl.createShader(type); gl.shaderSource(shader,'#version 300 es\nprecision highp float;\n'+src);
        gl.compileShader(shader);if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
        gl.attachShader(p,shader);gl.deleteShader(shader);
      }
      gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
      const uniforms={};
      for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i++){
        const name=gl.getActiveUniform(p,i).name;uniforms[name]=gl.getUniformLocation(p,name);
      }
      return {p,uniforms};
    }
    const plate=program(`
      const vec2 pts[3]=vec2[3](vec2(-1,-1),vec2(3,-1),vec2(-1,3));
      out vec2 uv;
      void main(){vec2 pos=pts[gl_VertexID];uv=vec2(pos.x*.5+.5,.5-.5*pos.y);gl_Position=vec4(pos,0,1);}`,
      `uniform sampler2D imageTexture;in vec2 uv;out vec4 frag;
      void main(){frag=vec4(texture(imageTexture,uv).rgb,1);}`);
    const paper=program(`
      layout(location=0) in vec3 pos;layout(location=1) in vec2 uv;
      uniform float aspect;
      out vec2 paperUV;out vec3 surface;
      void main(){
        paperUV=uv;surface=vec3(pos.x,-pos.y/aspect,pos.z);
        float w=max(.06,1.-pos.z*.70);
        gl_Position=vec4(pos.x*2.-1.,1.-pos.y*2.,-.68*pos.z*w,w);
      }`,
      `uniform sampler2D ink,arrival;uniform float turning,finish;uniform vec2 size;
      in vec2 paperUV;in vec3 surface;out vec4 frag;
      void main(){
        vec3 a=texture(ink,paperUV).rgb,b=texture(arrival,vec2(gl_FragCoord.x/size.x,1.-gl_FragCoord.y/size.y)).rgb;
        vec3 normal=normalize(cross(dFdx(surface),dFdy(surface)));
        if(normal.z<0.)normal=-normal;
        float side=max(dot(normal,normalize(vec3(-.46,.68,.74))),0.);
        float rolloff=1.-abs(normal.z);
        vec3 reflected=reflect(-normalize(vec3(-.30,.48,.77)),normal);
        float sheen=pow(max(reflected.z,0.),26.);
        vec3 material=a*(.45+.65*side)+vec3(.08,.064,.046)*sheen;
        if(!gl_FrontFacing)material=mix(material,vec3(.74,.72,.64),.18);
        material=mix(a,material,turning);
        material+=vec3(.035,.023,.012)*rolloff*turning;
        frag=vec4(mix(material,b,finish),1);
      }`);
    function buffer(target,data,usage) {
      const b=gl.createBuffer();buffers.push(b);gl.bindBuffer(target,b);gl.bufferData(target,data,usage);return b;
    }
    const mesh=gl.createVertexArray();arrays.push(mesh);gl.bindVertexArray(mesh);
    const vertexCount=(gridX+1)*(gridY+1),uv=new Float32Array(vertexCount*2);
    const positions=new Float32Array(vertexCount*3),indices=[];
    for(let j=0;j<=gridY;j++)for(let i=0;i<=gridX;i++){
      const k=j*(gridX+1)+i;uv[k*2]=i/gridX;uv[k*2+1]=j/gridY;
      if(i<gridX&&j<gridY){const next=k+gridX+1;indices.push(k,next,k+1,k+1,next,next+1);}
    }
    const posBuffer=buffer(gl.ARRAY_BUFFER,positions,gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,0,0);
    buffer(gl.ARRAY_BUFFER,uv,gl.STATIC_DRAW);gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,2,gl.FLOAT,false,0,0);
    buffer(gl.ELEMENT_ARRAY_BUFFER,new Uint32Array(indices),gl.STATIC_DRAW);
    const empty=gl.createVertexArray();arrays.push(empty);
    function imageTexture(){
      const tex=gl.createTexture();textures.push(tex);gl.bindTexture(gl.TEXTURE_2D,tex);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
      for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE);
      return tex;
    }
    const source=imageTexture(),destination=imageTexture();
    let hasFrames=false;
    function upload(texture,image) {
      gl.bindTexture(gl.TEXTURE_2D,texture);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
      gl.generateMipmap(gl.TEXTURE_2D);
    }
    function flat(texture) {
      gl.useProgram(plate.p);gl.bindVertexArray(empty);gl.disable(gl.DEPTH_TEST);
      gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture);
      gl.uniform1i(plate.uniforms.imageTexture,0);gl.drawArrays(gl.TRIANGLES,0,3);
    }
    return {
      frames(outgoing,incoming) {upload(source,outgoing);upload(destination,incoming);hasFrames=true;},
      draw(progress,pose,settle=ease((progress-.92)/.08)) {
        if(!hasFrames)throw Error('Capture both endpoint images first');
        const t=clamp(progress);
        gl.viewport(0,0,canvas.width,canvas.height);
        if(t===0||t===1){flat(t===0?source:destination);return;}
        flat(destination);gl.clear(gl.DEPTH_BUFFER_BIT);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);
        const aspect=canvas.width/canvas.height;
        for(let k=0;k<vertexCount;k++)pose(uv[k*2],uv[k*2+1],t,aspect,positions,k*3);
        gl.bindVertexArray(mesh);gl.bindBuffer(gl.ARRAY_BUFFER,posBuffer);gl.bufferSubData(gl.ARRAY_BUFFER,0,positions);
        gl.useProgram(paper.p);const u=paper.uniforms;
        gl.uniform1f(u.aspect,aspect);gl.uniform1f(u.turning,ease(t/.15));gl.uniform1f(u.finish,clamp(settle));
        gl.uniform2f(u.size,canvas.width,canvas.height);
        gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,source);gl.uniform1i(u.ink,0);
        gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,destination);gl.uniform1i(u.arrival,1);
        gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_INT,0);
      },
      dispose(){arrays.forEach(a=>gl.deleteVertexArray(a));buffers.forEach(b=>gl.deleteBuffer(b));
        textures.forEach(t=>gl.deleteTexture(t));programs.forEach(p=>gl.deleteProgram(p));}
    };
  }
  // Roll a full sheet into a vertical drum on the new stage. The centreline has
  // approximately constant arc length through the curl. Set the final radius, height,
  // centre and yaw to the actual receiving prop in the incoming composition.
  function drum({x=.66,y=.52,radius=.105,height=.65,yaw=.08}={}) {
    if(radius<=0||height<=0)throw new RangeError('The drum needs positive dimensions');
    return (u,v,t,aspect,out,k)=>{
      const curl=ease(t/.84),travel=ease((t-.07)/.86),theta=(u-.5)*Math.PI*1.97*curl;
      const scale=mix(1,radius*Math.PI*1.97,travel);
      const sheetRadius=scale/Math.max(.00001,Math.PI*1.97*curl);
      const dx=curl<.0001?(u-.5)*scale:Math.sin(theta)*sheetRadius;
      const dz=curl<.0001?0:(Math.cos(theta)-1)*sheetRadius;
      const rot=yaw*travel,cr=Math.cos(rot),sr=Math.sin(rot);
      out[k]=mix(.5,x,travel)+dx*cr+dz*sr;
      out[k+1]=mix(.5,y,travel)+(v-.5)*mix(1,height,travel)
          +Math.sin(Math.PI*t)*.045*dx*aspect;
      out[k+2]=-dx*sr+dz*cr+.12*Math.sin(Math.PI*t);
    };
  }
  return {create,drum};
})();
