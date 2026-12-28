/* Karam Khalil: language, certificate filters, copy buttons, clock and menu. */
(function () {
  'use strict';
  const D = document, root = D.documentElement, I = window.I18N;
  const $ = (s, c = D) => c.querySelector(s);
  const $$ = (s, c = D) => [...c.querySelectorAll(s)];
  let lang = root.lang === 'ar' ? 'ar' : 'en';
  const t = key => I.ui[lang][key];

  /* ---------- Language: English lives in the HTML, Arabic in i18n.js ---------- */
  const english = new Map();
  const remember = (el, value) => { if (!english.has(el)) english.set(el, value); return english.get(el); };
  const monthYear = new Intl.DateTimeFormat('ar-JO-u-nu-latn', { month: 'long', year: 'numeric', timeZone: 'UTC' });

  function applyLang() {
    const ar = lang === 'ar';
    root.lang = lang; root.dir = ar ? 'rtl' : 'ltr';
    $$('[data-i18n]').forEach(el => { const en = remember(el, el.textContent); el.textContent = ar ? I.ar[el.dataset.i18n] ?? en : en; });
    $$('[data-i18n-aria]').forEach(el => { const en = remember(el, el.getAttribute('aria-label')); el.setAttribute('aria-label', ar ? I.ar[el.dataset.i18nAria] ?? en : en); });
    $$('[data-term]').forEach(el => { const en = remember(el, el.textContent); el.textContent = ar ? I.terms[en] ?? en : en; });
    $$('.cert time').forEach(el => {
      const en = remember(el, el.textContent), iso = el.dateTime;
      el.textContent = !ar ? en : iso.length === 7 ? monthYear.format(new Date(iso + '-01')) : I.terms[en] ?? en;
      el.dir = ar ? 'rtl' : 'ltr';
    });
    const btn = $('#lang');
    btn.textContent = ar ? 'English' : 'عربي'; btn.lang = ar ? 'en' : 'ar';
    tick();
    dispatchEvent(new Event('langchange'));
  }
  $('#lang').addEventListener('click', () => {
    lang = lang === 'ar' ? 'en' : 'ar';
    try { localStorage.setItem('kk-lang', lang); } catch (e) { /* private mode */ }
    D.startViewTransition ? D.startViewTransition(applyLang) : applyLang();
  });

  /* ---------- Certificates ---------- */
  $$('#filters button').forEach((b, _, all) => b.addEventListener('click', () => {
    const f = b.dataset.filter;
    const render = () => {
      all.forEach(x => x.setAttribute('aria-pressed', x === b));
      $$('.cert').forEach(el => { el.hidden = f !== 'all' && el.dataset.cat !== f; });
      dispatchEvent(new Event('certschange'));
    };
    render();
  }));

  /* ---------- Copy buttons, clock, menu ---------- */
  const toast = $('#toast');
  let toastTimer = 0;
  D.addEventListener('click', async e => {
    const b = e.target.closest('[data-copy]');
    if (!b) return;
    let text;
    try { await navigator.clipboard.writeText(b.dataset.copy); text = t('copied'); } catch (err) { text = t('copyFail'); }
    toast.textContent = text + ' ' + b.dataset.copy; toast.classList.add('on');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => toast.classList.remove('on'), 2600);
  });
  function tick() {
    const time = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Amman', hour: '2-digit', minute: '2-digit' }).format(new Date());
    $('#clock').textContent = t('clock').replace('{t}', time);
  }
  setInterval(tick, 20000);
  const nav = $('#nav'), bar = $('#bar');
  nav.addEventListener('click', e => { if (e.target.closest('a') && nav.matches(':popover-open')) nav.hidePopover(); });
  const solid = () => bar.classList.toggle('solid', scrollY > innerHeight * .5);
  addEventListener('scroll', solid, { passive: true }); solid();

  applyLang();
})();
