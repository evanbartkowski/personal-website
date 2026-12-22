import { projects } from './content.js';
import { credentialDocuments } from './credential-data.js';

// Coordinates are in percentages of the chart. Diameter is relative to its width.
const worlds = {
  starlight: [14, 31, 10.5, '#70efff'],
  mma: [36, 14, 6.6, '#ffb481'],
  jinx: [84, 29, 9, '#ff9bdd'],
  hours: [23, 71, 9.4, '#ffe4ab'],
  rail: [68, 75, 8.2, '#ff8861'],
  seas: [88, 61, 6.8, '#bef0ff'],
  cops: [45, 79, 6, '#b1abff'],
  jurassic: [62, 19, 7.6, '#adeec3'],
};

function galaxyMarkup(escape) {
  return `<div class="galactic-field">
    <svg class="star-lanes" viewBox="0 0 1000 530" preserveAspectRatio="none" aria-hidden="true">
      <ellipse cx="500" cy="265" rx="385" ry="177" transform="rotate(-9 500 265)"/>
      <ellipse cx="500" cy="265" rx="477" ry="213" transform="rotate(8 500 265)"/>
    </svg>
    ${projects.map((project,i) => {
      const [x,y,size,light] = worlds[project.id];
      return `<button type="button" data-world="${project.id}" aria-haspopup="dialog"
        style="--x:${x}%;--y:${y}%;--size:${size}cqw;--light:${light};--delay:-${i*1.9}s">
        <img src="/assets/sky/${project.id}-world.webp" width="480" height="480" alt="" loading="lazy">
        <span>${escape(project.title)}</span>
      </button>`;
    }).join('')}
  </div>`;
}

// Each tile in the atlas is assigned by credential ID, independent of archive order.
const plates = {
  'security-plus': [0, 0, '#ffae8e'],
  'comptia-cysa-plus': [50, 0, '#d8beff'],
  'google-cloud-architect': [100, 0, '#9ee6ff'],
  'comptia-csap': [0, 100, '#f2aecf'],
  'comptia-network-plus': [50, 100, '#94f8d8'],
  'microsoft-info-sec-admin': [100, 100, '#ffdb92'],
};
function collectionMarkup(escape) {
  return credentialDocuments.filter(doc => doc.category === 'certification').map((doc,i) => {
    const [x,y,foil] = plates[doc.id];
    const name = doc.title.replace(/^(CompTIA |Google Cloud Certified |Microsoft Certified: )/, '');
    const url = doc.verification?.replace('http://verify.CompTIA.org','https://verify.comptia.org') || doc.pdf;
    return `<article class="star-card" style="--foil:${foil};--tile:${x}% ${y}%">
      <button type="button" data-collectible="${doc.id}" aria-label="Inspect ${escape(doc.title)}" aria-haspopup="dialog">
        <span class="card-painting" aria-hidden="true"></span>
        <span class="plate-number" aria-hidden="true">${['I','II','III','IV','V','VI'][i]}</span>
        <span class="plate-issuer">${escape(doc.issuer)}</span>
        <span class="plate-name">${escape(name)}</span>
        <time datetime="${doc.date}">${escape(doc.dateLabel)}</time>
      </button>
      <div class="plate-actions">
        <button type="button" data-collectible="${doc.id}" aria-haspopup="dialog" aria-label="View details for ${escape(doc.title)}">Details</button>
        <a href="${escape(url)}" target="_blank" rel="noopener noreferrer">${doc.verification ? 'Verify' : 'Certificate PDF'} ↗</a>
      </div>
    </article>`;
  }).join('');
}

function mountViews({one, on}, openProject, escape) {
  const title = one('#work-title, #credentials-title');
  if (!title) return;
  const isWork = title.id === 'work-title';
  const labels = isWork ? ['Grid','Galaxy'] : ['Archive','Collection'];
  const hash = '#' + labels[1].toLowerCase();
  const header = document.createElement('div');
  header.className = 'explorer-heading';
  title.before(header);
  title.classList.remove('sr-only');
  header.append(title);
  const tabs = document.createElement('div');
  tabs.className = 'explorer-tabs';
  tabs.setAttribute('role','tablist');
  tabs.setAttribute('aria-label', title.textContent + ' view');
  header.append(tabs);
  const primary = isWork ? one('#projects') : document.createElement('div');
  if (!isWork) {
    header.after(primary);
    primary.id = 'document-archive';
    primary.append(one('.document-toolbar'), one('.document-track'), one('#document-status'), one('.document-endnote'));
  }
  const alternative = document.createElement('div');
  alternative.id = isWork ? 'project-galaxy' : 'certificate-collection';
  alternative.hidden = true;
  alternative.innerHTML = isWork ? galaxyMarkup(escape) : collectionMarkup(escape);
  primary.after(alternative);
  if (isWork) on(alternative, 'click', event => {
    const planet = event.target.closest('[data-world]');
    if (planet) openProject(planet.dataset.world);
  });

  const panels = [primary,alternative];
  const buttons = panels.map((panel,i) => {
    const tab = document.createElement('button');
    tab.type = 'button';
    tab.id = panel.id + '-tab';
    tab.textContent = labels[i];
    tab.setAttribute('role','tab');
    tab.setAttribute('aria-controls',panel.id);
    panel.setAttribute('role','tabpanel');
    panel.setAttribute('aria-labelledby',tab.id);
    tabs.append(tab);
    on(tab,'click',()=>select(i,true));
    return tab;
  });
  function select(index, updateUrl) {
    panels.forEach((panel,i) => {
      panel.hidden = i !== index;
      buttons[i].tabIndex = i === index ? 0 : -1;
      buttons[i].setAttribute('aria-selected',String(i === index));
    });
    if (updateUrl) history.replaceState(history.state,'',location.pathname + location.search + (index ? hash : ''));
  }
  on(tabs,'keydown',event=>{
    const index = buttons.indexOf(event.target);
    const target = {ArrowLeft:1-index, ArrowRight:1-index, Home:0, End:1}[event.key];
    if (target === undefined) return;
    event.preventDefault();
    select(target,true);
    buttons[target].focus();
  });
  const restore = () => select(Number(location.hash === hash),false);
  restore();
  on(window,'hashchange',restore);
}

