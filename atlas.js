// Positions are authored in chart coordinates. The marks are native buttons,
// so keyboard, touch and pointer users all get the same evidence and links.
function showSelection(container,event) {
  if(!event.isTrusted || innerWidth>1000)return;
  const detail=container.querySelector('.sky-note,.orbit-detail');
  if(detail && detail.getBoundingClientRect().bottom>innerHeight)
    detail.scrollIntoView({block:'nearest'});
}
const about = '/about.html', work = '/experience.html', education = work + '#education';
const projects = '/projects.html', documents = '/credentials.html', git = projects + '#open-source';
const proof = {
  security: ['At CyberMaxx, I integrate SIEM, EDR and network security platforms across client environments.',work,'Current role'],
  defense: ['I assess vulnerabilities, analyze security logs and tune firewall and intrusion detection controls at CyberMaxx.',work,'Security work'],
  network: ['My networking credentials include CompTIA Network+ and Security+.',documents,'View credentials'],
  linux: ['My systems coursework at UMBC covered shell implementation, priority scheduling, POSIX threads and FUSE filesystems.',git,'Systems repositories'],
  degree: ['Programming languages from my technical background. My computer science degree at UMBC focused on AI and machine learning.', '/assets/Evan-Bartkowski-Resume.pdf','Open résumé'],
  ml: ['My AI and machine learning background includes neural networks and social bot detection research at UMBC.',education,'Education and research'],
  research: ['Our team studied how metadata and relational graph models transfer between Twitter and Reddit for social bot detection.',git,'Research repository'],
  cloud: ['I earned Google Cloud’s Professional Cloud Architect certification in July 2025.',documents,'View credentials'],
  water: ['Starlight Fishing combines a living ocean, changing weather and an interactive aquarium in a browser game.',projects+'#starlight','Starlight Fishing'],
  save: ['Starlight Fishing uses Firebase for captain accounts and cloud saves.',projects+'#starlight','Starlight Fishing'],
  rail: ['My DREADRAIL prototype combines an interactive 3D scene, physical controls and environmental audio.',projects+'#rail','DREADRAIL'],
  seas: ['Seven Seas uses Python and Pygame for the game loop, with OpenCV for cinematic sequences.',projects+'#seas','Seven Seas'],
  desk: ['Small Hours connects a Tkinter desktop interface, character progression, a world map and persistent save slots.',projects+'#hours','Small Hours'],
  web: ['In JinxKiss, React and TypeScript manage card draws, local custom decks and game modes.',projects+'#jinx','JinxKiss'],
  mma: ['MMA Cipher prepares fighter and event data with Python and Flask, then publishes static pages through Firebase Hosting.',projects+'#mma','MMA Cipher'],
  site: ['This portfolio uses semantic HTML, CSS and JavaScript for its layouts, celestial scenes and interactive tools.',git,'Portfolio code'],
};
const fields = [
 ['Cybersecurity', [['SIEM','security'],['EDR','security'],['Elastic','security','elasticsearch'],['Greenbone','defense'],['SentinelOne','security'],['CrowdStrike','security']]],
 ['Software engineering', [['Linux','linux','linux'],['POSIX threads','linux'],['Scheduling','linux'],['FUSE','linux'],['Tkinter','desk'],['Save systems','desk']]],
 ['AI & machine learning', [['TensorFlow','ml','tensorflow'],['PyTorch','ml','pytorch'],['Neural nets','ml'],['NLP','ml'],['Graph models','research'],['Adaptation','research']]],
 ['Cloud computing', [['Google Cloud','cloud','googlecloud'],['Firebase','save','firebase'],['Hosting','mma'],['Cloud saves','save'],['Authentication','save'],['Architecture','cloud']]],
 ['Networking & infrastructure', [['Firewalls','defense'],['IDS','defense'],['FortiGate','security'],['Network+','network'],['Honeypots','defense'],['Canary','security']]],
 ['Game development', [['Three.js','rail','threejs'],['Canvas','water'],['Pygame','seas'],['OpenCV','seas','opencv'],['Web Audio','water'],['Camera','rail']]],
 ['Web development', [['React','web','react'],['Flask','mma','flask'],['HTML','site','html5'],['CSS','site','css3'],['UI state','web'],['Local storage','web']]],
 ['Programming languages', [['Python','seas','python'],['C','linux','c'],['C++','degree','cplusplus'],['Java','degree','java'],['JavaScript','site','javascript'],['TypeScript','web','typescript'],['R','degree'],['x86 assembly','degree']]],
];
const patterns = [
 [[14,37],[35,18],[53,41],[84,25],[72,70],[31,77]],
 [[14,21],[35,42],[68,19],[86,46],[58,77],[19,70]],
 [[14,53],[37,22],[58,46],[85,18],[79,76],[41,72]],
 [[16,67],[31,29],[57,18],[84,41],[62,60],[39,78]],
 [[13,34],[39,19],[50,53],[81,27],[84,73],[26,74]],
 [[14,27],[31,60],[50,38],[71,16],[86,58],[55,77]],
 [[14,52],[32,23],[57,31],[83,19],[76,68],[35,78]],
 [[13,18],[37,40],[61,17],[86,32],[87,69],[57,79],[18,71],[60,51]],
];
const routes = ['0123425','0123415','0124523','0123451','0123425','0123452','0123450','0123475671'];
// Smaller asterisms occupy separate parts of the personal chart.
const regions = [
 ['Work',18,7, [[10,24,'CyberMaxx',...proof.security],[24,18,'Lighting design','As a student lighting manager at UMBC, I led more than 30 staff and designed lighting for large events.',work+'#earlier','Earlier roles'],[32,33,'Nature education','At Ward YMCA I taught ecology, wildlife and conservation to more than 200 children.',work+'#earlier','Earlier roles']]],
 ['Education',61,6, [[48,24,'UMBC','I completed my computer science degree at UMBC in 2025, with a focus on AI and machine learning.',education,'Education'],[63,16,'Georgia Tech','I’m pursuing a master’s in cybersecurity, specializing in information security.',education,'Graduate studies'],[78,27,'AI4ALL','I completed AI4ALL Ignite in September 2024.',documents,'Learning records']]],
 ['Projects',80,38, [[90,49,'Starlight Fishing',...proof.water],[74,57,'MMA Cipher',...proof.mma],[62,44,'Small Hours',...proof.desk],[51,57,'Seven Seas',...proof.seas]]],
 ['Interests',19,55, [[11,44,'Wrestling','I joined the wrestling team at Patterson Mill. Two photographs from those years appear in my story.',about,'Personal story'],[29,46,'Volleyball','I played volleyball alongside wrestling and programming in high school.',about,'Personal story'],[40,64,'Early curiosity','As a kid, I pictured myself uncovering fossils. Later, a Java class changed what I wanted to explore.',about,'How I got started']]],
 ['Credentials',24,92, [[12,81,'Security+', 'My first CompTIA security certification was issued in March 2025.',documents,'View credentials'],[25,70,'Google Cloud',...proof.cloud],[38,83,'Microsoft Purview','I earned Microsoft’s Information Security Administrator Associate credential in December 2026.', '/blog/microsoft-information-security-administrator.html','SC-401 study hub']]],
 ['Creative work',72,93, [[54,77,'DREADRAIL',...proof.rail],[68,68,'JinxKiss',...proof.web],[75,83,'Jurassic Domination','I’m prototyping species behavior, predator sensing and procedural territory maps.',projects+'#jurassic','Project overview'],[89,74,'Portfolio',...proof.site]]],
];
const milestones = [
 ['Feb 2022','Honor','NSCS','I joined the National Society of Collegiate Scholars as a lifetime member.',documents],
 ['May 2023','Work','Ward YMCA','I designed nature lessons for more than 200 children as a nature specialist.',work+'#earlier'],
 ['Aug 2024','Work','UMBC events','After working as a technician, I became lighting student manager for Events & Conference Services.',work+'#earlier'],
 ['Sep 2024','Study','AI4ALL','I completed the AI4ALL Ignite program.',documents],
 ['Jan 2025','Project','Seven Seas','I created the public repository for my Python underwater RPG on January 25.',projects+'#seas'],
 ['Mar 2025','Credential','Security+','I earned CompTIA Security+ on March 22, followed by CySA+ and CSAP in June.',documents],
 ['2025','Study','UMBC degree','I completed my B.S. in Computer Science, focusing on artificial intelligence and machine learning.',education],
 ['Jul 2025','Credential','Cloud Architect',proof.cloud[0],documents],
 ['Aug 2025','Work','CyberMaxx','I joined CyberMaxx as a Cybersecurity Operations Implementation Engineer.',work],
 ['Oct 2025','Credential','Network+','I earned my CompTIA Network+ certification.',documents],
 ['Sep 2026','Project','Starlight Fishing','I created the public repository for my browser fishing game on September 25.',projects+'#starlight'],
 ['Dec 2026','Credential','Microsoft','I earned the Information Security Administrator Associate credential on December 20.',documents],
 ['In progress','Study','Georgia Tech','I’m working toward an M.S. in Cybersecurity with a specialization in Information Security. Expected December 2028.',education],
];

