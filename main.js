/* JALOY portfolio: scroll animations, nav, section index, gallery and the faint background network.
   Dependency-free. ?t=done shows everything in its final state at once (harmless; used for static screenshots);
   ?nofx keeps the normal page without the pinned zoom scenes. */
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

  /* ---------- 4b. cinematic scroll scenes ----------
     html.fx turns on: the hero pins and the camera flies into the face (face.js setZoom), About irises open
     from the centre, every section is a card that sticks when its bottom reaches the screen and shrinks back
     while the next card slides over it, and [data-zoom] scenes grow a small picture to full screen behind a
     huge title. Off for reduced motion, ?t=done screenshots, ?nofx and browsers without sticky/clip-path. */
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function easeOut(t) { return 1 - Math.pow(1 - t, 3); }
  function easeIO(t) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  var FX = !STATIC && !params.has('nofx') && !!(window.CSS && CSS.supports &&
    CSS.supports('position', 'sticky') && CSS.supports('clip-path', 'circle(1px at 50% 50%)'));
  var scenes = (function () {
    var scene = document.querySelector('.scene-hero'), heroEl = document.querySelector('.hero');
    var panels = $$('.panel');
    if (!FX || !scene || !heroEl || !panels.length) return null;
    root.classList.add('fx');
    var iris = heroEl.querySelector('.iris');
    var marks = [], shades = [], secIds = [];
    panels.forEach(function (p) {
      var m = document.createElement('i'); m.className = 'mark'; m.setAttribute('aria-hidden', 'true');
      p.parentNode.insertBefore(m, p); marks.push(m);
      var sh = document.createElement('i'); sh.className = 'panel__shade'; sh.setAttribute('aria-hidden', 'true');
      p.appendChild(sh); shades.push(sh);
      var sec = p.querySelector('section[id]'); secIds.push(sec ? sec.id : '');
    });
    var contactTitle = document.querySelector('.panel--contact .huge');
    var zooms = $$('[data-zoom]').map(function (z) {
      return { el: z, pin: z.querySelector('.zoom__pin'), media: z.querySelector('.zoom__media'), img: z.querySelector('.zoom__media img'),
        shade: z.querySelector('.zoom__shade'), title: z.querySelector('.zoom__title'), cap: z.querySelector('.zoom__cap') };
    });
    var probe = document.createElement('div');
    probe.style.cssText = 'position:fixed;left:0;top:0;width:0;height:100svh;visibility:hidden;pointer-events:none';
    document.body.appendChild(probe);
    var svh = 0, vw = 0, heroZ = 1, stick = [], nat = [];
    function measure() {
      svh = probe.offsetHeight || window.innerHeight;
      vw = document.documentElement.clientWidth;
      root.style.setProperty('--vw100', vw + 'px');
      heroZ = Math.max(1, scene.offsetHeight - svh);
      panels.forEach(function (p, i) { stick[i] = Math.min(0, svh - p.offsetHeight); p.style.top = stick[i] + 'px'; });
    }
    function put(el, k, v) { var c = el._fx || (el._fx = {}); if (c[k] !== v) { c[k] = v; el.style[k] = v; } }
    function update() {
      var vh = window.innerHeight, i;
      /* hero: pinned fly-through */
      var hp = clamp(-scene.getBoundingClientRect().top / heroZ, 0, 1);
      heroEl.style.setProperty('--hp', hp.toFixed(4));
      heroEl.classList.toggle('gone', hp > 0.34);
      if (window.JaloyFace) window.JaloyFace.setZoom(clamp(hp / 0.94, 0, 1));
      for (i = 0; i < panels.length; i++) nat[i] = marks[i].getBoundingClientRect().top - (i === 0 ? svh : 0);
      /* panels */
      var ringR = 0, ringA = 0;
      for (i = 0; i < panels.length; i++) {
        var P = panels[i], tr = '', origin = '', clip = '', shade = 0, hide = false, cur = Math.max(nat[i], stick[i]);
        if (i === 0 && nat[0] > 0.5) {
          // About opens out of the face: held in place, a circle grows from the centre while it scales 0.85 -> 1
          var q = clamp((hp - 0.52) / 0.44, 0, 1), s = 0.85 + 0.15 * easeOut(q);
          var R = Math.sqrt(vw * vw + vh * vh) * 0.52 * Math.pow(q, 1.35);
          origin = '50% ' + (vh * 0.5).toFixed(1) + 'px';
          tr = 'translate3d(0,' + (-nat[0]).toFixed(1) + 'px,0) scale(' + s.toFixed(4) + ')';
          clip = 'circle(' + (R / s).toFixed(1) + 'px at 50% ' + (vh * 0.5).toFixed(1) + 'px)';
          ringR = R; ringA = q > 0 ? Math.min(1, q * 10) * (1 - q) : 0;
        } else if (i === panels.length - 1 && nat[i] > 0.5) {
          // the last card (Contact) also opens sideways from a framed card to full width as it rises
          var qc = easeOut(clamp((vh - nat[i]) / vh, 0, 1));
          clip = 'inset(0 ' + ((1 - qc) * 7).toFixed(2) + '% 0 round 32px 32px 0 0)';
          if (contactTitle) {
            put(contactTitle, 'transform', 'scale(' + (1.16 - 0.16 * qc).toFixed(4) + ')');
            put(contactTitle, 'transformOrigin', '0 100%');
          }
        } else if (i === panels.length - 1 && contactTitle) put(contactTitle, 'transform', '');
        if (i < panels.length - 1 && nat[i] <= 0.5) {
          // card stack: the next card slides up over this one, which sinks back and darkens
          var p = clamp((vh - nat[i + 1]) / vh, 0, 1);
          if (p > 0) {
            origin = '50% ' + (vh * 0.5 - cur).toFixed(1) + 'px';
            tr = 'translate3d(0,' + (-p * vh * 0.05).toFixed(1) + 'px,0) scale(' + (1 - 0.08 * p).toFixed(4) + ')';
            shade = p * 0.8; hide = p >= 0.999;
          }
        }
        put(P, 'transform', tr); put(P, 'transformOrigin', origin); put(P, 'clipPath', clip);
        put(P, 'opacity', hide ? '0' : '');
        put(shades[i], 'opacity', shade ? shade.toFixed(3) : '');
        var mv = !!tr && !hide; if (P._mv !== mv) { P._mv = mv; P.classList.toggle('moving', mv); }
      }
      if (iris) {
        put(iris, 'width', (ringR * 2).toFixed(1) + 'px'); put(iris, 'height', (ringR * 2).toFixed(1) + 'px');
        put(iris, 'opacity', ringA.toFixed(3)); put(iris, 'top', (vh * 0.5).toFixed(1) + 'px');
      }
      /* zoom scenes: a small picture grows to fill the screen behind a huge title that flies past */
      for (i = 0; i < zooms.length; i++) {
        var z = zooms[i], r = z.el.getBoundingClientRect();
        if (r.bottom < -80 || r.top > vh + 80) continue;
        var zp = clamp(-r.top / Math.max(1, r.height - vh), 0, 1);
        var VW = z.pin.clientWidth, VH = z.pin.clientHeight, ph = VW < 820;
        var W0 = ph ? VW * 0.8 : Math.min(VW * 0.4, 640), H0 = W0 * 0.6, s0 = W0 / VW;
        var e = easeIO(clamp(zp / 0.62, 0, 1)), sc = s0 + (1 - s0) * e;
        var w = W0 + (VW - W0) * e, h = H0 + (VH - H0) * e;
        var ix = Math.max(0, (VW - w / sc) / 2), iy = Math.max(0, (VH - h / sc) / 2), rad = 26 * (1 - e) / sc;
        put(z.media, 'transform', 'scale(' + sc.toFixed(4) + ')');
        put(z.media, 'clipPath', 'inset(' + iy.toFixed(1) + 'px ' + ix.toFixed(1) + 'px round ' + rad.toFixed(1) + 'px)');
        put(z.img, 'transform', 'scale(' + (1.12 - 0.12 * zp).toFixed(4) + ')');
        var t1 = clamp((zp - 0.16) / 0.5, 0, 1), to = 1 - clamp((zp - 0.3) / 0.3, 0, 1);
        put(z.title, 'transform', 'translate3d(0,0,0) scale(' + (1 + 2.4 * t1 * t1).toFixed(4) + ')');
        put(z.title, 'opacity', to.toFixed(3));
        put(z.shade, 'opacity', (0.92 - 0.5 * clamp((zp - 0.3) / 0.4, 0, 1)).toFixed(3));
        var co = clamp((zp - 0.64) / 0.16, 0, 1);
        put(z.cap, 'opacity', co.toFixed(3));
        put(z.cap, 'transform', 'translate3d(0,' + ((1 - co) * 18).toFixed(1) + 'px,0)');
      }
      /* active section for nav + rail (IntersectionObserver cannot tell with stuck cards) */
      var active = 'hero';
      for (i = 0; i < panels.length; i++) if (nat[i] <= vh * 0.5 && secIds[i]) active = secIds[i];
      setActive(active);
      return hp;
    }
    // in-page links: scroll to where a section sits in the flow, not where its stuck card is drawn
    document.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a[href^="#"]');
      if (!a || e.defaultPrevented) return;
      var id = a.getAttribute('href').slice(1), t = id && document.getElementById(id);
      if (!t) return;
      var y = null;
      if (t === heroEl || t === scene) y = scene.getBoundingClientRect().top + window.scrollY;
      else for (var i = 0; i < panels.length; i++) if (t.parentNode === panels[i]) y = nat[i] + window.scrollY;
      if (y === null) return;
      e.preventDefault();
      window.scrollTo({ top: Math.max(0, Math.round(y)), behavior: 'smooth' });
      if (history.pushState) history.pushState(null, '', '#' + id);
    });
    measure();
    var mT = 0;
    function remeasure() { if (mT) return; mT = requestAnimationFrame(function () { mT = 0; measure(); onScroll(); }); }
    window.addEventListener('resize', remeasure);
    window.addEventListener('load', remeasure);
    if (window.ResizeObserver) { var ro = new ResizeObserver(remeasure); panels.forEach(function (p) { ro.observe(p); }); ro.observe(scene); }
    return { update: update, heroEnd: function () { return heroZ; } };
  })();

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
      var past = scenes ? (scenes.update(), y > scenes.heroEnd() * 0.9) : y > vh * 0.7;
      if (rail) rail.classList.toggle('on', past);
      for (var i = 0; i < para.length; i++) {
        var el = para[i], r = el.parentNode.getBoundingClientRect();
        if (r.bottom < -100 || r.top > vh + 100) continue;
        var off = (r.top + r.height / 2 - vh / 2) * -parseFloat(el.getAttribute('data-speed'));
        var lim = r.height * 0.1; off = Math.max(-lim, Math.min(lim, off));
        el.style.transform = 'translate3d(0,' + off.toFixed(1) + 'px,0)';
      }
      net.check(y, scenes ? y > scenes.heroEnd() * 0.98 : y > vh * 0.55);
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
      check: function (y, want) {
        scrollY0 = y;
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
  var activeId = null;
  function setActive(id) {
    if (id === activeId || !navLinks) return;
    activeId = id;
    var top = id in parentOf ? parentOf[id] : id;
    navLinks.forEach(function (a) {
      var on = a.getAttribute('href') === '#' + top;
      a.classList.toggle('active', on);
      if (on) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
    });
    railLinks.forEach(function (a) { a.classList.toggle('active', a.getAttribute('href') === '#' + id); });
  }
  if (HAS_IO && !scenes) {
    var so = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { if (e.isIntersecting) setActive(e.target.id); });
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