// The seven signals form a closed trail. Keep the clues readable in any order.
const signals = [
  ['home','#universe-title','First light','A fishing line slips past the last planet. At its end, a tiny light blinks seven times.','Look where Evan tells his story.','/'],
  ['about','.about-story','The lighthouse','The light sweeps across an empty dock. Someone has carved tomorrow’s date into the wood.','Look up from the milestones.','/about.html'],
  ['experience','#journey-title','The crossing','Each step across the dock sounds a different note. The seventh rings out long after the others fade.','Follow the spiral between eight worlds.','/experience.html'],
  ['projects','.galactic-field','Low tide','At the heart of the spiral, a tide pulls back. A brass key turns slowly in the sand.','Check the sky above the certificates.','/projects.html#galaxy'],
  ['credentials','#credentials-title','The instrument','The key fits a small receiver. Its needle swings towards a frequency marked in pencil.','Search beneath the last post.','/credentials.html'],
  ['blog','#blog-posts','In the margin','A note in the margin reads “Listen at 107.3 MHz. The ocean remembers every cast.”','Find the star beside the study guide’s title.','/blog.html'],
  ['study-guide','#study-page-title','The return','There’s a tug on the line. A tiny blue planet breaks the surface, trailing a ribbon of stars.','Return to the place called My universe.','/blog/microsoft-information-security-administrator.html'],
];
const ledger = 'portfolio:signals:v1';
const found = new Set();
function readSignals() {
  try {
    const ids = JSON.parse(localStorage.getItem(ledger));
    if (Array.isArray(ids)) for (const [id] of signals) if (ids.includes(id)) found.add(id);
  } catch { /* The current tab still works with storage disabled. */ }
}

function mountSignal({one,own,on}) {
  const signal = signals.find(([id])=>id === document.body.dataset.page);
  if (!signal) return;
  const [id,anchor,title,story,clue] = signal;
  const host = one(anchor);
  if (!host) return;
  const star = document.createElement('button');
  star.type = 'button';
  star.className = 'lost-star';
  star.setAttribute('aria-label','Listen to a hidden star');
  star.setAttribute('aria-haspopup','dialog');
  if (host.matches('h1,h2,.galactic-field')) host.append(star);
  else host.after(star);
  star.classList.toggle('heard',found.has(id));
  const dialog = own(document.createElement('dialog'));
  dialog.className = 'transmission';
  dialog.setAttribute('aria-labelledby','transmission-title');
  dialog.innerHTML = `<button class="dialog-close" aria-label="Close transmission">×</button>
    <p class="signal-label">Signal ${signals.indexOf(signal)+1} / ${signals.length}</p>
    <h2 id="transmission-title">${title}</h2><p>${story}</p>
    <p class="signal-clue">${clue}</p><a href="/observatory.html">Enter the observatory →</a>`;
  on(star,'click',()=>{
    readSignals();
    found.add(id);
    try {localStorage.setItem(ledger, JSON.stringify([...found]));} catch {}
    star.classList.add('heard');
    dialog.showModal();
  });
}

function mountObservatory({one,on}) {
  const chart = one('#signal-chart');
  if (chart) {
    one('#signal-total').textContent = found.size + ' of ' + signals.length + ' signals received';
    const coords = [[8,56],[21,26],[37,49],[46,79],[60,32],[78,48],[92,19]];
    chart.innerHTML = `<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polyline points="${coords.join(' ')}"/></svg>`;
    signals.forEach(([id,,title,story,,path],i)=>{
      const link = document.createElement('a');
      link.href = path;
      link.className = 'lost-star' + (found.has(id) ? ' heard' : '');
      link.style.left = coords[i][0] + '%';
      link.style.top = coords[i][1] + '%';
      const message = found.has(id) ? title + ' · ' + story : signals[(i+signals.length-1)%signals.length][4];
      link.setAttribute('aria-label',message);
      link.innerHTML = `<span>0${i+1}</span>`;
      const reveal = () => {one('#signal-hint').textContent = message;};
      on(link,'focus',reveal);
      on(link,'pointerenter',reveal);
      chart.append(link);
    });
    if (found.size === signals.length) one('#signal-hint').textContent = 'All seven notes ring together. The receiver hums at 107.3 MHz.';
  }

  const dial = one('#receiver');
  if (dial) {
    const tune = () => {
      const value = Number(dial.value);
      const locked = value === 1073;
      one('#frequency').textContent = (value/10).toFixed(1) + ' MHz';
      one('#echo-wave').style.setProperty('--strength',1 - Math.min(0.82,Math.abs(value-1073)/50));
      one('#echo-story').hidden = !locked;
      one('#echo-hint').hidden = locked;
      if (locked) window.dispatchEvent(new Event('portfolio:starflight'));
    };
    one('#echo-ending').hidden = found.size !== signals.length;
    on(dial,'input',tune);
    tune();
  }
}

export function mountExploration(lifecycle,openProject,escape) {
  mountViews(lifecycle,openProject,escape);
  readSignals();
  mountSignal(lifecycle);
  mountObservatory(lifecycle);
}
