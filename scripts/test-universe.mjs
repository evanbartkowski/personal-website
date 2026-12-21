import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countersFor, countPage } from '../server/insights.mjs';
import { readPublicCode } from '../server/public-code.mjs';
import { createPassages } from '../phenomena.js';

test('Only allowlisted public GitHub fields and aggregate public actions leave the adapter',async()=>{
  const fetcher=async(url,options)=>{
    assert.ok(url.startsWith('https://api.github.com/users/evanbartkowski/'));
    assert.equal(options.headers.Authorization,undefined);
    const event={actor:{login:'evanbartkowski'},type:'PushEvent',created_at:'2026-11-29T14:10:00Z',public:true,payload:{message:'omitted'}};
    const repo={private:false,visibility:'public',full_name:'evanbartkowski/StarLight-Fishing',language:'JavaScript',pushed_at:event.created_at};
    return Response.json(url.includes('/repos?')?[repo,{...repo,full_name:'evanbartkowski/personal-website',private:true},{...repo,full_name:'evanbartkowski/unlisted'}]
      :[event,{...event,public:false},{...event,actor:{login:'other'}}]);
  };
  const result=await readPublicCode(fetcher);
  assert.deepEqual(result.selected,[{name:'StarLight-Fishing',language:'JavaScript',updated:'2026-11-29'}]);
  assert.deepEqual(result.activity,{'2026-11-29':1});
  assert.ok(!JSON.stringify(result).includes('omitted'));
  await assert.rejects(readPublicCode(async()=>new Response(null,{status:429})));
});

test('Engagement records have only day and aggregate counts. Honor privacy signals and origin checks',async()=>{
  const body={page:'home',source:'search',events:['star','star','universe'],raw:'ignored'};
  assert.equal(countersFor({...body,page:'unrecognized'}),null);
  assert.equal(countersFor({...body,events:['custom']}),null);
  const headers={origin:'https://evanbartkowski.com'};
  const req={method:'POST',get:k=>headers[k],is:()=>true,body};
  const res={set(){},status(code){this.code=code;return this},end(){}};
  let row;
  const db={collection:()=>({doc:()=>1}),runTransaction:fn=>fn({get:async()=>({data:()=>row}),set:(_,value)=>{row=value;}})};
  for(const signal of ['DNT','Sec-GPC']){
    headers[signal]='1';
    await countPage(req,res,db);
    assert.equal(row,undefined);
    delete headers[signal];
  }
  await countPage(req,res,db);
  await countPage(req,res,db);
  assert.deepEqual(row,{day:new Date().toISOString().slice(0,10),total:2,page_home:2,source_search:2,engaged_star:2,engaged_universe:2});
  headers.origin='https://example.org';
  await countPage(req,res,db);
  assert.equal(res.code,403);
});

test('Rare events have quiet intervals and distinct durations, including on compact devices',()=>{
  let draws=0;
  const ctx=new Proxy({createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}})},{get:(o,k)=>o[k]||(()=>{draws++;})});
  const play=createPassages(()=>.47);
  const samples={};
  for(let time=0;time<1100;time+=.5){
    const event=play(ctx,time,650,450,true,false);
    if(time<38)assert.equal(event,'');
    if(event)(samples[event]??=[]).push(time);
  }
  assert.deepEqual(Object.keys(samples).sort(),['alignment','aurora','eclipse','shower']);
  assert.ok(draws>0);
  assert.ok(samples.shower[0]<samples.aurora[0] && samples.eclipse[0]<samples.alignment[0]);
});
