(function (root) {
  'use strict';
  var core = root.WaterCore;
  function makeScene(aspect) {
    // This canvas supplies only the submerged sand texture. Water is a lit,
    // displaced WebGL mesh, with the same bed used by depth and physics.
    var canvas=document.createElement('canvas');
    canvas.width=aspect>=1?1024:Math.max(256,Math.round(1024*aspect));
    canvas.height=aspect>=1?Math.max(256,Math.round(1024/aspect)):1024;
    var ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
    var data=ctx.createImageData(w,h),random=core.seededRandom(73283);
    for(var y=0;y<h;y++)for(var x=0;x<w;x++){
      var u=x/w,v=y/h,p=(y*w+x)*4;
      var along=u*aspect;
      var bend=Math.sin(along*11+v*5)*.6+Math.cos(v*8-along*4)*.4;
      var sunlight=.56-.72*u+.28*v+.16*bend+.060*Math.sin(v*21+along*13);
      // Warm sand in sun and blue-green sand under reflected sky. Feather the
      // shoal transition and retain layered current ripples beneath the clear water.
      var pool=core.clamp(sunlight*3.2+.34,0,1);
      var shoal=core.clamp((sunlight+.06*Math.sin(v*33+along*17+bend)-.27)*14,0,1);
      var mark=Math.cos(v*76+along*26+bend*4.3);
      var subMark=Math.sin(v*42-along*18+bend*2.4);
      var rippleTone=9*core.clamp((mark-.48)*2.5,0,1)*pool+4*subMark*(.35+.65*pool);
      var grain=(random()-.5)*4+rippleTone;
      data.data[p]=58+pool*115+shoal*47+grain;data.data[p+1]=167+pool*54+shoal*18+grain;
      data.data[p+2]=190+pool*9-shoal*12+grain;data.data[p+3]=255;
    }
    ctx.putImageData(data,0,0);
    // Small patches of river gravel embedded in the sand give the eye a stationary
    // depth cue while refracted light and ripples move across them.
    var unit=h/844;
    var tones=['rgba(49,106,118,.34)','rgba(72,118,116,.32)','rgba(114,124,104,.30)'];
    for(var patch=0;patch<Math.ceil(18*aspect);patch++){
      var cx=random()*w,cy=random()*h,stones=5+Math.floor(random()*8);
      for(var j=0;j<stones;j++){
        var px=cx+(random()+random()-1)*44*unit,py=cy+(random()+random()-1)*17*unit;
        var radius=(.9+random()*3.6)*unit,tilt=(random()-.5)*.7;
        ctx.save();
        ctx.translate(px,py);ctx.rotate(tilt);
        ctx.fillStyle='rgba(34,82,95,.22)';
        ctx.beginPath();ctx.ellipse(radius*.18,radius*.22,radius*1.04,radius*.68,0,0,Math.PI*2);ctx.fill();
        ctx.fillStyle=tones[(patch+j)%tones.length];
        ctx.beginPath();ctx.moveTo(-radius,0);ctx.quadraticCurveTo(-radius*.1,-radius*.88,radius,-radius*.08);
        ctx.quadraticCurveTo(radius*.34,radius*.68,-radius,0);ctx.fill();
        ctx.fillStyle='rgba(241,234,192,.58)';
        ctx.beginPath();ctx.ellipse(-radius*.22,-radius*.24,radius*.48,Math.max(.5,radius*.16),-.15,0,Math.PI*2);ctx.fill();
        ctx.restore();
      }
    }
    return canvas;
  }
  var noiseCanvas = null;
  function makeNoise() {
    if (noiseCanvas) return noiseCanvas;
    var size=256,random=core.seededRandom(57812);
    noiseCanvas=document.createElement('canvas');noiseCanvas.width=noiseCanvas.height=size;
    var ctx=noiseCanvas.getContext('2d');
    ctx.fillStyle='#000';ctx.fillRect(0,0,size,size);ctx.fillStyle='#fff';
    // Tapered calligraphic strokes form a seamless mask. Wrap their tips across
    // tile edges and leave quiet water between groups of reflected light.
    function stroke(x,y,length,thickness,bend) {
      ctx.beginPath();ctx.moveTo(x,y);
      ctx.bezierCurveTo(x+length*.34,y+bend-thickness,x+length*.68,y+bend+thickness*.1,x+length,y-thickness*.3);
      ctx.bezierCurveTo(x+length*.61,y+bend+thickness,x+length*.28,y+bend+thickness*.2,x,y);
      ctx.fill();
    }
    for(var i=0;i<21;i++){
      var x=random()*size,y=random()*size,length=5+random()*19,thickness=.55+random()*1.15,bend=(random()-.47)*3.4;
      for(var ty=-1;ty<=1;ty++)for(var tx=-1;tx<=1;tx++){
        var px=x+tx*size,py=y+ty*size;
        stroke(px,py,length,thickness,bend);
        if(i%3===0)stroke(px+length*.68,py+3.2,length*.51,thickness*.66,-bend*.6);
      }
    }
    var image=ctx.getImageData(0,0,size,size),tau=2*Math.PI;
    for(var row=0;row<size;row++)for(var col=0;col<size;col++){
      var u=col*tau/size,v=row*tau/size,at=(row*size+col)*4;
      image.data[at+1]=127+58*Math.sin(3*u+v)+47*Math.cos(2*v-u);
      image.data[at+2]=127+58*Math.sin(u+v+.75*Math.sin(2*v))+38*Math.cos(2*u-v)+20*Math.sin(u+3*v);
    }
    ctx.putImageData(image,0,0);
    return noiseCanvas;
  }
  root.WaterScene = { create: makeScene, createNoise: makeNoise };
}(window));
