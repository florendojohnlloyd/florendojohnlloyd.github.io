/* JALOY portfolio: scroll animations, nav, section index, gallery and the faint background network.
   Dependency-free. ?t=done shows everything in its final state at once (harmless; used for static screenshots). */
(function () {
  'use strict';
  var root = document.documentElement;
  var REDUCE = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var params = new URLSearchParams(location.search);
  var JUMP = params.get('t') === 'done';
  var HAS_IO = 'IntersectionObserver' in window;
  var STATIC = REDUCE || JUMP || !HAS_IO;
  if (JUMP) {
    root.classList.add('jump');
    var hh = parseInt(params.get('h'), 10);
    if (hh > 300 && hh < 3000) root.style.setProperty('--hero-h', hh + 'px');
  }
  function $$(s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); }

  /* ---------- 1. split headings into masked words ---------- */
  function split(el) {
    var i = 0;
    (function walk(node) {
      Array.prototype.slice.call(node.childNodes).forEach(function (n) {
        if (n.nodeType === 3) {
          var frag = document.createDocumentFragment();
          n.textContent.split(/(\s+)/).forEach(function (p) {
            if (!p) return;
            if (/^\s+$/.test(p)) { frag.appendChild(document.createTextNode(' ')); return; }
            var w = document.createElement('span'), s = document.createElement('span');
            w.className = 'w'; s.textContent = p; s.style.setProperty('--i', i++);
            w.appendChild(s); frag.appendChild(w);
          });
          node.replaceChild(frag, n);
        } else if (n.nodeType === 1 && n.tagName !== 'BR') walk(n);
      });
    })(el);
  }
  if (!STATIC) $$('.split').forEach(split);

  /* ---------- 2. stagger indexes ---------- */
  $$('.rise').forEach(function (el) {
    var sibs = $$(':scope > .rise', el.parentNode);
    el.style.setProperty('--i', Math.min(sibs.indexOf(el), 6));
  });
  $$('.chips').forEach(function (ul) { $$('li', ul).forEach(function (li, i) { li.style.setProperty('--i', i); }); });
  $$('.mp__chart').forEach(function (c) { $$('i', c).forEach(function (b, i) { b.style.setProperty('--k', i); }); });

  /* ---------- 3. reveal on scroll ---------- */
  var targets = $$('.split, .rise, .clip, .kicker, .chips');
  if (STATIC) targets.forEach(function (el) { el.classList.add('in'); });
  else {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
      });
    }, { rootMargin: '0px 0px -10% 0px', threshold: 0.12 });
    targets.forEach(function (el) { io.observe(el); });
  }

  /* ---------- 4. counters ---------- */
  if (!STATIC) {
    var co = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        var el = e.target, end = +el.getAttribute('data-count'), t0 = 0;
        co.unobserve(el);
        (function step(t) {
          if (!t0) t0 = t;
          var p = Math.min((t - t0) / 1600, 1);
          el.textContent = Math.round(end * (1 - Math.pow(1 - p, 4)));
          if (p < 1) requestAnimationFrame(step);
        })(performance.now());
      });
    }, { threshold: 0.6 });
    $$('[data-count]').forEach(function (el) { el.textContent = '0'; co.observe(el); });
  }

  /* ---------- 5. scroll-driven: progress, nav, rail, parallax, network ---------- */
  var nav = document.querySelector('.nav');
  var bar = document.querySelector('.progress i');
  var rail = document.querySelector('.rail');
  var railFill = document.querySelector('.rail__track i');
  var para = REDUCE ? [] : $$('[data-speed]');
  var ticking = false;
  function onScroll() {
    if (ticking) return; ticking = true;
    requestAnimationFrame(function () {
      ticking = false;
      var y = window.scrollY, vh = window.innerHeight;
      var max = Math.max(1, document.documentElement.scrollHeight - vh), k = Math.min(1, y / max);
      bar.style.transform = 'scaleX(' + k.toFixed(4) + ')';
      if (railFill) railFill.style.transform = 'scaleY(' + k.toFixed(4) + ')';
      nav.classList.toggle('scrolled', y > 40);
      if (rail) rail.classList.toggle('on', y > vh * 0.7);
      for (var i = 0; i < para.length; i++) {
        var el = para[i], r = el.parentNode.getBoundingClientRect();
        if (r.bottom < -100 || r.top > vh + 100) continue;
        var off = (r.top + r.height / 2 - vh / 2) * -parseFloat(el.getAttribute('data-speed'));
        var lim = r.height * 0.1; off = Math.max(-lim, Math.min(lim, off));
        el.style.transform = 'translate3d(0,' + off.toFixed(1) + 'px,0)';
      }
      net.check(y, vh);
    });
  }

  /* ---------- 6. faint background network (lower sections only) ---------- */
  var net = (function () {
    var cv = document.getElementById('net');
    if (!cv) return { check: function () {} };
    var g = cv.getContext('2d'), W = 0, H = 0, DPR = 1, P = [], on = false, running = false, last = 0, scrollY0 = 0;
    function size() {
      DPR = Math.min(window.devicePixelRatio || 1, 1.5);
      W = window.innerWidth; H = window.innerHeight;
      cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
      var n = W < 820 ? 26 : 54;
      while (P.length < n) P.push({ x: Math.random() * W, y: Math.random() * H, vx: (Math.random() - .5) * 14, vy: (Math.random() - .5) * 10, b: Math.random() < .18 });
      P.length = n;
    }
    function draw(dt) {
      g.setTransform(DPR, 0, 0, DPR, 0, 0);
      g.clearRect(0, 0, W, H);
      var D = W < 820 ? 120 : 160, D2 = D * D, shift = -scrollY0 * 0.04;
      var i, j, p, q;
      for (i = 0; i < P.length; i++) {
        p = P[i];
        p.x += p.vx * dt; p.y += p.vy * dt;
        if (p.x < -20) p.x = W + 20; else if (p.x > W + 20) p.x = -20;
        if (p.y < -20) p.y = H + 20; else if (p.y > H + 20) p.y = -20;
        p.sy = ((p.y + shift) % (H + 40) + H + 40) % (H + 40) - 20;
      }
      g.lineWidth = 0.6;
      g.beginPath();
      for (i = 0; i < P.length; i++) for (j = i + 1; j < P.length; j++) {
        p = P[i]; q = P[j];
        var dx = p.x - q.x, dy = p.sy - q.sy, d2 = dx * dx + dy * dy;
        if (d2 < D2 * 0.45) { g.moveTo(p.x, p.sy); g.lineTo(q.x, q.sy); }
      }
      g.strokeStyle = 'rgba(255,77,109,0.10)'; g.stroke();
      g.beginPath();
      for (i = 0; i < P.length; i++) for (j = i + 1; j < P.length; j++) {
        p = P[i]; q = P[j];
        var ex = p.x - q.x, ey = p.sy - q.sy, e2 = ex * ex + ey * ey;
        if (e2 >= D2 * 0.45 && e2 < D2) { g.moveTo(p.x, p.sy); g.lineTo(q.x, q.sy); }
      }
      g.strokeStyle = 'rgba(255,77,109,0.045)'; g.stroke();
      for (i = 0; i < P.length; i++) {
        p = P[i];
        g.fillStyle = p.b ? 'rgba(255,170,190,0.55)' : 'rgba(255,110,140,0.32)';
        g.beginPath(); g.arc(p.x, p.sy, p.b ? 1.6 : 1.1, 0, Math.PI * 2); g.fill();
      }
    }
    function loop(t) {
      if (!on || document.hidden) { running = false; return; }
      var dt = last ? Math.min(0.05, (t - last) / 1000) : 0.016; last = t;
      draw(dt);
      requestAnimationFrame(loop);
    }
    function start() {
      if (REDUCE || JUMP) { draw(0); return; }
      if (!running) { running = true; last = 0; requestAnimationFrame(loop); }
    }
    size();
    window.addEventListener('resize', function () { size(); if (on && (REDUCE || JUMP)) draw(0); });
    document.addEventListener('visibilitychange', function () { if (on && !document.hidden) start(); });
    return {
      check: function (y, vh) {
        scrollY0 = y;
        var want = y > vh * 0.55;
        if (want !== on) { on = want; cv.classList.toggle('on', on); }
        if (on) start();
      }
    };
  })();
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
  onScroll();

  /* ---------- 7. active section in nav + rail ---------- */
  var navLinks = $$('.nav__links a'), railLinks = $$('.rail a');
  var parentOf = { liga: 'systems', more: 'systems', hero: '' };
  if (HAS_IO) {
    var so = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        var id = e.target.id, top = id in parentOf ? parentOf[id] : id;
        navLinks.forEach(function (a) {
          var on = a.getAttribute('href') === '#' + top;
          a.classList.toggle('active', on);
          if (on) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
        });
        railLinks.forEach(function (a) { a.classList.toggle('active', a.getAttribute('href') === '#' + id); });
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    railLinks.forEach(function (a) { var s = document.querySelector(a.getAttribute('href')); if (s) so.observe(s); });
  }

  /* ---------- 8. mobile menu ---------- */
  var toggle = document.querySelector('.nav__toggle'), links = document.getElementById('nav-links');
  function setMenu(open) {
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    links.classList.toggle('open', open);
    document.body.style.overflow = open ? 'hidden' : '';
  }
  toggle.addEventListener('click', function () { setMenu(toggle.getAttribute('aria-expanded') !== 'true'); });
  links.addEventListener('click', function (e) { if (e.target.closest('a')) setMenu(false); });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && links.classList.contains('open')) { setMenu(false); toggle.focus(); }
  });
  window.addEventListener('resize', function () { if (window.innerWidth >= 820 && links.classList.contains('open')) setMenu(false); });

  /* ---------- 9. LigaControl gallery ---------- */
  var gal = document.querySelector('[data-gallery]');
  if (gal) {
    var slides = $$('.slide', gal), tabs = $$('.gallery__tabs button', gal), cur = 0, timer = 0, galSeen = false, hold = false;
    var go = function (i) {
      if (i === cur) return;
      var prev = slides[cur];
      prev.classList.remove('on'); prev.classList.add('was');
      setTimeout(function () { prev.classList.remove('was'); }, 1150);
      slides[i].classList.add('on');
      tabs.forEach(function (t, k) { t.classList.toggle('on', k === i); t.setAttribute('aria-pressed', String(k === i)); });
      slides.forEach(function (s, k) { s.setAttribute('aria-hidden', String(k !== i)); });
      cur = i;
    };
    slides.forEach(function (s, k) { s.setAttribute('aria-hidden', String(k !== 0)); });
    var stopAuto = function () { clearInterval(timer); timer = 0; gal.classList.remove('auto'); };
    tabs.forEach(function (t, k) { t.addEventListener('click', function () { stopAuto(); go(k); }); });
    if (!STATIC) {
      gal.addEventListener('pointerenter', function () { hold = true; });
      gal.addEventListener('pointerleave', function () { hold = false; });
      new IntersectionObserver(function (en) {
        galSeen = en[0].isIntersecting;
        if (galSeen && !gal.classList.contains('ready')) setTimeout(function () { gal.classList.add('ready'); }, 1800);
        if (galSeen && !timer && !gal.dataset.stopped) {
          gal.classList.add('auto');
          timer = setInterval(function () {
            if (!galSeen || hold || document.hidden) return;
            go((cur + 1) % slides.length);
          }, 6000);
        }
      }, { threshold: 0.35 }).observe(gal);
      tabs.forEach(function (t) { t.addEventListener('click', function () { gal.dataset.stopped = '1'; }); });
    }
  }

  /* ---------- 10. print + year ---------- */
  $$('.js-print').forEach(function (b) { b.addEventListener('click', function () { window.print(); }); });
  $$('.js-year').forEach(function (el) { el.textContent = new Date().getFullYear(); });
})();
