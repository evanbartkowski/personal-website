// Keep the original page and its live canvas mounted throughout sky viewing.
export function mountUniverse(lifecycle) {
  const {on,own,cleanup} = lifecycle;
  const header = document.querySelector('.site-header');
  const brand = header?.querySelector('.brand');
  if (!brand) return;
  const brandGroup = document.createElement('div');
  brandGroup.className='sky-access';
  const enter=document.createElement('button');
  enter.type='button'; enter.className='sky-enter'; enter.title='Explore the sky in fullscreen';
  enter.setAttribute('aria-label','Explore sky');
  enter.innerHTML='<svg width="22" height="22" fill="none" viewBox="0 0 24 24" aria-hidden="true"><path stroke="currentColor" stroke-width="1.4" d="M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6"/><path fill="currentColor" d="M12 5Q12 12 19 12Q12 12 12 19Q12 12 5 12Q12 12 12 5"/></svg><span>Explore sky</span>';
  brand.replaceWith(brandGroup); brandGroup.append(brand,enter);
  const overlay=own(document.createElement('div'));
  overlay.className='observatory';
  overlay.hidden=true;
  overlay.setAttribute('role','dialog');
  overlay.setAttribute('aria-label','Explore the sky');
  overlay.setAttribute('aria-modal','true');
  overlay.innerHTML='<button type="button" class="leave-sky">Exit sky <span aria-hidden="true">×</span></button><button class="north-star" type="button" aria-label="A star on the horizon"><i class="spark"></i></button><div class="sky-whisper" aria-live="polite"></div>';
  const leave=overlay.firstElementChild;
  const skies = ['spiral','orbit','veil','drifter','summit'];
  let view = ({home:0,experience:1,about:2,projects:3,credentials:0,blog:1,'study-guide':4,lost:3})[document.body.dataset.page] ?? 0;
  let saved,owned=false;
  const disabled=[];
  function paint() {
    document.body.style.setProperty('--view-x',['79%','77%','62%','78%','81%'][view]);
    document.body.style.setProperty('--panorama','url("/assets/sky/'+skies[view]+'.webp")');
    overlay.lastElementChild.textContent='';
  }
  function close() {
    if (!saved) return;
    const {x,y}=saved;
    saved=null;
    if(owned && document.fullscreenElement===document.documentElement) document.exitFullscreen().catch(()=>{});
    owned=false;
    overlay.hidden=true;
    document.body.classList.remove('sky-open');
    document.body.style.removeProperty('--panorama');
    document.body.style.removeProperty('--view-x');
    for (const root of disabled.splice(0)) root.inert=false;
    enter.focus({preventScroll:true});
    window.scrollTo({left:x,top:y,behavior:'instant'});
    document.dispatchEvent(new Event('skychange'));
  }
  on(enter,'click',()=>{
    if(saved) return;
    saved={x:scrollX,y:scrollY};
    header.querySelector('.menu-toggle[aria-expanded="true"]')?.click();
    for(const child of document.body.children){
      if(child===overlay||child.inert||child.matches('script,.ambient-field,.pointer-aura'))continue;
      child.inert=true; disabled.push(child);
    }
    paint();
    document.body.classList.add('sky-open');
    overlay.hidden=false; leave.focus({preventScroll:true});
    document.dispatchEvent(new Event('skychange'));
    if(document.fullscreenEnabled && !document.fullscreenElement){
      owned=true;
      document.documentElement.requestFullscreen().then(()=>{
        if(!saved && document.fullscreenElement) document.exitFullscreen().catch(()=>{});
      }).catch(()=>{owned=false;});
    }
  });
  on(leave,'click',close);
  on(document,'fullscreenchange',()=>{if(owned&&!document.fullscreenElement)close();});
  on(overlay.querySelector('.north-star'),'click',()=>{
    overlay.lastElementChild.textContent=['A signal from Seven Seas. The arena lights are still on.','One more orbit before sunrise.','Small Hours, somewhere between one day and the next.','Transmission recovered. The crew made it home.','The last captain left a light on.'][view];
  });
  function rotate(step){view=(view+step+skies.length)%skies.length;paint();}
  let start;
  on(overlay,'touchstart',e=>{start=e.touches[0]?.clientX;},{passive:true});
  on(overlay,'touchend',e=>{
    const delta=e.changedTouches[0]?.clientX-start;
    if(Math.abs(delta)>64)rotate(delta<0?1:-1);
  });
  on(document,'keydown',event=>{
    if (!saved) return;
    if(event.key==='Escape')close();
    else if (event.key==='ArrowRight'||event.key==='ArrowLeft') rotate(event.key==='ArrowRight'?1:-1);
    else if (event.key==='Tab') {
      (document.activeElement===leave ? overlay.querySelector('.north-star') : leave).focus();
    } else if (!((event.metaKey||event.ctrlKey)&&event.key.toLowerCase()==='k')) return;
    event.preventDefault(); event.stopImmediatePropagation();
  },true);
  cleanup(close);
}
