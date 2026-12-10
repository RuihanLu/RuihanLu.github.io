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

  // Theme: follows the system until the visitor picks one; their pick is remembered.
  const themeBtn = document.getElementById('theme');
  function setTheme(t) {
    if (t === 'dark') root.dataset.theme = 'dark'; else delete root.dataset.theme;
    if (themeBtn) themeBtn.setAttribute('aria-pressed', String(t === 'dark'));
  }
  const sys = window.matchMedia('(prefers-color-scheme: dark)');
  let saved = null;
  try { saved = localStorage.getItem('theme'); } catch (e) {}
  setTheme(saved || (sys.matches ? 'dark' : 'light'));
  sys.addEventListener('change', (e) => {
    let s = null;
    try { s = localStorage.getItem('theme'); } catch (err) {}
    if (!s) setTheme(e.matches ? 'dark' : 'light');
  });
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

// Keep the end of each paragraph together, so no line ends with one to three
// lonely characters (Chinese) or a single word (English).
(() => {
  const sel = 'p, li, .tldr, .authors, .title, h1, h2, h3, figcaption';
  const cjk = /[㐀-鿿]/;
  function lastText(el) {
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, {
      acceptNode: n => n.data.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP,
    });
    let n = null;
    while (w.nextNode()) n = w.currentNode;
    return n;
  }
  function glue(node) {
    const t = node.data.replace(/\s+$/, '');
    if (cjk.test(t)) {
      // the last four characters, plus any closing punctuation, stay on one line
      const m = t.match(/(?:[㐀-鿿A-Za-z0-9][^㐀-鿿A-Za-z0-9]*){1,4}$/);
      if (!m) return;
      if (m[0].length >= t.trim().length) {
        // the last text is short (e.g. " 录用。" after a bold name): keep it with the word before it
        const prev = node.previousSibling;
        if (prev && prev.nodeType === 1 && prev.textContent.length <= 16) {
          const span = document.createElement('span');
          span.className = 'nw';
          prev.before(span);
          span.append(prev, node);
        }
        return;
      }
      const keep = node.splitText(t.length - m[0].length);
      const span = document.createElement('span');
      span.className = 'nw';
      keep.replaceWith(span);
      span.appendChild(keep);
    } else {
      // the last two words stay on one line
      const i = t.lastIndexOf(' ');
      if (i > 0 && t.length - i < 24) node.data = t.slice(0, i) + ' ' + t.slice(i + 1) + node.data.slice(t.length);
    }
  }
  for (const el of document.querySelectorAll(sel)) {
    if (el.closest('nav, .toc, .site-nav') || el.querySelector('p, li')) continue;
    for (const part of el.querySelectorAll(':scope > [lang]').length ? el.querySelectorAll(':scope > [lang]') : [el]) {
      const n = lastText(part);
      if (n) glue(n);
    }
  }
})();

// About: load the YouTube player only when the visitor presses play.
document.querySelectorAll('.mv[data-yt]').forEach((b) => {
  b.addEventListener('click', () => {
    const f = document.createElement('iframe');
    f.src = `https://www.youtube-nocookie.com/embed/${b.dataset.yt}?autoplay=1&rel=0&playsinline=1`;
    f.title = b.getAttribute('aria-label');
    f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    f.referrerPolicy = 'strict-origin-when-cross-origin';
    f.allowFullscreen = true;
    const wrap = document.createElement('div');
    wrap.className = 'mv playing';
    wrap.append(f);
    b.replaceWith(wrap);
  });
});

// NeRF clips (About figure and card thumbnails) play only while on screen, and not at all under reduced motion.
(() => {
  const vids = document.querySelectorAll('.fig-grid video, .thumb video');
  if (!vids.length) return;
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  vids.forEach((v) => { v.removeAttribute('autoplay'); v.pause(); });
  if (still || !('IntersectionObserver' in window)) return;
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => { if (e.isIntersecting) e.target.play().catch(() => {}); else e.target.pause(); });
  }, { rootMargin: '120px' });
  vids.forEach((v) => io.observe(v));
})();
