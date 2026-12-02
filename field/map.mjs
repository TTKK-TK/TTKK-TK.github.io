const stops = [[0,[71,108,89]], [20,[111,145,101]], [45,[156,172,111]], [70,[193,195,132]], [100,[230,225,168]]];

function interpolatedColor(z) {
  const upper = Math.max(1, stops.findIndex(([value]) => value >= z));
  const [lo, a] = stops[upper-1], [hi, b] = stops[upper], t = (z-lo)/(hi-lo);
  return a.map((v,i) => v+(b[i]-v)*t);
}

// A shaded continuous surface with interpolated triangular contour lines.
// Raster cells and the SVG route use the same cell-center coordinates.
export function paintTerrain(canvas, model) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const {width:w,height:h,elevation:z} = model;
  const size = 760;
  canvas.width = size; canvas.height = size;
  const raster = ctx.createImageData(size,size);
  const shades = Array.from({length:1001}, (_,i)=>interpolatedColor(i/10));
  const lighting=Float64Array.from(z,(_,i)=>{
    const x=i%w,y=Math.floor(i/w),left=Math.max(0,x-1),right=Math.min(w-1,x+1);
    const up=Math.max(0,y-1),down=Math.min(h-1,y+1);
    const slopeX=(z[y*w+right]-z[y*w+left])/Math.max(1,right-left);
    const slopeY=(z[down*w+x]-z[up*w+x])/Math.max(1,down-up);
    return 0.97+0.28*Math.tanh((slopeX*0.62+slopeY*0.76)*0.27);
  });
  for (let py=0;py<size;py++) {
    const fy = Math.min(h-1,Math.max(0,(py+0.5)*h/size-0.5));
    const y0 = Math.floor(fy), y1 = Math.min(h-1,y0+1), y = fy-y0;
    for (let px=0;px<size;px++) {
      const fx = Math.min(w-1,Math.max(0,(px+0.5)*w/size-0.5));
      const x0 = Math.floor(fx), x1 = Math.min(w-1,x0+1), x = fx-x0;
      const a=z[y0*w+x0], b=z[y0*w+x1], c=z[y1*w+x1], d=z[y1*w+x0];
      const top=a+(b-a)*x, bottom=d+(c-d)*x;
      const level=top+(bottom-top)*y;
      const north=lighting[y0*w+x0]*(1-x)+lighting[y0*w+x1]*x;
      const south=lighting[y1*w+x0]*(1-x)+lighting[y1*w+x1]*x;
      const illumination=north+(south-north)*y;
      const rgb=shades[Math.max(0,Math.min(1000,Math.round(level*10)))], offset=4*(py*size+px);
      for(let n=0;n<3;n++) raster.data[offset+n]=Math.round(rgb[n]*illumination);
      raster.data[offset+3]=255;
    }
  }
  ctx.putImageData(raster,0,0);
  ctx.save(); ctx.scale(size/w,size/h);
  function triangle(path,a,b,c,level) {
    const aboveA=z[a]>=level, aboveB=z[b]>=level, aboveC=z[c]>=level;
    if(aboveA===aboveB && aboveB===aboveC) return;
    let first=true;
    function intersect(p,q) {
      const t=(level-z[p])/(z[q]-z[p]), px=p%w,py=Math.floor(p/w);
      const x=0.5+px+t*(q%w-px),y=0.5+py+t*(Math.floor(q/w)-py);
      if(first)path.moveTo(x,y);else path.lineTo(x,y);
      first=false;
    }
    if(aboveA!==aboveB)intersect(a,b);
    if(aboveB!==aboveC)intersect(b,c);
    if(aboveC!==aboveA)intersect(c,a);
  }
  for(let level=2.5;level<100;level+=2.5) {
    const path=new Path2D();
    for(let y=0;y<h-1;y++) for(let x=0;x<w-1;x++) {
      const a=y*w+x, b=a+1, d=a+w, c=d+1;
      if((x+y)%2){triangle(path,a,b,d,level);triangle(path,b,c,d,level);}
      else{triangle(path,a,b,c,level);triangle(path,a,c,d,level);}
    }
    const major=level%10===0;
    ctx.strokeStyle=major?'rgba(37,63,35,.65)':'rgba(54,78,42,.39)';
    ctx.lineWidth=major?.105:.06;ctx.stroke(path);
  }
  ctx.strokeStyle='rgba(245,246,204,.24)';ctx.lineWidth=.065;
  ctx.beginPath();
  for(let v=10.5;v<w;v+=10){ctx.moveTo(v,0);ctx.lineTo(v,h);}
  for(let v=10.5;v<h;v+=10){ctx.moveTo(0,v);ctx.lineTo(w,v);}
  ctx.stroke();ctx.restore();
}

export function routePath(cells,width) {
  return cells.map((i,p)=>(p?'L':'M')+(i%width+0.5)+' '+(Math.floor(i/width)+0.5)).join(' ');
}

export function catchmentPath(model,outlet) {
  // Merge adjoining cells along each row. Only the selected footprint is drawn.
  let path='';
  for(let y=0;y<model.height;y++){
    let x=0;
    while(x<model.width) {
      if(model.outlet[y*model.width+x]!==outlet){x++;continue;}
      const start=x++;
      while(x<model.width && model.outlet[y*model.width+x]===outlet)x++;
      path+='M'+start+' '+y+'h'+(x-start)+'v1h-'+(x-start)+'z';
    }
  }
  return path;
}
