// The public photo-derived landmarks form the inner surface of a denser
// projection. Everything added here is geometry, never a photograph or model.
const lerp=(a,b,t)=>a+(b-a)*t;
const mix3=(a,b,t)=>[lerp(a[0],b[0],t),lerp(a[1],b[1],t),lerp(a[2],b[2],t)];
const noise=value=>{const wave=Math.sin(value*127.1+311.7)*43758.5453;return wave-Math.floor(wave);};
const zoneOf=([x,y])=>Math.abs(x)<.44&&y<-.35&&y>-.80?'mouth':y>.62||Math.abs(x)>.79?'circuit':'';

function sampleSpline(anchors, count) {
  const n=anchors.length,out=[];
  for(let i=0;i<=count;i++){
    const f=(i/count)*(n-1),seg=Math.min(n-2,Math.floor(f)),t=f-seg;
    const p0=anchors[Math.max(0,seg-1)],p1=anchors[seg],p2=anchors[Math.min(n-1,seg+1)],p3=anchors[Math.min(n-1,seg+2)];
    const t2=t*t,t3=t2*t;
    out.push([0,1,2].map(c=>.5*((2*p1[c])+(-p0[c]+p2[c])*t+(2*p0[c]-5*p1[c]+4*p2[c]-p3[c])*t2+(-p0[c]+3*p1[c]-3*p2[c]+p3[c])*t3)));
  }
  return out;
}

function symmetrize(curve, blend=.38) {
  const last=curve.length-1;
  return curve.map((p,i)=>{
    const m=curve[last-i];
    return [lerp(p[0],-m[0],blend),lerp(p[1],m[1],blend),lerp(p[2],m[2],blend)];
  });
}

