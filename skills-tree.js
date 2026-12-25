import { skillGroups } from './content.js';

// Chart coordinates are local to a constellation. Each path is a walk through
// its numbered stars. Branches share endpoints, never a second copy of a skill.
const formations = [
  ['#a2d9ff', [55,0], ['0123450','264'], [[65,112],[178,69],[310,96],[350,170],[211,218],[87,192],[181,138]]],
  ['#95eee2', [380,45], ['0123','2456'], [[45,167],[130,96],[203,142],[287,71],[295,210],[364,157],[358,85]]],
  ['#f7cd98', [750,0], ['01234','15'], [[42,130],[132,74],[206,171],[302,214],[366,134],[293,87]]],
  ['#a8bfff', [0,210], ['0123450','14'], [[52,158],[111,92],[250,71],[352,135],[265,212],[130,201]]],
  ['#ffd499', [335,295], ['01234','256'], [[50,87],[125,168],[211,130],[295,78],[351,148],[274,211],[137,223]]],
  ['#b6e9fa', [650,225], ['01234567','13'], [[42,93],[148,131],[226,72],[293,128],[365,83],[332,203],[190,215],[70,184]]],
  ['#d1bafb', [975,175], ['01234','2567','589'], [[44,185],[96,117],[183,164],[256,107],[182,67],[266,210],[350,167],[365,77],[175,230],[87,223]]],
  ['#84ddbc', [85,455], ['012340','456'], [[58,104],[200,69],[334,98],[366,183],[229,145],[134,200],[51,170]]],
  ['#ffd2c0', [485,480], ['0123456','270'], [[52,156],[132,75],[222,131],[306,81],[363,156],[297,216],[190,209],[96,211]]],
  ['#b3cdfc', [860,440], ['0123456','3781'], [[41,130],[129,73],[210,115],[302,67],[368,132],[282,212],[151,220],[275,142],[122,155]]],
];
const icons = {
  "Elastic": "elasticsearch",
  "Google Cloud": "googlecloud",
  "Firebase": "firebase",
  "Linux": "linux",
  "Python": "python",
  "C": "c",
  "C++": "cplusplus",
  "Java": "java",
  "JavaScript": "javascript",
  "TypeScript": "typescript",
  "TensorFlow": "tensorflow",
  "PyTorch": "pytorch",
  "React": "react",
  "Flask": "flask"
};
const evidence = {
  "Google Cloud": "cloud",
  "Cloud architecture": "cloud",
  "Firebase Authentication": "save",
  "Firebase Hosting": "mma",
  "Cloud Functions": "site",
  "Python": "seas",
  "C": "linux",
  "JavaScript": "site",
  "TypeScript": "web",
  "React": "web",
  "Flask": "mma",
  "Scheduled data refreshes": "mma",
  "Data pipelines": "mma",
  "Social bot detection": "research",
  "Domain adaptation": "research",
  "Metadata models": "research",
  "Relational graph models": "research"
};

