// Only unauthenticated, public GitHub endpoints. Do not forward caller headers,
// raw event records, commit messages, identities or non-selected repository names.
export const featured = [
  ['StarLight-Fishing','Starlight Fishing','JavaScript','An ocean exploration game with weather, collections and cloud saves.'],
  ['Social-Media-Bot-NN-Detector','Social bot detection','Jupyter Notebook','Team research on detecting bots across Twitter and Reddit.'],
  ['Basic-Linux-Kernel','Linux systems','C','Coursework in Linux systems programming and kernel integration.'],
  ['personal-website','This portfolio','JavaScript','The source for this interactive portfolio and its virtual terminal.'],
];
const owner='evanbartkowski';
export async function readPublicCode(request=fetch) {
  async function github(path) {
    const response=await request('https://api.github.com/users/'+owner+'/'+path,{
      signal:AbortSignal.timeout(7000),redirect:'error',
      headers:{'User-Agent':'Evan-Bartkowski-Portfolio','Accept':'application/vnd.github+json'},
    });
    if(!response.ok) throw Error('GitHub unavailable');
    const items=await response.json();
    if(!Array.isArray(items))throw Error('Invalid GitHub data');
    return items;
  }
  const [repos,events]=await Promise.all([github('repos?type=owner&per_page=100&sort=pushed'),github('events/public?per_page=100')]);
  const selected=[];
  for(const [name] of featured){
    const item=repos.find(r=>r.private===false&&r.visibility==='public'&&r.full_name===owner+'/'+name);
    if(!item)continue;
    selected.push({name,language:typeof item.language==='string'?item.language.slice(0,48):null,updated:typeof item.pushed_at==='string'?item.pushed_at.slice(0,10):undefined});
  }
  const activity={};
  for (const event of events) {
    if(event.public!==true||event.actor?.login!==owner||!['PushEvent','PullRequestEvent','PullRequestReviewEvent','IssuesEvent','ReleaseEvent'].includes(event.type))continue;
    if(typeof event.created_at!=='string'||!/^\d{4}-\d{2}-\d{2}T/.test(event.created_at))continue;
    const day=event.created_at.slice(0,10);
    activity[day]=(activity[day]||0)+1;
  }
  return {selected,activity,asOf:new Date().toISOString()};
}
let cache,expires=0,inFlight;
export async function getCode() {
  if(Date.now()<expires)return cache;
  if(!inFlight)inFlight=readPublicCode().then(data=>{
    expires=Date.now()+4*3600000;
    cache=data;
  }).catch(()=>{expires=Date.now()+600000;}).finally(()=>{inFlight=null;});
  await inFlight;
  return cache;
}
