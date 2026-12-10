// Shared behaviour: language switch, dark mode, footer year, and the
// "On this page" highlight on about.html.
(() => {
  const root = document.documentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const yr = document.getElementById('yr');
  if (yr) yr.textContent = new Date().getFullYear();

  // Language: opens in English on a new visit; remembered across pages for this visit.
  const langBtn = document.getElementById('lang');
  const page = document.getElementById('page');
  const titles = { en: root.dataset.titleEn || document.title, zh: root.dataset.titleZh || document.title };
  function applyLang(lang) {
    root.lang = lang;
    if (langBtn) langBtn.textContent = lang === 'en' ? '中文' : 'EN';
    document.title = titles[lang];
  }
  let lang = 'en';
  try { lang = sessionStorage.getItem('lang') || 'en'; } catch (e) {}
  applyLang(lang);
  if (langBtn) langBtn.addEventListener('click', () => {
    const next = root.lang === 'en' ? 'zh' : 'en';
    try { sessionStorage.setItem('lang', next); } catch (e) {}
    if (!page || reduce) { applyLang(next); return; }
    page.classList.add('swap');
    setTimeout(() => { applyLang(next); page.classList.remove('swap'); }, 140);
  });

  // Theme: opens light; dark mode is remembered once chosen.
  const themeBtn = document.getElementById('theme');
  function setTheme(t) {
    if (t === 'dark') root.dataset.theme = 'dark'; else delete root.dataset.theme;
    if (themeBtn) themeBtn.setAttribute('aria-pressed', String(t === 'dark'));
  }
  let theme = 'light';
  try { theme = localStorage.getItem('theme') || 'light'; } catch (e) {}
  setTheme(theme);
  if (themeBtn) themeBtn.addEventListener('click', () => {
    const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    try { localStorage.setItem('theme', next); } catch (e) {}
  });

  // "On this page": highlight the section currently being read.
  const toc = document.querySelector('.toc');
  if (toc) {
    const links = [...toc.querySelectorAll('a[href^="#"]')];
    const targets = links.map((a) => document.getElementById(a.hash.slice(1)));
    let ticking = false;
    const spy = () => {
      ticking = false;
      const line = innerHeight * 0.3;
      let current = 0;
      targets.forEach((t, i) => { if (t && t.getBoundingClientRect().top - line <= 0) current = i; });
      if (innerHeight + scrollY >= document.documentElement.scrollHeight - 2) current = links.length - 1;
      links.forEach((a, i) => a.classList.toggle('on', i === current));
    };
    addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(spy); } }, { passive: true });
    addEventListener('resize', spy);
    spy();
  }
})();

// Side B: tap the upside-down sky to turn it back over (hover does it on desktop)
document.querySelectorAll('.flip').forEach((b) => {
  b.addEventListener('click', () => b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed') !== 'true')));
});
