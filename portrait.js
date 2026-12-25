import {createPortraitGeometry} from './portrait-geometry.js';
export {createPortraitGeometry} from './portrait-geometry.js';

// Fine spatial filaments over a transparent canvas: only derived geometry is
// public. This renderer needs no WebGL, face service, camera, or model runtime.
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const lerp=(a,b,t)=>a+(b-a)*t;
const mix=(a,b,t)=>a.map((v,i)=>Math.round(lerp(v,b[i],t)));
const ink=(color,alpha)=>`rgba(${color},${clamp(alpha,0,1)})`;
const phosphor=hue=>{const a=.76*Math.min(.66,1-.66);return [0,8,4].map(n=>{const k=(n+hue*12)%12;return Math.round(255*(.66-a*Math.max(-1,Math.min(k-3,9-k,1))));});};
const rgbToHsl=(r,g,b)=>{r/=255;g/=255;b/=255;const max=Math.max(r,g,b),min=Math.min(r,g,b),l=(max+min)/2;let h=0,s=0;if(max!==min){const d=max-min;s=l>.5?d/(2-max-min):d/(max+min);h=max===r?((g-b)/d+(g<b?6:0))/6:max===g?((b-r)/d+2)/6:((r-g)/d+4)/6;}return [h,s,l];};
const hslToRgb=(h,s,l)=>{h=((h%1)+1)%1;if(!s){const v=Math.round(l*255);return [v,v,v];}const q=l<.5?l*(1+s):l+s-l*s,p=2*l-q;const c=t=>{t=((t%1)+1)%1;return Math.round(255*(t<1/6?p+(q-p)*6*t:t<1/2?q:t<2/3?p+(q-p)*(2/3-t)*6:p));};return [c(h+1/3),c(h),c(h-1/3)];};
const shiftHue=(rgb,turns)=>{if(!turns)return rgb;const [h,s,l]=rgbToHsl(rgb[0],rgb[1],rgb[2]);return hslToRgb(h+turns,s,l);};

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
  let idleGazeX=0,idleGazeY=0,nextGaze=2.4,pointerPresence=0,pointerIdle=10;
  let blink=0,blinkAge=-1,blinkDuration=.26,nextBlink=3.4,doubleBlink=false;
  let thinkingBlend=0,responseBlend=0;
  let spectrumStops;
  let palette={line:[132,155,171],light:[184,206,219],cool:[136,184,208],energy:[119,175,199],iris:[181,200,244]};
  const activityState=()=>{const state=['thinking','responding','error'].includes(host.dataset.aiState)?host.dataset.aiState:'idle';host.dataset.activityState=state;return state;};
  function readPalette(){
    // Keep the full multicolored spectrum on both desktop and mobile browsers regardless of UI accent theme.
    spectrumStops=[[41,245,255],[59,137,255],[169,107,255],[255,78,188],[255,151,105]];
    palette={line:[138,181,208],light:[215,233,247],cool:[117,175,235],energy:[131,197,242],iris:[190,195,255]};
  }
  let hostRect=null;
  function resize(){
    if(!active)return;hostRect=host.getBoundingClientRect();width=hostRect.width;height=hostRect.height;ratio=Math.min(devicePixelRatio||1,2);
    canvas.width=Math.max(1,Math.round(width*ratio));canvas.height=Math.max(1,Math.round(height*ratio));render();
  }
  function updateAutonomy(dt){
    // Smoothly shift back to autonomous posture and gaze after pointer pauses.
    pointerIdle+=dt;
    const pointerTarget=pointerIdle<2.2?1:0;
    pointerPresence=lerp(pointerPresence,pointerTarget,1-Math.exp(-dt*(pointerTarget?7.5:1.1)));

    // Subtle organic gaze fixations when the cursor isn't leading.
    nextGaze-=dt;
    if(nextGaze<=0){
      const returnCenter=Math.random()<.38;
      idleGazeX=returnCenter?(Math.random()-.5)*.16:(Math.random()*2-1)*.72;
      idleGazeY=returnCenter?(Math.random()-.5)*.10:(Math.random()*2-1)*.42;
      nextGaze=1.8+Math.random()*2.4;
    }

    // Natural asymmetric blinks with occasional double-blinks.
    if(blinkAge>=0){
      blinkAge+=dt;
      const p=blinkAge/blinkDuration;
      if(p>=1){
        blink=0;blinkAge=-1;
        if(doubleBlink){doubleBlink=false;nextBlink=.16+Math.random()*.09;}
        else nextBlink=3.2+Math.random()*3.6;
      }else if(p<.30){
        const k=p/.30;blink=k*k;
      }else if(p<.42){
        blink=1;
      }else{
        const k=(p-.42)/.58;blink=(1-k)*(1-k);
      }
    }else{
      blink=0;nextBlink-=dt;
      if(nextBlink<=0){
        blinkAge=0;blinkDuration=.24+Math.random()*.07;
        doubleBlink=Math.random()<.18;
      }
    }
  }
  // Layered contours of a rippling membrane. Adjacent rows share the
  // same wave fronts, so the points travel with the surface as it folds.
  function paintNeuralField(scale,light,t,activity,breath,dim){
    const cx=width/2-(reduceMotion?0:yaw*scale*.14),cy=height*.5-scale*.17;
    const small=width<220,rows=small?21:34,steps=small?104:164;
    const radius=scale*1.11*(1+(reduceMotion?0:breath*.018)),unit=Math.min(1,width/260);
    const nodes=[],mesh=new Path2D(),dust=new Path2D(),glints=new Path2D();
    const tau=2*Math.PI;
    context.save();
    context.translate(cx,cy);
    context.strokeStyle=context.fillStyle=light;
    const lastX=new Float32Array(steps),lastY=new Float32Array(steps);
    for(let row=0;row<=rows;row++){
      const u=row/rows,depth=Math.sin(Math.PI*u),phase=u*3.3+t*.56;
      const curve=new Path2D();
      for(let i=0;i<steps;i++){
        const a=i*tau/steps;
        const wave=.088*Math.sin(3*a-phase)+.047*Math.cos(7*a+phase*1.6)+.028*Math.sin(11*a-2.2*t+u*6);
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
      const a=i*2.39996+t*(.10+.065*Math.sin(i*7));
      const r=radius*(.93+.19*Math.cos(i*13+t*.64)+.065*Math.sin(5*a-t*1.15));
      const x=r*Math.cos(a),y=r*Math.sin(a)*1.1;
      nodes.push({x,y});
      const size=(1.15+Math.sin(i+t*1.7)**6*1.6)*unit;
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
        const u=(t*.62+i*.33+j*.13)%1;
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
  // Translucent spectral light across the sculpted lip contours gives volume
  // and a subtle voice glow inside the parting seam when speaking.
  function paintLipVolume(light,colors,scale,dim,speech,breath){
    const contours=geometry.lipContours;
    if(!contours)return;
    const upper=contours.upperOuter,upperIn=contours.upperInner,lowerIn=contours.lowerInner,lower=contours.lowerOuter;
    const n=upper.length,mid=Math.floor((n-1)/2);
    const traceBand=(aIds,bIds)=>{
      context.beginPath();
      for(let i=0;i<n;i++){const p=projected[aIds[i]];if(i===0)context.moveTo(p.x,p.y);else context.lineTo(p.x,p.y);}
      for(let i=n-1;i>=0;i--){const p=projected[bIds[i]];context.lineTo(p.x,p.y);}
      context.closePath();
    };
    const shimmer=.92+.08*Math.max(0,breath);
    context.save();
    context.fillStyle=light;
    // Whisper-soft translucent shimmer integrated into the starlight lattice (never a painted/solid fill).
    context.save();
    traceBand(upper,upperIn);
    context.clip();
    context.globalAlpha=(.032+.02*speech)*dim*shimmer;
    context.fillRect(0,0,width,height);
    const uPeakL=projected[upper[mid-3]],uPeakR=projected[upper[mid+3]];
    const uMidX=(uPeakL.x+uPeakR.x)*.5,uMidY=(uPeakL.y+uPeakR.y)*.5;
    context.save();
    context.translate(uMidX,uMidY+scale*.011);
    context.scale(1.9,.55);
    const uSheen=context.createRadialGradient(0,0,0,0,0,scale*.048);
    uSheen.addColorStop(0,ink(colors.light,(.09+.04*speech)*dim*shimmer));
    uSheen.addColorStop(1,ink(colors.light,0));
    context.globalAlpha=1;context.fillStyle=uSheen;
    context.beginPath();context.arc(0,0,scale*.048,0,Math.PI*2);context.fill();
    context.restore();
    context.restore();

    context.save();
    traceBand(lowerIn,lower);
    context.clip();
    context.globalAlpha=(.035+.025*speech)*dim*shimmer;
    context.fillStyle=light;
    context.fillRect(0,0,width,height);
    const lMidP=projected[contours.lowerMid[mid]];
    context.save();
    context.translate(lMidP.x,lMidP.y);
    context.scale(2.0,.48);
    const lSheen=context.createRadialGradient(0,0,0,0,0,scale*.052);
    lSheen.addColorStop(0,ink(colors.light,(.11+.06*speech)*dim*shimmer));
    lSheen.addColorStop(.6,ink(colors.energy,.035*dim));
    lSheen.addColorStop(1,ink(colors.light,0));
    context.globalAlpha=1;context.fillStyle=lSheen;
    context.beginPath();context.arc(0,0,scale*.052,0,Math.PI*2);context.fill();
    context.restore();
    context.restore();

    // Soft feathered voice aura radiating from the center of the parted seam.
    if(speech>.02){
      const leftC=projected[upperIn[0]],rightC=projected[upperIn[n-1]];
      const uMid=projected[upperIn[mid]],lMid=projected[lowerIn[mid]];
      const mouthW=Math.max(8,Math.hypot(rightC.x-leftC.x,rightC.y-leftC.y));
      const mouthH=Math.max(2,Math.hypot(lMid.x-uMid.x,lMid.y-uMid.y));
      context.save();
      traceBand(upperIn,lowerIn);
      context.clip();
      context.translate((uMid.x+lMid.x)*.5,(uMid.y+lMid.y)*.5);
      context.scale(1,Math.max(.18,mouthH/mouthW*1.6));
      const vGlow=context.createRadialGradient(0,0,0,0,0,mouthW*.48);
      vGlow.addColorStop(0,ink(colors.energy,clamp(speech*.48,0,.48)*dim));
      vGlow.addColorStop(.6,ink(colors.energy,clamp(speech*.18,0,.18)*dim));
      vGlow.addColorStop(1,ink(colors.energy,0));
      context.globalAlpha=1;context.fillStyle=vGlow;
      context.beginPath();context.arc(0,0,mouthW*.48,0,Math.PI*2);context.fill();
      context.restore();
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
  function shapePoint(point){
    const {kind,zone,energy,hidden,p:[rawX,rawY,rawZ]}=point;
    // Taper the jaw and lift the outer corners of the eyes in model space.
    // Lips use the exact same facial transform so they stay flush at every angle.
    const jaw=clamp((.10-rawY)*.91,0,1);
    const bridge=Math.exp(-rawX*rawX*14-((rawY+.07)**2)*10);
    let x=rawX*(.91-.24*jaw-.24*bridge),y=rawY-geometry.centerY,z=rawZ*(1-.21*bridge);
    if(kind==='optic'||kind==='iris'){
      const outer=Math.abs(rawX)-.46;
      y+=outer*.035-(rawY-.45)*.26+outer*outer*.56-.035;
      x+=Math.sign(x)*outer*.21;
    }
    const baseFade=kind==='shoulder'?clamp((rawY-geometry.minY)/.72,0,1)*.14:kind==='fragment'?.42:kind==='skull'?.09:kind==='iris'||kind==='optic'?1:kind==='mouth'?.98:.88;
    const soften=kind==='face' ? 1-.86*bridge-.44*Math.exp(-((rawY+.55)**2)*42-rawX*rawX*6) : 1;
    return {
      kind,zone,energy,hidden,rawX,rawY,
      origin:[x,y,z],baseFade:baseFade*soften,
      lipRole:point.lipRole||'',lipT:point.lipT??.5,lipArch:point.lipArch??0,
      eyeCenter:point.eyeCenter||0,lid:point.lid||'',lidArch:point.lidArch??0,irisPart:point.irisPart||''
    };
  }
  function render(){
    if(!geometry||!width||!height||!active)return;
    context.setTransform(ratio,0,0,ratio,0,0);context.clearRect(0,0,width,height);
    const scale=Math.min(width/2.85,height/(geometry.height*1.04)),detailScale=Math.min(1,width/230);
    const aiState=activityState(),thinking=aiState==='thinking',responding=aiState==='responding',staticMotion=reduceMotion,chatOpen=host.dataset.chatOpen==='true';
    if(staticMotion){thinkingBlend=thinking?1:0;responseBlend=responding?1:0;}
    const dim=chatOpen?.30:1,colors={};
    const t=staticMotion?0:elapsed;
    // Slowly rotate the multicolored spectrum over time (~36s full cycle).
    const hueDrift=staticMotion?0:(t*.028)%1;
    for(const [name,rgb]of Object.entries(palette)){
      const drifted=shiftHue(rgb,hueDrift);
      colors[name]=(chatOpen?mix(drifted,name==='iris'?[190,150,247]:name==='energy'?[128,161,249]:[133,147,222],name==='iris'?.48:.44):drifted).join(',');
    }
    const spectrum=phosphor(staticMotion?.56:(t*.105)%1);
    colors.iris=mix(colors.iris.split(',').map(Number),spectrum,responseBlend*.94).join(',');
    colors.optic=mix(colors.energy.split(',').map(Number),phosphor(staticMotion?.60:(t*.105+.085)%1),responseBlend*.91).join(',');

    const blinkAmt=staticMotion?0:blink;
    const eyeOpenness=Math.max(.08,1-blinkAmt);
    const eyePulse=(staticMotion?(thinking?1.22:responding?1.12:1):.98+.035*Math.sin(t*1.35)+thinkingBlend*(.13+.08*Math.sin(t*4.2))+responseBlend*(.12+.07*Math.sin(t*5.8)))*lerp(1,.30,blinkAmt);

    // Multi-layered natural cadence for speech instead of a single sine pulse.
    const speech=responding?(staticMotion?.82:(.54+.46*Math.sin(t*1.45+.3)**2)*(.34+.42*Math.sin(t*11.2)**2+.24*Math.sin(t*16.8+1.2)**2)):0;
    const sweep=staticMotion?(thinking?.46:-10):(t*(thinking?.34:.085)%1.50)-.25;

    // Slow asymmetric respiratory cycle (~4.3s) with gentle biological drift.
    const breathPhase=t*(1.44+.09*Math.sin(t*.21))-.45;
    const breath=staticMotion?0:Math.pow(.5+.5*Math.sin(breathPhase),1.32)*2-1;
    const breathLag=staticMotion?0:Math.pow(.5+.5*Math.sin(breathPhase-.38),1.32)*2-1;

    // Idle head turn/tilt drifts gently; avoid rigid vertical bouncing so the facial mesh itself flows.
    const driftWeight=staticMotion?0:lerp(1,.05,pointerPresence);
    const turn=staticMotion?-.075:yaw+(Math.sin(t*.42)*.074+Math.sin(t*.19+1.4)*.048+Math.sin(t*.79+2.8)*.012)*driftWeight;
    const tilt=staticMotion?-.018:pitch+(Math.sin(t*.51+.6)*.022+Math.sin(t*.23+2.1)*.014)*driftWeight;
    const bank=staticMotion?0:roll+(Math.sin(t*.31+2.3)*.032+Math.sin(t*.14+.4)*.018)*driftWeight;
    const sy=Math.sin(turn),cy=Math.cos(turn),sx=Math.sin(tilt),cx=Math.cos(tilt),sr=Math.sin(bank),cr=Math.cos(bank);
    const browWave=staticMotion?0:Math.sin(t*.49+.8)*.5+.5;

    // Subtle resting mouth poise & breath-coupled whisper parting.
    const breathPart=staticMotion?0:Math.max(0,breath)*.0055;
    const smileWave=staticMotion?0:Math.sin(t*.52+.4)*.005;
    const jawDrop=speech*.050;
    const mouthStretch=responding?(staticMotion?0:(Math.sin(t*6.4)-.2)*.038*speech):0;

    // Pre-compute eye centers in model space so eyelids/irises animate around them.
    const eyeCenterY={468:projected[468].origin[1],473:projected[473].origin[1]};
    const lidRelax=staticMotion?0:clamp(-gazeY*.013,-.010,.010)+breathLag*.0025;

    for(let index=0;index<geometry.points.length;index++){
      const p=projected[index],{kind,zone,rawX,rawY,lipRole,lipArch}=p;
      let [x,y,z]=p.origin;
      if(kind==='shoulder'||kind==='fragment'){
        x+=.11*Math.sin(4*rawY+t*.82+rawX*3);
      }
      if(!staticMotion){
        // Organic liquid-constellation flow sweeps continuously across the facial lattice
        // (cheekbones, brow, jaw, and nose ridge drift independently instead of bouncing up/down).
        const distance=(rawX-cursorX)**2+(rawY-cursorY)**2,influence=Math.exp(-distance*2.2);
        const flowPhase=rawY*3.4+rawX*2.3-t*1.15;
        const flowX=Math.sin(flowPhase)*.016+Math.cos(rawY*2.1+t*.74+rawX*1.7)*.010;
        const flowY=Math.cos(rawX*3.1-rawY*2.6+t*.92)*.013+Math.sin(rawY*4.2+t*1.28)*.007;
        const flowZ=Math.sin(t*1.05+rawY*3.1-rawX*1.9)*.018+Math.cos(rawX*2.5+rawY*1.8-t*.78)*.012;
        const anchorSoft=(kind==='optic'||kind==='iris'||kind==='mouth')?.26:kind==='skull'?.85:1;
        x+=(cursorX-rawX)*influence*.020+flowX*anchorSoft;
        if(kind==='shoulder'){
          const chest=clamp((rawY-geometry.minY)/1.0,0,1);
          x*=1+breath*.022*chest;
          y+=(cursorY-rawY)*influence*.010+flowY*.7*chest;
        }else{
          y+=(cursorY-rawY)*influence*.012+flowY*anchorSoft;
        }
        z+=influence*(.012+Math.sin(t*1.5+rawY*3.4)*.009)+flowZ*anchorSoft;
        if(kind==='fragment'){
          const phase=index*.37;
          x+=Math.sin(t*.72+index)*.024+Math.cos(t*.29+phase)*.012;
          y+=Math.cos(t*.54+phase)*.030+breath*.012;
          z+=Math.sin(t*.46+phase*1.7)*.022;
        }
        // Subtle eyebrow curiosity micro-lift coupled to gaze height.
        if(kind==='face'&&rawY>.45&&rawY<.86){
          const brow=Math.exp(-((Math.abs(rawX)-.40)**2)*18-((rawY-.66)**2)*42);
          y+=brow*(browWave*.009+clamp(-gazeY*.009,-.006,.009));
        }
        // Eyelid blink and gentle gaze-coupled eyelid follow.
        if(kind==='optic'&&p.lid){
          const arch=p.lidArch;
          if(p.lid==='upper')y+=arch*(-blinkAmt*.088+lidRelax);
          else y+=arch*(blinkAmt*.020+lidRelax*.35);
        }
        // Independent eye gaze & vertical blink compression on iris rings/glints.
        if(kind==='iris'){
          const lead=p.irisPart==='glint'?1.18:1;
          x+=gazeX*.032*lead;
          y-=gazeY*.018*lead;
          const cyEye=eyeCenterY[p.eyeCenter];
          if(cyEye!==undefined)y=cyEye+(y-cyEye)*eyeOpenness;
        }
        // Natural lip breathing at rest and fluid jaw/lip articulation when speaking.
        if(kind==='mouth'){
          const corner=1-lipArch;
          x*=1+mouthStretch*lipArch;
          y+=smileWave*corner;
          if(lipRole==='upperInner'){y+=breathPart*lipArch+jawDrop*.28*lipArch;z+=speech*.008*lipArch;}
          else if(lipRole==='upperMid'){y+=breathPart*.6*lipArch+jawDrop*.20*lipArch;z+=speech*.010*lipArch;}
          else if(lipRole==='upperOuter'){y+=breathPart*.35*lipArch+jawDrop*.14*lipArch;z+=speech*.007*lipArch;}
          else if(lipRole==='lowerInner'){y-=breathPart*lipArch+jawDrop*lipArch;z+=speech*.009*lipArch;}
          else if(lipRole==='lowerMid'){y-=breathPart*.6*lipArch+jawDrop*.86*lipArch;z+=speech*.012*lipArch;}
          else if(lipRole==='lowerOuter'){y-=breathPart*.35*lipArch+jawDrop*.68*lipArch;z+=speech*.007*lipArch;}
        }else if(responding&&zone==='mouth'&&rawY<-.55){
          // Flex chin mesh subtly beneath the lower lip during speech.
          const chinFollow=Math.exp(-rawX*rawX*8-((rawY+.70)**2)*18);
          y-=jawDrop*.42*chinFollow;
          z+=speech*.006*chinFollow;
        }
      }
      const rx=x*cy+z*sy,rz=z*cy-x*sy,ry=y*cx-rz*sx,depth=rz*cx+y*sx;
      const bx=rx*cr-ry*sr,by=rx*sr+ry*cr,perspective=5.5/(5.5-depth);
      // Back-of-head triangles stay legible at a turn and disappear softly
      // through the facial surface when seen from the front.
      const depthFade=clamp(.48+(depth+.55)*.58,.12,1);
      const fragTwinkle=(!staticMotion&&kind==='fragment')?.78+.22*Math.sin(t*1.1+index*.71):1;
      p.x=width/2+bx*scale*perspective;p.y=height/2-by*scale*perspective;p.z=depth;p.fade=p.baseFade*depthFade*fragTwinkle;
    }

    const activity=clamp(thinkingBlend+responseBlend,0,1);
    const angle=.62+.39*Math.sin(t*.47);
    const driftedStops=spectrumStops.map(rgb=>shiftHue(rgb,hueDrift));
    const activeStops=chatOpen?driftedStops.map(rgb=>mix(rgb,[118,126,238],.44)):driftedStops;
    function spectrumAt(x,y){
      const dx=Math.cos(angle)*scale*1.3,dy=Math.sin(angle)*scale*1.3;
      const gradient=context.createLinearGradient(x-dx,y-dy,x+dx,y+dy);
      activeStops.forEach((color,i)=>gradient.addColorStop(i/4+(i===0||i===4?0:.09*Math.sin(t*.83+i)),ink(color,1)));
      return gradient;
    }
    const light=spectrumAt(width*.5,height*.5-scale*.17);
    context.globalCompositeOperation='lighter';
    // Soft halo + radiant four-pointed star inside both eyes (replaces plain circular dots).
    for(const center of [468,473]){
      const p=projected[center],radius=scale*.17,glow=context.createRadialGradient(p.x,p.y,0,p.x,p.y,radius);
      glow.addColorStop(0,ink(colors.iris,.68*eyePulse*dim));glow.addColorStop(.32,ink(colors.optic,.20*eyePulse*dim));glow.addColorStop(1,ink(colors.iris,0));
      context.fillStyle=glow;context.beginPath();context.arc(p.x,p.y,radius,0,Math.PI*2);context.fill();
      if(eyeOpenness>.18){
        const starR=scale*(.078+.016*Math.sin(t*1.7+center)+thinkingBlend*.016+responseBlend*.012)*eyeOpenness;
        const innerR=starR*.21;
        const starTilt=(center===468?1:-1)*Math.sin(t*.42)*.08;
        context.save();
        context.translate(p.x+gazeX*scale*.010,p.y-gazeY*scale*.006);
        context.rotate(starTilt);
        context.scale(1,Math.max(.26,eyeOpenness));
        const starGrad=context.createRadialGradient(0,0,0,0,0,starR);
        starGrad.addColorStop(0,`rgba(255,255,255,${clamp(.98*eyePulse*dim,0,1)})`);
        starGrad.addColorStop(.38,ink(colors.iris,clamp(.86*eyePulse*dim,0,1)));
        starGrad.addColorStop(1,ink(colors.optic,0));
        context.fillStyle=starGrad;
        context.beginPath();
        for(let k=0;k<8;k++){
          const a=k*Math.PI/4;
          const r=k%2===0?(k===2||k===6?starR*1.08:starR*.92):innerR;
          if(k===0)context.moveTo(Math.cos(a)*r,Math.sin(a)*r);
          else context.lineTo(Math.cos(a)*r,Math.sin(a)*r);
        }
        context.closePath();
        context.fill();
        context.fillStyle=`rgba(255,255,255,${clamp(.92*eyePulse*dim,0,1)})`;
        context.beginPath();context.arc(0,0,starR*.14,0,Math.PI*2);context.fill();
        context.restore();
      }
    }
    paintNeuralField(scale,spectrumAt(0,0),t,activity,breath,dim);
    // Tapered sweeps extend the two eyelids and flex cleanly during blinks.
    context.fillStyle=light;
    context.globalAlpha=.86*dim;
    for(const [center,side] of [[468,-1],[473,1]]){
      const eye=projected[center],s=scale*side,dip=blinkAmt*.082*scale-lidRelax*scale*.75;
      context.beginPath();
      context.moveTo(eye.x-.19*s,eye.y);
      context.bezierCurveTo(eye.x+.02*s,eye.y-.105*scale+dip,eye.x+.17*s,eye.y-.006*scale+dip*.35,eye.x+.30*s,eye.y-.095*scale+dip*.22);
      context.bezierCurveTo(eye.x+.18*s,eye.y+.01*scale+dip*.35,eye.x+.06*s,eye.y-.08*scale+dip,eye.x-.19*s,eye.y);
      context.fill();
    }
    paintLipVolume(light,colors,scale,dim,speech,breath);

    // Thousands of short filaments share a few color/opacity buckets. Batching
    // avoids thousands of expensive canvas stroke calls for each frame.
    const edgeBatches=new Map();
    for(const edge of geometry.edges){
      const a=projected[edge.a],b=projected[edge.b],iris=edge.kind==='iris',optic=edge.kind==='optic',mouth=edge.kind==='mouth',feature=edge.kind==='feature'||edge.kind==='silhouette'||optic||mouth;
      const scan=thinking?Math.max(0,1-Math.abs((a.y+b.y)/2/height-sweep)/.075):(!staticMotion?Math.max(0,1-Math.abs((a.y+b.y)/2/height-sweep)/.09)*.34:0);
      const neural=thinking&&(a.zone==='circuit'||b.zone==='circuit');
      let alpha,widthBucket=0,lineWidthFactor=.44;
      if(iris){alpha=.65*eyePulse;widthBucket=2;lineWidthFactor=.78;}
      else if(optic){alpha=.57*eyePulse*lerp(1,.88,blinkAmt);widthBucket=1;lineWidthFactor=1.16;}
      else if(mouth){
        const w=edge.weight??1;
        if(edge.lipBand==='seam'){alpha=.54*w;widthBucket=3;lineWidthFactor=.58;}
        else if(edge.lipBand==='outer'){alpha=.32*w;widthBucket=4;lineWidthFactor=.44;}
        else if(edge.lipBand==='mid'){alpha=.22*w;widthBucket=5;lineWidthFactor=.34;}
        else{alpha=.16*w;widthBucket=6;lineWidthFactor=.28;}
      }else if(edge.kind==='feature'){alpha=.46;widthBucket=1;lineWidthFactor=.80;}
      else if(edge.kind==='silhouette'){alpha=.52;widthBucket=1;lineWidthFactor=.80;}
      else if(edge.kind==='fragment'){alpha=.35;}
      else if(edge.kind==='shoulder'){alpha=.12+(.025*Math.max(0,breath));}
      else alpha=.22;
      if(thinking)alpha+=scan*(feature?.32:.21)+(neural?(staticMotion?.12:.06+.08*Math.sin(t*3.7+a.rawY*5)**2):0);
      else if(!staticMotion&&!mouth&&!iris)alpha+=scan*(feature?.09:.11);
      if(responding&&(edge.zone==='mouth'||a.zone==='mouth'&&b.zone==='mouth'))alpha+=speech*(mouth?.32:.24);
      const caustic=Math.sin(a.rawY*5+a.x/scale*1.8-t*1.6)**8;
      if(!feature&&!iris)alpha*=.46+caustic*.97;
      alpha*=Math.min(a.fade,b.fade)*dim;
      const color=iris?'iris':optic?'optic':responding&&mouth?'energy':mouth?'line':responding&&edge.zone==='mouth'?'energy':neural||(thinking&&scan>.25)?'energy':feature?'light':'line';
      const opacity=clamp(Math.round(alpha*28),1,27),key=`${color}:${opacity}:${widthBucket}`;
      let batch=edgeBatches.get(key);if(!batch){batch={color,opacity:opacity/28,lineWidth:lineWidthFactor*detailScale,segments:[]};edgeBatches.set(key,batch);}
      batch.segments.push(a,b);
    }
    for(const batch of edgeBatches.values()){
      context.globalAlpha=batch.opacity;context.strokeStyle=batch.color==='line'?light:ink(colors[batch.color],1);context.lineWidth=batch.lineWidth;context.beginPath();
      for(let i=0;i<batch.segments.length;i+=2){const a=batch.segments[i],b=batch.segments[i+1];context.moveTo(a.x,a.y);context.lineTo(b.x,b.y);}context.stroke();
    }
    const dotBatches=new Map();
    for(let index=0;index<projected.length;index++){
      const p=projected[index],iris=p.kind==='iris',mouth=p.kind==='mouth';
      const lipGlint=mouth&&(p.lipRole==='lowerMid'&&Math.abs(p.lipT-.5)<.12);
      if(p.hidden||p.kind==='optic'||(mouth&&!lipGlint)||(iris&&p.energy<.75))continue;
      const scan=thinking?Math.max(0,1-Math.abs(p.y/height-sweep)/.055):(!staticMotion?Math.max(0,1-Math.abs(p.y/height-sweep)/.075)*.28:0);
      let alpha=(.32+p.energy*.55+scan*.38)*p.fade*dim;
      if(iris)alpha=.78*eyePulse*dim;
      if(lipGlint)alpha=(.26+.20*p.lipArch+speech*.20)*p.fade*dim;
      if(responding&&p.zone==='mouth'&&!mouth)alpha+=speech*.20*dim;
      const color=iris?'iris':lipGlint?'light':(thinking&&scan>.25)?'energy':index%9===0?'cool':'light',opacity=clamp(Math.round(alpha*20),1,19),key=`${color}:${opacity}:${iris?1:lipGlint?2:0}`;
      let batch=dotBatches.get(key);if(!batch){batch={color,opacity:opacity/20,radius:(iris?.69:lipGlint?.56:.49+p.energy*.30)*detailScale,points:[]};dotBatches.set(key,batch);}batch.points.push(p);
    }
    for(const batch of dotBatches.values()){
      context.globalAlpha=batch.opacity;context.fillStyle=batch.color==='light'?light:ink(colors[batch.color],1);context.beginPath();
      for(const p of batch.points){context.moveTo(p.x+batch.radius,p.y);context.arc(p.x,p.y,batch.radius,0,Math.PI*2);}context.fill();
    }
    context.globalAlpha=1;
    paintSignal(scale,light,t,activity,chatOpen?.58:1);
    context.globalCompositeOperation='source-over';
  }
  let lastPaintAt=0;
  function tick(now){
    frame=0;if(!active||!visible||document.hidden||reduceMotion||!geometry)return;
    const aiState=activityState();
    const busy=aiState==='thinking'||aiState==='responding'||host.dataset.chatOpen==='true'||pointerIdle<.9;
    // Softly throttle passive idle flow (~36fps) while keeping full 60fps during interaction/chat.
    if(!busy&&lastPaintAt&&now-lastPaintAt<27){frame=requestAnimationFrame(tick);return;}
    lastPaintAt=now;
    const dt=last?Math.min((now-last)/1000,.045):0;last=now;elapsed+=dt;
    updateAutonomy(dt);
    const attack=1-Math.exp(-dt*5.8),decay=1-Math.exp(-dt*3.5);
    thinkingBlend=lerp(thinkingBlend,aiState==='thinking'?1:0,aiState==='thinking'?attack:decay);
    responseBlend=lerp(responseBlend,aiState==='responding'?1:0,aiState==='responding'?attack:decay);
    // Critically damped springs give acceleration, a tiny follow-through and a
    // soft return. Gaze blends autonomous micro-fixations with pointer tracking.
    const desiredGazeX=lerp(idleGazeX,targetGazeX,pointerPresence);
    const desiredGazeY=lerp(idleGazeY,targetGazeY,pointerPresence);
    const desiredYaw=lerp(-.075+idleGazeX*.055,targetYaw,pointerPresence);
    const desiredPitch=lerp(-.018+idleGazeY*.028,targetPitch,pointerPresence);
    const desiredRoll=lerp(-idleGazeX*.018,targetRoll,pointerPresence);
    yawVelocity+=((desiredYaw-yaw)*43-yawVelocity*10.8)*dt;yaw+=yawVelocity*dt;
    pitchVelocity+=((desiredPitch-pitch)*42-pitchVelocity*11.2)*dt;pitch+=pitchVelocity*dt;
    rollVelocity+=((desiredRoll-roll)*30-rollVelocity*8.9)*dt;roll+=rollVelocity*dt;
    const smoothing=1-Math.exp(-dt*4.7),eyeSmoothing=1-Math.exp(-dt*9.2);
    cursorX=lerp(cursorX,targetCursorX,smoothing);cursorY=lerp(cursorY,targetCursorY,smoothing);
    gazeX=lerp(gazeX,desiredGazeX,eyeSmoothing);gazeY=lerp(gazeY,desiredGazeY,eyeSmoothing);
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
    pointerIdle=0;
    const nx=event.clientX/innerWidth-.5,ny=event.clientY/innerHeight-.5;
    if(!hostRect)hostRect=host.getBoundingClientRect();
    targetYaw=clamp(nx*.60,-.30,.30);targetPitch=clamp(ny*.24,-.12,.12);targetRoll=-nx*.034;
    targetGazeX=clamp(nx*2,-1,1);targetGazeY=clamp(ny*2,-1,1);
    targetCursorX=clamp((event.clientX-(hostRect.left+hostRect.width/2))/Math.max(1,hostRect.width)*2.85,-2,2);
    targetCursorY=clamp(-(event.clientY-(hostRect.top+hostRect.height/2))/Math.max(1,hostRect.height)*(geometry?.height??3.34)+(geometry?.centerY??-.20),-2,2);
  });
  on(document,'pointerleave',()=>{pointerIdle=10;targetYaw=-.075;targetPitch=-.018;targetRoll=0;targetCursorX=targetCursorY=targetGazeX=targetGazeY=0;});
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
