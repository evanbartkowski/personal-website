import { skillGroups } from './content.js';

// Chart coordinates are local to a constellation. Each path is a walk through
// its numbered stars. Branches share endpoints, never a second copy of a skill.
const formations = [
  ['Cybersecurity','Security','#a2d9ff', [55,0], ['0123450','264'], [
    [65,112,'SIEM integration','security'],[178,69,'EDR deployment','security'],
    [310,96,'Security log analysis','defense'],[350,170,'Vulnerability assessment','defense'],
    [211,218,'Security workflow automation'],[87,192,'Client onboarding'],[181,138,'Platform configuration']
  ]],
  ['Security platforms','Platforms','#95eee2', [380,45], ['0123','2456'], [
    [45,167,'SentinelOne','security'],[130,96,'CrowdStrike','security'],[203,142,'Elastic','security','elasticsearch'],
    [287,71,'Devo'],[295,210,'LevelBlue'],[364,157,'OSSIM'],[358,85,'Greenbone','defense']
  ]],
  ['Networking','Networking','#f7cd98', [750,0], ['01234','15'], [
    [42,130,'Firewall tuning','defense'],[132,74,'IDS tuning','defense'],[206,171,'FortiGate','security'],
    [302,214,'Canary','security'],[366,134,'Honeypot configuration','defense'],[293,87,'Network+','network']
  ]],
  ['Cloud computing','Cloud','#a8bfff', [0,210], ['0123450','14'], [
    [52,158,'Google Cloud','cloud','googlecloud'],[111,92,'Firebase','save','firebase'],[250,71,'Hosting','mma'],
    [352,135,'Cloud saves','save'],[265,212,'Authentication','save'],[130,201,'Architecture','cloud']
  ]],
  ['Software engineering','Engineering','#ffd499', [335,295], ['01234','256'], [
    [50,87,'Linux','linux','linux'],[125,168,'Shell implementation','linux'],[211,130,'POSIX threads','linux'],
    [295,78,'Thread synchronization','linux'],[351,148,'Priority scheduling','linux'],
    [274,211,'FUSE filesystems','linux'],[137,223,'Kernel-module integration','linux']
  ]],
  ['Programming languages','Languages','#b6e9fa', [650,225], ['01234567','13'], [
    [42,93,'Python','seas','python'],[148,131,'C','linux','c'],[226,72,'C++','degree','cplusplus'],
    [293,128,'Java','degree','java'],[365,83,'R','degree'],[332,203,'x86 assembly','degree'],
    [190,215,'JavaScript','site','javascript'],[70,184,'TypeScript','web','typescript']
  ]],
  ['AI & machine learning','AI / ML','#d1bafb', [975,175], ['01234','2567','589'], [
    [44,185,'TensorFlow','ml','tensorflow'],[96,117,'PyTorch','ml','pytorch'],[183,164,'Neural networks','ml'],
    [256,107,'Convolutional neural networks','ml'],[182,67,'Adversarial neural networks','ml'],
    [266,210,'Random forests'],[350,167,'Natural language processing','ml'],[365,77,'Domain adaptation','research'],
    [175,230,'Metadata models','research'],[87,223,'Relational graph models','research']
  ]],
  ['Web development','Web','#84ddbc', [85,455], ['012340','456'], [
    [58,104,'React','web','react'],[200,69,'Flask','mma','flask'],[334,98,'HTML','site','html5'],
    [366,183,'CSS','site','css3'],[229,145,'Responsive interfaces','site'],[134,200,'Browser storage','web'],
    [51,170,'UI state management','web']
  ]],
  ['Desktop applications','Desktop','#ffd2c0', [485,480], ['0123456','270'], [
    [52,156,'Tkinter','desk'],[132,75,'Native desktop interfaces','desk'],[222,131,'Save / load systems','desk'],
    [306,81,'Persistent state','desk'],[363,156,'Save slots','desk'],[297,216,'Simulation logic','desk'],
    [190,209,'World maps','desk'],[96,211,'Windows packaging']
  ]],
  ['Game development','Games','#b3cdfc', [860,440], ['0123456','3781'], [
    [41,130,'Three.js','rail','threejs'],[129,73,'HTML5 Canvas','water'],[210,115,'Web Audio','water'],
    [302,67,'Pygame','seas'],[368,132,'OpenCV','seas','opencv'],[282,212,'Camera systems','rail'],
    [151,220,'Enemy simulation'],[275,142,'Run-based progression'],[122,155,'Collection systems']
  ]]
];

