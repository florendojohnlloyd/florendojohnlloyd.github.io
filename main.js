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
    // All geometry is measured once (resize, load, content size change) in document coordinates, so the
    // per-frame update only reads scrollY and then writes: no layout reads in the scroll path.
    var svh = 0, vw = 0, heroZ = 1, sceneTop = 0, stick = [], nat = [], natAbs = [], cur = [];
    function offIn(el, stop) { var y = 0; while (el && el !== stop) { y += el.offsetTop; el = el.offsetParent; } return el === stop ? y : 0; }
    function panelOf(el) { for (var i = 0; i < panels.length; i++) if (panels[i].contains(el)) return i; return -1; }
    function measure() {
      var sy = window.scrollY;
      svh = probe.offsetHeight || window.innerHeight;
      vw = document.documentElement.clientWidth;
      root.style.setProperty('--vw100', vw + 'px');
      sceneTop = scene.getBoundingClientRect().top + sy;
      heroZ = Math.max(1, scene.offsetHeight - svh);
      panels.forEach(function (p, i) {
        stick[i] = Math.min(0, svh - p.offsetHeight); p.style.top = stick[i] + 'px';
        natAbs[i] = marks[i].getBoundingClientRect().top + sy - (i === 0 ? svh : 0);  // marks are never stuck or transformed
      });
      zooms.forEach(function (z) {
        var i = panelOf(z.el);
        z.top = i < 0 ? z.el.getBoundingClientRect().top + sy : natAbs[i] + offIn(z.el, panels[i]);
        z.h = z.el.offsetHeight; z.W = z.pin.clientWidth; z.H = z.pin.clientHeight;
      });
    }
    // where an element inside a card is on screen right now (follows the card while it is stuck)
    function viewTop(el, absInPanel, i, y) { return i < 0 ? absInPanel - y : natAbs[i] + absInPanel - y + (cur[i] - nat[i]); }
    function put(el, k, v) { var c = el._fx || (el._fx = {}); if (c[k] !== v) { c[k] = v; el.style[k] = v; } }
    function update(y, vh) {
      var i;
      /* hero: pinned fly-through */
      var hp = clamp((y - sceneTop) / heroZ, 0, 1), hps = hp.toFixed(4);
      if (heroEl._hp !== hps) { heroEl._hp = hps; heroEl.style.setProperty('--hp', hps); }
      var gone = hp > 0.34; if (heroEl._gone !== gone) { heroEl._gone = gone; heroEl.classList.toggle('gone', gone); }
      if (window.JaloyFace) window.JaloyFace.setZoom(clamp(hp / 0.94, 0, 1));
      for (i = 0; i < panels.length; i++) { nat[i] = natAbs[i] - y; cur[i] = Math.max(nat[i], stick[i]); }
      /* panels */
      var ringR = 0, ringA = 0;
      for (i = 0; i < panels.length; i++) {
        var P = panels[i], tr = '', origin = '', clip = '', shade = 0, hide = false;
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
            put(contactTitle, 'transform', 'translate3d(0,0,0) scale(' + (1.16 - 0.16 * qc).toFixed(4) + ')');
            put(contactTitle, 'transformOrigin', '0 100%');
          }
        } else if (i === panels.length - 1 && contactTitle) put(contactTitle, 'transform', '');
        if (i < panels.length - 1 && nat[i] <= 0.5) {
          // card stack: the next card slides up over this one, which sinks back and darkens
          var p = clamp((vh - nat[i + 1]) / vh, 0, 1);
          if (p > 0) {
            origin = '50% ' + (vh * 0.5 - cur[i]).toFixed(1) + 'px';
            tr = 'translate3d(0,' + (-p * vh * 0.05).toFixed(1) + 'px,0) scale(' + (1 - 0.08 * p).toFixed(4) + ')';
            shade = p * 0.8; hide = p >= 0.999;
          }
        }
        put(P, 'transform', tr); put(P, 'transformOrigin', origin); put(P, 'clipPath', clip);
        put(P, 'opacity', hide ? '0' : '');
        put(shades[i], 'opacity', shade ? shade.toFixed(3) : '0');
      }
      if (iris) {
        put(iris, 'width', (ringR * 2).toFixed(1) + 'px'); put(iris, 'height', (ringR * 2).toFixed(1) + 'px');
        put(iris, 'opacity', ringA.toFixed(3)); put(iris, 'top', (vh * 0.5).toFixed(1) + 'px');
      }
      /* zoom scenes: a small picture grows to fill the screen behind a huge title that flies past */
      for (i = 0; i < zooms.length; i++) {
        var z = zooms[i], zt = z.top - y;
        if (zt + z.h < -80 || zt > vh + 80) continue;
        var zp = clamp(-zt / Math.max(1, z.h - vh), 0, 1);
        var VW = z.W, VH = z.H, ph = VW < 820;
        var W0 = ph ? VW * 0.8 : Math.min(VW * 0.4, 640), H0 = W0 * 0.6, s0 = W0 / VW;
        var e = easeIO(clamp(zp / 0.62, 0, 1)), sc = s0 + (1 - s0) * e;
        var w = W0 + (VW - W0) * e, h = H0 + (VH - H0) * e;
        var ix = Math.max(0, (VW - w / sc) / 2), iy = Math.max(0, (VH - h / sc) / 2), rad = 26 * (1 - e) / sc;
        put(z.media, 'transform', 'scale(' + sc.toFixed(4) + ')');
        put(z.media, 'clipPath', 'inset(' + iy.toFixed(1) + 'px ' + ix.toFixed(1) + 'px round ' + rad.toFixed(1) + 'px)');
        put(z.img, 'transform', 'translate3d(0,0,0) scale(' + (1.12 - 0.12 * zp).toFixed(4) + ')');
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
      if (t === heroEl || t === scene) y = sceneTop;
      else for (var i = 0; i < panels.length; i++) if (t.parentNode === panels[i]) y = natAbs[i];
      if (y === null) return;
      e.preventDefault();
      scrollToY(Math.max(0, Math.round(y)));
      if (history.pushState) history.pushState(null, '', '#' + id);
    });
    return { update: update, measure: measure, viewTop: viewTop, panelOf: panelOf, offIn: offIn, panels: panels, heroEnd: function () { return heroZ; } };
  })();

  /* ---------- 5. scroll-driven: progress, nav, rail, parallax, network ---------- */
  var nav = document.querySelector('.nav');
  var bar = document.querySelector('.progress i');
  var rail = document.querySelector('.rail');
  var railFill = document.querySelector('.rail__track i');
  var para = (REDUCE ? [] : $$('[data-speed]')).map(function (el) { return { el: el, sp: parseFloat(el.getAttribute('data-speed')) || 0 }; });
  var docMax = 1, vhNow = window.innerHeight, lastY = -1, lastVh = -1, ticking = false;
  function flag(el, cls, on) { if (el && el['_' + cls] !== on) { el['_' + cls] = on; el.classList.toggle(cls, on); } }
  /* measure everything the scroll path needs; never called from inside a frame's writes */
  function measureAll() {
    vhNow = window.innerHeight;
    if (scenes) scenes.measure();
    var sy = window.scrollY;
    docMax = Math.max(1, document.documentElement.scrollHeight - vhNow);
    para.forEach(function (o) {
      var box = o.el.parentNode;
      o.i = scenes ? scenes.panelOf(box) : -1;
      o.top = o.i >= 0 ? scenes.offIn(box, scenes.panels[o.i]) : box.getBoundingClientRect().top + sy;
      o.h = box.offsetHeight;
    });
    lastY = -1;
  }
  /* one frame: read scrollY once, then only write */
  function render(force) {
    var y = window.scrollY, vh = vhNow;
    if (!force && y === lastY && vh === lastVh) return;
    lastY = y; lastVh = vh;
    var k = Math.min(1, y / docMax);
    bar.style.transform = 'scaleX(' + k.toFixed(4) + ')';
    if (railFill) railFill.style.transform = 'scaleY(' + k.toFixed(4) + ')';
    flag(nav, 'scrolled', y > 40);
    if (scenes) scenes.update(y, vh);
    flag(rail, 'on', scenes ? y > scenes.heroEnd() * 0.9 : y > vh * 0.7);
    for (var i = 0; i < para.length; i++) {
      var o = para[i], top = scenes ? scenes.viewTop(o.el, o.top, o.i, y) : o.top - y;
      if (top + o.h < -100 || top > vh + 100) continue;
      var off = (top + o.h / 2 - vh / 2) * -o.sp, lim = o.h * 0.1;
      off = Math.max(-lim, Math.min(lim, off));
      o.el.style.transform = 'translate3d(0,' + off.toFixed(1) + 'px,0)';
    }
    net.check(y, !scenes && y > vh * 0.55);
  }
  function onScroll() {
    if (ticking) return; ticking = true;
    requestAnimationFrame(function () { ticking = false; render(); });
  }

  /* ---------- 6. faint background network (lower sections only) ---------- */
  var net = (function () {
    var cv = document.getElementById('net');
    if (!cv) return { check: function () {} };
    var g = cv.getContext('2d'), W = 0, H = 0, DPR = 1, P = [], on = false, running = false, last = 0, scrollY0 = 0;
    function size() {
      DPR = 1;                                    // faint lines: full resolution is not worth the fill cost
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
  var mT = 0;
  function remeasure() { if (mT) return; mT = requestAnimationFrame(function () { mT = 0; measureAll(); render(true); }); }
  window.addEventListener('resize', remeasure);
  window.addEventListener('load', remeasure);
  if (window.ResizeObserver) new ResizeObserver(remeasure).observe(document.getElementById('main'));
  measureAll(); onScroll();

  /* ---------- 5b. inertial wheel scrolling (desktop mouse / trackpad only) ----------
     Wheel input moves a target; each frame the page eases toward it and the scroll-linked scenes are
     rendered in the same frame. Touch, keyboard, scrollbar drag and find-in-page stay native (they are
     synced back), and it is off for reduced motion, touch-first devices and ?nosmooth. */
  var smooth = (function () {
    var fine = window.matchMedia && matchMedia('(hover: hover) and (pointer: fine)').matches;
    if (REDUCE || JUMP || !fine || params.has('nosmooth') || !window.requestAnimationFrame) return null;
    var target = window.scrollY, pos = target, raf = 0, lastT = 0, tween = null, ours = -1;
    function max() { return docMax; }
    function step(t) {
      raf = 0;
      var dt = lastT ? Math.min(0.05, (t - lastT) / 1000) : 1 / 60; lastT = t;
      if (tween) {
        var k = Math.min(1, (t - tween.t0) / tween.d), e = k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
        pos = tween.from + (tween.to - tween.from) * e; target = pos;
        if (k >= 1) tween = null;
      } else {
        pos += (target - pos) * (1 - Math.exp(-dt * 9.5));          // ~Lenis lerp 0.1 at 60 fps, frame-rate independent
        if (Math.abs(target - pos) < 0.4) pos = target;
      }
      ours = Math.round(pos);
      window.scrollTo({ top: ours, behavior: 'instant' });
      render();                                                    // same frame: no one-frame lag behind the scroll
      if (pos !== target || tween) raf = requestAnimationFrame(step); else lastT = 0;
    }
    function kick() { if (!raf) raf = requestAnimationFrame(step); }
    window.addEventListener('wheel', function (e) {
      if (e.ctrlKey || e.defaultPrevented || document.body.style.overflow === 'hidden') return;
      var dy = e.deltaY, dx = e.deltaX;
      if (Math.abs(dx) > Math.abs(dy)) return;                      // horizontal gestures stay native
      if (e.deltaMode === 1) dy *= 16; else if (e.deltaMode === 2) dy *= window.innerHeight;
      e.preventDefault();
      tween = null;
      if (!raf) { pos = window.scrollY; if (Math.abs(target - pos) > 2) target = pos; }
      target = Math.max(0, Math.min(max(), target + dy));
      kick();
    }, { passive: false });
    // anything else that scrolls (keys, scrollbar, find, focus) wins: follow it
    window.addEventListener('scroll', function () {
      var y = window.scrollY;
      if (raf && Math.abs(y - ours) <= 1) return;
      if (raf) { cancelAnimationFrame(raf); raf = 0; lastT = 0; tween = null; }
      pos = target = y;
    }, { passive: true });
    return {
      to: function (y) {
        var from = window.scrollY, d = Math.abs(y - from);
        tween = { from: from, to: Math.max(0, Math.min(max(), y)), t0: performance.now(), d: Math.min(1900, 700 + d * 0.12) };
        pos = from; kick();
      }
    };
  })();
  function scrollToY(y) {
    if (smooth) smooth.to(y);
    else window.scrollTo({ top: y, behavior: REDUCE ? 'auto' : 'smooth' });
  }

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