export function createPortraitGeometry(data) {
  // Preserve source positions and ordering, including both iris centers.
  const points=data.positions.map((p,index)=>({p:[...p],kind:index>=468?'iris':'face',energy:.38+noise(index)*.55,zone:index>=468?'eye':zoneOf(p)}));
  const edges=[],panels=[],edgeKeys=new Set();
  const add=(p,kind='face',energy=.6,zone=zoneOf(p),extra=null)=>{
    const point=extra?{p,kind,energy,zone,...extra}:{p,kind,energy,zone};
    points.push(point);return points.length-1;
  };

  // Derive smooth 3D lip contours directly from the owner's mouth landmarks
  // while preserving natural proportions and subtle sculpted volume.
  const lipSamples=28;
  const upperOuterIds=[61,185,40,39,37,0,267,269,270,409,291];
  const lowerOuterIds=[61,146,91,181,84,17,314,405,321,375,291];
  const upperInnerIds=[61,78,191,80,81,82,13,312,311,310,415,308,291];
  const lowerInnerIds=[61,78,95,88,178,87,14,317,402,318,324,308,291];
  const pick=ids=>ids.map(id=>data.positions[id]);
  const rawUpperOuter=symmetrize(sampleSpline(pick(upperOuterIds),lipSamples));
  const rawLowerOuter=symmetrize(sampleSpline(pick(lowerOuterIds),lipSamples));
  const rawUpperInner=symmetrize(sampleSpline(pick(upperInnerIds),lipSamples));
  const rawLowerInner=symmetrize(sampleSpline(pick(lowerInnerIds),lipSamples));

  const upperOuterCurve=[],upperMidCurve=[],upperInnerCurve=[];
  const lowerInnerCurve=[],lowerMidCurve=[],lowerOuterCurve=[];
  for(let i=0;i<=lipSamples;i++){
    const t=i/lipSamples,arch=Math.sin(t*Math.PI),full=arch**.85;
    const cornerMid=mix3(rawUpperInner[i],rawLowerInner[i],.5);
    const seamY=cornerMid[1];
    const seamZ=cornerMid[2]-.016*full;
    const uOut=rawUpperOuter[i],lOut=rawLowerOuter[i];
    // Natural, poised vermilion height with a subtle refined cupid's bow.
    const uY=seamY+(uOut[1]-seamY)*.67+.003*full;
    const lY=seamY+(lOut[1]-seamY)*.68-.003*full;
    const uZ=lerp(seamZ,uOut[2],.82)+.014*full;
    const lZ=lerp(seamZ,lOut[2],.82)+.012*full;
    // Slight whisper-parting at center so the inner seam reads softly alive.
    const gap=.0042*(arch**1.45);
    const uIn=[lerp(uOut[0],cornerMid[0],.12),seamY+gap,seamZ];
    const lIn=[lerp(lOut[0],cornerMid[0],.12),seamY-gap,seamZ];
    const uO=[uOut[0],uY,uZ];
    const lO=[lOut[0],lY,lZ];
    // Convex mid-ridges catch the holographic light when the head turns.
    const uM=mix3(uO,uIn,.48);uM[2]+=.022*full;
    const lM=mix3(lIn,lO,.50);lM[2]+=.029*full;
    upperOuterCurve.push(uO);upperMidCurve.push(uM);upperInnerCurve.push(uIn);
    lowerInnerCurve.push(lIn);lowerMidCurve.push(lM);lowerOuterCurve.push(lO);
  }

  // Fit the mesh cutout tightly inside the sculpted outer lip perimeter so
  // cheek and chin triangles meet the lip contour without crossing the seam.
  const inSeam=([x,y])=>{
    const u=Math.abs(x)/.355;
    if(u>=1)return false;
    const idx=Math.round((x/.368*.5+.5)*lipSamples);
    const clamped=Math.max(0,Math.min(lipSamples,idx));
    const top=upperOuterCurve[clamped][1],bot=lowerOuterCurve[clamped][1],mid=(top+bot)*.5;
    const half=(top-bot)*.47;
    return Math.abs(y-mid)<Math.max(.008,half);
  };

  // Preserve gentle 3D mouth depth so cheeks, philtrum, and chin flow naturally
  // into the sculpted lips from front and turned angles.
  const surface=data.positions.map(([x,y,z],index)=>{
    if(index>=468){points[index].hidden=true;return index;}
    const weight=Math.max(0,1-(x/.50)**2-((y+.55)/.26)**2);
    if(!weight)return index;
    points[index].hidden=true;
    return add([x,lerp(y,-.548+(y+.548)*.78,weight*.38),lerp(z,.33+(z-.33)*.80,weight*.36)],'face',points[index].energy,'mouth');
  });

  const line=(a,b,kind='mesh',zone='',extra=null)=>{
    if(kind==='mesh'&&(inSeam(points[a].p)||inSeam(points[b].p)))return;
    if(a===b)return;const key=`${Math.min(a,b)}:${Math.max(a,b)}:${kind}`;
    if(!edgeKeys.has(key)){edgeKeys.add(key);edges.push(extra?{a,b,kind,zone,...extra}:{a,b,kind,zone});}
  };
  const triangle=(a,b,c,kind='mesh',zone='')=>{line(a,b,kind,zone);line(b,c,kind,zone);line(c,a,kind,zone);};
  const neighbors=Array.from({length:468},()=>new Set()),midpoints=new Map();
  for(const [a,b] of data.edges)if(a<468&&b<468){neighbors[a].add(b);neighbors[b].add(a);}
  function midpoint(a,b){
    const key=`${Math.min(a,b)}:${Math.max(a,b)}`;if(midpoints.has(key))return midpoints.get(key);
    const p=points[a].p.map((v,i)=>(v+points[b].p[i])/2),id=add(p);midpoints.set(key,id);return id;
  }
  for(let a=0;a<468;a++)for(const b of neighbors[a])if(b>a)for(const c of neighbors[b])if(c>b&&neighbors[a].has(c)){
    const sa=surface[a],sb=surface[b],sc=surface[c],ab=midpoint(sa,sb),bc=midpoint(sb,sc),ca=midpoint(sc,sa);
    triangle(sa,ab,ca);triangle(sb,bc,ab);triangle(sc,ca,bc);triangle(ab,bc,ca);
  }
  for(const [name,connections] of Object.entries(data.features||{})){
    if(name==='lips'||name.includes('Iris')||name.includes('Eye'))continue;
    const kind=name==='oval'?'silhouette':'feature';
    for(const [a,b]of connections)line(surface[a],surface[b],kind);
  }

  // Build the sculpted lip contour loops and fine longitudinal contour ribs.
  const lipRolePoints={upperOuter:[],upperMid:[],upperInner:[],lowerInner:[],lowerMid:[],lowerOuter:[]};
  const addLipCurve=(curve,lipRole,energyBase,energyBoost)=>{
    for(let i=0;i<=lipSamples;i++){
      const t=i/lipSamples,arch=Math.sin(t*Math.PI);
      lipRolePoints[lipRole].push(add(curve[i],'mouth',energyBase+energyBoost*arch,'mouth',{lipRole,lipT:t,lipArch:arch}));
    }
  };
  addLipCurve(upperOuterCurve,'upperOuter',.22,.62);
  addLipCurve(upperMidCurve,'upperMid',.14,.42);
  addLipCurve(upperInnerCurve,'upperInner',.26,.70);
  addLipCurve(lowerInnerCurve,'lowerInner',.24,.66);
  addLipCurve(lowerMidCurve,'lowerMid',.14,.46);
  addLipCurve(lowerOuterCurve,'lowerOuter',.20,.58);

  const connectCurve=(ids,lipBand,weightPeak,weightEdge=.06,power=1.35)=>{
    for(let i=1;i<ids.length;i++){
      const midT=(i-.5)/lipSamples,arch=Math.sin(midT*Math.PI);
      const weight=lerp(weightEdge,weightPeak,arch**power);
      line(ids[i-1],ids[i],'mouth','mouth',{lipBand,weight});
    }
  };
  connectCurve(lipRolePoints.upperOuter,'outer',.60,.04,1.45);
  connectCurve(lipRolePoints.upperMid,'mid',.34,.04,1.25);
  connectCurve(lipRolePoints.upperInner,'seam',.78,.08,1.20);
  connectCurve(lipRolePoints.lowerInner,'seam',.72,.08,1.20);
  connectCurve(lipRolePoints.lowerMid,'mid',.38,.04,1.25);
  connectCurve(lipRolePoints.lowerOuter,'outer',.64,.04,1.40);

  // Sparse airy vertical contour filaments suggest 3D rounded lip form without
  // heavy shading or visual clutter.
  for(let i=2;i<lipSamples-1;i+=2){
    const t=i/lipSamples,arch=Math.sin(t*Math.PI);
    const w=.12+.26*(arch**1.15);
    line(lipRolePoints.upperOuter[i],lipRolePoints.upperMid[i],'mouth','mouth',{lipBand:'rib',weight:w});
    line(lipRolePoints.upperMid[i],lipRolePoints.upperInner[i],'mouth','mouth',{lipBand:'rib',weight:w*.85});
    line(lipRolePoints.lowerInner[i],lipRolePoints.lowerMid[i],'mouth','mouth',{lipBand:'rib',weight:w*.85});
    line(lipRolePoints.lowerMid[i],lipRolePoints.lowerOuter[i],'mouth','mouth',{lipBand:'rib',weight:w*1.05});
  }

  // Slim almond optics frame smooth, open pupils. Metadata lets the renderer
  // blink smoothly and relax eyelids naturally with gaze.
  for(const center of [468,473]){
    const [x,y,z]=points[center].p,sign=Math.sign(x),upper=[],lower=[],outer=[],inner=[];
    for(let i=0;i<=32;i++){
      const t=i/32,dx=(t-.5)*.405,arch=Math.sin(t*Math.PI),slant=dx*sign*.085;
      upper.push(add([x+dx,y+slant+.058*arch,z-.065+.080*arch],'optic',.48,'eye',{eyeCenter:center,lid:'upper',lidArch:arch}));
      lower.push(add([x+dx,y+slant-.045*arch,z-.065+.080*arch],'optic',.32,'eye',{eyeCenter:center,lid:'lower',lidArch:arch}));
      const a=t*Math.PI*2;
      outer.push(add([x+Math.cos(a)*.060,y+Math.sin(a)*.039,z+.029],'iris',.62,'eye',{eyeCenter:center,irisPart:'ring'}));
      inner.push(add([x+Math.cos(a)*.029,y+Math.sin(a)*.024,z+.032],'iris',.46,'eye',{eyeCenter:center,irisPart:'ring'}));
    }
    for(let i=1;i<=32;i++){
      line(upper[i-1],upper[i],'optic','eye');line(lower[i-1],lower[i],'optic','eye');
      line(outer[i-1],outer[i],'iris','eye');if(i<12||i>17)line(inner[i-1],inner[i],'iris','eye');
    }
    const glint=add([x-.021,y+.019,z+.035],'iris',.85,'eye',{eyeCenter:center,irisPart:'glint'});
    line(glint,add([x-.006,y+.025,z+.035],'iris',.75,'eye',{eyeCenter:center,irisPart:'glint'}),'iris','eye');
  }

  // Receding rings continue the oval into a rounded bald cranium, rather than
  // making a flat outline around the face. Fine triangles close behind it.
  const oval=[10];let previous=-1,current=10;
  for(let i=0;i<40;i++){
    const next=(data.features?.oval||[]).flatMap(([a,b])=>a===current?[b]:b===current?[a]:[]).find(id=>id!==previous);
    if(next===undefined||next===10)break;oval.push(next);previous=current;current=next;
  }
  const skull=[oval];
  for(let row=1;row<=9;row++){
    const t=row/10,s=Math.cos(t*Math.PI/2)+.11*Math.sin(t*Math.PI),ring=[];
    for(let col=0;col<oval.length;col++){
      const [x,y,z]=points[oval[col]].p;
      ring.push(add([x*s,y*s+.32*Math.sin(t*Math.PI),lerp(z,-1.10,t)],'skull',.33+noise(col+row*71)*.28,'circuit'));
    }skull.push(ring);
  }
  const cap=add([0,.06,-1.10],'skull',.3,'circuit');
  for(let row=1;row<skull.length;row++)for(let col=0;col<oval.length;col++){
    const next=(col+1)%oval.length,a=skull[row-1][col],b=skull[row-1][next],c=skull[row][col],d=skull[row][next];
    triangle(a,b,c);triangle(c,b,d);
  }
  for(let col=0;col<oval.length;col++)triangle(skull.at(-1)[col],skull.at(-1)[(col+1)%oval.length],cap);

  // The neck and clavicle lattice dissolve before meeting the page.
  const neck=[];
  for(let row=0;row<12;row++){
    const t=row/11,ring=[],radius=.33+.055*t+.30*t**4;
    for(let col=0;col<32;col++){
      const a=col/32*Math.PI*2;
      ring.push(add([Math.cos(a)*radius,-.97-t*.93,-.42+Math.sin(a)*(.28+.06*t)],'shoulder',.35));
    }neck.push(ring);
  }
  for(let row=0;row<neck.length;row++)for(let col=0;col<32;col++){
    const next=(col+1)%32;line(neck[row][col],neck[row][next],'shoulder');
    if(row){line(neck[row-1][col],neck[row][col],'shoulder');line(neck[row-1][col],neck[row][next],'shoulder');}
  }

  // Broken triangular fragments dissolve locally, with no frame or backdrop.
  for(let i=0;i<52;i++){
    const source=points[oval[Math.floor(noise(i+67)*oval.length)]].p,side=source[0]<0?-1:1;
    const p=[source[0]+side*(.065+noise(i+34)*.23),source[1]+(noise(i+90)-.45)*.23,source[2]-(.05+noise(i+19)*.36)],ids=[];
    for(let j=0;j<3;j++)ids.push(add([p[0]+(noise(i*8+j+12)-.5)*.15,p[1]+(noise(i*7+j+81)-.5)*.16,p[2]+(noise(i*9+j+122)-.5)*.12],'fragment',.13+noise(i)*.24));
    line(ids[0],ids[1],'fragment');if(i%3!==0)line(ids[1],ids[2],'fragment');if(i%4===0)line(ids[2],ids[0],'fragment');
  }
  for(const point of points)if(point.kind==='face'&&inSeam(point.p))point.hidden=true;
  return {points,edges,panels,lipContours:lipRolePoints,centerY:-.20,height:3.34,maxY:1.44,eyeY:.447,minY:-1.90};
}