function node(tag, css, text) {
  const n = document.createElement(tag);
  n.className = css;
  if (text) n.textContent = text;
  return n;
}
function star(x, y, title, color) {
  const b = node('button','sky-star');
  b.type = 'button';
  b.setAttribute('aria-label',title);
  b.style.cssText = '--x:'+x+'%;--y:'+y+'%;--tint:'+color;
  b.append(node('i','spark'));
  return b;
}
function describe(host, label, title, [description,href,link], icon) {
  const copy = node('div','sky-copy');
  copy.append(node('small','sky-kind',label), node('h3','sky-title',title),node('p','',description));
  const a = node('a','sky-source',link+' ↗');
  a.href = href;
  if(icon) {
    const img = node('img','technology-mark');
    img.width = img.height = 35; img.alt = '';
    img.src = '/assets/skills/devicon/'+icon+'.svg';
    copy.prepend(img);
  }
  copy.append(a);
  host.replaceChildren(copy);
}
function chart(host) {
  const plane = node('div','sky-plane');
  const links = document.createElementNS('http://www.w3.org/2000/svg','svg');
  links.setAttribute('viewBox','0 0 100 100');
  links.setAttribute('preserveAspectRatio','none');
  links.setAttribute('aria-hidden','true');
  plane.append(links);
  const note = node('div','sky-note');
  note.setAttribute('aria-live','polite');
  host.append(plane,note);
  return {plane,links,note};
}
function connect(links,points,sequence,color) {
  const path = document.createElementNS(links.namespaceURI,'polyline');
  path.setAttribute('points',[...sequence].map(id=>points[id].slice(0,2).join(',')).join(' '));
  path.setAttribute('fill','none');
  path.setAttribute('vector-effect','non-scaling-stroke');
  path.setAttribute('stroke',color);
  links.append(path);
  return path;
}
const colors = ['#adcfff','#ffd999','#c8adff','#88e9dc','#f9bdac','#b9d5ff','#a3e5f8','#ffc88a'];
function select(button) {
  for (const item of button.parentElement.querySelectorAll('button')) item.setAttribute('aria-pressed',String(item===button));
}
function personal(host) {
  const {plane,links,note} = chart(host);
  const nav = node('div','sky-index');
  const paths = [];
  regions.forEach(([label,x,y,points],i)=>{
    const legend = node('span','sky-legend',label);
    legend.style.cssText='left:'+x+'%;top:'+y+'%';
    plane.append(legend);
    paths.push(connect(links,points,points.map((_,j)=>j).join(''),colors[i]));
    const tab=node('button','',label);
    nav.append(tab);
    points.forEach(([u,v,title,...info],j)=>{
      const b=star(u,v,title,colors[i]);
      if (u<18) b.classList.add('near-west');
      if (u>82) b.classList.add('near-east');
      b.dataset.caption=title;
      b.onclick=()=>{
        select(b); select(tab);
        paths.forEach((path,k)=>path.classList.toggle('lit',i===k));
        describe(note,label,title,info);
        if (title==='Starlight Fishing' && b.dataset.visited) {
          note.querySelector('p').textContent='A bottle drifts past the Pleiades. Inside, a note reads “The ocean remembers every captain.”';
        }
        b.dataset.visited='1';
      };
      if(!j)tab.onclick=()=>b.click();
      plane.append(b);
    });
  });
  host.append(nav);
  nav.firstChild.click();
  host.onclick=e=>{if(e.target.closest('button'))showSelection(host,e)};
}
function skills(host) {
  const {plane,links,note}=chart(host);
  const menu=node('div','field-index');
  host.prepend(menu);
  fields.forEach(([category,items],i)=>{
    const tab=node('button','',category);
    tab.onclick=()=>{
      select(tab);
      plane.replaceChildren(links);
      links.replaceChildren();
      connect(links,patterns[i],routes[i],colors[i]).classList.add('lit');
      items.forEach(([title,key,logo],j)=>{
        const [x,y]=patterns[i][j], b=star(x,y,title,colors[i]);
        b.append(node('span','star-name',title));
        b.onclick=()=>{select(b);describe(note,category,title,proof[key],logo)};
        plane.append(b);
        if(!j)b.click();
      });
    };
    menu.append(tab);
  });
  menu.firstChild.click();
  plane.onclick=e=>{if(e.target.closest('button'))showSelection(host,e)};
}
function journey(host) {
  const track = node('ol','orbit-track');
  const legend = node('div','track-key');
  const detail = node('div','orbit-detail');
  detail.setAttribute('aria-live','polite');
  const types=['Work','Study','Credential','Project','Honor'];
  const y=[50,33,36,59,69,55,31,24,39,63,70,54,32];
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 1200 100'); svg.setAttribute('preserveAspectRatio','none');
  svg.setAttribute('aria-hidden','true');
  connect(svg,y.map((v,i)=>[i*100,v]),'0123456789abc'.split('').map(x=>parseInt(x,16)),'#acc7ff');
  types.forEach((name,i)=>{
    const key = node('span','',name);
    key.style.setProperty('--tint',colors[i]);
    legend.append(key);
  });
  milestones.forEach(([date,kind,title,text,url],i)=>{
    const li=node('li','');
    li.style.cssText='--tint:'+colors[types.indexOf(kind)]+';--altitude:'+y[i]+'%';
    const b=node('button','milestone');
    b.append(node('small','',date),node('i','spark'),node('span','',title));
    b.setAttribute('aria-label',[date,kind,title].join(', '));
    b.onclick=()=>{
      host.style.setProperty('--tint',colors[types.indexOf(kind)]);
      track.querySelectorAll('button').forEach(other=>other.setAttribute('aria-pressed',String(b===other)));
      viewport.scrollTo({left: li.offsetLeft + li.offsetWidth/2 - viewport.clientWidth/2, behavior:
        viewport.matches(':focus-within') && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'instant'});
      describe(detail,date+'  /  '+kind,title,[text,url,'View details']);
    };
    li.append(b);
    track.append(li);
  });
  const viewport=node('div','orbit-window');
  const arc=node('div','orbit-arc');
  arc.append(svg,track);
  const prev=node('button','orbit-prev','←'),next=node('button','orbit-next','→');
  for(const [control,direction] of [[prev,-1],[next,1]]) {
    control.setAttribute('aria-label',direction<0?'Previous milestone':'Next milestone');
    control.onclick=()=>{
      const buttons=[...track.querySelectorAll('button')];
      const index=buttons.findIndex(b=>b.getAttribute('aria-pressed')==='true');
      buttons[(index+direction+buttons.length)%buttons.length].click();
    };
  }
  viewport.append(arc);
  host.append(legend,viewport,detail,prev,next);
  track.children[8].firstChild.click();
  track.onclick=e=>showSelection(host,e);
}
export function mountAtlas() {
  for(const [id,paint] of [['personal-chart',personal],['career-chart',journey],['skill-chart',skills]]){
    const host=document.getElementById(id);
    if (host) paint(host);
  }
}
