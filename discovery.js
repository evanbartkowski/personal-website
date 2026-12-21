function source() {
  if(!document.referrer)return 'direct';
  const host=new URL(document.referrer).hostname;
  if(host===location.hostname)return 'internal';
  if(/(^|\.)github\.com$/.test(host))return 'github';
  if(/(^|\.)linkedin\.com$/.test(host))return 'linkedin';
  if(/(^|\.)(google|bing|duckduckgo|yahoo)\./.test(host))return 'search';
  return 'other';
}

let first=true;
export function countVisit({on,cleanup}) {
  const page=document.body.dataset.page;
  if(!page||navigator.globalPrivacyControl||navigator.doNotTrack==='1'||!['evanbartkowski.com','personal-website-7d04c.web.app','personal-website-7d04c.firebaseapp.com'].includes(location.hostname))return;
  const from=first?source():'internal';
  first=false;
  const events=new Set();
  let sent=false;
  function flush(){
    if(sent||navigator.globalPrivacyControl||navigator.doNotTrack==='1')return;
    sent=true;
    fetch('/api/insights',{method:'POST',keepalive:true,credentials:'omit',referrerPolicy:'origin',
      headers:{'Content-Type':'application/json'},body:JSON.stringify({page,source:from,events:[...events]})}).catch(()=>{});
  }
  on(window,'pagehide',flush);
  cleanup(flush);
  if('IntersectionObserver' in window){
    const observer=new IntersectionObserver(entries=>{
      for (const e of entries) if(e.isIntersecting){events.add(e.target.id);observer.unobserve(e.target);}
    },{rootMargin:'-15% 0px'});
    for(const el of document.querySelectorAll('#journey,#skill-map,#open-source,#universe,#practice,#study'))observer.observe(el);
    cleanup(()=>observer.disconnect());
  }
  const labels={'.sky-enter':'sky','[data-project]':'project','.sky-star':'star','[data-profile="resume"]':'resume','[data-document]':'credential','.repo-list a':'repository','.terminal-launch,.terminal-shell-launch,.cyber-challenge-launch':'lab'};
  on(document,'click',e=>{
    if(e.isTrusted)for(const [selector,name] of Object.entries(labels))if(e.target.closest(selector))events.add(name);
  },true);
}

function renderCode(host,data){
  const end=Date.parse(data.asOf);
  if(!Number.isFinite(end)||!data.activity||!Array.isArray(data.selected))return;
  for(const row of host.querySelectorAll('[data-repository]')){
    const repo=data.selected.find(r=>r.name===row.dataset.repository);
    if(!repo)continue;
    if(repo.language)row.querySelector('small').textContent=repo.language;
    if(repo.updated)row.querySelector('time').textContent='Pushed '+repo.updated;
  }
  const plot=host.querySelector('.activity-plot');
  const days=Array.from({length:28},(_,i)=>new Date(end-(27-i)*86400000).toISOString().slice(0,10));
  const values=days.map(d=>Number(data.activity[d])||0);
  const total=values.reduce((a,b)=>a+b,0),max=Math.max(1,...values);
  const text=total+' public events in GitHub’s latest sample · '+days[0]+' to '+days[27]+' UTC';
  plot.setAttribute('aria-label',text);
  plot.replaceChildren();
  values.forEach((value,i)=>{
    const bar=document.createElement('i');
    bar.style.height=(2+Math.sqrt(value/max)*95)+'%';
    bar.title=days[i]+' · '+value;
    if(!value)bar.className='empty';
    plot.append(bar);
  });
  host.querySelector('.activity-caption').textContent=text+'. Includes pushes, pull requests, reviews, issues and releases from up to 100 recent public events.';
}
export function mountCode(host,lifecycle) {
  if(!host)return;
  renderCode(host,JSON.parse(host.querySelector('[data-snapshot]').textContent));
  async function refresh(){
    try{
      const r=await lifecycle.request('/api/public-code',{credentials:'omit',signal:AbortSignal.timeout(9000)});
      if(!r.ok)return;
      const data=await r.json();
      if(lifecycle.active)renderCode(host,data);
    }catch{ /* The dated public snapshot remains visible. */ }
  }
  if(!('IntersectionObserver' in window))return;
  const watcher=new IntersectionObserver(entries=>{
    if(entries.some(e=>e.isIntersecting)){watcher.disconnect();refresh();}
  },{rootMargin:'500px'});
  watcher.observe(host);
  lifecycle.cleanup(()=>watcher.disconnect());
}
