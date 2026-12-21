// Independent waiting times in active seconds. Only one extended event at a
// time, so the surrounding sky has quiet intervals between appearances.
const timings = {
  shower:[38,105,9], aurora:[64,190,26], eclipse:[165,440,41], alignment:[340,780,52],
};
const tau=Math.PI*2;
function orb(c,x,y,r,color) {
  c.beginPath();c.arc(x,y,r,0,tau);c.fillStyle=color;c.fill();
}
function halo(c,x,y,r,rgb) {
  const g=c.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,'rgba('+rgb+',.9)');g.addColorStop(.3,'rgba('+rgb+',.28)');g.addColorStop(1,'rgba('+rgb+',0)');
  orb(c,x,y,r,g);
}
export function renderPassage(c,kind,p,w,h,seed,compact) {
  const unit=Math.min(w,h), x=w*(.16+.68*seed),y=h*(.15+.15*seed);
  if(kind==='shower'){
    for(let i=0;i<(compact?7:14);i++){
      const t=(p-i*(compact?.135:.065))*9;
      if(t<0||t>1)continue;
      const a=w*((seed+i*.381)%1+.06-.24*t),b=h*(.02+((i*.617)%1)*.42+.22*t);
      const tail=c.createLinearGradient(a,b,a+unit*.13,b-unit*.11);
      tail.addColorStop(0,'rgba(255,238,213,'+Math.sin(Math.PI*t)+')');
      tail.addColorStop(1,'rgba(132,183,255,0)');
      c.strokeStyle=tail;c.lineWidth=1.15;c.beginPath();c.moveTo(a,b);c.lineTo(a+unit*.13,b-unit*.11);c.stroke();
    }
  } else if(kind==='aurora'){
    c.globalCompositeOperation='screen';
    for(let i=0;i<3;i++){
      const base=h*(.33+.045*i);
      const glow=c.createLinearGradient(0,base-h*.23,0,base+h*.12);
      const ink=['103,231,204','100,144,255','162,108,226'][i];
      glow.addColorStop(0,'rgba('+ink+',0)');glow.addColorStop(.78,'rgba('+ink+',.35)');glow.addColorStop(1,'rgba('+ink+',0)');
      c.fillStyle=glow;c.beginPath();c.moveTo(0,0);
      for(let n=0;n<=100;n++){
        const t=n*.01;
        c.lineTo(t*w,base+h*(.044*Math.sin(seed+7*t+5*p+i*.25)+.029*Math.sin(16*t-7*p)+.017*Math.sin(31*t+p*9)));
      }
      c.lineTo(w,0);c.closePath();c.fill();
    }
  } else if(kind==='eclipse'){
    const r=unit*.046;
    halo(c,x,y,r*4.8,'255,196,128');orb(c,x,y,r,'#ffebc1');
    orb(c,x+r*(p-.5)*6,y+r*.09,r*1.04,'#040916');
    if (Math.abs(p-.5)<.17) halo(c,x,y-r,r*.42,'255,243,207');
  } else {
    for(let i=-2;i<=2;i++){
      const u=w*(.5+i*.145), v=h*(.29-i*.048+.12*Math.sin(i*2+seed)*Math.cos(Math.PI*p));
      const radius=unit*[.011,.023,.035,.015,.009][i+2];
      halo(c,u,v,radius*1.8,'157,188,255');
      const g=c.createRadialGradient(u-radius*.69,v-radius*.68,0,u,v,radius*1.27);
      g.addColorStop(0,i===1?'#ffd1a6':'#b5dcff');g.addColorStop(.35,'#475e8d');g.addColorStop(.76,'#040a19');
      orb(c,u,v,radius,g);
    }
  }
}
export function createPassages(random) {
  let current;
  const next={};
  function schedule(name,time) {
    const [min,max]=timings[name];
    next[name]=time+min+random()*(max-min);
  }
  for(const name of Object.keys(timings))schedule(name,0);
  return (ctx,time,width,height,compact,exploring)=>{
    if(!current){
      const name=Object.keys(next).find(key=>time>=next[key]);
      if(!name)return '';
      current={name,start:time,duration:timings[name][2]*(.84+.32*random()),seed:random()};
    }
    const {name,start,duration,seed}=current;
    const p=(time-start)/duration;
    if(p>=1){schedule(name,time);current=null;return '';}
    ctx.save();
    ctx.globalAlpha=Math.sin(Math.PI*p)**2*(exploring?.9:name==='shower'?.67:.34);
    renderPassage(ctx,name,p,width,height,seed,compact);
    ctx.restore();
    return name;
  };
}