export function mountSkills(host, lifecycle, {node,star,describe,proof}) {
  const {on,cleanup}=lifecycle;
  const catalog=new Map(skillGroups.flatMap(group=>group.items.map(name=>[name,group])));
  const controls=node('div','tree-tools');
  controls.innerHTML=`<form role="search"><input type="search" aria-label="Find a skill" placeholder="Find a skill" autocomplete="off" maxlength="80">
    <button aria-label="Search skills">↵</button><div class="tree-results" hidden></div></form>
    <button type="button" aria-label="Zoom out">−</button><button type="button" aria-label="Zoom in">+</button>
    <button type="button" class="tree-reset">Reset view</button>`;
  const [form,minus,plus,reset]=controls.children;
  const [input,,results]=form.children;
  const viewport=node('div','tree-window');
  viewport.setAttribute('role','group');
  viewport.setAttribute('aria-label','Skills Tree. Use arrow keys between stars, plus and minus to zoom, Home to reset.');
  const sky=node('div','tree-sky');
  const note=node('div','sky-note');
  note.setAttribute('aria-live','polite');
  viewport.append(sky);
  const stars=[],groups=[];
  const svgTag=tag=>document.createElementNS('http://www.w3.org/2000/svg',tag);
  const webLinks=svgTag('svg');
  webLinks.classList.add('constellation-web');
  webLinks.setAttribute('aria-hidden','true');
  sky.append(webLinks);
  formations.forEach(([name,short,tint,origin,paths,entries],gi)=>{
    const field=node('div','constellation');
    field.style.setProperty('--tint',tint);
    const title=node('button','formation-name',name);
    title.setAttribute('aria-label','Zoom to '+name);
    const lines=svgTag('svg');
    lines.setAttribute('aria-hidden','true');
    const group={name,origin,field,title,short,items:[]};
    groups.push(group);
    field.append(lines,title);
    sky.append(field);
    entries.forEach(([x,y,label,key,icon],j)=>{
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
      // Scrolling or moving the camera under a stationary cursor must not
      // replace an intentional selection with a different star.
      button.onpointermove=e=>{
        if(e.pointerType==='mouse'&&!pointers.size&&(e.movementX||e.movementY))display(item);
      };
      button.onfocus=()=>{if(button.matches(':focus-visible')&&!pointers.size) reveal(item,false)};
      button.onclick=()=>reveal(item,false);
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
    title.onclick=()=>focusGroup(group);
  });
  host.replaceChildren(controls,viewport,note);

  let current;
  function display(item){
    if(current===item)return;
    current?.button.setAttribute('aria-pressed','false');
    if(current?.group!==item.group)current?.group.field.classList.remove('lit');
    current=item;
    item.group.field.classList.add('lit');
    item.button.setAttribute('aria-pressed','true');
    const entry=catalog.get(item.label);
    const info=proof[item.key] || [entry.context,entry.sourceHref,entry.sourceLabel];
    if(item.key==='linux' && entry?.title==='Linux & systems'){
      describe(note,item.group.name,item.label,[info[0],entry.sourceHref,entry.sourceLabel],item.icon);
    } else describe(note,item.group.name,item.label,info,item.icon);
  }
  function reveal(item,zoom){
    display(item);
    if(zoom)move(item.u,item.v,Math.max(1.45,scale));
    else if(Math.abs(item.u-cx)*scale>w/2-10||Math.abs(item.v-cy)*scale>h/2-10)move(item.u,item.v,scale);
  }
  // Make the chosen skill visible even when its notes sit below a phone's fold.
  on(viewport,'click',e=>{
    if(e.isTrusted&&e.target.closest('.sky-star')&&innerWidth<=1000&&note.getBoundingClientRect().bottom>innerHeight){
      note.scrollIntoView({block:'nearest'});
    }
  });
  function focusGroup(group){
    const z=Math.min(w/420,h/274);
    move(group.x+205,group.y+137,Math.max(fit,z));
    display(group.items[0]);
  }

  // Lay out labels in screen pixels. Reserve each star and region title first,
  // then try alternate positions for names near a neighbour or viewport edge.
  const pointers=new Map();
  let cx,cy,scale,fit,w,h,width,height;
  const metrics=document.createElement('canvas').getContext('2d');
  function measure(){
    if(metrics)metrics.font='500 13px Space, sans-serif';
    for(const s of stars)s.half=(metrics?.measureText(s.label).width??s.label.length*8)/2+5;
  }
  measure();
  document.fonts.ready.then(()=>{if(lifecycle.active){measure();labels()}});
  const screenX=x=>w/2+(x-cx)*scale,screenY=y=>h/2+(y-cy)*scale;
  function labels(){
    const occupied=[];
    const hits=([a,b,c,d])=>occupied.some(r=>a<r[2]&&c>r[0]&&b<r[3]&&d>r[1]);
    for(const g of groups){
      const x=screenX(g.x+205),y=screenY(g.y+20);
      const half=(scale<.56?g.short.length*4.1:g.name.length*5)+6;
      occupied.push([x-half,y-13,x+half,y+13]);
    }
    for(const s of stars){
      const x=screenX(s.u),y=screenY(s.v);
      occupied.push([x-11,y-11,x+11,y+11]);
    }
    for(const s of stars){
      const x=screenX(s.u),y=screenY(s.v),half=s.half;
      let visible=false;
      if(scale>=.62 && scale>fit+.01 && x>0&&x<w&&y>0&&y<h){
        const center=Math.min(w-half,Math.max(half,x));
        for(const [tx,ty] of [[center,y+25],[center,y-25],[x-half-14,y],[x+half+14,y]]){
          const bounds=[tx-half,ty-10,tx+half,ty+10];
          if(bounds[0]<0 || bounds[1]<0 || bounds[2]>w || bounds[3]>h || hits(bounds))continue;
          occupied.push(bounds);
          s.caption.style.left='calc(50% + '+(tx-x)+'px)';
          s.caption.style.top='calc(50% + '+(ty-y)+'px)';
          visible=true;
          break;
        }
      }
      if(s.caption.hidden===visible)s.caption.hidden=!visible;
    }
  }
  function move(x,y,z,instant=false){
    const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));
    const previous=scale;
    scale=clamp(z,fit,3.6);
    const extentX=Math.max(0,(width-w/scale)/2)+w*.14/scale;
    const extentY=Math.max(0,(height-h/scale)/2)+h*.14/scale;
    cx=width/2+clamp(x-width/2,-extentX,extentX);
    cy=height/2+clamp(y-height/2,-extentY,extentY);
    sky.classList.toggle('immediate',instant);
    sky.style.transform='translate3d('+(w/2-cx*scale)+'px,'+(h/2-cy*scale)+'px,0) scale('+scale+')';
    if(previous!==scale){
      sky.style.setProperty('--inverse',1/scale);
      sky.style.setProperty('--hit',Math.min(42,64*scale)+'px');
      sky.style.setProperty('--dot',Math.min(6,2.2+4*scale)+'px');
      for(const g of groups){
        const text=scale<.56?g.short:g.name;
        if(g.title.textContent!==text)g.title.textContent=text;
      }
      viewport.style.touchAction=scale<=fit?'pan-y':'none';
      minus.disabled=scale<=fit;
      plus.disabled=scale>=3.6;
    }
    labels();
  }
  function drawWeb(){
    webLinks.setAttribute('viewBox','0 0 '+width+' '+height);
    webLinks.style.width=width+'px';
    webLinks.style.height=height+'px';
    webLinks.replaceChildren();
    // Delicate gossamer bridge lines weave adjacent constellations together.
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
    const tallOrigins = [[0,0],[375,20],[20,235],[380,250],[0,470],[375,485],[25,710],[375,745],[0,955],[380,975]];
    width=tall?770:1365;height=tall?1215:725;
    groups.forEach((g,i)=>{
      [g.x,g.y]=tall?tallOrigins[i]:g.origin;
      g.field.style.transform='translate('+g.x+'px,'+g.y+'px)';
      for(const s of g.items){s.u=g.x+s.x;s.v=g.y+s.y}
    });
    drawWeb();
    fit=Math.min((w-12)/width,(h-12)/height);
    move(width/2,height/2,fit,true);
  }
  const observer=new ResizeObserver(resize);
  observer.observe(viewport);
  cleanup(()=>observer.disconnect());
  resize();
  display(stars[0]);
  function adjust(factor,x=w/2,y=h/2,dx=0,dy=0,instant=false){
    const z=Math.min(3.6,Math.max(fit,scale*factor));
    const offset=1/scale-1/z;
    move(cx+(x-w/2)*offset-dx/scale,cy+(y-h/2)*offset-dy/scale,z,instant);
  }
  plus.onclick=()=>adjust(1.45);
  minus.onclick=()=>adjust(1/1.45);
  reset.onclick=()=>{move(width/2,height/2,fit);input.value='';results.hidden=true};
  on(viewport,'keydown',e=>{
    if(e.metaKey||e.ctrlKey)return;
    if(e.key==='Home')reset.click();
    else if(['+','='].includes(e.key))plus.click();
    else if(e.key==='-')minus.click();
    else return;
    e.preventDefault();
  });
  // Leave ordinary wheel scrolling to the page.
  on(viewport,'wheel',e=>{
    if(!e.ctrlKey&&!e.metaKey)return;
    e.preventDefault();
    const rect=viewport.getBoundingClientRect();
    adjust(Math.exp(-e.deltaY*.006),e.clientX-rect.left,e.clientY-rect.top,0,0,true);
  },{passive:false});
  let dragged=false;
  function gesture(){
    const [a,b=a]=pointers.values();
    return [(a.x+b.x)/2,(a.y+b.y)/2,Math.hypot(a.x-b.x,a.y-b.y)];
  }
  on(viewport,'pointerdown',e=>{
    if(e.button!==0||pointers.size>=2)return;
    dragged=pointers.size>0;
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    e.target.setPointerCapture(e.pointerId);
  });
  on(viewport,'pointermove',e=>{
    if(!pointers.has(e.pointerId))return;
    const [x,y,span]=gesture();
    if(!dragged&&Math.hypot(e.clientX-x,e.clientY-y)<4)return;
    dragged=true;
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    const [u,v,length]=gesture(),rect=viewport.getBoundingClientRect();
    adjust(span?length/span:1,u-rect.left,v-rect.top,u-x,v-y,true);
  });
  for(const name of ['pointerup','pointercancel','lostpointercapture'])
    on(viewport,name,e=>pointers.delete(e.pointerId));
  on(viewport,'click',e=>{if(dragged&&e.detail)e.stopPropagation()},true);

  function matches(){
    const term=input.value.trim().toLowerCase();
    if(!term)return [];
    const rank=s=>s.label.toLowerCase()===term?0:s.label.toLowerCase().startsWith(term)?1:2;
    const aliases={'Natural language processing':'NLP','Browser storage':'local storage','AI & machine learning':'AI/ML','Relational graph models':'graph models','Neural networks':'neural nets'};
    return stars.filter(s=>[s.label,s.group.name,aliases[s.label],aliases[s.group.name],catalog.get(s.label)?.title].join(' ').toLowerCase().includes(term)).sort((a,b)=>rank(a)-rank(b));
  }
  function choose(item){
    input.value=item.label;
    results.hidden=true;
    reveal(item,true);
    item.button.focus({preventScroll:true});
    if(innerWidth<=1000)note.scrollIntoView({block:'nearest'});
  }
  input.oninput=()=>{
    results.replaceChildren();
    results.hidden=!input.value.trim();
    for(const item of matches().slice(0,6)){
      const option=node('button','',item.label);
      option.type='button';
      option.onclick=()=>choose(item);
      results.append(option);
    }
    if(!results.children.length)results.append(node('p','','No matching skills'));
  };
  form.onsubmit=e=>{e.preventDefault();const [item]=matches();if(item)choose(item)};
  form.onkeydown=e=>{
    if(e.key==='Escape'){results.hidden=true;input.focus()}
    if(e.key==='ArrowDown'&&!results.hidden){
      e.preventDefault();(e.target.nextElementSibling?.closest('.tree-results button')||results.querySelector('button'))?.focus();
    }
  };
  on(form,'focusin',e=>{if(e.target===input&&input.value)input.oninput()});
  form.onfocusout=e=>{if(e.relatedTarget&&!form.contains(e.relatedTarget))results.hidden=true};
  on(document,'pointerdown',e=>{if(!form.contains(e.target))results.hidden=true});
}
