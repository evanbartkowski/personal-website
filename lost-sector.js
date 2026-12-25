// Interactive 404 Lost SSH / Corrupted Sector console + Signal Relock micro-game.
// Strictly client-side, zero network calls, zero inline scripts (CSP-safe).

export function mountLostSector(root = document.querySelector('#lost')) {
  if (!root || root.dataset.lostMounted === 'true') return () => {};
  root.dataset.lostMounted = 'true';
  const controller = new AbortController();
  const on = (el, evt, fn) => el?.addEventListener(evt, fn, { signal: controller.signal });

  const log = root.querySelector('.lost-console-log');
  const form = root.querySelector('.lost-console-form');
  const input = root.querySelector('.lost-console-input');
  const nodes = [...root.querySelectorAll('.lost-node')];
  const relockStatus = root.querySelector('.lost-relock-status');
  const ctfButton = root.querySelector('[data-lost-ctf]');

  const print = (text, cls = '') => {
    if (!log) return;
    const p = document.createElement('p');
    if (cls) p.className = cls;
    p.textContent = text;
    log.append(p);
    while (log.childElementCount > 40) log.firstElementChild.remove();
    log.scrollTop = log.scrollHeight;
  };

  let streak = 0;
  let activeNode = -1;
  let beaconTimer;
  let unlocked = false;

  function pickBeacon() {
    if (unlocked || !nodes.length) return;
    const next = (activeNode + 1 + Math.floor(Math.random() * Math.max(1, nodes.length - 1))) % nodes.length;
    activeNode = next;
    nodes.forEach((btn, i) => btn.classList.toggle('is-beacon', i === activeNode));
  }

  function startBeacons() {
    clearInterval(beaconTimer);
    pickBeacon();
    beaconTimer = setInterval(pickBeacon, 3400);
  }

  nodes.forEach((btn, idx) => {
    on(btn, 'click', () => {
      if (unlocked) return;
      if (idx === activeNode) {
        streak++;
        btn.classList.add('is-locked');
        print(`[carrier] Relay 0${idx + 1} synchronized (${streak}/3).`, 'lost-ok');
        if (streak >= 3) {
          unlocked = true;
          clearInterval(beaconTimer);
          nodes.forEach(n => { n.classList.remove('is-beacon'); n.classList.add('is-locked'); });
          if (relockStatus) relockStatus.textContent = 'CARRIER LOCKED · Route restored. Jump to CTF or head home.';
          print('Signal relocked! Try `ctf` to enter the sandbox challenge, or `home`.', 'lost-ok');
        } else {
          if (relockStatus) relockStatus.textContent = `Signal lock progress: ${streak}/3 — click the pulsing relay.`;
          startBeacons();
        }
      } else {
        streak = 0;
        nodes.forEach(n => n.classList.remove('is-locked'));
        if (relockStatus) relockStatus.textContent = 'Out of phase — sync reset (0/3). Click the glowing relay.';
        print(`[warn] Relay 0${idx + 1} drifted out of phase. Sync reset.`, 'lost-warn');
        startBeacons();
      }
    });
  });

  startBeacons();

  on(ctfButton, 'click', () => {
    const launch = document.querySelector('.cyber-challenge-launch');
    if (launch) launch.click();
    else location.assign('/?open=ctf');
  });

  const responses = {
    help: 'Commands: help · scan · ping · ls · cat log · reconnect · ctf · home · clear',
    scan: 'SECTOR SCAN / 404\n• relay-01..04   fluctuating carrier\n• internal-node  routed via Cybersecurity Challenge (CTF)',
    ping: 'PING evanbartkowski.com: 64 bytes icmp_seq=1 ttl=57 time=14.2 ms (route drifted)',
    ls: 'lost-route.log   beacon-map.txt   README.404',
    cat: 'LOG / Last known transmission: "Check /humans.txt or type `override` in the main terminal."',
    reconnect: 'SSH reconnect failed (sector quarantined). Sync the 3 relays above or type `ctf`.',
    override: 'Breadcrumb confirmed: press Ctrl/Cmd+K on any page and type `override`.',
  };

  on(form, 'submit', event => {
    event.preventDefault();
    const raw = (input?.value || '').trim();
    if (!raw) return;
    input.value = '';
    print(`ssh-lost $ ${raw}`);
    const cmd = raw.split(/\s+/)[0].toLowerCase();
    if (cmd === 'clear') { log.replaceChildren(); return; }
    if (cmd === 'home') { location.assign('/'); return; }
    if (cmd === 'ctf' || cmd === 'hack') {
      const launch = document.querySelector('.cyber-challenge-launch');
      if (launch) launch.click();
      else location.assign('/?open=ctf');
      return;
    }
    print(responses[cmd] || `unknown directive: ${cmd}. Try "help".`, responses[cmd] ? '' : 'lost-warn');
  });

  return () => {
    clearInterval(beaconTimer);
    controller.abort();
    delete root.dataset.lostMounted;
  };
}