export function mountSkills(host, lifecycle, {node,star,describe,proof}) {
  const {on,cleanup}=lifecycle;
  const viewport=node('div','tree-window');
  viewport.setAttribute('role','group');
  viewport.setAttribute('aria-label','Skills Tree. Use arrow keys or click stars to inspect skills.');
  const sky=node('div','tree-sky');
  const note=node('div','sky-note');
  note.setAttribute('aria-live','polite');
  const tip=node('div','skill-popover');
  tip.setAttribute('aria-hidden','true');
  tip.hidden=true;
  viewport.append(sky,tip);
  let preview;
  function hidePreview(){
    preview?.button.classList.remove('previewing');
    preview=null;
    tip.hidden=true;
  }
  function showPreview(item){
    if(preview===item)return;
    hidePreview();
    preview=item;
    item.button.classList.add('previewing');
    tip.textContent=item.label;
    tip.style.setProperty('--tint',item.button.style.getPropertyValue('--tint'));
    tip.hidden=false;
    positionPreview();
  }
  function positionPreview(){
    if(!preview)return;
    const r=preview.button.getBoundingClientRect(),box=viewport.getBoundingClientRect();
    const x=r.left+r.width/2-box.left,y=r.top+r.height/2-box.top;
    const tw=tip.offsetWidth,th=tip.offsetHeight;
    tip.style.left=Math.max(5,Math.min(x+tw+18<w?x+13:x-tw-13,w-tw-5))+'px';
    tip.style.top=Math.max(5,Math.min(y>th+14?y-th-9:y+9,h-th-5))+'px';
  }
  const stars=[],groups=[];
  const svgTag=tag=>document.createElementNS('http://www.w3.org/2000/svg',tag);
  const webLinks=svgTag('svg');
  webLinks.classList.add('constellation-web');
  webLinks.setAttribute('aria-hidden','true');
  sky.append(webLinks);
  formations.forEach(([tint,origin,paths,entries],gi)=>{
    const catalog=skillGroups[gi],{title:name,short}=catalog;
    const field=node('div','constellation');
    field.style.setProperty('--tint',tint);
    const title=node('button','formation-name',name);
    title.type='button';
    title.setAttribute('aria-label','Select '+name);
    const minY=Math.min(...entries.map(e=>e[1]));
    const meanX=entries.reduce((sum,e)=>sum+e[0],0)/entries.length;
    title.style.left=Math.round(meanX)+'px';
    title.style.top=Math.round(Math.max(6,minY-32))+'px';
    const lines=svgTag('svg');
    lines.setAttribute('aria-hidden','true');
    const group={name,origin,field,title,short,catalog,meanX,minY,items:[]};
    groups.push(group);
    field.append(lines,title);
    sky.append(field);
    entries.forEach(([x,y],j)=>{
      const label=catalog.items[j],key=evidence[label],icon=icons[label];
      const button=star(0,0,label,tint);
      button.style.left=x+'px';
      button.style.top=y+'px';
      button.style.setProperty('--delay',j*47+'ms');
      button.style.setProperty('--pulse-dur',(2.7+((gi*7+j*13)%19)*0.16).toFixed(2)+'s');
      button.style.setProperty('--pulse-delay',(-((gi*5+j*11)%23)*0.24).toFixed(2)+'s');
      button.setAttribute('aria-pressed','false');
      const caption=node('span','tree-caption',label);
      button.append(caption);
      field.append(button);
      const item={group,x,y,label,key,icon,button,caption,neighbors:new Set()};
      group.items.push(item);
      stars.push(item);
      button.onpointermove=e=>{
        if(e.pointerType==='mouse'&&(e.movementX||e.movementY))display(item);
      };
      button.onpointerenter=e=>{if(e.pointerType!=='touch')showPreview(item)};
      button.onpointerleave=()=>{if(preview===item&&!button.matches(':focus-visible'))hidePreview()};
      button.onfocus=()=>{
        if(button.matches(':focus-visible')){display(item);showPreview(item)}
      };
      button.onblur=()=>{if(preview===item)hidePreview()};
      button.onclick=e=>{
        display(item);
        if(e.pointerType==='touch')showPreview(item);
      };
      button.onkeydown=e=>{
        const direction={ArrowRight:[1,0],ArrowLeft:[-1,0],ArrowDown:[0,1],ArrowUp:[0,-1]}[e.key];
        if(!direction)return;
        e.preventDefault();
        const [dx,dy]=direction;
        let best=Infinity,next;
        for(const other of stars){
          const u=other.u-item.u,v=other.v-item.v;
          const forward=u*dx+v*dy, distance=forward+Math.abs(u*dy-v*dx)*2;
          if(forward>0&&distance<best){best=distance;next=other;}
        }
        next?.button.focus({preventScroll:true});
      };
    });
    for(const walk of paths){
      const route=[...walk].map(i=>group.items[i]);
      const path=svgTag('polyline');
      path.setAttribute('points',route.map(s=>s.x+','+s.y).join(' '));
      path.setAttribute('vector-effect','non-scaling-stroke');
      path.setAttribute('pathLength',100);
      lines.append(path);
      const trace=path.cloneNode();
      trace.classList.add('trace');
      lines.append(trace);
      route.slice(1).forEach((s,i)=>{s.neighbors.add(route[i]);route[i].neighbors.add(s)});
    }
    title.onclick=()=>display(group.items[0]);
  });
  host.replaceChildren(viewport,note);

  let current;
  function display(item){
    if(current===item)return;
    current?.button.setAttribute('aria-pressed','false');
    if(current?.group!==item.group)current?.group.field.classList.remove('lit');
    current=item;
    item.group.field.classList.add('lit');
    item.button.setAttribute('aria-pressed','true');
    const entry=item.group.catalog;
    const info=proof[item.key] || [entry.context,entry.sourceHref,entry.sourceLabel];
    // Omit constellation category title below the tree; it lives directly above each constellation.
    describe(note,'',item.label,info,item.icon);
  }
  on(viewport,'click',e=>{
    if(e.isTrusted&&e.target.closest('.sky-star')&&innerWidth<=1000&&note.getBoundingClientRect().bottom>innerHeight){
      note.scrollIntoView({block:'nearest'});
    }
  });

  // Always show skill labels in screen space with smart collision placement.
  let cx,cy,scale,fit,w,h,width,height;
  const metrics=document.createElement('canvas').getContext('2d');
  function measure(){
    const compactLabel=w&&w<680;
    if(metrics)metrics.font=(compactLabel?'500 9.5px Space, sans-serif':'500 10.5px Space, sans-serif');
    for(const s of stars)s.half=(metrics?.measureText(s.label).width??s.label.length*5.8)/2+5;
  }
  measure();
  document.fonts.ready.then(()=>{if(lifecycle.active){measure();labels()}});
  const screenX=x=>w/2+(x-cx)*scale,screenY=y=>h/2+(y-cy)*scale;
  function labels(){
    if(!w||!h)return;
    const compactLabel=w<640;
    const occupied=[];
    const hits=([a,b,c,d])=>occupied.some(r=>a<r[2]&&c>r[0]&&b<r[3]&&d>r[1]);
    for(const g of groups){
      const tx=screenX(g.x+g.meanX),ty=screenY(g.y+Math.max(6,g.minY-32));
      const half=((compactLabel?g.short.length*4.6:g.name.length*4.9)+14);
      occupied.push([tx-half,ty-14,tx+half,ty+14]);
    }
    for(const s of stars){
      const x=screenX(s.u),y=screenY(s.v);
      occupied.push([x-9,y-9,x+9,y+9]);
    }
    for(const s of stars){
      const x=screenX(s.u),y=screenY(s.v),half=s.half;
      const center=Math.min(w-half-2,Math.max(half+2,x));
      let placed=false;
      const candidates=[
        [center,y+17],[center,y-17],[x+half+11,y],[x-half-11,y],
        [center,y+29],[center,y-29],[x+half+11,y+12],[x-half-11,y-12],
        [center,y+41],[center,y-41],
      ];
      for(const [tx,ty] of candidates){
        const bounds=[tx-half,ty-8,tx+half,ty+8];
        if(bounds[0]<2 || bounds[1]<2 || bounds[2]>w-2 || bounds[3]>h-2 || hits(bounds))continue;
        occupied.push(bounds);
        s.caption.style.left='calc(50% + '+(tx-x)+'px)';
        s.caption.style.top='calc(50% + '+(ty-y)+'px)';
        placed=true;
        break;
      }
      if(!placed){
        // Fallback: still keep labels visible gently below the star rather than hiding them.
        const fallbackX=Math.min(w-half-2,Math.max(half+2,x));
        s.caption.style.left='calc(50% + '+(fallbackX-x)+'px)';
        s.caption.style.top='calc(50% + 16px)';
      }
      s.caption.hidden=compactLabel&&!placed;
    }
  }
  function layoutSky(){
    fit=Math.min((w-16)/width,(h-20)/height);
    scale=fit;
    cx=width/2;
    cy=height/2;
    sky.classList.add('immediate');
    sky.style.transform='translate3d('+(w/2-cx*scale)+'px,'+(h/2-cy*scale)+'px,0) scale('+scale+')';
    sky.style.setProperty('--inverse',1/scale);
    sky.style.setProperty('--hit',Math.max(26,Math.min(44,58*scale))+'px');
    sky.style.setProperty('--dot',Math.max(4.4,Math.min(7.2,2.8+4.6*scale))+'px');
    const compactTitle=w<640;
    for(const g of groups){
      const text=compactTitle?g.short:g.name;
      if(g.title.textContent!==text)g.title.textContent=text;
    }
    measure();
    labels();
  }
  function drawWeb(){
    webLinks.setAttribute('viewBox','0 0 '+width+' '+height);
    webLinks.style.width=width+'px';
    webLinks.style.height=height+'px';
    webLinks.replaceChildren();
    const bridges=[[0,1],[0,3],[1,2],[1,4],[2,5],[3,4],[4,5],[5,6],[3,7],[4,8],[5,8],[6,9],[7,8],[8,9]];
    for(const [a,b] of bridges){
      const ga=groups[a],gb=groups[b];
      if(!ga||!gb)continue;
      const sa=ga.items[a%ga.items.length],sb=gb.items[(b+1)%gb.items.length];
      const line=svgTag('line');
      line.setAttribute('x1',sa.u);line.setAttribute('y1',sa.v);
      line.setAttribute('x2',sb.u);line.setAttribute('y2',sb.v);
      line.setAttribute('vector-effect','non-scaling-stroke');
      webLinks.append(line);
    }
  }
  function resize(){
    if(w===viewport.clientWidth&&h===viewport.clientHeight)return;
    w=viewport.clientWidth;h=viewport.clientHeight;
    if(!w||!h)return;
    const tall=w/h<1.12;
    const wideOrigins=[[35,28],[405,46],[790,26],[10,285],[380,315],[745,270],[1030,260],[75,555],[475,565],[865,545]];
    const tallOrigins=[[0,28],[385,48],[10,280],[385,295],[0,535],[385,550],[15,795],[385,815],[5,1055],[385,1075]];
    width=tall?790:1430;height=tall?1345:835;
    groups.forEach((g,i)=>{
      [g.x,g.y]=tall?tallOrigins[i]:wideOrigins[i];
      g.field.style.transform='translate('+g.x+'px,'+g.y+'px)';
      for(const s of g.items){s.u=g.x+s.x;s.v=g.y+s.y}
    });
    drawWeb();
    layoutSky();
  }
  const observer=new ResizeObserver(resize);
  observer.observe(viewport);
  cleanup(()=>observer.disconnect());
  resize();
  display(stars[0]);
  // Illuminate the nearest skill-tree constellation on pointer proximity instead of global ambient lines.
  let nearGroup;
  on(viewport,'pointermove',e=>{
    if(e.pointerType==='touch'||!w||!h)return;
    const rect=viewport.getBoundingClientRect();
    const px=e.clientX-rect.left,py=e.clientY-rect.top;
    let best=118,match;
    for(const s of stars){
      const dist=Math.hypot(screenX(s.u)-px,screenY(s.v)-py);
      if(dist<best){best=dist;match=s.group;}
    }
    if(match!==nearGroup){
      nearGroup?.field.classList.remove('is-glow');
      nearGroup=match;
      nearGroup?.field.classList.add('is-glow');
    }
  });
  on(viewport,'pointerleave',()=>{nearGroup?.field.classList.remove('is-glow');nearGroup=undefined;});
  on(document,'keydown',e=>{if(e.key==='Escape'&&preview)hidePreview()});
}
