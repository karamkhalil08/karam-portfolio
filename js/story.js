/* Where the planet is in every section, tied to scroll with GSAP, plus the packet game and the certificate orbit. */
(function () {
  'use strict';
  const D = document, root = D.documentElement, $ = s => D.querySelector(s), $$ = s => [...D.querySelectorAll(s)], gsap = window.gsap;
  const ui = k => window.I18N.ui[root.lang === 'ar' ? 'ar' : 'en'][k], line = $('#catch');
  gsap.registerPlugin(window.ScrollTrigger);

  /* x and y are shares of the screen, r is the planet's radius (share of the height, or of the width on phones) */
  const REST = { x: .23, y: 0, r: .34, lon: 36, lat: 24, spin: 0, ring: 0, wave: 0, arcs: 0, home: 0, jor: 0, sats: 0, pull: 0, sl: 1, asm: 0, shield: 0, net: 0, cert: 0, red: .5 };
  const WIDE = {
    hero: { x: 0, y: -.1, r: .32, lat: 22, spin: 1, ring: 1, red: .5 }, csaw: { x: .23, r: .37, lat: 20, wave: 1, home: 1, red: .22 }, map: { x: .2, y: -.02, r: .74, lon: 51, lat: 27, arcs: 1, red: .34 },
    root: { x: .23, y: .0, r: 7.6, lon: 37, lat: 31.25, jor: 1, red: .7 }, zod: { x: .22, r: .2, sats: 1, spin: .4, red: .1 }, asu: { x: .2, r: .3, lon: -32, lat: 24, pull: .42, red: .62 },
    build: { x: .26, r: .5, lon: 2, lat: 17, pull: .6, sl: 0, asm: 1, red: .3 }, defend: { x: .24, r: .31, lon: 40, shield: 1, red: .12 }, support: { x: .24, r: .4, lon: 40, lat: 22, net: 1, spin: .5, red: .55 },
    exp: { x: .56, r: .62, lon: 60, lat: 12, home: 0, spin: .3, red: .36 }, certs: { x: .255, y: -.03, r: .19, cert: 1, spin: .8, red: .16 }, contact: { x: 0, y: -1.08, r: 1, lon: 36, lat: -16, wave: .8, home: 0, red: .8 }
  };
  const PHONE = {
    hero: { x: 0, y: -.07, r: .335 }, csaw: { x: 0, y: -.2, r: .4 }, map: { x: .02, y: -.36, r: .66, lon: 52, lat: 24 }, root: { x: 0, y: -.2, r: 8.4 }, zod: { x: 0, y: -.23, r: .235 }, asu: { x: -.04, y: -.24, r: .34, lon: -32 },
    build: { x: 0, y: -.25, r: .56 }, defend: { x: 0, y: -.25, r: .33 }, support: { x: 0, y: -.26, r: .42 }, exp: { x: .5, y: .1, r: .7 }, certs: { x: 0, y: -.14, r: .25 }, contact: { x: 0, y: -.62, r: 1.25, lat: -14 }
  };
  const ids = Object.keys(WIDE), parts = ids.map(id => $(`[data-beat="${id}"]`));

  const items = $$('.cert').map(el => ({ el, cat: el.dataset.cat, title: el.querySelector('h3').textContent, issuer: el.querySelector('[data-term]').textContent, date: el.querySelector('time').textContent, note: el.querySelector('.cert-foot strong')?.textContent || '', href: el.querySelector('a').href }));
  let world = null; try { world = window.makeWorld(items); } catch (e) { console.warn('3D is not available here', e); }
  if (!world) root.classList.add('flat');

  /* ---------- scroll position to planet state ---------- */
  let marks = [], list = [];
  const target = () => { const y = scrollY; for (let i = 0; i < marks.length - 1; i++) { if (y < marks[i].out) return i; if (y < marks[i + 1].in) return i + (y - marks[i].out) / Math.max(1, marks[i + 1].in - marks[i].out); } return marks.length - 1; };
  function measure() {
    const H = innerHeight, max = root.scrollHeight - H; world?.size();
    list = ids.map(id => ({ ...REST, ...WIDE[id], ...(world?.narrow ? PHONE[id] : {}) }));
    marks = parts.map((p, i) => { const b = p.getBoundingClientRect(), top = b.top + scrollY; return { in: i ? Math.min(max, top - H * .08) : 0, out: Math.min(max, Math.max(top - H * .08, top + b.height - H * .92)) }; });
  }
  const pos = { v: 0 }, now = { ...REST };
  const move = gsap.quickTo(pos, 'v', { duration: .9, ease: 'power3' });
  function sample() {
    const i = Math.min(list.length - 1, Math.floor(pos.v)), a = list[i], b = list[Math.min(list.length - 1, i + 1)], f = pos.v - i, k = f * f * (3 - 2 * f);
    for (const key in now) now[key] = key === 'r' ? a.r * Math.pow(b.r / a.r, k) : a[key] + (b[key] - a[key]) * k;
    now.lonTurn = 0; if (root.dir === 'rtl' && (a.pull > .3 && a.sl > .5 || b.pull > .3 && b.sl > .5)) now.lonTurn = 2 * (35.93 - now.lon); // open the slice towards the text side in both layouts
    // layers that belong to one section arrive late and leave early, so two never pile up
    ['ring', 'arcs', 'jor', 'sats', 'shield', 'net', 'cert', 'asm'].forEach(q => { if (a[q] !== b[q]) now[q] = Math.min(1, Math.max(0, now[q] * 1.7 - .7)); });
  }

  /* ---------- pointer: tilts the planet and stirs the liquid ---------- */
  const mouse = { x: 0, y: 0, stir: 0 }, mx = gsap.quickTo(mouse, 'x', { duration: 1, ease: 'power3' }), my = gsap.quickTo(mouse, 'y', { duration: 1, ease: 'power3' });
  const blocked = e => e.target.closest?.('a,button,.cert,.bar'); let point = null;
  addEventListener('pointermove', e => { mx(e.clientX / innerWidth * 2 - 1); my(1 - e.clientY / innerHeight * 2); gsap.to(mouse, { stir: 1, duration: .5, overwrite: 'auto' }); gsap.to(mouse, { stir: 0, duration: 2.2, delay: .5 }); point = e.pointerType === 'mouse' && !blocked(e) ? [e.clientX, e.clientY] : null; }, { passive: true });

  /* ---------- the game: one packet in orbit is an attack ---------- */
  let caught = null;
  const say = () => { if (!line) return; if (!caught) { line.textContent = world ? ui('huntAsk') : ''; return; } const b = D.createElement('b'); b.textContent = ui('huntFound'); line.replaceChildren(b, ' ' + ui('attacks')[caught]); };
  function shoot(i) {
    if (caught) return; const ring = world.ring;
    if (!ring.isBad(i)) { line.textContent = ui('huntMiss'); return; }
    caught = ring.kind(); ring.block(); say(); gsap.fromTo(world, { pulse: 1.4 }, { pulse: 0, duration: 4, ease: 'power2.in' });
    setTimeout(() => { caught = null; world.ring.next(); say(); }, 9000);
  }
  let down = null;
  addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
  addEventListener('click', e => { if (!world || blocked(e) || down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 9) return; const hit = world.pick(e.clientX, e.clientY, now); if (hit?.packet !== undefined) shoot(hit.packet); else if (hit?.cert !== undefined) open(items[hit.cert].href, '_blank', 'noopener'); });

  /* ---------- certificates: point at a row and its card swings to the front ---------- */
  let held = null; const TAU = Math.PI * 2;
  const hold = i => { if (!world || held === i) return; held = i; world.cards.forEach((c, j) => gsap.to(c.material.uniforms.lit, { value: j === i ? 1 : 0, duration: .4 })); if (i === null) { gsap.killTweensOf(world); gsap.to(world, { wheelY: 0, duration: 1 }); return; } let to = -world.cards[i].userData.a; to += Math.round((world.wheelAt - to) / TAU) * TAU; gsap.to(world, { wheelAt: to, wheelY: -world.cards[i].userData.y, duration: 1.1, ease: 'power3.out', overwrite: 'auto' }); };
  items.forEach((c, i) => { c.el.addEventListener('pointerenter', e => e.pointerType === 'mouse' && hold(i)); c.el.addEventListener('focusin', () => hold(i)); c.el.addEventListener('pointerleave', () => hold(null)); c.el.addEventListener('focusout', () => hold(null)); });
  function arrange() { if (!world) return; const on = items.map((c, i) => c.el.hidden ? -1 : i).filter(i => i >= 0); world.cards.forEach((c, i) => { const k = on.indexOf(i); gsap.to(c.userData, { show: k < 0 ? 0 : 1, ...(k < 0 ? {} : { a: k / 8 * TAU, y: (k - (on.length - 1) / 2) * -.1 }), duration: .9, ease: 'power3.inOut' }); }); }
  addEventListener('certschange', () => { arrange(); ScrollTrigger.refresh(); });

  /* ---------- the climb from user to root, typed over Jordan ---------- */
  const climb = [['$ id', 'uid=1000(karam)'], ['$ sudo -l', ''], ['$ find / -perm -4000', ''], ['# id', 'uid=0(root)']];
  const typed = t => { const c = t * .36 % 4 | 0, f = t * .36 % 1, [a, b] = climb[c]; return a.slice(0, Math.ceil(a.length * Math.min(1, f * 3))) + (f > .45 && b ? '  ' + b : ''); };

  /* ---------- words arrive with weight ---------- */
  $$('.beat .text, .exp h2, .steps li, .certs-head').forEach(el => { const kids = el.matches('.text') ? [...el.children] : [el]; gsap.from(kids, { y: i => 90 + i * 46, rotationX: -24, transformOrigin: '50% 0', transformPerspective: 900, ease: 'none', scrollTrigger: { trigger: el.closest('.beat') || el, start: 'top bottom', end: () => el.matches('.text') ? 'top 8%' : 'top 62%', scrub: .7 } }); });
  gsap.from('#name span', { yPercent: 60, rotationX: -70, transformPerspective: 900, transformOrigin: '50% 100%', duration: 1.3, stagger: .12, ease: 'expo.out' });
  gsap.to('#name', { yPercent: -45, ease: 'none', scrollTrigger: { trigger: '#top', start: 'top top', end: 'bottom top', scrub: .5 } });

  /* ---------- small touches: a progress line, and the name decrypting on load ---------- */
  const bar = $('#progress'); addEventListener('scroll', () => bar.style.setProperty('--p', (scrollY / Math.max(1, root.scrollHeight - innerHeight)).toFixed(4)), { passive: true });
  function decrypt() { if (root.lang === 'ar') return; const GLYPH = '01#$%&<>/{}[]=+*'; $$('#name span').forEach(sp => { const real = sp.dataset.real || (sp.dataset.real = sp.textContent); let f = 0; clearInterval(sp._id); sp._id = setInterval(() => { f++; sp.textContent = [...real].map((c, i) => i < f / 2.2 ? c : GLYPH[Math.random() * GLYPH.length | 0]).join(''); if (f / 2.2 >= real.length) { sp.textContent = real; clearInterval(sp._id); } }, 34); }); }
  decrypt();

  /* ---------- run ---------- */
  measure(); addEventListener('resize', measure); ScrollTrigger.addEventListener('refresh', measure);
  new ResizeObserver(() => measure()).observe($('#main'));
  addEventListener('langchange', () => { world?.lang(root.lang === 'ar'); say(); requestAnimationFrame(() => ScrollTrigger.refresh()); });
  world?.lang(root.lang === 'ar'); say(); pos.v = target();
  let last = -1, hover = 0;
  if (world) gsap.ticker.add((time, ms) => {
    if (D.hidden) return; const dt = Math.min(.05, ms / 1000), to = target(); if (to !== last) { last = to; move(to); }
    sample(); if (held === null && now.cert > .01) world.wheelAt -= dt * .13;
    if (now.jor > .7) world.shell(typed(time));
    world.draw(now, time, dt, mouse, scrollY / innerHeight);
    if (time - hover > .08) { hover = time; const hit = point && (now.ring > .8 || now.cert > .8) ? world.pick(...point, now) : null; root.classList.toggle('aim', !!hit); world.ring.hover(hit?.packet ?? -1); }
  });
  window.Story = { state: now, pos, world, jump(i) { pos.v = i; } };
})();
