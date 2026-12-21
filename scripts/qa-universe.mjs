import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, expect } from '@playwright/test';
const base=process.env.PORTFOLIO_QA_URL || 'http://127.0.0.1:4173';
const executablePath=process.env.CHROME_PATH||join(process.env.LOCALAPPDATA||'', 'ms-playwright/chromium-1243/chrome-win64/chrome.exe');
const browser=await chromium.launch({...(existsSync(executablePath)?{executablePath}:{channel:'chrome'}),args:['--enable-unsafe-swiftshader']});
const errors=[];
try {
  for(const width of [1440,360]){
    const page=await browser.newPage({viewport:{width,height:width>600?920:800},hasTouch:width<600,reducedMotion:'reduce'});
    page.on('pageerror',e=>errors.push(e.message));
    page.setDefaultTimeout(10000);
    let updates=0;
    await page.route('**/api/**',r=>{
      if(r.request().url().includes('public-code')){
        updates++;
        if(width>600)return r.fulfill({json:{asOf:'2026-10-24T01:02:03Z',activity:{'2026-10-24':37},selected:[]}});
      }
      return r.fulfill({status:503,json:{}});
    });
    const ready=()=>page.waitForFunction(()=>document.documentElement.dataset.navigationState==='idle');
    const go=async path=>{const response=await page.goto(base+path);await ready();return response.status()};
    const click=s=>page.locator(s).click();
    await go('/');
    await click('.atlas-link');
    await expect(page.locator('#universe')).toBeInViewport();
    await expect(page.locator('.sky-enter')).toHaveCount(1);
    const stars=page.locator('#personal-chart .sky-star');
    assert.equal(await stars.count(),20);
    for(const star of await stars.all()){
      await star.click();
      await expect(page.locator('#personal-chart .sky-title')).toHaveText(await star.getAttribute('aria-label'));
      await expect(page.locator('#personal-chart .sky-source')).toHaveAttribute('href',/^\//);
    }
    await click('#personal-chart .sky-star[aria-label="Lighting design"]');
    await click('#personal-chart .sky-source');
    await page.waitForURL('**/experience.html#earlier');await ready();
    await expect(page.locator('#earlier')).toHaveAttribute('open','');
    for(const b of await page.locator('.milestone').all()){
      await b.click();
      await expect(b).toHaveAttribute('aria-pressed','true');
      await expect(page.locator('.orbit-detail h3')).toHaveText(await b.locator('span').innerText());
    }
    await click('.orbit-next');
    await expect(page.locator('.orbit-detail h3')).toHaveText('NSCS');
    let count=0;
    for(const field of await page.locator('.field-index button').all()){
      await field.click();
      for(const b of await page.locator('#skill-chart .sky-star').all()){
        await b.click();
        await expect(page.locator('#skill-chart h3')).toHaveText(await b.getAttribute('aria-label'));
        if(await page.locator('.technology-mark').count())await page.locator('.technology-mark').evaluate(img=>img.decode());
        count++;
      }
    }
    assert.equal(count,50);
    const y=await page.evaluate(()=>{scrollTo({top:610,behavior:'instant'});return scrollY});
    await page.locator('.sky-enter').evaluate(node=>node.click());
    await expect(page.locator('main')).toHaveAttribute('inert','');
    const art=()=>page.evaluate(()=>getComputedStyle(document.querySelector('.ambient-field'),'::before').backgroundImage);
    const first=await art();
    assert.match(first,/webp/);
    await page.keyboard.press('ArrowRight');
    assert.notEqual(await art(),first);
    await click('.north-star');
    await expect(page.locator('.sky-whisper')).not.toBeEmpty();
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(()=>scrollY),y);
    await expect(page.locator('main')).not.toHaveAttribute('inert','');
    await click('.sky-enter');
    await click('.leave-sky');
    await expect(page.locator('.observatory')).toBeHidden();
    await go('/projects.html#open-source');
    await expect(page.locator('.repo-list a')).toHaveCount(4);
    await expect(page.locator('.activity-plot i')).toHaveCount(28);
    await expect(page.locator('.activity-caption')).toContainText(width>600?'37 public events':'public events');
    await expect.poll(()=>updates).toBe(1);
    assert.equal(await go('/missing/portfolio-probe'),404);
    await expect(page.locator('#lost h1')).toHaveText('Signal lost.');
    await click('#lost .button');
    await page.waitForURL(base+'/');await ready();
    await expect(page.locator('#hero-title')).toBeVisible();
    await expect(page.locator('.ambient-field')).toHaveCount(1);
    await expect(page.locator('.observatory')).toHaveCount(1);
    await page.close();
    console.log(width,'passed: 20 personal stars, 13 milestones, 50 skill stars, sky controls, GitHub and 404 recovery');
  }
  // Isolate the client counters on a synthetic first-party origin.
  for(const privacy of [false,true]) {
    const page=await browser.newPage();
    const posts=[];
    const module=await fetch(base+'/discovery.js').then(r=>r.text());
    await page.route('**/*',route=>{
      const {pathname}=new URL(route.request().url());
      if(pathname==='/discovery.js')return route.fulfill({contentType:'text/javascript',body:module});
      if(pathname==='/api/insights'){
        posts.push(route.request().postDataJSON());
        return route.fulfill({status:204});
      }
      return route.fulfill({contentType:'text/html',body:'<body data-page="projects"><button data-project="rail">Read</button></body>'});
    });
    await page.goto('https://evanbartkowski.com/?test=omitted');
    await page.evaluate(async disabled=>{
      Object.defineProperty(navigator,'globalPrivacyControl',{value:disabled});
      const {countVisit}=await import('/discovery.js');
      const callbacks=[];
      countVisit({on:(node,...args)=>node.addEventListener(...args),cleanup:fn=>callbacks.push(fn)});
      window.flushVisit=()=>callbacks.forEach(fn=>fn());
    },privacy);
    await page.locator('button').click();
    await page.evaluate(()=>{window.flushVisit?.();window.flushVisit?.()});
    if(!privacy)await expect.poll(()=>posts.length).toBe(1);
    assert.deepEqual(posts,privacy?[]:[{page:'projects',source:'direct',events:['project']}]);
    await page.close();
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
