(function (root) {
  'use strict';
  var vertex = [
    'attribute vec3 aPosition; attribute vec2 aUV; attribute float aDynamics;',
    'attribute vec3 aNormal; attribute vec3 aColor;',
    'uniform mat4 uViewProjection; uniform mediump float uTime; uniform mediump float uPass; uniform mediump float uAspect; uniform mediump float uBedLevel;',
    'varying mediump vec2 vUV; varying mediump vec3 vNormal;',
    'varying mediump vec3 vColor; varying mediump float vHeight;',
    'void main(){',
    ' vUV=aUV;vNormal=vec3(0.,1.,0.);vColor=aColor;vHeight=aPosition.y;',
    ' if(uPass>6.5){',
    '  vec3 shadow=aPosition;shadow.xz+=vec2(.45,.35)*(shadow.y-uBedLevel);shadow.y=uBedLevel+.001;',
    '  vUV=shadow.xz*vec2(.5/uAspect,.4330127)+.5;gl_Position=uViewProjection*vec4(shadow,1.);return;',
    ' }',
    ' if(uPass>1.5){vNormal=aNormal;gl_Position=uViewProjection*vec4(aPosition,1.);return;}',
    ' vec3 p=aPosition;float wet=1.;',
    ' float a=p.x*5.5+p.z*7.-uTime*1.2;',
    ' float b=p.x*-8.+p.z*3.5-uTime*.9;',
    ' float c=p.x*11.+p.z*9.+uTime*1.6;',
    ' float elevation=(sin(a)*.014+sin(b)*.009+sin(c)*.004)*wet;',
    ' p.y=elevation+aDynamics*.065*wet;',
    ' vHeight=p.y;',
    ' vNormal=normalize(vec3(-(cos(a)*.077-cos(b)*.072+cos(c)*.044)*wet,1.,-(cos(a)*.098+cos(b)*.0315+cos(c)*.036)*wet));',
    ' gl_Position=uViewProjection*vec4(p,1.);',
    '}'
  ].join('\n');
  // Lit open water; geometry-derived foam appears only around added obstacles.
  var fragment = [
    'precision mediump float;',
    'varying mediump vec2 vUV; varying mediump vec3 vNormal;',
    'varying mediump vec3 vColor; varying mediump float vHeight;',
    'uniform sampler2D uScene; uniform sampler2D uWave; uniform sampler2D uNoise; uniform sampler2D uNormal; uniform sampler2D uFoam; uniform sampler2D uBed; uniform sampler2D uUnder;',
    'uniform vec2 uBedTexel; uniform mediump float uBedLevel; uniform vec2 uResolution;',
    'uniform vec2 uTexel; uniform mediump float uTime; uniform mediump float uAspect; uniform float uLight; uniform float uDetail; uniform mediump float uPass;',
    'float waveAt(vec2 uv){vec2 s=texture2D(uWave,uv).rg;return (s.r*(256./257.)+s.g*(1./257.))*2.-1.;}',
    // Pair adjacent cubic B-spline weights into bilinear taps. The derivative
    // weights also form two pairs, so smooth X/Y slopes need eight taps in total.
    'void cubicPairs(vec2 uv,out vec2 a,out vec2 b,out vec2 g,out vec2 f){',
    ' vec2 p=uv/uTexel-.5,i=floor(p);f=fract(p);vec2 f2=f*f,f3=f2*f;',
    ' vec2 w1=(4.-6.*f2+3.*f3)/6.,w3=f3/6.;',
    ' g=(1.+3.*f+3.*f2-2.*f3)/6.;',
    ' a=(i-.5+w1/(1.-g))*uTexel;b=(i+1.5+w3/g)*uTexel;',
    '}',
    'float heightAt(vec2 uv){',
    ' if(uDetail<.5)return waveAt(uv);',
    ' vec2 a,b,g,f;cubicPairs(uv,a,b,g,f);',
    ' return mix(mix(waveAt(a),waveAt(vec2(b.x,a.y)),g.x),mix(waveAt(vec2(a.x,b.y)),waveAt(b),g.x),g.y);',
    '}',
    'vec2 linearWaveSlope(vec2 uv){',
    ' vec2 x=vec2(uTexel.x,0.),y=vec2(0.,uTexel.y);',
    ' return vec2(waveAt(uv+x)-waveAt(uv-x),waveAt(uv+y)-waveAt(uv-y));',
    '}',
    'vec2 waveSlope(vec2 uv){',
    ' if(uDetail<.5)return linearWaveSlope(uv);',
    ' vec2 a,b,g,f;cubicPairs(uv,a,b,g,f);',
    ' vec2 weight=.5+f*(1.-f),base=floor(uv/uTexel-.5)-.5;',
    ' vec2 left=(base+f*(2.-1.5*f)/weight)*uTexel,right=(base+2.+.5*f*f/weight)*uTexel;',
    ' float dx=mix(waveAt(vec2(right.x,a.y))-waveAt(vec2(left.x,a.y)),waveAt(vec2(right.x,b.y))-waveAt(vec2(left.x,b.y)),g.y);',
    ' float dy=mix(waveAt(vec2(a.x,right.y))-waveAt(vec2(a.x,left.y)),waveAt(vec2(b.x,right.y))-waveAt(vec2(b.x,left.y)),g.x);',
    ' return 2.*weight*vec2(dx,dy);',
    '}',
    'void main(){',
    ' if(uPass>6.5){',
    '  vec3 sand=texture2D(uScene,vUV).rgb*vec3(.70,.83,.87);',
    '  if(uLight>.5&&uLight<1.5)sand=sand*vec3(1.06,.84,.76)+vec3(.035,.012,.008);',
    '  if(uLight>1.5)sand*=vec3(.40,.64,.88);',
    '  gl_FragColor=vec4(sand,1.);return;',
    ' }',
    ' if(uPass>5.5){',
    '  vec3 n=normalize(vNormal);if(!gl_FrontFacing)n=-n;',
    '  float sun=max(0.,dot(n,normalize(vec3(-.45,1.,-.35))));',
    '  vec3 paper=vColor*(.82+sun*.18);',
    '  if(uLight>.5&&uLight<1.5)paper*=vec3(1.04,.93,.86);if(uLight>1.5)paper*=vec3(.54,.69,.85);',
    '  gl_FragColor=vec4(paper,1.);return;',
    ' }',
    ' if(uPass>4.5){',
    '  float sun=abs(dot(normalize(vNormal),normalize(vec3(-.45,1.,-.35))));',
    '  vec3 fish=vColor*(.72+sun*.28);',
    '  if(uLight>.5&&uLight<1.5)fish*=vec3(1.08,.88,.78);if(uLight>1.5)fish*=vec3(.43,.63,.83);',
    '  gl_FragColor=vec4(fish,1.);return;',
    ' }',
    ' if(uPass>3.5){float opacity=(1.-smoothstep(.08,.5,length(vUV-.5)))*.30*vColor.r;gl_FragColor=vec4(.025,.055,.035,opacity);return;}',
    ' vec2 uv=vUV;vec3 col;float alpha=1.;',
    ' if(uPass>1.5){',
    '  float sun=max(0.,dot(normalize(vNormal),normalize(vec3(-.55,1.,-.4))));',
    '  col=uPass>2.5?vColor*(.55+sun*.65):texture2D(uScene,uv).rgb*(.86+sun*.16);',
    '  if(uPass>2.5){float wet=1.-smoothstep(-.015,.035,vHeight);col*=1.-wet*.25;col=mix(col,vec3(.35,.48,.26),smoothstep(.70,.98,vNormal.y)*.18);}',
    '  if(uLight>.5&&uLight<1.5)col=col*vec3(1.06,.84,.76)+vec3(.035,.012,.008);',
    '  if(uLight>1.5)col*=vec3(.40,.64,.88);',
    '  gl_FragColor=vec4(col,1.);return;',
    ' }',
    ' if(uPass>.5){',
    '  vec2 p=vec2(uv.x*uAspect,uv.y);',
    '  vec2 slope=waveSlope(uv);float dx=slope.x,dy=slope.y;',
    '  vec2 normalA=texture2D(uNormal,p*1.9+vec2(uTime*.021,-uTime*.014)).rg*2.-1.;',
    '  vec2 detail=normalA;',
    '  if(uDetail>.5)detail+=(texture2D(uNormal,p*vec2(-2.7,2.7)+vec2(-uTime*.012,uTime*.023)).rg*2.-1.)*.55;',
    '  vec4 bedSample=texture2D(uBed,uv);',
    '  float bedHeight=(bedSample.r*(256./257.)+bedSample.g*(1./257.))*.6-.3;',
    '  float depth=max(0.,vHeight-bedHeight);',
    '  float deep=smoothstep(.02,.23,depth);',
    // Unified physical Snell's-law refraction (n_air / n_water = 1 / 1.333 = 0.75)
    // bends every underwater surface (bed, gravel, stones, fish, shadows) in one pass.
    '  vec3 viewDir=vec3(0.,-.8660254,-.5);',
    '  vec2 worldGrad=vec2(dx*.065/(4.*uTexel.x*max(uAspect,.25)),dy*.065*.4330127/(2.*uTexel.y));',
    '  worldGrad=worldGrad/(1.+length(worldGrad)*.35)+detail*.035;',
    '  vec3 physNormal=normalize(vec3(-worldGrad.x,1.,-worldGrad.y));',
    '  vec3 refractedRay=refract(viewDir,physNormal,.75);',
    '  vec3 calmRay=refract(viewDir,vec3(0.,1.,0.),.75);',
    '  vec2 dWorld=depth*(refractedRay.xz/(-refractedRay.y)-calmRay.xz/(-calmRay.y));',
    '  vec2 screenUV=gl_FragCoord.xy/uResolution;',
    '  vec2 refractUV=clamp(screenUV+vec2(dWorld.x/(2.*max(uAspect,.25)),-dWorld.y*.4330127),vec2(.001),vec2(.999));',
    '  vec4 sampleBed=texture2D(uBed,vec2(refractUV.x,1.-refractUV.y));',
    '  float sampleBedH=(sampleBed.r*(256./257.)+sampleBed.g*(1./257.))*.6-.3;',
    '  float wetTarget=smoothstep(-.002,-.015,sampleBedH);',
    '  vec2 finalUV=mix(screenUV,refractUV,wetTarget);',
    '  vec3 under=texture2D(uUnder,finalUV).rgb;',
    // Unified optical caustics and wave-crest lens focusing across all underwater surfaces.
    '  vec2 tx=vec2(uTexel.x,0.),ty=vec2(0.,uTexel.y);',
    '  float lap=(waveAt(uv-tx)+waveAt(uv+tx)+waveAt(uv-ty)+waveAt(uv+ty))-4.*waveAt(uv);',
    '  float focusDepth=smoothstep(.015,.14,depth);',
    '  float focus=clamp(-lap*5.2,-.20,.36)*focusDepth;',
    '  vec2 pRef=vec2(finalUV.x*uAspect,1.-finalUV.y);',
    '  float c1=texture2D(uFoam,pRef*1.85+detail*.14+vec2(uTime*.014,-uTime*.010)).r;',
    '  float web=smoothstep(.26,.92,c1)*.50;',
    '  if(uDetail>.5){',
    '   float c2=texture2D(uFoam,pRef*vec2(-2.15,1.95)-detail*.11+vec2(-uTime*.011,uTime*.015)).r;',
    '   float mixWeb=c1*.55+c2*.55;',
    '   web=smoothstep(.26,.94,mixWeb)*mixWeb*.78;',
    '  }',
    '  float lightScale=uLight>1.5?0.24:(uLight>.5?0.62:1.);',
    '  float sunlit=smoothstep(.28,.68,max(under.r,under.g));',
    '  under*=1.+sunlit*(focus*.30+focusDepth*web*(.085+max(0.,focus)*.24)*lightScale);',
    // Broad sky reflections and organic, liquid wave highlights move with world-space slopes.
    '  vec2 skyUV=p*vec2(.66,1.3)+vec2(uTime*.004,-uTime*.007)+detail*.018+slope*.042;',
    '  vec4 sky=texture2D(uNoise,skyUV);',
    '  float shade=smoothstep(.44,.51,sky.b+vNormal.x*.19);',
    '  vec3 waterCol=mix(vec3(.53,.96,.87),vec3(.10,.73,.84),deep);',
    '  waterCol=mix(waterCol,vec3(.11,.53,.77),shade*.49);',
    '  float glint=texture2D(uNoise,p*vec2(.95,1.28)+vec2(-uTime*.008,uTime*.011)+detail*.013+slope*.036).r;',
    '  float lit=smoothstep(.38,.66,sky.b+detail.x*.12);',
    '  float facing=dot(slope,vec2(-.43,-.90));',
    '  float trough=smoothstep(.012,.085,-facing);',
    '  waterCol=mix(waterCol,vec3(.04,.40,.62),.38*trough);',
    '  float gentleCrest=smoothstep(.014,.054,facing);',
    '  float coreCrest=pow(smoothstep(.045,.135,facing),1.3);',
    '  float backSheen=smoothstep(.038,.115,-facing)*(.22+.38*smoothstep(.38,.68,sky.g-detail.x*.20));',
    '  float crestBreak=.32+.68*smoothstep(.30,.72,sky.g+detail.x*.22+detail.y*.24);',
    '  float waveGlint=(gentleCrest*.42+coreCrest*.46)*crestBreak;',
    '  float ink=clamp(max(glint*(.22+.78*lit),waveGlint)+backSheen*.18,0.,1.);',
    '  vec3 crestColor=uLight>1.5?vec3(.86,.96,1.):(uLight>.5?vec3(1.,.94,.82):vec3(.92,1.,.96));',
    '  waterCol=mix(waterCol,crestColor,ink*.84);',
    '  if(uLight>.5&&uLight<1.5){waterCol=waterCol*vec3(1.06,.84,.76)+vec3(.045,.016,.012);}',
    '  if(uLight>1.5){waterCol=waterCol*vec3(.42,.66,.90)+vec3(.018,.060,.115);}',
    '  float waterAlpha=clamp(mix(.17,.35,deep)+shade*.05+ink*.34+trough*.055,0.,1.);',
    '  col=mix(under,waterCol,waterAlpha);',
    '  alpha=1.;',
    // Outside this distance even the maximum shore push cannot move foam into the pixel.
    '  float boundaryDistance=bedSample.b*.25/(.7*min(uAspect,1.));',
    '  if(boundaryDistance<.305){',
    '  vec2 radial=normalize(p-vec2(.5*uAspect,.49));',
    '  vec2 boundaryGradient=vec2((texture2D(uBed,uv+vec2(uBedTexel.x,0.)).b-texture2D(uBed,uv-vec2(uBedTexel.x,0.)).b)/(uBedTexel.x*uAspect),(texture2D(uBed,uv+vec2(0.,uBedTexel.y)).b-texture2D(uBed,uv-vec2(0.,uBedTexel.y)).b)/uBedTexel.y);',
    '  vec2 boundaryNormal=normalize(-boundaryGradient+radial*.0001);',
    '  float waterHeight=heightAt(uv);',
    '  vec2 flow=vec2(dx/uAspect,dy);flow=flow/(1.+length(flow)*3.);',
    '  vec2 foamPush=flow*.85+boundaryNormal*waterHeight*.15;',
    '  vec2 foamUV=p*2.8+vec2(uTime*.025,-uTime*.018)+detail*.06-foamPush;',
    '  vec4 foamMap=texture2D(uFoam,foamUV);',
    '  float drift=texture2D(uFoam,p*1.3+vec2(-uTime*.025,uTime*.018)-foamPush*.5).g;',
    // The same simulated wave that moves the mesh also compresses and bends coastal foam.
    // Pin only the contact line to the bank; the foam band remains free to move.
    '  float shorePush=clamp(waterHeight*.14+dot(flow,boundaryNormal)*.14,-.065,.065)*smoothstep(.006,.04,boundaryDistance);',
    '  float distanceToShore=max(0.,boundaryDistance-shorePush);',
    '  float phase=distanceToShore*28.+sin(uTime*.4)*.5+drift*3.4;',
    '  float waveFront=pow(.5+.5*sin(phase),10.);',
    '  float coastal=1.-smoothstep(.045,.24,distanceToShore);',
    '  float breakup=smoothstep(.27,.60,foamMap.g+drift*.25);',
    '  float foamCells=smoothstep(.15,.65,foamMap.r);',
    '  float agitation=smoothstep(.006,.10,length(flow)+abs(waterHeight)*.10);',
    '  float advancing=(waveFront*breakup+agitation*foamCells*.40)*coastal;',
    '  float lace=foamCells*coastal*(.20+.55*waveFront)*smoothstep(.15,.55,foamMap.g);',
    '  float wetRim=(1.-smoothstep(.005,.033,distanceToShore))*(.18+.55*breakup);',
    '  col=mix(col,vec3(.91,1.,.96),clamp(advancing*.82+lace*.6+wetRim,0.,.90));',
    '  }',
    ' }',
    ' gl_FragColor=vec4(col,alpha);',
    '}'
  ].join('\n');
  function Renderer(canvas, scene, field) {
    this.canvas = canvas; this.scene = scene; this.field = field; this.low = false; this.gl = null; this.disposed = false; this.mapsLoaded = 0;
    var gl = canvas.getContext('webgl', { alpha:false, antialias:true, depth:true, stencil:false, preserveDrawingBuffer:false });
    if (!gl) throw new Error('WebGL unavailable');
    this.gl = gl;
    var shaders = [], program, buffers = [], textures = [], self = this;
    try {
      function compile(type,source) {
        var shader = gl.createShader(type); shaders.push(shader); gl.shaderSource(shader,source); gl.compileShader(shader);
        if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
        return shader;
      }
      var precision = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER,gl.HIGH_FLOAT);
      var highPrecision = precision && precision.precision > 0;
      // Keep interpolated shoreline coordinates precise too, not only fragment arithmetic.
      var vertexSource = highPrecision ? vertex.replace('varying mediump vec2 vUV','varying highp vec2 vUV').replace(/uniform mediump float/g,'uniform highp float') : vertex;
      var fragmentSource = highPrecision ? fragment.replace('precision mediump float;','precision highp float;').replace('varying mediump vec2 vUV','varying highp vec2 vUV').replace(/uniform mediump float/g,'uniform highp float') : fragment;
      program=gl.createProgram(); gl.attachShader(program,compile(gl.VERTEX_SHADER,vertexSource)); gl.attachShader(program,compile(gl.FRAGMENT_SHADER,fragmentSource)); gl.linkProgram(program);
      if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
      gl.useProgram(program); this.program=program;
      this.attributes={ position:gl.getAttribLocation(program,'aPosition'), uv:gl.getAttribLocation(program,'aUV'), dynamics:gl.getAttribLocation(program,'aDynamics'), normal:gl.getAttribLocation(program,'aNormal'), color:gl.getAttribLocation(program,'aColor') };
      function buffer(target,data,usage) { var b=gl.createBuffer(); buffers.push(b);gl.bindBuffer(target,b);gl.bufferData(target,data,usage);return b; }
      this.positions=buffer(gl.ARRAY_BUFFER,4,gl.STATIC_DRAW); this.dynamics=buffer(gl.ARRAY_BUFFER,4,gl.DYNAMIC_DRAW); this.indices=buffer(gl.ELEMENT_ARRAY_BUFFER,4,gl.STATIC_DRAW);
      this.ground=buffer(gl.ARRAY_BUFFER,4,gl.STATIC_DRAW);this.stones=buffer(gl.ARRAY_BUFFER,4,gl.STATIC_DRAW);
      this.shadows=buffer(gl.ARRAY_BUFFER,4,gl.STATIC_DRAW);
      this.fishBuffer=buffer(gl.ARRAY_BUFFER,4,gl.DYNAMIC_DRAW);
      this.boatBuffer=buffer(gl.ARRAY_BUFFER,4,gl.DYNAMIC_DRAW);this.boatShadows=buffer(gl.ARRAY_BUFFER,4,gl.DYNAMIC_DRAW);
      this.dropped=buffer(gl.ARRAY_BUFFER,4,gl.DYNAMIC_DRAW);this.dropShadows=buffer(gl.ARRAY_BUFFER,4,gl.DYNAMIC_DRAW);this.dropRevision=-1;this.dropCount=0;this.dropShadowCount=0;
      this.buffers=buffers; this.uniforms={};
      var names=['uScene','uWave','uNoise','uNormal','uFoam','uBed','uUnder','uBedLevel','uBedTexel','uResolution','uTexel','uTime','uAspect','uLight','uDetail','uPass','uViewProjection'];
      for(var i=0;i<names.length;i++)this.uniforms[names[i]]=gl.getUniformLocation(program,names[i]);
      function texture(unit,source,repeat) {
        var value=gl.createTexture();textures.push(value);gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,value);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,repeat?gl.REPEAT:gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,repeat?gl.REPEAT:gl.CLAMP_TO_EDGE);
        if(source)gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source);
        return value;
      }
      this.sceneTexture=texture(0,scene,false);
      this.waveTexture=texture(1,null,false);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,field.width,field.height,0,gl.RGBA,gl.UNSIGNED_BYTE,field.pack());
      this.noiseTexture=texture(2,root.WaterScene.createNoise(),true);
      function map(unit,file,placeholder) {
        var t=texture(unit,null,true);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(placeholder));
        var img=new Image(),kind=unit===3?'normal':'foam';
        function upload(source){if(self.disposed||gl.isContextLost())return;gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source);self.mapsLoaded++;}
        img.onload=function(){try{upload(img);}catch(error){upload(root.WaterMaps.canvas(kind));}};
        img.onerror=function(){if(!self.disposed)upload(root.WaterMaps.canvas(kind));};img.src='./'+file;
      }
      map(3,'water-normal.png',[128,128,255,255]); map(4,'water-foam.png',[0,128,0,255]);
      this.bedTexture=texture(5,null,false);
      this.underTexture=texture(6,null,false);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,1,1,0,gl.RGB,gl.UNSIGNED_BYTE,new Uint8Array([0,0,0]));
      this.textures=textures;
      ['uScene','uWave','uNoise','uNormal','uFoam','uBed','uUnder'].forEach(function(name,index){gl.uniform1i(self.uniforms[name],index);});
      gl.uniform2f(this.uniforms.uTexel,1/field.width,1/field.height);
      gl.uniform1f(this.uniforms.uBedLevel,root.WaterTerrain.elevation(.5,.5));
      gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);
      for(i=0;i<shaders.length;i++)gl.deleteShader(shaders[i]);
    } catch(error) {
      this.disposed=true;for(var j=0;j<shaders.length;j++)gl.deleteShader(shaders[j]);for(j=0;j<textures.length;j++)gl.deleteTexture(textures[j]);for(j=0;j<buffers.length;j++)gl.deleteBuffer(buffers[j]);if(program)gl.deleteProgram(program);throw error;
    }
  }
  Renderer.prototype.resize=function(width,height){
    var pixelBudget=this.low?620000:1200000;
    var dpr=Math.min(root.devicePixelRatio||1,this.low ? .85 : 1.25,Math.sqrt(pixelBudget/(width*height)));
    var gl=this.gl,size=root.WaterCore.bufferSize(width,height,dpr,this.low),aspect=width/height;
    this.canvas.width=size.width;this.canvas.height=size.height;gl.viewport(0,0,size.width,size.height);gl.uniform1f(this.uniforms.uAspect,aspect);gl.uniform2f(this.uniforms.uResolution,size.width,size.height);
    gl.activeTexture(gl.TEXTURE6);gl.bindTexture(gl.TEXTURE_2D,this.underTexture);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,size.width,size.height,0,gl.RGB,gl.UNSIGNED_BYTE,null);
    // Orthographic camera tilted 30 degrees from overhead; ground UVs still match touch coordinates.
    gl.uniformMatrix4fv(this.uniforms.uViewProjection,false,new Float32Array([1/aspect,0,0,0, 0,.5,-.17320508,0, 0,-.8660254,-.1,0, 0,0,0,1]));
    this.mesh=root.WaterCore.waterMesh(aspect,this.low);
    this.terrain=root.WaterTerrain.create(aspect,this.low);
    this.baseBed=root.WaterTerrain.bathymetry(this.terrain,aspect,this.low);
    if(this.dropSystem)this.dropSystem.attach(aspect,this.baseBed,this.terrain);
    this.refreshDrops();
    gl.bindBuffer(gl.ARRAY_BUFFER,this.ground);gl.bufferData(gl.ARRAY_BUFFER,this.terrain.ground,gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER,this.stones);gl.bufferData(gl.ARRAY_BUFFER,this.terrain.stones,gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER,this.shadows);gl.bufferData(gl.ARRAY_BUFFER,this.terrain.shadows,gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER,this.positions);gl.bufferData(gl.ARRAY_BUFFER,this.mesh.vertices,gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER,this.dynamics);gl.bufferData(gl.ARRAY_BUFFER,this.mesh.dynamics,gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,this.indices);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,this.mesh.indices,gl.STATIC_DRAW);
  };
  Renderer.prototype.refreshDrops=function(){
    var gl=this.gl,extra=this.dropSystem?this.dropSystem.geometry(true):null;
    this.bed=this.baseBed;
    if(extra&&extra.length){
      var all=new Float32Array(this.terrain.stones.length+extra.length);all.set(this.terrain.stones);all.set(extra,this.terrain.stones.length);
      this.bed=root.WaterTerrain.bathymetry({ground:this.terrain.ground,stones:all},this.field.aspect,this.low);
    }
    this.field.setBathymetry(this.bed);
    gl.activeTexture(gl.TEXTURE5);gl.bindTexture(gl.TEXTURE_2D,this.bedTexture);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,this.bed.width,this.bed.height,0,gl.RGBA,gl.UNSIGNED_BYTE,this.bed.pixels);
    this.fishDepthActive=false;
    gl.uniform2f(this.uniforms.uBedTexel,1/this.bed.width,1/this.bed.height);
  };
  Renderer.prototype.bindVertices=function(buffer){
    var gl=this.gl,a=this.attributes;gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.enableVertexAttribArray(a.position);gl.vertexAttribPointer(a.position,3,gl.FLOAT,false,20,0);gl.enableVertexAttribArray(a.uv);gl.vertexAttribPointer(a.uv,2,gl.FLOAT,false,20,12);
    gl.disableVertexAttribArray(a.normal);gl.vertexAttrib3f(a.normal,0,1,0);gl.disableVertexAttribArray(a.color);gl.vertexAttrib3f(a.color,1,1,1);
  };
  Renderer.prototype.drawSolid=function(buffer,count,pass){
    var gl=this.gl,a=this.attributes;gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.enableVertexAttribArray(a.position);gl.vertexAttribPointer(a.position,3,gl.FLOAT,false,44,0);
    gl.enableVertexAttribArray(a.uv);gl.vertexAttribPointer(a.uv,2,gl.FLOAT,false,44,12);
    gl.enableVertexAttribArray(a.normal);gl.vertexAttribPointer(a.normal,3,gl.FLOAT,false,44,20);
    gl.enableVertexAttribArray(a.color);gl.vertexAttribPointer(a.color,3,gl.FLOAT,false,44,32);
    gl.disableVertexAttribArray(a.dynamics);gl.vertexAttrib1f(a.dynamics,0);
    gl.uniform1f(this.uniforms.uPass,pass);gl.drawArrays(gl.TRIANGLES,0,count);
  };
  Renderer.prototype.draw=function(time,light){
    var gl=this.gl;gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,this.waveTexture);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,this.field.width,this.field.height,gl.RGBA,gl.UNSIGNED_BYTE,this.field.pack());
    if(this.dropSystem&&this.dropRevision!==this.dropSystem.revision){
      var rocks=this.dropSystem.geometry(false),shadows=this.dropSystem.shadows();this.dropCount=rocks.length/11;this.dropShadowCount=shadows.length/11;
      gl.bindBuffer(gl.ARRAY_BUFFER,this.dropped);gl.bufferData(gl.ARRAY_BUFFER,rocks,gl.DYNAMIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER,this.dropShadows);gl.bufferData(gl.ARRAY_BUFFER,shadows,gl.DYNAMIC_DRAW);this.dropRevision=this.dropSystem.revision;
    }
    gl.uniform1f(this.uniforms.uTime,time);gl.uniform1f(this.uniforms.uLight,light);gl.uniform1f(this.uniforms.uDetail,this.low?0:1);
    gl.disable(gl.BLEND);gl.depthMask(true);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    this.drawSolid(this.ground,this.terrain.ground.length/11,2);
    if(this.terrain.shadows.length){
      gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
      this.drawSolid(this.shadows,this.terrain.shadows.length/11,4);gl.disable(gl.BLEND);gl.depthMask(true);
    }
    if(this.terrain.stones.length)this.drawSolid(this.stones,this.terrain.stones.length/11,3);
    if(this.dropCount)this.drawSolid(this.dropped,this.dropCount,3);
    if(this.fishSystem){
      var fish=this.fishSystem.geometry(this.field);
      this.fishDepth=root.WaterTerrain.dynamicDepth(this.bed,fish,this.fishDepth);
      gl.bindBuffer(gl.ARRAY_BUFFER,this.fishBuffer);gl.bufferData(gl.ARRAY_BUFFER,fish,gl.DYNAMIC_DRAW);
      this.drawSolid(this.fishBuffer,fish.length/11,7);
      this.drawSolid(this.fishBuffer,fish.length/11,5);
    }
    if(this.fishSystem||this.fishDepthActive){
      gl.activeTexture(gl.TEXTURE5);gl.bindTexture(gl.TEXTURE_2D,this.bedTexture);
      var depth=this.fishDepth,first=this.fishSystem?depth.uploadFirst:depth.firstRow,last=this.fishSystem?depth.uploadLast:depth.lastRow;
      if(first<=last){
        var pixels=this.fishSystem?depth.pixels:this.bed.pixels, stride=this.bed.width*4;
        gl.texSubImage2D(gl.TEXTURE_2D,0,0,first,this.bed.width,last-first+1,gl.RGBA,gl.UNSIGNED_BYTE,pixels.subarray(first*stride,(last+1)*stride));
      }
    }
    this.fishDepthActive=!!this.fishSystem;
    // Snapshot the rendered underwater scene so the water surface refracts every
    // submerged object (bed, gravel, stones, fish, shadows) through one Snell pass.
    gl.activeTexture(gl.TEXTURE6);gl.bindTexture(gl.TEXTURE_2D,this.underTexture);
    gl.copyTexSubImage2D(gl.TEXTURE_2D,0,0,0,0,0,this.canvas.width,this.canvas.height);
    root.WaterCore.updateMesh(this.mesh,this.field);
    this.bindVertices(this.positions);gl.bindBuffer(gl.ARRAY_BUFFER,this.dynamics);gl.bufferSubData(gl.ARRAY_BUFFER,0,this.mesh.dynamics);gl.enableVertexAttribArray(this.attributes.dynamics);gl.vertexAttribPointer(this.attributes.dynamics,1,gl.FLOAT,false,4,0);
    gl.disable(gl.BLEND);gl.depthMask(false);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,this.indices);gl.uniform1f(this.uniforms.uPass,1);gl.drawElements(gl.TRIANGLES,this.mesh.indices.length,gl.UNSIGNED_SHORT,0);
    gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    if(this.dropShadowCount)this.drawSolid(this.dropShadows,this.dropShadowCount,4);
    if(this.boatSystem && this.boatSystem.items.length){
      var boatShadows=this.boatSystem.shadows(),boats=this.boatSystem.geometry();
      gl.bindBuffer(gl.ARRAY_BUFFER,this.boatShadows);gl.bufferData(gl.ARRAY_BUFFER,boatShadows,gl.DYNAMIC_DRAW);this.drawSolid(this.boatShadows,boatShadows.length/11,4);
      gl.depthMask(true);gl.disable(gl.BLEND);
      gl.bindBuffer(gl.ARRAY_BUFFER,this.boatBuffer);gl.bufferData(gl.ARRAY_BUFFER,boats,gl.DYNAMIC_DRAW);this.drawSolid(this.boatBuffer,boats.length/11,6);
    }
    gl.depthMask(true);gl.disable(gl.BLEND);
  };
  Renderer.prototype.destroy=function(){
    this.disposed=true;if(!this.gl||this.gl.isContextLost())return;
    for(var i=0;i<this.textures.length;i++)this.gl.deleteTexture(this.textures[i]);for(i=0;i<this.buffers.length;i++)this.gl.deleteBuffer(this.buffers[i]);this.gl.deleteProgram(this.program);
  };
  root.WaterRenderer=Renderer;
}(window));
