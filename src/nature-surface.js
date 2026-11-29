(function () {
  'use strict';
  var vertex = [
    'precision highp float; attribute vec3 aPosition; uniform mat4 uCamera;',
    'uniform sampler2D uNoise,uTracks; uniform float uAspect,uTime; uniform mediump float uObject; uniform vec2 uFieldDomain;',
    'uniform vec4 uBall;uniform mediump vec4 uRotation;',
    'varying mediump vec3 vNormal,vWorld,vLocal; varying mediump vec2 vFieldUv,vBaseSlope; varying mediump float vFlakeSeed;',
    'vec2 fieldCoord(vec2 uv){return (uv-vec2(uFieldDomain.x))/uFieldDomain.y;}',
    'vec2 trackAt(vec2 uv){vec2 p=fieldCoord(uv);if(p.x<0.||p.x>1.||p.y<0.||p.y>1.)return vec2(0.);return texture2D(uTracks,p).rg;}',
    'float noiseAt(vec2 uv){vec2 n=texture2D(uNoise,vec2(uv.x*uAspect,uv.y)*.85).rg;return n.r+n.g/255.;}',
    'float heightAt(vec2 uv){vec2 t=trackAt(uv);return .16+noiseAt(uv)*.045+(t.g-t.r)*.38;}',
    'vec3 rotate(vec3 p){return p+2.*cross(uRotation.xyz,cross(uRotation.xyz,p)+uRotation.w*p);}',
    'float ballRelief(vec3 n){',
    '  return .011*sin(n.x*8.5+n.y*5.7)*cos(n.z*7.9-n.x*4.6)',
    '       +.006*sin(n.x*18.+n.z*15.)*cos(n.y*16.-n.z*12.)',
    '       +.003*sin(n.x*34.-n.y*31.+n.z*28.);',
    '}',
    'void main(){vec3 p;vFieldUv=vec2(-1.);vBaseSlope=vec2(0.);vFlakeSeed=.5;vLocal=aPosition;',
    'if(uObject<.5){vec2 uv=aPosition.xy;float h=heightAt(uv);float e=.004;',
    'float bx=(noiseAt(uv+vec2(e,0.))-noiseAt(uv-vec2(e,0.)))*.045/(24.*e*uAspect);',
    'float bz=(noiseAt(uv+vec2(0.,e))-noiseAt(uv-vec2(0.,e)))*.045/(24.*e);',
    'vBaseSlope=vec2(bx,bz);vFieldUv=fieldCoord(uv);vNormal=normalize(vec3(-bx,1.,-bz));',
    'p=vec3((uv.x-.5)*12.*uAspect,h,(uv.y-.5)*12.);',
    '}else if(uObject<1.5){vec3 n=normalize(aPosition);float b0=ballRelief(n);',
    'vec3 up=abs(n.y)<.9 ? vec3(0.,1.,0.) : vec3(1.,0.,0.);',
    'vec3 t1=normalize(cross(up,n)),t2=cross(n,t1);float eps=.04;',
    'float db1=(ballRelief(normalize(n+t1*eps))-b0)/eps;float db2=(ballRelief(normalize(n+t2*eps))-b0)/eps;',
    'p=uBall.xyz+rotate(n*(1.+b0))*uBall.w;vNormal=rotate(normalize(n-t1*db1*.55-t2*db2*.55));vFlakeSeed=uBall.w;',
    '}else{p=aPosition;float seed=fract(sin(dot(aPosition.xz,vec2(12.9898,78.233)))*43758.5453);vFlakeSeed=seed;',
    'p.x=p.x*uAspect+sin(uTime*(.45+seed*.38)+seed*19.3)*.38;p.y=mod(p.y-uTime*(.40+seed*.52),6.2);',
    'p.z+=cos(uTime*(.36+seed*.32)+seed*13.7)*.28;vNormal=vec3(0.,1.,0.);}',
    'vWorld=p;gl_Position=uCamera*vec4(p,1.);',
    'gl_PointSize=clamp((52.+vFlakeSeed*64.)/gl_Position.w,2.2,9.2);}'
  ].join('\n');
  var fragment = [
    'precision mediump float;uniform float uLight,uObject,uShadowCount;uniform vec4 uShadows[12];uniform vec2 uTrackScale;',
    'varying vec3 vNormal,vWorld,vLocal;varying vec2 vFieldUv,vBaseSlope;varying float vFlakeSeed;',
    'uniform sampler2D uTracks,uSnowColor,uSnowNormal;uniform mediump vec4 uRotation;',
    'vec3 snowRotate(vec3 p){return p+2.*cross(uRotation.xyz,cross(uRotation.xyz,p)+uRotation.w*p);}',
    'vec3 snowColor(vec3 p,vec3 w){return texture2D(uSnowColor,p.yz).rgb*w.x+texture2D(uSnowColor,p.xz).rgb*w.y+texture2D(uSnowColor,p.xy).rgb*w.z;}',
    'vec3 snowBump(vec3 p,vec3 w){vec2 x=texture2D(uSnowNormal,p.yz).xy*2.-1.,y=texture2D(uSnowNormal,p.xz).xy*2.-1.,z=texture2D(uSnowNormal,p.xy).xy*2.-1.;return vec3(0.,x)*w.x+vec3(y.x,0.,y.y)*w.y+vec3(z,0.)*w.z;}',
    'float hash21(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}',
    'vec2 clodGrad(vec2 p){',
    '  vec2 i=floor(p),f=fract(p),u=f*f*(3.-2.*f),du=6.*f*(1.-f);',
    '  float a=hash21(i),b=hash21(i+vec2(1.,0.)),c=hash21(i+vec2(0.,1.)),d=hash21(i+vec2(1.,1.));',
    '  return vec2((b-a)+(a-b-c+d)*u.y,(c-a)+(a-b-c+d)*u.x)*du;',
    '}',
    'float snowSparkle(vec2 p,vec3 n,vec3 H){',
    '  vec2 id=floor(p),f=fract(p)-.5;',
    '  float r1=fract(sin(dot(id,vec2(127.1,311.7)))*43758.5453);',
    '  float r2=fract(sin(dot(id,vec2(269.5,183.3)))*43758.5453);',
    '  float r3=fract(sin(dot(id,vec2(419.2,371.9)))*43758.5453);',
    '  if(r3<.76)return 0.;',
    '  vec2 jit=(vec2(r1,r2)-.5)*.45;',
    '  float mask=smoothstep(.24,.02,length(f-jit));',
    '  vec3 facet=normalize(n+vec3(r1-.5,.22,r2-.5)*.92);',
    '  return pow(max(0.,dot(facet,H)),160.)*mask;',
    '}',
    'void main(){',
    '  vec3 sun=normalize(vec3(-.66,.72,-.46));',
    '  vec3 shadeCol=vec3(.53,.67,.85),litCol=vec3(.96,.97,.95),iceCol=vec3(.72,.85,.98),fogCol=vec3(.80,.87,.92);',
    '  if(uLight>.5&&uLight<1.5){',
    '    sun=normalize(vec3(-.76,.52,-.42));',
    '    shadeCol=vec3(.50,.44,.64);litCol=vec3(.99,.87,.77);iceCol=vec3(.74,.65,.80);fogCol=vec3(.76,.69,.75);',
    '  }else if(uLight>1.5){',
    '    sun=normalize(vec3(.48,.82,-.44));',
    '    shadeCol=vec3(.24,.35,.50);litCol=vec3(.70,.82,.95);iceCol=vec3(.40,.55,.74);fogCol=vec3(.21,.31,.43);',
    '  }',
    '  if(uObject>1.5){',
    '    float d=length(gl_PointCoord-.5);if(d>.5)discard;',
    '    float soft=smoothstep(.5,.08,d);',
    '    float depthFade=smoothstep(22.,6.,length(vec3(0.,12.,6.)-vWorld));',
    '    vec3 flakeCol=mix(shadeCol,litCol,.85)+vec3(.08);',
    '    gl_FragColor=vec4(flakeCol,soft*mix(.22,.68,vFlakeSeed)*mix(.55,1.,depthFade));return;',
    '  }',
    '  vec3 V=normalize(vec3(0.,12.,6.)-vWorld);',
    '  vec3 H=normalize(sun+V);',
    '  float cut=0.,rim=0.,shadow=1.,contact=1.;',
    '  vec3 n=normalize(vNormal),albedo=vec3(1.);',
    '  vec2 sparkUv=vWorld.xz*26.;',
    '  if(uObject<.5){',
    '    vec4 tr=vec4(0.,0.,.50196,.50196);',
    '    if(vFieldUv.x>=0.&&vFieldUv.x<=1.&&vFieldUv.y>=0.&&vFieldUv.y<=1.)tr=texture2D(uTracks,vFieldUv);',
    '    cut=tr.r;rim=tr.g;',
    '    vec2 grad=(tr.ba*255.-128.)/254.;',
    '    vec2 rawSlope=-grad*uTrackScale*.72;',
    '    vec2 trackSlope=rawSlope/(1.+length(rawSlope)*.32);',
    '    vec2 slope=vBaseSlope+trackSlope;',
    '    n=normalize(vec3(-slope.x,1.,-slope.y));',
    '    vec2 uv1=vWorld.xz*.42;',
    '    vec2 uv2=vec2(vWorld.x*.8-vWorld.z*.6,vWorld.x*.6+vWorld.z*.8)*1.15;',
    '    vec2 uv3=vec2(vWorld.x*.6+vWorld.z*.8,-vWorld.x*.8+vWorld.z*.6)*2.85;',
    '    albedo=texture2D(uSnowColor,uv1).rgb*.45+texture2D(uSnowColor,uv2).rgb*.35+texture2D(uSnowColor,uv3).rgb*.20;',
    '    vec2 b1=texture2D(uSnowNormal,uv1).xy*2.-1.;',
    '    vec2 b2=texture2D(uSnowNormal,uv2).xy*2.-1.;',
    '    vec2 b3=texture2D(uSnowNormal,uv3).xy*2.-1.;',
    '    vec2 rb2=vec2(b2.x*.8+b2.y*.6,-b2.x*.6+b2.y*.8);',
    '    vec2 rb3=vec2(b3.x*.6-b3.y*.8,b3.x*.8+b3.y*.6);',
    '    vec2 detail=b1*.42+rb2*.34+rb3*(.24+rim*.32);',
    '    float clodMask=smoothstep(.08,.70,rim);',
    '    vec2 clodB=(clodGrad(vWorld.xz*4.2)*.65+clodGrad(vWorld.xz*8.7+vec2(7.1,3.4))*.35)*clodMask;',
    '    float bumpStr=mix(.34,.20,cut)+rim*.38;',
    '    n=normalize(n+vec3(detail.x*bumpStr+clodB.x*.46,0.,detail.y*bumpStr+clodB.y*.46));',
    '    for(int i=0;i<12;i++){',
    '      if(float(i)>=uShadowCount)break;',
    '      vec3 d=uShadows[i].xyz-vWorld;',
    '      float along=dot(d,sun);',
    '      float perp=length(d-sun*along);',
    '      float r=uShadows[i].w;',
    '      float softness=r*.24+max(0.,along-r)*.26;',
    '      if(along>0.){float occ=smoothstep(r-softness,r+softness,perp);shadow*=mix(.20,1.,occ);}',
    '      float gap=max(0.,length(d)-r);',
    '      contact*=1.-.22*exp(-gap/max(.001,r*.24));',
    '    }',
    '  }else{',
    '    vec3 ln=normalize(vLocal);vec3 w=pow(abs(ln),vec3(4.));w/=w.x+w.y+w.z;',
    '    vec3 p1=vLocal*1.35,p2=vLocal*3.2;',
    '    albedo=mix(snowColor(p1,w),snowColor(p2,w),.40);',
    '    vec3 bump=snowRotate(snowBump(p1,w)*.58+snowBump(p2,w)*.42);',
    '    n=normalize(n+bump*.30);',
    '    float ballScale=max(1.2,vFlakeSeed*14.);',
    '    sparkUv=vec2(vLocal.x*1.1+vLocal.y*.7,vLocal.z*1.1-vLocal.y*.6)*ballScale*7.2;',
    '  }',
    '  float ndotl=dot(n,sun);',
    '  float direct=max(0.,ndotl)*shadow;',
    '  float wrap=clamp((ndotl+.68)/1.68,0.,1.);',
    '  float hemi=.60+.40*n.y;',
    '  float groundBounce=max(0.,-n.y)*.38;',
    '  float ao=(1.-cut*.12)*contact;',
    '  float lightMix=clamp(direct*.72+wrap*.24*mix(.42,1.,shadow)+groundBounce*.42+rim*.12*wrap,0.,1.);',
    '  vec3 col=mix(shadeCol*mix(.86,1.02,hemi),litCol,lightMix);',
    '  col*=.82+albedo*.20;',
    '  col=mix(col,col*iceCol/max(litCol,vec3(.01)),cut*.30);',
    '  col*=ao;',
    '  float fresnel=pow(1.-max(0.,dot(n,V)),3.0);',
    '  float sheen=fresnel*(.06+.11*wrap)*(1.-cut*.55)*ao;',
    '  float spec=pow(max(0.,dot(n,H)),mix(18.,40.,cut))*mix(.02,.09,cut)*shadow;',
    '  float fog=(1.-smoothstep(-13.,3.,vWorld.z))*.34;',
    '  float sp=snowSparkle(sparkUv,n,H)*.75+snowSparkle(sparkUv*1.61+vec2(5.3,2.7),n,H)*.55;',
    '  float sparkleAmt=sp*smoothstep(.15,.70,direct)*(1.-cut*.60)*(1.-fog*1.8);',
    '  col+=litCol*(spec+sheen+sparkleAmt*.68);',
    '  col=mix(col,fogCol,fog);',
    '  gl_FragColor=vec4(col,1.);',
    '}'
  ].join('\n');
  function noiseData() {
    var n=256, data=new Uint8Array(n*n*4), values=new Float32Array(n*n);
    function hash(x,y,period){ x=(x%period+period)%period; y=(y%period+period)%period; var a=Math.sin(x*127.1+y*311.7+17.3)*43758.5453; return a-Math.floor(a); }
    var sites={};
    function noise(x,y,period){
      if(!sites[period]){sites[period]=[];for(var sy=0;sy<period;sy++)for(var sx=0;sx<period;sx++)sites[period].push([.2+hash(sx,sy,period)*.6,.2+hash(sx+31,sy+19,period)*.6]);}
      var ix=Math.floor(x),iy=Math.floor(y),sum=0;
      for(var yy=-1;yy<=1;yy++)for(var xx=-1;xx<=1;xx++){var px=ix+xx,py=iy+yy,site=sites[period][((py+period)%period)*period+(px+period)%period],dx=x-px-site[0],dy=y-py-site[1];sum+=Math.exp(-(dx*dx+dy*dy)*4.2);}
      return 1-Math.exp(-sum*1.25);
    }
    for(var y=0;y<n;y++)for(var x=0;x<n;x++){
      var v=noise(x/n*10,y/n*10,10)*.85+noise(x/n*20,y/n*20,20)*.15;
      values[y*n+x]=v;var i=(y*n+x)*4,packed=Math.round(v*65025);data[i]=Math.floor(packed/255);data[i+1]=packed%255;data[i+2]=0;data[i+3]=255;
    }
    return {pixels:data,values:values};
  }
  function Surface(canvas) {
    this.canvas=canvas;this.gl=canvas.getContext('webgl',{alpha:false,antialias:true,depth:true});
    if(!this.gl)throw new Error('3D WebGL unavailable');
    if(this.gl.getParameter(this.gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS)<2)throw new Error('3D vertex textures unavailable');
    this.noise=noiseData();this.lost=false;this.restoreCount=0;this.low=false;this.aspect=1;this.shadowData=new Float32Array(48);
    this.init();
    var self=this;
    canvas.addEventListener('webglcontextlost',function(e){e.preventDefault();self.lost=true;});
    canvas.addEventListener('webglcontextrestored',function(){
      if(self.restoreCount++>0)return;
      try{self.init();self.lost=false;self.resize(canvas.width,canvas.height,true);}catch(error){self.lost=true;}
    });
  }
  Surface.prototype.init=function(){
    var gl=this.gl,shaders=[];this.buffers=[];this.textures=[];this.program=null;
    try{
      var sources=[vertex,fragment];
      for(var i=0;i<2;i++){var s=gl.createShader(i?gl.FRAGMENT_SHADER:gl.VERTEX_SHADER);shaders.push(s);gl.shaderSource(s,sources[i]);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(s));}
      this.program=gl.createProgram();shaders.forEach(function(s){gl.attachShader(this.program,s);},this);gl.linkProgram(this.program);
      if(!gl.getProgramParameter(this.program,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(this.program));
      this.attribute=gl.getAttribLocation(this.program,'aPosition');this.uniforms={};
      var names=['uCamera','uFieldDomain','uTrackScale','uNoise','uTracks','uAspect','uObject','uTime','uBall','uRotation','uLight','uShadowCount','uShadows[0]','uSnowColor','uSnowNormal'];
      names.forEach(function(n){this.uniforms[n]=gl.getUniformLocation(this.program,n);},this);
      for(i=0;i<2;i++){
        var texture=gl.createTexture();this.textures.push(texture);gl.bindTexture(gl.TEXTURE_2D,texture);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,i?gl.CLAMP_TO_EDGE:gl.REPEAT);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,i?gl.CLAMP_TO_EDGE:gl.REPEAT);
        if(!i)gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,256,256,0,gl.RGBA,gl.UNSIGNED_BYTE,this.noise.pixels);
      }
      this.snowMaps=0;this.textureGeneration=(this.textureGeneration||0)+1;
      var self=this,generation=this.textureGeneration;
      ['snow-color.jpg','snow-normal.jpg'].forEach(function(file,index){
        var texture=gl.createTexture();self.textures.push(texture);gl.bindTexture(gl.TEXTURE_2D,texture);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.REPEAT);
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(index?[128,128,255,255]:[235,235,235,255]));gl.generateMipmap(gl.TEXTURE_2D);
        var img=new Image();img.onload=function(){
          if(self.lost||generation!==self.textureGeneration)return;
          gl.bindTexture(gl.TEXTURE_2D,texture);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);gl.generateMipmap(gl.TEXTURE_2D);self.snowMaps++;
        };img.onerror=function(){self.snowTextureError=file;};img.src=window.SnowTextures[index];
      });
      this.meshQuality=null;this.revision=-1;this.trackSize=0;
    }catch(error){this.destroy();throw error;}finally{shaders.forEach(function(s){gl.deleteShader(s);});}
  };
  Surface.prototype.mesh=function(vertices,indices,stride){
    var gl=this.gl,v=gl.createBuffer(),e=gl.createBuffer();this.buffers.push(v,e);
    gl.bindBuffer(gl.ARRAY_BUFFER,v);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,e);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices),gl.STATIC_DRAW);
    return {vertex:v,index:e,count:indices.length,vertices:vertices.length/(stride||3),stride:stride||3};
  };
  Surface.prototype.grid=function(n){
    var vertices=[],indices=[],stride=n+1;
    for(var y=0;y<=n;y++)for(var x=0;x<=n;x++){
      var ray=this.camera.ray(x/n*1.36-.18,y/n*1.36-.18),t=-ray.origin[1]/ray.direction[1];
      vertices.push((ray.origin[0]+ray.direction[0]*t)/(12*this.aspect)+.5,(ray.origin[2]+ray.direction[2]*t)/12+.5,1);
    }
    for(y=0;y<n;y++)for(x=0;x<n;x++){
      var a=y*stride+x;indices.push(a,a+stride,a+1,a+1,a+stride,a+stride+1);
    }
    return this.mesh(vertices,indices);
  };
  Surface.prototype.resize=function(w,h,low){
    this.canvas.width=w;this.canvas.height=h;this.aspect=w/h;this.camera=new window.Nature3D.Camera(this.aspect);this.low=!!low;
    if(this.lost||this.meshQuality===this.low&&this.meshAspect===this.aspect)return;
    var gl=this.gl;this.buffers.forEach(function(b){gl.deleteBuffer(b);});this.buffers=[];
    this.snowMesh=this.grid(low?126:208);
    var vertices=[],indices=[],nx=low?20:28,ny=low?14:18;
    for(var y=0;y<=ny;y++)for(var x=0;x<=nx;x++){var a=x/nx*Math.PI*2,b=y/ny*Math.PI;vertices.push(Math.sin(b)*Math.cos(a),Math.cos(b),Math.sin(b)*Math.sin(a));}
    for(y=0;y<ny;y++)for(x=0;x<nx;x++){var k=y*(nx+1)+x;indices.push(k,k+nx+1,k+1,k+1,k+nx+1,k+nx+2);}
    this.ballMesh=this.mesh(vertices,indices);
    var rng=window.GardenNature.random(551),flakes=[];for(var i=0;i<(this.low?300:720);i++)flakes.push((rng()-.5)*14,rng()*6,(rng()-.5)*15);
    this.flakeMesh=this.mesh(flakes,[]);this.meshQuality=this.low;this.meshAspect=this.aspect;
  };
  Surface.prototype.sample=function(u,v){
    var x=((u%1)+1)%1*256-.5,y=((v%1)+1)%1*256-.5,ix=Math.floor(x),iy=Math.floor(y),fx=x-ix,fy=y-iy,data=this.noise.values;
    function at(a,b){return data[((b+256)%256)*256+(a+256)%256];}
    return (at(ix,iy)*(1-fx)+at(ix+1,iy)*fx)*(1-fy)+(at(ix,iy+1)*(1-fx)+at(ix+1,iy+1)*fx)*fy;
  };
  Surface.prototype.height=function(x,z,field){
    var u=x/(12*this.aspect)+.5,v=z/12+.5;
    var n=this.sample(u*this.aspect*.85,v*.85),cut=0,rim=0;
    if(field&&u>=field.origin&&u<=field.origin+field.span&&v>=field.origin&&v<=field.origin+field.span){
      var heights=field.renderDepth?field.renderDepth():field.depth;var tx=(u-field.origin)/field.span*field.size-.5,ty=(v-field.origin)/field.span*field.size-.5,ix=Math.floor(tx),iy=Math.floor(ty),fx=tx-ix,fy=ty-iy;
      for(var j=0;j<2;j++)for(var i=0;i<2;i++){var val=heights[Math.max(0,Math.min(field.size-1,iy+j))*field.size+Math.max(0,Math.min(field.size-1,ix+i))],weight=(i?fx:1-fx)*(j?fy:1-fy);cut+=Math.max(0,val)*weight;rim+=Math.max(0,-val)*weight;}
    }
    return .16+n*.045+(rim-cut)*.38;
  };
  Surface.prototype.basePoint=function(u,v){
    var ray=this.camera.ray(u,v);if(ray.direction[1]>=-1e-6)return null;
    var t=(.16-ray.origin[1])/ray.direction[1];
    return {u:(ray.origin[0]+ray.direction[0]*t)/(12*this.aspect)+.5,v:(ray.origin[2]+ray.direction[2]*t)/12+.5};
  };
  Surface.prototype.point=function(u,v,pickBall){
    var self=this;
    var p=window.Nature3D.intersect(this.camera,u,v,function(x,z){return self.height(x,z,self.snow);});
    if(!p)return null;
    // Select the visible sphere before the snow behind it; dragging keeps its contact point.
    if(pickBall&&this.snow){var ray=this.camera.ray(u,v),nearest=Math.hypot(p[0]-ray.origin[0],p[1]-ray.origin[1],p[2]-ray.origin[2]),selected=null;
      this.snow.balls.forEach(function(b){var center=self.ballPosition(b),q=ray.origin.map(function(x,i){return x-center[i];}),dot=q[0]*ray.direction[0]+q[1]*ray.direction[1]+q[2]*ray.direction[2],disc=dot*dot-(q[0]*q[0]+q[1]*q[1]+q[2]*q[2]-center[3]*center[3]);if(disc>=0){var t=-dot-Math.sqrt(disc);if(t>0&&t<nearest){nearest=t;selected=b;}}});
      if(selected)return {u:selected.u,v:selected.v,ball:selected,groundU:p[0]/(12*this.aspect)+.5,groundV:p[2]/12+.5};
    }
    return {u:p[0]/(12*this.aspect)+.5,v:p[2]/12+.5};
  };
  Surface.prototype.ballPosition=function(ball){
    var x=(ball.u-.5)*12*this.aspect,z=(ball.v-.5)*12,r=ball.radius*12;
    var center=this.height(x,z,this.snow)+r;
    // Support the sphere on the highest contact under its curved underside.
    for(var ring=1;ring<=3;ring++)for(var i=0;i<12;i++){
      var distance=r*(ring===1 ? .45 : ring===2 ? .8 : .97),angle=i*Math.PI/6;
      var h=this.height(x+Math.cos(angle)*distance,z+Math.sin(angle)*distance,this.snow);
      center=Math.max(center,h+Math.sqrt(r*r-distance*distance));
    }
    return [x,center-r*.025,z,r];
  };
  Surface.prototype.bind=function(mesh){
    var gl=this.gl;gl.bindBuffer(gl.ARRAY_BUFFER,mesh.vertex);gl.enableVertexAttribArray(this.attribute);gl.vertexAttribPointer(this.attribute,3,gl.FLOAT,false,mesh.stride*4,0);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,mesh.index);
  };
  Surface.prototype.draw=function(light,snow,time,weather,reduced){
    if(this.lost)return false;
    this.snow=snow;
    var gl=this.gl,U=this.uniforms,field=snow,mesh=this.snowMesh;
    gl.useProgram(this.program);gl.viewport(0,0,this.canvas.width,this.canvas.height);gl.enable(gl.DEPTH_TEST);gl.disable(gl.BLEND);
    gl.clearColor(.73,.82,.88,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,this.textures[0]);gl.uniform1i(U.uNoise,0);
    gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,this.textures[1]);
    if(this.revision!==field.revision){
      if(!this.pixels){
        this.pixels=new Uint8Array(field.depth.length*4);
        for(var z=0;z<field.depth.length;z++){this.pixels[z*4+2]=128;this.pixels[z*4+3]=128;}
      }
      var heights=field.renderDepth(),px=this.pixels,n=field.size;
      var dirty=field.consumeUploadDirty?field.consumeUploadDirty():null;
      if(this.trackSize!==n)dirty=null;
      var gy0=dirty?dirty.y0:0,gy1=dirty?dirty.y1:n-1;
      var gx0=dirty?dirty.x0:0,gx1=dirty?dirty.x1:n-1;
      if(!field.active&&!dirty){
        for(var k=0;k<heights.length;k++){var o=k*4;px[o]=0;px[o+1]=0;px[o+2]=128;px[o+3]=128;}
      }else{
        for(var gy=gy0;gy<=gy1;gy++){
          var ym=gy>0?(gy-1)*n:0,y0=gy*n,yp=gy<n-1?(gy+1)*n:(n-1)*n;
          for(var gx=gx0;gx<=gx1;gx++){
            var xm=gx>0?gx-1:0,xp=gx<n-1?gx+1:n-1,at=y0+gx,o4=at*4,h=heights[at];
            if(h===0&&heights[y0+xm]===0&&heights[y0+xp]===0&&heights[ym+gx]===0&&heights[yp+gx]===0&&heights[ym+xm]===0&&heights[ym+xp]===0&&heights[yp+xm]===0&&heights[yp+xp]===0){
              px[o4]=0;px[o4+1]=0;px[o4+2]=128;px[o4+3]=128;continue;
            }
            px[o4]=h>0?((h*255+.5)|0):0;
            px[o4+1]=h<0?((-h*255+.5)|0):0;
            var sx=((heights[ym+xp]+heights[y0+xp]*2+heights[yp+xp])-(heights[ym+xm]+heights[y0+xm]*2+heights[yp+xm]))*.125;
            var sz=((heights[yp+xm]+heights[yp+gx]*2+heights[yp+xp])-(heights[ym+xm]+heights[ym+gx]*2+heights[ym+xp]))*.125;
            var bx=(128.5+sx*254)|0,bz=(128.5+sz*254)|0;
            px[o4+2]=bx<1?1:bx>255?255:bx;
            px[o4+3]=bz<1?1:bz>255?255:bz;
          }
        }
      }
      if(this.trackSize!==n){gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,n,n,0,gl.RGBA,gl.UNSIGNED_BYTE,px);this.trackSize=n;}
      else if(dirty){
        var rows=gy1-gy0+1;
        gl.texSubImage2D(gl.TEXTURE_2D,0,0,gy0,n,rows,gl.RGBA,gl.UNSIGNED_BYTE,px.subarray(gy0*n*4,(gy1+1)*n*4));
      }else gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,n,n,gl.RGBA,gl.UNSIGNED_BYTE,px);
      this.revision=field.revision;
    }
    gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,this.textures[2]);gl.uniform1i(U.uSnowColor,2);
    gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,this.textures[3]);gl.uniform1i(U.uSnowNormal,3);
    var cellWorldZ=12*field.span/field.size;
    gl.uniform1i(U.uTracks,1);gl.uniform2f(U.uFieldDomain,field.origin,field.span);gl.uniform2f(U.uTrackScale,.38/(cellWorldZ*this.aspect),.38/cellWorldZ);gl.uniformMatrix4fv(U.uCamera,false,this.camera.matrix);gl.uniform1f(U.uAspect,this.aspect);gl.uniform1f(U.uTime,time||0);gl.uniform1f(U.uLight,light);gl.uniform1f(U.uObject,0);
    this.shadowData.fill(0);
    for(var i=0;i<snow.balls.length;){
      var ballPosition=this.ballPosition(snow.balls[i]);
      if(this.camera.excludesSphere(ballPosition)){
        snow.stopBall(snow.balls[i]);snow.balls.splice(i,1);
      }else{
        this.shadowData.set(ballPosition,i*4);i++;
      }
    }
    gl.uniform4fv(U['uShadows[0]'],this.shadowData);gl.uniform1f(U.uShadowCount,snow.balls.length);
    this.count=0;this.drawCalls=0;
    this.bind(mesh);gl.drawElements(gl.TRIANGLES,mesh.count,gl.UNSIGNED_SHORT,0);this.count+=mesh.count;this.drawCalls++;
    gl.depthMask(true);gl.disable(gl.BLEND);gl.disable(gl.CULL_FACE);
    this.bind(this.ballMesh);gl.uniform1f(U.uObject,1);
    for(i=0;i<snow.balls.length;i++){
      var ball=snow.balls[i];gl.uniform4fv(U.uBall,this.shadowData.subarray(i*4,i*4+4));gl.uniform4fv(U.uRotation,ball.rotation||[0,0,0,1]);gl.drawElements(gl.TRIANGLES,this.ballMesh.count,gl.UNSIGNED_SHORT,0);this.count+=this.ballMesh.count;this.drawCalls++;
    }
    if(weather&&!reduced){
      gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
      this.bind(this.flakeMesh);gl.uniform1f(U.uObject,2);gl.drawArrays(gl.POINTS,0,this.flakeMesh.vertices);this.drawCalls++;
      gl.depthMask(true);gl.disable(gl.BLEND);
    }
    return true;
  };
  Surface.prototype.destroy=function(){this.textureGeneration=(this.textureGeneration||0)+1;var gl=this.gl;if(!gl)return;(this.buffers||[]).forEach(function(b){gl.deleteBuffer(b);});(this.textures||[]).forEach(function(t){gl.deleteTexture(t);});if(this.program)gl.deleteProgram(this.program);};
  window.NatureSurface=Surface;
}());
