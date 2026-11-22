(function (root) {
  'use strict';
  var core = root.WaterCore;
  function elevation(u,v) {
    // A level submerged bed has no rim and lets resting stones stay at rest.
    return -.22;
  }
  function create(aspect) {
    var ground=[];
    function point(u,v){return [(u-.5)*aspect*2,elevation(u,v),(v-.5)*2/.8660254,u,v];}
    function triangle(a,b,c){
      var ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=c[0]-a[0],vy=c[1]-a[1],vz=c[2]-a[2];
      var nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx,len=Math.sqrt(nx*nx+ny*ny+nz*nz)||1;
      [a,b,c].forEach(function(p){ground.push(p[0],p[1],p[2],p[3],p[4],nx/len,ny/len,nz/len,1,1,1);});
    }
    // A level bed needs one plane. The overscan covers the tilted camera at every aspect.
    var a=point(-.08,-.08),b=point(1.08,-.08),c=point(-.08,1.08),d=point(1.08,1.08);
    triangle(a,c,b);triangle(b,c,d);
    return {ground:new Float32Array(ground),stones:new Float32Array(0),shadows:new Float32Array(0),rocks:[],blocks:function(){return false;}};
  }
  // Rasterize the same 3D triangles from above. Heights describe real geometry, not a shore-color proxy.
  function bathymetry(mesh,aspect,low) {
    var size=low?256:512,w=aspect<1?Math.max(128,Math.round(size*aspect)):size,h=aspect<1?size:Math.max(128,Math.round(size/aspect));
    var heights=new Float32Array(w*h),stone=new Uint8Array(w*h),distance=new Float32Array(w*h),pixels=new Uint8Array(w*h*4);
    heights.fill(-1);
    function raster(data,isStone) {
      for(var at=0;at<data.length;at+=33) {
        var ax=(data[at]/(aspect*2)+.5)*w-.5,ay=(data[at+2]*.4330127+.5)*h-.5;
        var bx=(data[at+11]/(aspect*2)+.5)*w-.5,by=(data[at+13]*.4330127+.5)*h-.5;
        var cx=(data[at+22]/(aspect*2)+.5)*w-.5,cy=(data[at+24]*.4330127+.5)*h-.5;
        var det=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy);if(Math.abs(det)<1e-9)continue;
        var x0=Math.max(0,Math.ceil(Math.min(ax,bx,cx))),x1=Math.min(w-1,Math.floor(Math.max(ax,bx,cx)));
        var y0=Math.max(0,Math.ceil(Math.min(ay,by,cy))),y1=Math.min(h-1,Math.floor(Math.max(ay,by,cy)));
        for(var y=y0;y<=y1;y++)for(var x=x0;x<=x1;x++) {
          var a=((by-cy)*(x-cx)+(cx-bx)*(y-cy))/det,b=((cy-ay)*(x-cx)+(ax-cx)*(y-cy))/det,c=1-a-b;
          if(a<-.00001||b<-.00001||c<-.00001)continue;
          var i=y*w+x,value=a*data[at+1]+b*data[at+12]+c*data[at+23];
          if(value>heights[i]){heights[i]=value;if(isStone)stone[i]=255;}
        }
      }
    }
    raster(mesh.ground,false);raster(mesh.stones,true);
    // A separable reconstruction filter smooths displayed depth without blurring collision heights.
    var visualRows=new Float32Array(w*h);
    for(var y=0;y<h;y++)for(var x=0;x<w;x++){
      var row=y*w;
      visualRows[row+x]=(heights[row+Math.max(0,x-2)]+4*heights[row+Math.max(0,x-1)]+6*heights[row+x]+4*heights[row+Math.min(w-1,x+1)]+heights[row+Math.min(w-1,x+2)])/16;
    }
    var sx=aspect*2/w,sy=2/(.8660254*h),diagonal=Math.sqrt(sx*sx+sy*sy);
    for(var i=0;i<heights.length;i++)distance[i]=heights[i]>=-.002?0:.25;
    for(var y=0;y<h;y++)for(var x=0;x<w;x++) {
      i=y*w+x;
      if(x)distance[i]=Math.min(distance[i],distance[i-1]+sx);
      if(y)distance[i]=Math.min(distance[i],distance[i-w]+sy);
      if(x&&y)distance[i]=Math.min(distance[i],distance[i-w-1]+diagonal);
      if(x<w-1&&y)distance[i]=Math.min(distance[i],distance[i-w+1]+diagonal);
    }
    for(y=h-1;y>=0;y--)for(x=w-1;x>=0;x--) {
      i=y*w+x;
      if(x<w-1)distance[i]=Math.min(distance[i],distance[i+1]+sx);
      if(y<h-1)distance[i]=Math.min(distance[i],distance[i+w]+sy);
      if(x<w-1&&y<h-1)distance[i]=Math.min(distance[i],distance[i+w+1]+diagonal);
      if(x&&y<h-1)distance[i]=Math.min(distance[i],distance[i+w-1]+diagonal);
      var visualHeight=(visualRows[Math.max(0,y-2)*w+x]+4*visualRows[Math.max(0,y-1)*w+x]+6*visualRows[i]+4*visualRows[Math.min(h-1,y+1)*w+x]+visualRows[Math.min(h-1,y+2)*w+x])/16;
      var code=Math.round(core.clamp((visualHeight+.3)/.6,0,1)*65535),p=i*4;
      pixels[p]=code>>8;pixels[p+1]=code&255;pixels[p+2]=Math.round(distance[i]/.25*255);pixels[p+3]=stone[i];
    }
    function sample(data,u,v) {
      var x=core.clamp(u*w-.5,0,w-1),y=core.clamp(v*h-.5,0,h-1),ix=Math.floor(x),iy=Math.floor(y),jx=Math.min(ix+1,w-1),jy=Math.min(iy+1,h-1),tx=x-ix,ty=y-iy;
      return (data[iy*w+ix]*(1-tx)+data[iy*w+jx]*tx)*(1-ty)+(data[jy*w+ix]*(1-tx)+data[jy*w+jx]*tx)*ty;
    }
    return {width:w,height:h,pixels:pixels,heights:heights,stone:stone,distance:distance,heightAt:function(u,v){return sample(heights,u,v);},distanceAt:function(u,v){return sample(distance,u,v);}};
  }
  // Composite animated geometry into the displayed water depth, retaining the solid bed for physics.
  function dynamicDepth(bed,vertices,reuse) {
    var w=bed.width,h=bed.height,count=w*h;
    var state=reuse&&reuse.width===w&&reuse.height===h?reuse:{width:w,height:h,heights:new Float32Array(count),rows:new Float32Array(count),pixels:new Uint8Array(count*4),firstRow:h,lastRow:-1};
    var heights=state.heights,pixels=state.pixels,rows=state.rows;
    var oldFirst=state.firstRow,oldLast=state.lastRow;
    if(oldFirst<=oldLast){
      var start=oldFirst*w,end=(oldLast+1)*w;
      heights.fill(0,start,end);rows.fill(0,start,end);
      if(state.bed===bed)pixels.set(bed.pixels.subarray(start*4,end*4),start*4);
    }
    if(state.bed!==bed){pixels.set(bed.pixels);state.bed=bed;}
    var minX=w,maxX=-1,minY=h,maxY=-1;
    for(var at=0;at<vertices.length;at+=33){
      var ax=vertices[at+3]*w-.5,ay=vertices[at+4]*h-.5,bx=vertices[at+14]*w-.5,by=vertices[at+15]*h-.5,cx=vertices[at+25]*w-.5,cy=vertices[at+26]*h-.5;
      var det=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy);if(Math.abs(det)<1e-9)continue;
      var x0=Math.max(0,Math.ceil(Math.min(ax,bx,cx))),x1=Math.min(w-1,Math.floor(Math.max(ax,bx,cx)));
      var y0=Math.max(0,Math.ceil(Math.min(ay,by,cy))),y1=Math.min(h-1,Math.floor(Math.max(ay,by,cy)));
      minX=Math.min(minX,x0);maxX=Math.max(maxX,x1);minY=Math.min(minY,y0);maxY=Math.max(maxY,y1);
      for(var y=y0;y<=y1;y++)for(var x=x0;x<=x1;x++){
        var a=((by-cy)*(x-cx)+(cx-bx)*(y-cy))/det,b=((cy-ay)*(x-cx)+(ax-cx)*(y-cy))/det,c=1-a-b;
        if(a<0||b<0||c<0)continue;
        var i=y*w+x,value=a*vertices[at+1]+b*vertices[at+12]+c*vertices[at+23];
        var p=i*4,base=(bed.pixels[p]*256+bed.pixels[p+1])/65535*.6-.3;
        heights[i]=Math.max(heights[i],value-base);
      }
    }
    // Separable coverage/height reconstruction avoids pixel steps on the moving silhouette.
    if(minX<=maxX&&minY<=maxY){
      minX=Math.max(0,minX-2);maxX=Math.min(w-1,maxX+2);minY=Math.max(0,minY-2);maxY=Math.min(h-1,maxY+2);
    }else{minY=h;maxY=-1;}
    state.firstRow=minY;state.lastRow=maxY;
    // Include the previous silhouettes so moving or disappearing fish leave no trail.
    state.uploadFirst=Math.min(oldFirst,minY);state.uploadLast=Math.max(oldLast,maxY);
    for(y=minY;y<=maxY;y++)for(x=minX;x<=maxX;x++){
      var row=y*w;
      rows[row+x]=(heights[row+Math.max(0,x-2)]+4*heights[row+Math.max(0,x-1)]+6*heights[row+x]+4*heights[row+Math.min(w-1,x+1)]+heights[row+Math.min(w-1,x+2)])/16;
    }
    for(y=minY;y<=maxY;y++)for(x=minX;x<=maxX;x++){
      var sum=(rows[Math.max(0,y-2)*w+x]+4*rows[Math.max(0,y-1)*w+x]+6*rows[y*w+x]+4*rows[Math.min(h-1,y+1)*w+x]+rows[Math.min(h-1,y+2)*w+x])/16;
      if(sum===0)continue;
      p=(y*w+x)*4;var original=(bed.pixels[p]*256+bed.pixels[p+1])/65535*.6-.3;
      var code=Math.round(core.clamp((original+sum+.3)/.6,0,1)*65535);
      pixels[p]=code>>8;pixels[p+1]=code&255;
    }
    return state;
  }
  root.WaterTerrain={create:create,elevation:elevation,bathymetry:bathymetry,dynamicDepth:dynamicDepth};
  if(typeof module!=='undefined'&&module.exports)module.exports=root.WaterTerrain;
}(typeof window!=='undefined'?window:global));
