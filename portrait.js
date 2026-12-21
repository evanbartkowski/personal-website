import {createPortraitGeometry} from './portrait-geometry.js';
export {createPortraitGeometry} from './portrait-geometry.js';

// Fine spatial filaments over a transparent canvas: only derived geometry is
// public. This renderer needs no WebGL, face service, camera, or model runtime.
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const lerp=(a,b,t)=>a+(b-a)*t;
const mix=(a,b,t)=>a.map((v,i)=>Math.round(lerp(v,b[i],t)));
const ink=(color,alpha)=>`rgba(${color},${clamp(alpha,0,1)})`;
const phosphor=hue=>{const a=.76*Math.min(.66,1-.66);return [0,8,4].map(n=>{const k=(n+hue*12)%12;return Math.round(255*(.66-a*Math.max(-1,Math.min(k-3,9-k,1))));});};

export function mountPortrait(host) {
  if(!host)return()=>{};
  const lifetime=new AbortController(),on=(target,type,callback)=>target.addEventListener(type,callback,{signal:lifetime.signal});
  const motion=matchMedia('(prefers-reduced-motion: reduce)'),canvas=document.createElement('canvas');
  // Sample once and listen for changes, so a frame can't consume a pending media change.
  let reduceMotion=motion.matches;
  canvas.className='portrait-canvas';canvas.setAttribute('aria-hidden','true');
  const context=canvas.getContext('2d',{alpha:true});if(!context)return()=>{};
  host.append(canvas);host.dataset.renderer='perspective-3d';
  let geometry,projected=[],active=true,visible=true,rendererLost=false,frame=0,last=0,elapsed=0,width=0,height=0,ratio=1;
  let targetYaw=-.075,targetPitch=-.018,targetRoll=0,yaw=-.075,pitch=-.018,roll=0,yawVelocity=0,pitchVelocity=0,rollVelocity=0;
  let cursorX=0,cursorY=0,targetCursorX=0,targetCursorY=0,gazeX=0,gazeY=0,targetGazeX=0,targetGazeY=0;
  let thinkingBlend=0,responseBlend=0;
  let spectrumStops;
  let palette={line:[132,155,171],light:[184,206,219],cool:[136,184,208],energy:[119,175,199],iris:[181,200,244]};
  const activityState=()=>{const state=['thinking','responding','error'].includes(host.dataset.aiState)?host.dataset.aiState:'idle';host.dataset.activityState=state;return state;};
  function readPalette(){
    const style=getComputedStyle(host),swatch=document.createElement('span');swatch.style.color=style.getPropertyValue('--green').trim()||'#849bab';host.append(swatch);
    const raw=getComputedStyle(swatch).color.match(/[\d.]+/g)?.slice(0,3).map(Number)||[132,155,171];swatch.remove();
    // Let explicit accent settings tint the full spectrum.
    const tint=Math.max(...raw)-Math.min(...raw)>60 ? .72 : .08;
    spectrumStops=[[41,245,255],[59,137,255],[169,107,255],[255,78,188],[255,151,105]].map(rgb=>mix(rgb,raw,tint));
    palette={line:mix(raw,[138,181,208],.26),light:mix(raw,[215,233,247],.53),cool:mix(raw,[117,175,235],.51),energy:mix(raw,[131,197,242],.60),iris:mix(raw,[190,195,255],.80)};
  }
  let hostRect=null;
  function resize(){
    if(!active)return;hostRect=host.getBoundingClientRect();width=hostRect.width;height=hostRect.height;ratio=Math.min(devicePixelRatio||1,2);
    canvas.width=Math.max(1,Math.round(width*ratio));canvas.height=Math.max(1,Math.round(height*ratio));render();
  }
  // Layered contours of a rippling membrane. Adjacent rows share the
  // same wave fronts, so the points travel with the surface as it folds.
  function paintNeuralField(scale,light,t,activity,dim){
    const cx=width/2-(reduceMotion?0:yaw*scale*.12),cy=height*.5-scale*.17;
    const small=width<220,rows=small?21:34,steps=small?104:164;
    const radius=scale*1.11,unit=Math.min(1,width/260);
    const nodes=[],mesh=new Path2D(),dust=new Path2D(),glints=new Path2D();
    const tau=2*Math.PI;
    context.save();
    context.translate(cx,cy);
    context.strokeStyle=context.fillStyle=light;
    const lastX=new Float32Array(steps),lastY=new Float32Array(steps);
    for(let row=0;row<=rows;row++){
      const u=row/rows,depth=Math.sin(Math.PI*u),phase=u*3.3+t*.48;
      const curve=new Path2D();
      for(let i=0;i<steps;i++){
        const a=i*tau/steps;
        const wave=.085*Math.sin(3*a-phase)+.045*Math.cos(7*a+phase*1.6)+.026*Math.sin(11*a-2*t+u*6);
        const r=radius*(.70+.29*depth+wave*(.68+u*.66)+activity*.04*Math.sin(5*a+t*3));
        const x=Math.cos(a)*r,y=Math.sin(a)*r*1.13-scale*.09*Math.cos(a*2+phase);
        if(i===0)curve.moveTo(x,y);else curve.lineTo(x,y);
        if(row && !(i%3)){mesh.moveTo(lastX[i],lastY[i]);mesh.lineTo(x,y)}
        lastX[i]=x;lastY[i]=y;
        const d=unit*(.65+.65*depth);
        if((i+row)%2===0)dust.rect(x-d/2,y-d/2,d,d);
        if(row%5===0 && (i+row)%7===0)glints.rect(x-unit,y-unit,unit*2,unit*2);
      }
      curve.closePath();
      context.lineWidth=unit*.62;
      context.globalAlpha=dim*(.06+.26*depth**3);
      context.stroke(curve);
      if(row%5===2){
        context.lineWidth=scale*.115;
        context.globalAlpha=dim*.045;
        context.stroke(curve);
      }
    }
    context.lineWidth=.42*unit;
    context.globalAlpha=.17*dim;context.stroke(mesh);
    context.globalAlpha=.56*dim;context.fill(dust);
    context.globalAlpha=.8*dim;context.fill(glints);

    // Moving synapses exchange pulses only with their nearest neighbours.
    const count=small?48:84;
    for(let i=0;i<count;i++){
      const a=i*2.39996+t*(.08+.06*Math.sin(i*7));
      const r=radius*(.93+.19*Math.cos(i*13+t*.57)+.06*Math.sin(5*a-t));
      const x=r*Math.cos(a),y=r*Math.sin(a)*1.1;
      nodes.push({x,y});
      const size=(1.15+Math.sin(i+t*1.5)**6*1.6)*unit;
      context.globalAlpha=dim*.93;
      context.fillRect(x-size/2,y-size/2,size,size);
      context.globalAlpha=dim*.10;
      context.beginPath();context.arc(x,y,size*1.6,0,tau);context.fill();
    }
    const reach=radius*(small?.39:.32);
    for(let i=0;i<count;i++){
      const a=nodes[i];
      for(let j=0;j<i;j++){
        const b=nodes[j],dx=b.x-a.x,dy=b.y-a.y;
        const proximity=1-(dx*dx+dy*dy)/(reach*reach);
        if(proximity<=0)continue;
        context.globalAlpha=dim*proximity*.62;
        context.lineWidth=.75*unit;
        context.beginPath();context.moveTo(a.x,a.y);context.lineTo(b.x,b.y);context.stroke();
        const u=(t*.56+i*.33+j*.13)%1;
        context.globalAlpha=dim*proximity*Math.sin(u*Math.PI);
        context.fillRect(a.x+dx*u-unit,a.y+dy*u-unit,2*unit,2*unit);
      }
    }
    if(activity>.005){
      context.globalAlpha=.42*activity*dim;
      context.lineWidth=unit;
      for(const side of [-1,1]){
        context.beginPath();
        context.ellipse(0,0,radius*1.17,radius*.82,side*.78,side*t,side*t+3.7);
        context.stroke();
      }
    }
    context.restore();
  }
  function paintSignal(scale,light,t,activity,dim){
    if(activity<.005)return;
    context.save();
    context.strokeStyle=light;
    context.lineWidth=.78;
    for(let i=0;i<18;i++){
      const k=i/17;
      context.globalAlpha=(.12+.22*Math.sin(k*Math.PI))*activity*dim;
      context.beginPath();
      for(let j=0;j<=86;j++){
        const u=j/86;
        const wave=Math.sin(15*u-t*5+k*2.6)+.53*Math.sin(25*u+t*3-k*4);
        const y=height*.5+scale*(.85+wave*Math.sin(Math.PI*u)*(.08+responseBlend*.10));
        context.lineTo(width*(.04+.92*u),y);
      }
      context.stroke();
    }
    context.restore();
  }
  function shapePoint({kind,zone,energy,hidden,p:[rawX,rawY,rawZ]}){
    // Taper the jaw and lift the outer corners of the eyes in model space.
    const jaw=clamp((.10-rawY)*.91,0,1);
    const bridge=Math.exp(-rawX*rawX*14-((rawY+.07)**2)*10);
    let x=rawX*(.91-.24*jaw-.24*bridge),y=rawY-geometry.centerY,z=rawZ*(1-.21*bridge);
    if(kind==='optic'||kind==='iris'){
      const outer=Math.abs(rawX)-.46;
      y+=outer*.035-(rawY-.45)*.26+outer*outer*.56-.035;
      x+=Math.sign(x)*outer*.21;
    }
    if(kind==='mouth'){
      const u=Math.abs(rawX)/.33;
      y+=(rawY+.55)*1.18+.036*u*u+.009*Math.sin(u*Math.PI*2);
      x*=1.16;
    }
    const baseFade=kind==='shoulder'?clamp((rawY-geometry.minY)/.72,0,1)*.14:kind==='fragment'?.42:kind==='skull'?.09:kind==='iris'||kind==='optic'?1:.88;
    const soften=kind==='face' ? 1-.86*bridge-.67*Math.exp(-((rawY+.55)**2)*56-rawX*rawX*8) : 1;
    return {kind,zone,energy,hidden,rawX,rawY,origin:[x,y,z],baseFade:baseFade*soften};
  }
  function render(){
    if(!geometry||!width||!height||!active)return;
    context.setTransform(ratio,0,0,ratio,0,0);context.clearRect(0,0,width,height);
    const scale=Math.min(width/2.85,height/(geometry.height*1.04)),detailScale=Math.min(1,width/230);
    const aiState=activityState(),thinking=aiState==='thinking',responding=aiState==='responding',staticMotion=reduceMotion,chatOpen=host.dataset.chatOpen==='true';
    if(staticMotion){thinkingBlend=thinking?1:0;responseBlend=responding?1:0;}
    const dim=chatOpen?.30:1,colors={};
    for(const [name,rgb]of Object.entries(palette))colors[name]=(chatOpen?mix(rgb,name==='iris'?[190,150,247]:name==='energy'?[128,161,249]:[133,147,222],name==='iris'?.48:.44):rgb).join(',');
    const spectrum=phosphor(staticMotion?.56:(elapsed*.105)%1);
    colors.iris=mix(colors.iris.split(',').map(Number),spectrum,responseBlend*.94).join(',');
    colors.optic=mix(colors.energy.split(',').map(Number),phosphor(staticMotion?.60:(elapsed*.105+.085)%1),responseBlend*.91).join(',');
    const eyePulse=staticMotion?(thinking?1.22:responding?1.12:1):.98+.025*Math.sin(elapsed*1.15)+thinkingBlend*(.13+.08*Math.sin(elapsed*4.2))+responseBlend*(.12+.07*Math.sin(elapsed*5.8));
    const speech=responding?(staticMotion?.82:.44+.32*Math.sin(elapsed*13)**2+.24*Math.sin(elapsed*5.3)**2):0;
    const sweep=staticMotion?(thinking?.46:-10):(elapsed*(thinking?.32:.055)%1.50)-.25;
    const turn=staticMotion?-.075:yaw+Math.sin(elapsed*.53)*.009;
    const tilt=staticMotion?-.018:pitch+Math.sin(elapsed*.71)*.005;
    const bank=staticMotion?0:roll+Math.sin(elapsed*.39)*.005;
    const sy=Math.sin(turn),cy=Math.cos(turn),sx=Math.sin(tilt),cx=Math.cos(tilt),sr=Math.sin(bank),cr=Math.cos(bank);
    const breathing=staticMotion?0:Math.sin(elapsed*1.03)*.010;
    for(let index=0;index<geometry.points.length;index++){
      const p=projected[index],{kind,zone,rawX,rawY}=p;
      let [x,y,z]=p.origin;
      if(kind==='shoulder'||kind==='fragment'){
        x+=.11*Math.sin(4*rawY+(staticMotion?0:elapsed)*.74+rawX*3);
      }
      if(!staticMotion){
        // Cursor gravity gently bends the nearby lattice, independently of the
        // head's inertial rotation. Tiny phase offsets avoid a rigid mask feel.
        const distance=(rawX-cursorX)**2+(rawY-cursorY)**2,influence=Math.exp(-distance*2.2),wave=Math.sin(elapsed*1.65+rawY*3.8+rawX*2.1);
        x+=(cursorX-rawX)*influence*.020;
        y+=(cursorY-rawY)*influence*.012+breathing*(kind==='shoulder'?.65:1);
        z+=influence*(.012+wave*.009)+Math.sin(elapsed*.8+rawY*2.8)*.004;
        if(kind==='fragment'){x+=Math.sin(elapsed*.6+index)*.017;y+=Math.cos(elapsed*.47+index*.3)*.024;}
        if(kind==='iris'){x+=gazeX*.021;y-=gazeY*.011;}
        if(responding&&zone==='mouth'){y-=(1-Math.abs(rawX)/.45)*speech*.009;z+=speech*.007;}
      }
      const rx=x*cy+z*sy,rz=z*cy-x*sy,ry=y*cx-rz*sx,depth=rz*cx+y*sx;
      const bx=rx*cr-ry*sr,by=rx*sr+ry*cr,perspective=5.5/(5.5-depth);
      // Back-of-head triangles stay legible at a turn and disappear softly
      // through the facial surface when seen from the front.
      const depthFade=clamp(.48+(depth+.55)*.58,.12,1);
      p.x=width/2+bx*scale*perspective;p.y=height/2-by*scale*perspective;p.z=depth;p.fade=p.baseFade*depthFade;
    }
    const t=staticMotion?0:elapsed;
    const activity=clamp(thinkingBlend+responseBlend,0,1);
    const angle=.62+.37*Math.sin(t*.55);
    function spectrumAt(x,y){
      const dx=Math.cos(angle)*scale*1.3,dy=Math.sin(angle)*scale*1.3;
      const gradient=context.createLinearGradient(x-dx,y-dy,x+dx,y+dy);
      spectrumStops.forEach((color,i)=>gradient.addColorStop(i/4+(i===0||i===4?0:.09*Math.sin(t*.83+i)),ink(color,1)));
      return gradient;
    }
    const light=spectrumAt(width*.5,height*.5-scale*.17);
    context.globalCompositeOperation='lighter';
    // The first two circles are always the projected optical centers (468 and
    // 473). Soft radial light stays inside the filaments, never a solid eye.
    for(const center of [468,473]){
      const p=projected[center],radius=scale*.18,glow=context.createRadialGradient(p.x,p.y,0,p.x,p.y,radius);
      glow.addColorStop(0,ink(colors.iris,.75*eyePulse*dim));glow.addColorStop(.30,ink(colors.optic,.24*eyePulse*dim));glow.addColorStop(1,ink(colors.iris,0));
      context.fillStyle=glow;context.beginPath();context.arc(p.x,p.y,radius,0,Math.PI*2);context.fill();
    }
    paintNeuralField(scale,spectrumAt(0,0),t,activity,dim);
    // Tapered sweeps extend the two eyelids as the head turns.
    context.fillStyle=light;
    context.globalAlpha=.86*dim;
    for(const [center,side] of [[468,-1],[473,1]]){
      const eye=projected[center],s=scale*side;
      context.beginPath();
      context.moveTo(eye.x-.19*s,eye.y);
      context.bezierCurveTo(eye.x+.02*s,eye.y-.105*scale,eye.x+.17*s,eye.y-.006*scale,eye.x+.30*s,eye.y-.095*scale);
      context.bezierCurveTo(eye.x+.18*s,eye.y+.01*scale,eye.x+.06*s,eye.y-.08*scale,eye.x-.19*s,eye.y);
      context.fill();
    }
    // Thousands of short filaments share a few color/opacity buckets. Batching
    // avoids thousands of expensive canvas stroke calls for each frame.
    const edgeBatches=new Map();
    for(const edge of geometry.edges){
      const a=projected[edge.a],b=projected[edge.b],iris=edge.kind==='iris',optic=edge.kind==='optic',feature=edge.kind==='feature'||edge.kind==='silhouette'||optic||edge.kind==='mouth';
      const scan=thinking?Math.max(0,1-Math.abs((a.y+b.y)/2/height-sweep)/.075):0;
      const neural=thinking&&(a.zone==='circuit'||b.zone==='circuit');
      let alpha=iris?.65*eyePulse:optic?.57*eyePulse:edge.kind==='mouth'?.78:edge.kind==='feature'?.46:edge.kind==='silhouette'?.52:edge.kind==='fragment'?.35:edge.kind==='shoulder'?.12:.22;
      if(thinking)alpha+=scan*(feature?.32:.21)+(neural?(staticMotion?.12:.06+.08*Math.sin(elapsed*3.7+a.rawY*5)**2):0);
      if(responding&&(edge.zone==='mouth'||a.zone==='mouth'&&b.zone==='mouth'))alpha+=speech*.30;
      const caustic=Math.sin(a.rawY*5+a.x/scale*1.8-t*1.6)**8;
      if(!feature&&!iris)alpha*=.46+caustic*.97;
      alpha*=Math.min(a.fade,b.fade)*dim;
      const color=iris?'iris':optic?'optic':responding&&edge.zone==='mouth'?'energy':neural||scan>.25?'energy':feature?'light':'line';
      const opacity=clamp(Math.round(alpha*28),1,27),key=`${color}:${opacity}:${iris?2:feature?1:0}`;
      let batch=edgeBatches.get(key);if(!batch){batch={color,opacity:opacity/28,lineWidth:(iris?.78:optic?1.16:feature?.80:.44)*detailScale,segments:[]};edgeBatches.set(key,batch);}
      batch.segments.push(a,b);
    }
    for(const batch of edgeBatches.values()){
      context.globalAlpha=batch.opacity;context.strokeStyle=batch.color==='line'?light:ink(colors[batch.color],1);context.lineWidth=batch.lineWidth;context.beginPath();
      for(let i=0;i<batch.segments.length;i+=2){const a=batch.segments[i],b=batch.segments[i+1];context.moveTo(a.x,a.y);context.lineTo(b.x,b.y);}context.stroke();
    }
    const dotBatches=new Map();
    for(let index=0;index<projected.length;index++){
      const p=projected[index],iris=p.kind==='iris',scan=thinking?Math.max(0,1-Math.abs(p.y/height-sweep)/.055):0;
      if(p.hidden||p.kind==='mouth'||p.kind==='optic'||iris&&p.energy<.75)continue;
      let alpha=(.32+p.energy*.55+scan*.38)*p.fade*dim;
      if(iris)alpha=.78*eyePulse*dim;
      if(responding&&p.zone==='mouth')alpha+=speech*.20*dim;
      const color=iris?'iris':scan>.25?'energy':index%9===0?'cool':'light',opacity=clamp(Math.round(alpha*20),1,19),key=`${color}:${opacity}:${iris?1:0}`;
      let batch=dotBatches.get(key);if(!batch){batch={color,opacity:opacity/20,radius:(iris?.69:.49+p.energy*.30)*detailScale,points:[]};dotBatches.set(key,batch);}batch.points.push(p);
    }
    for(const batch of dotBatches.values()){
      context.globalAlpha=batch.opacity;context.fillStyle=batch.color==='light'?light:ink(colors[batch.color],1);context.beginPath();
      for(const p of batch.points){context.moveTo(p.x+batch.radius,p.y);context.arc(p.x,p.y,batch.radius,0,Math.PI*2);}context.fill();
    }
    context.globalAlpha=1;
    paintSignal(scale,light,t,activity,chatOpen?.58:1);
    context.globalCompositeOperation='source-over';
  }
  function tick(now){
    frame=0;if(!active||!visible||document.hidden||reduceMotion||!geometry)return;
    const dt=last?Math.min((now-last)/1000,.040):0;last=now;elapsed+=dt;
    const aiState=activityState(),attack=1-Math.exp(-dt*5.8),decay=1-Math.exp(-dt*3.5);
    thinkingBlend=lerp(thinkingBlend,aiState==='thinking'?1:0,aiState==='thinking'?attack:decay);
    responseBlend=lerp(responseBlend,aiState==='responding'?1:0,aiState==='responding'?attack:decay);
    // Critically damped springs give acceleration, a tiny follow-through and a
    // soft return. Gaze settles faster than the anatomical head movement.
    yawVelocity+=((targetYaw-yaw)*43-yawVelocity*10.8)*dt;yaw+=yawVelocity*dt;
    pitchVelocity+=((targetPitch-pitch)*42-pitchVelocity*11.2)*dt;pitch+=pitchVelocity*dt;
    rollVelocity+=((targetRoll-roll)*30-rollVelocity*8.9)*dt;roll+=rollVelocity*dt;
    const smoothing=1-Math.exp(-dt*4.7),eyeSmoothing=1-Math.exp(-dt*8);
    cursorX=lerp(cursorX,targetCursorX,smoothing);cursorY=lerp(cursorY,targetCursorY,smoothing);
    gazeX=lerp(gazeX,targetGazeX,eyeSmoothing);gazeY=lerp(gazeY,targetGazeY,eyeSmoothing);
    render();frame=requestAnimationFrame(tick);
  }
  function sync(){
    cancelAnimationFrame(frame);frame=0;last=0;const paused=!geometry||!visible||document.hidden||reduceMotion;
    host.dataset.motionState=paused?'paused':'running';if(geometry&&!document.hidden&&visible)render();if(geometry&&!paused)frame=requestAnimationFrame(tick);
  }
  on(canvas,'contextlost',event=>{event.preventDefault();rendererLost=true;geometry=undefined;host.dataset.state='fallback';sync();canvas.remove();});
  on(window,'scroll',()=>{hostRect=null;},{passive:true});
  on(window,'pointermove',event=>{
    if(event.pointerType==='touch'||reduceMotion||!visible)return;
    const nx=event.clientX/innerWidth-.5,ny=event.clientY/innerHeight-.5;
    if(!hostRect)hostRect=host.getBoundingClientRect();
    targetYaw=clamp(nx*.60,-.30,.30);targetPitch=clamp(ny*.24,-.12,.12);targetRoll=-nx*.034;
    targetGazeX=clamp(nx*2,-1,1);targetGazeY=clamp(ny*2,-1,1);
    targetCursorX=clamp((event.clientX-(hostRect.left+hostRect.width/2))/Math.max(1,hostRect.width)*2.85,-2,2);
    targetCursorY=clamp(-(event.clientY-(hostRect.top+hostRect.height/2))/Math.max(1,hostRect.height)*(geometry?.height??3.34)+(geometry?.centerY??-.20),-2,2);
  });
  on(document,'pointerleave',()=>{targetYaw=-.075;targetPitch=-.018;targetRoll=0;targetCursorX=targetCursorY=targetGazeX=targetGazeY=0;});
  on(document,'visibilitychange',sync);on(motion,'change',event=>{reduceMotion=event.matches;sync();});
  on(document,'portfolio:settingschange',()=>{readPalette();if(visible&&!document.hidden)render();});
  on(host,'portrait:aistatechange',()=>{activityState();if(visible&&!document.hidden)render();});
  on(host,'portrait:chatvisibilitychange',()=>{if(visible&&!document.hidden)render();});
  const observer=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;sync();},{rootMargin:'30px'}):null;observer?.observe(host);
  const sizeObserver=typeof ResizeObserver==='function'?new ResizeObserver(resize):null;sizeObserver?.observe(host);on(window,'resize',resize);
  readPalette();resize();
  const url=new URL('./assets/portrait/evan-face.json',import.meta.url),version=new URL(import.meta.url).searchParams.get('v');if(version)url.searchParams.set('v',version);
  fetch(url,{signal:lifetime.signal}).then(async response=>{
    if(!response.ok)throw Error('Portrait unavailable');const data=await response.json();if(!active||rendererLost)return;
    if(!Array.isArray(data.positions)||data.positions.length<478||data.positions.length>1000||!data.positions.every(p=>Array.isArray(p)&&p.length===3&&p.every(v=>Number.isFinite(v)&&Math.abs(v)<10))||!Array.isArray(data.edges)||data.edges.length>3000||!data.edges.every(e=>e.length===2&&e.every(i=>Number.isInteger(i)&&i>=0&&i<data.positions.length)))throw Error('Invalid portrait');
    geometry=createPortraitGeometry(data);projected=geometry.points.map(shapePoint);host.dataset.pointCount=String(geometry.points.length);host.dataset.edgeCount=String(geometry.edges.length);host.dataset.state='ready';resize();sync();
  }).catch(()=>{if(active){host.dataset.state='fallback';canvas.remove();sync();}});
  return()=>{active=false;lifetime.abort();cancelAnimationFrame(frame);observer?.disconnect();sizeObserver?.disconnect();canvas.remove();host.dataset.motionState='disposed';delete host.dataset.state;delete host.dataset.activityState;delete host.dataset.pointCount;delete host.dataset.edgeCount;geometry=undefined;projected=[];};
}
