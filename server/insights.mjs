// Accept a small vocabulary of counters only. One batch per page departure.
// No raw referrers, cookies, visitor IDs, query strings, or input values.
const pages=['home','about','experience','projects','credentials','blog','study-guide','lost'];
const origins=['direct','internal','search','github','linkedin','other'];
const actions=['journey','universe','skill-map','open-source','practice','study','project','sky','resume','credential','repository','lab','star'];
export function countersFor(body) {
  if(!body || !pages.includes(body.page) || !origins.includes(body.source) || !Array.isArray(body.events) ||
    body.events.length>actions.length || body.events.some(key=>!actions.includes(key)))return null;
  return ['page_'+body.page,'source_'+body.source,...[...new Set(body.events)].map(k=>'engaged_'+k)];
}
let minute=0, writes=0;
const clients=new Map();
export async function countPage(req,res,db) {
  res.set('Cache-Control','no-store');
  res.set('X-Content-Type-Options','nosniff');
  if(req.method!=='POST')return res.status(405).end();
  if(req.get('DNT')==='1'||req.get('Sec-GPC')==='1')return res.status(204).end();
  if(req.get('sec-fetch-site')==='cross-site')return res.status(403).end();
  if(!['https://evanbartkowski.com','https://personal-website-7d04c.web.app','https://personal-website-7d04c.firebaseapp.com'].includes(req.get('origin')))return res.status(403).end();
  if(!req.is('application/json')||Number(req.headers?.['content-length'])>512||req.rawBody?.length>512)return res.status(400).end();
  const keys=countersFor(req.body);
  if(!keys)return res.status(400).end();
  const now=Date.now();
  if(Math.floor(now/60000)!==minute){minute=Math.floor(now/60000);writes=0;clients.clear();}
  const clientKey=typeof req.ip==='string'&&req.ip.length<=45?req.ip:'';
  if(clientKey){
    const count=(clients.get(clientKey)||0)+1;
    if(count>20||(!clients.has(clientKey)&&clients.size>=1024))return res.status(429).end();
    clients.set(clientKey,count);
  }
  if(++writes>60)return res.status(429).end();
  const day=new Date(now).toISOString().slice(0,10);
  // Ninety rotating daily documents, accessible only through admin credentials.
  const ref=db.collection('portfolio_activity').doc(String(Math.floor(now/86400000)%90));
  try {
    await db.runTransaction(async tx=>{
      const prior=(await tx.get(ref)).data();
      const row=prior?.day===day?prior:{day};
      if((row.total||0)>=3000)return;
      for(const key of ['total',...keys])row[key]=(row[key]||0)+1;
      tx.set(ref,row);
    });
    res.status(204).end();
  } catch {res.status(503).end();}
}
