/* Particle face: dots fly in and assemble into JALOY's portrait, joined by a fixed triangulated mesh,
   and the real photo briefly glows in behind the mesh once the face is formed.
   ?t=done jumps straight to the formed state (harmless; used for static screenshots).
   The loop pauses when the tab is hidden, the hero is off-screen or the camera has flown through.
   window.JaloyFace.setZoom(0..1) (called by main.js while the hero is pinned) flies the camera into the
   face: every dot is scaled out from a point between the eyes, each at its own depth, so they stream
   past the viewer, grow into soft bokeh and fade. */
(function () {
  'use strict';
  var canvas = document.getElementById('face');
  var ctx = canvas.getContext('2d');
  var hero = document.querySelector('.hero');
  var photo = document.getElementById('photo');
  if (!canvas || !hero) return;
  var q = new URLSearchParams(location.search).get('t') || '';
  var REDUCED = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var JUMP = q === 'done';
  if (JUMP) document.documentElement.classList.add('jump');

  var TAU = Math.PI * 2;
  // weaker machines (few cores / little memory) get fewer dots and a 1x canvas
  var LITE = (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4) || (navigator.deviceMemory && navigator.deviceMemory <= 4);
  var W = 0, H = 0, DPR = 1, phone = false;
  var box = { x: 0, y: 0, w: 0, h: 0 };          // where the portrait sits on screen (CSS px)
  var IMG_AR = 950 / 820;                          // portrait height / width
  var pts = [], edges = [], adj = [], trails = [], trailEdges = [];
  var sampleData = null;                           // sampled points in image space (0..1)
  var clockStart = performance.now();
  var mouse = { x: -9999, y: -9999, on: false };
  var pulses = [], nextPulse = 0;
  var zoom = 0, ZMAX = 26;                         // camera zoom 0..1 and the scale reached at 1
  var formedAt = 3.9;                              // seconds until the face is complete
  var photoA = 0, photoTarget = 0, revealDone = false, hoverFace = false, photoVis = true, photoT = '';

  function now() { return (performance.now() - clockStart) / 1000 + (JUMP ? 30 : 0); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function easeIO(t) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function easeOut(t) { return 1 - Math.pow(1 - t, 3); }
  function rnd(a, b) { return a + Math.random() * (b - a); }

  /* ---------- 1. sample the portrait ---------- */
  function samplePortrait(img, target) {
    var w = img.naturalWidth, h = img.naturalHeight;
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    var g = c.getContext('2d'); g.drawImage(img, 0, 0);
    var d = g.getImageData(0, 0, w, h).data;
    var n = w * h, A = new Float32Array(n), L = new Float32Array(n);
    for (var i = 0; i < n; i++) {
      A[i] = d[i * 4 + 3] / 255;
      var l = (0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]) / 255;
      L[i] = Math.pow(l, 0.55) * A[i];             // lift the dark range so hair/suit detail counts
    }
    // light blur of L to calm hair noise
    var B = new Float32Array(n);
    for (var y = 1; y < h - 1; y++) for (var x = 1; x < w - 1; x++) {
      var k = y * w + x, s = 0;
      for (var yy = -1; yy <= 1; yy++) for (var xx = -1; xx <= 1; xx++) s += L[k + yy * w + xx];
      B[k] = s / 9;
    }
    function sobel(F, x, y) {
      var k = y * w + x;
      var gx = -F[k - w - 1] - 2 * F[k - 1] - F[k + w - 1] + F[k - w + 1] + 2 * F[k + 1] + F[k + w + 1];
      var gy = -F[k - w - 1] - 2 * F[k - w] - F[k - w + 1] + F[k + w - 1] + 2 * F[k + w] + F[k + w + 1];
      return Math.sqrt(gx * gx + gy * gy);
    }
    var G = new Float32Array(n), S = new Float32Array(n), gs = [];
    for (y = 1; y < h - 1; y++) for (x = 1; x < w - 1; x++) {
      k = y * w + x;
      if (A[k] < 0.5) continue;
      G[k] = sobel(B, x, y); S[k] = sobel(A, x, y);
      gs.push(G[k]);
    }
    gs.sort(function (a, b) { return a - b; });
    // local darkness: how much darker a pixel is than its neighbourhood (eyes, brows, nostrils, lips)
    var R0 = Math.round(w / 40), I = new Float64Array((w + 1) * (h + 1)), Lr = new Float32Array(n);
    for (i = 0; i < n; i++) Lr[i] = (0.8 * d[i * 4] + 0.2 * d[i * 4 + 1]) / 255 * A[i];
    for (y = 0; y < h; y++) { var row = 0; for (x = 0; x < w; x++) { row += Lr[y * w + x]; I[(y + 1) * (w + 1) + x + 1] = I[y * (w + 1) + x + 1] + row; } }
    function boxAvg(x, y) {
      var x0 = Math.max(0, x - R0), y0 = Math.max(0, y - R0), x1 = Math.min(w, x + R0 + 1), y1 = Math.min(h, y + R0 + 1);
      return (I[y1 * (w + 1) + x1] - I[y0 * (w + 1) + x1] - I[y1 * (w + 1) + x0] + I[y0 * (w + 1) + x0]) / ((x1 - x0) * (y1 - y0));
    }
    var D = new Float32Array(n);
    for (y = 1; y < h - 1; y++) for (x = 1; x < w - 1; x++) {
      k = y * w + x; if (A[k] < 0.5) continue;
      var avg = boxAvg(x, y);
      if (avg > 0.38) D[k] = Math.pow(clamp((avg - Lr[k]) / 0.17, 0, 1), 1.25);   // only inside skin context
    }
    var g95 = gs[Math.floor(gs.length * 0.95)] || 1;
    // face zone: an ellipse around eyes/nose/mouth gets extra weight so the features read
    var fcx = 0.505, fcy = 0.36, frx = 0.2, fry = 0.2;
    var IMP = new Float32Array(n), mask = [];
    for (y = 1; y < h - 1; y++) for (x = 1; x < w - 1; x++) {
      k = y * w + x;
      if (A[k] < 0.5) continue;
      var u = x / w, v = y / h;
      var fe = Math.pow(clamp(G[k] / g95, 0, 1), 0.8);
      var si = clamp(S[k] / 2, 0, 1);
      var fz = Math.pow((u - fcx) / frx, 2) + Math.pow((v - fcy) / fry, 2);
      var face = fz < 1 ? 1 : 0;
      var skin = Lr[k] > 0.4 ? 1 : 0;
      var imp = 0.04 + 1.1 * D[k] * (face ? 1 : 0.6) + 0.3 * fe * (skin ? 1 : 0.35) + 0.9 * si;
      if (v > 0.6) imp *= 0.6;                    // the suit is calmer
      IMP[k] = clamp(imp, 0, 1);
      mask.push(k);
    }
    // dart throwing with variable radius (dense on features and edges, sparse on flat areas)
    var rMin = 2.5 * w / 280, rMax = 9.2 * w / 280;
    var cell = rMin, gw = Math.ceil(w / cell), gh = Math.ceil(h / cell), grid = new Int32Array(gw * gh).fill(-1);
    var out = [], tries = 0, maxTries = target * 120;
    while (out.length < target && tries++ < maxTries) {
      k = mask[(Math.random() * mask.length) | 0];
      var im = IMP[k];
      if (Math.random() > 0.12 + 0.88 * im) continue;
      x = k % w + Math.random() - .5; y = (k / w | 0) + Math.random() - .5;
      var r = rMin + (rMax - rMin) * Math.pow(1 - im, 1.6);
      var cx = x / cell | 0, cy = y / cell | 0, span = Math.ceil(r / cell), ok = true;
      for (var j = cy - span; j <= cy + span && ok; j++) for (var ii = cx - span; ii <= cx + span; ii++) {
        if (j < 0 || ii < 0 || j >= gh || ii >= gw) continue;
        var o = grid[j * gw + ii];
        if (o >= 0) { var p = out[o], dx = p.x - x, dy = p.y - y; if (dx * dx + dy * dy < r * r) { ok = false; break; } }
      }
      if (!ok) continue;
      if (grid[cy * gw + cx] >= 0) continue;
      grid[cy * gw + cx] = out.length;
      var lk = (y | 0) * w + (x | 0);
      out.push({ x: x, y: y, u: x / w, v: y / h, imp: im, lum: Math.max(L[lk], D[lk]), edge: clamp(S[lk] / 2, 0, 1) });
    }
    return { pts: out, w: w, h: h, A: A };
  }

  /* ---------- 2. Delaunay (Bowyer-Watson), run once ---------- */
  function delaunay(P) {
    var n = P.length, minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
    P.forEach(function (p) { minX = Math.min(minX, p.x); minY = Math.min(minY, p.y); maxX = Math.max(maxX, p.x); maxY = Math.max(maxY, p.y); });
    var dm = Math.max(maxX - minX, maxY - minY) * 20, mx = (minX + maxX) / 2, my = (minY + maxY) / 2;
    var V = P.map(function (p) { return [p.x, p.y]; });
    V.push([mx - dm, my - dm], [mx, my + dm], [mx + dm, my - dm]);
    function circ(a, b, c) {
      var ax = V[a][0], ay = V[a][1], bx = V[b][0], by = V[b][1], cx = V[c][0], cy = V[c][1];
      var d = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by));
      var ux = ((ax * ax + ay * ay) * (by - cy) + (bx * bx + by * by) * (cy - ay) + (cx * cx + cy * cy) * (ay - by)) / d;
      var uy = ((ax * ax + ay * ay) * (cx - bx) + (bx * bx + by * by) * (ax - cx) + (cx * cx + cy * cy) * (bx - ax)) / d;
      return { a: a, b: b, c: c, x: ux, y: uy, r: (ax - ux) * (ax - ux) + (ay - uy) * (ay - uy) };
    }
    var tris = [circ(n, n + 1, n + 2)];
    for (var i = 0; i < n; i++) {
      var px = V[i][0], py = V[i][1], keep = [], es = {};
      for (var t = 0; t < tris.length; t++) {
        var T = tris[t], dx = T.x - px, dy = T.y - py;
        if (dx * dx + dy * dy < T.r) {
          [[T.a, T.b], [T.b, T.c], [T.c, T.a]].forEach(function (e) {
            var key = e[0] < e[1] ? e[0] + ',' + e[1] : e[1] + ',' + e[0];
            es[key] = es[key] ? null : e;
          });
        } else keep.push(T);
      }
      for (var key in es) if (es[key]) keep.push(circ(es[key][0], es[key][1], i));
      tris = keep;
    }
    var set = {}, E = [];
    tris.forEach(function (T) {
      [[T.a, T.b], [T.b, T.c], [T.c, T.a]].forEach(function (e) {
        if (e[0] >= n || e[1] >= n) return;
        var a = Math.min(e[0], e[1]), b = Math.max(e[0], e[1]), key = a * 100000 + b;
        if (!set[key]) { set[key] = 1; E.push([a, b]); }
      });
    });
    return E;
  }

  function buildMesh(S) {
    var P = S.pts, n = P.length;
    var E = delaunay(P);
    // nearest-neighbour distance per point, to drop long bridging edges
    var nn = new Float32Array(n).fill(1e9);
    E.forEach(function (e) {
      var a = P[e[0]], b = P[e[1]], d = Math.hypot(a.x - b.x, a.y - b.y);
      if (d < nn[e[0]]) nn[e[0]] = d; if (d < nn[e[1]]) nn[e[1]] = d;
    });
    var keep = [];
    E.forEach(function (e) {
      var a = P[e[0]], b = P[e[1]], d = Math.hypot(a.x - b.x, a.y - b.y);
      if (d > 2.4 * Math.max(nn[e[0]], nn[e[1]]) || d > 22 * S.w / 280) return;
      var mx = ((a.x + b.x) / 2) | 0, my = ((a.y + b.y) / 2) | 0;
      if (S.A[my * S.w + mx] < 0.5) return;          // never bridge across the background
      keep.push({ a: e[0], b: e[1], len: d / S.w });
    });
    return keep;
  }

  /* ---------- 3. layout ---------- */
  function layout() {
    var r = hero.getBoundingClientRect();
    W = r.width; H = r.height; phone = W < 820;
    DPR = Math.min(window.devicePixelRatio || 1, LITE ? 1 : 1.5);
    canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
    canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
    var bh, bw;
    if (phone) {
      bh = Math.min(H * 0.8, W * 1.35 * IMG_AR); bw = bh / IMG_AR;
      box = { w: bw, h: bh, x: (W - bw) / 2, y: Math.max(40, H * 0.075) - bh * 0.07 };
    } else {
      bh = Math.min(H * 1.22, W * 0.62 * IMG_AR); bw = bh / IMG_AR;
      box = { w: bw, h: bh, x: W * 0.7 - bw / 2, y: H * 0.1 - bh * 0.07 };
    }
    if (photo) {
      photo.style.left = box.x + 'px'; photo.style.top = box.y + 'px';
      photo.style.width = box.w + 'px'; photo.style.height = box.h + 'px';
    }
    pts.forEach(function (p) { p.hx = box.x + p.u * box.w; p.hy = box.y + p.v * box.h; });
    buildTrails();
  }

  // a few streams from the back/left of the head off to the left edge, as in the reference
  function buildTrails() {
    trails = []; trailEdges = [];
    var cands = pts.filter(function (p) { return p.v > 0.08 && p.v < 0.6 && p.edge > 0.25; })
      .sort(function (a, b) { return a.u - b.u; });
    var streams = phone ? 3 : 6, used = [];
    for (var s = 0; s < streams && cands.length; s++) {
      // spread anchors along the left contour
      var band = cands.filter(function (p) { return Math.abs(p.v - (0.12 + s * 0.48 / streams)) < 0.05; });
      var anchor = band[0] || cands[s];
      if (!anchor || used.indexOf(anchor) >= 0) continue;
      used.push(anchor);
      var x0 = anchor.hx, y0 = anchor.hy, steps = phone ? 6 : 9 + (s % 3);
      var prev = { idx: pts.indexOf(anchor), trail: false };
      var drift = rnd(-0.25, 0.35) * H * 0.35, wob = rnd(0, TAU);
      for (var i = 1; i <= steps; i++) {
        var f = Math.pow(i / steps, 1.15);
        var x = x0 - f * (x0 + 30);
        var y = y0 + drift * f * f + Math.sin(f * 3 + wob) * 18;
        var t = { hx: x, hy: y, f: f, x: rnd(0, W), y: rnd(0, H), s: s };
        trails.push(t);
        var ti = trails.length - 1;
        trailEdges.push({ a: prev, b: { idx: ti, trail: true }, f: f });
        prev = { idx: ti, trail: true };
      }
    }
    // a couple of cross links between neighbouring streams
    for (var i2 = 0; i2 < trails.length; i2++) for (var j2 = i2 + 1; j2 < trails.length; j2++) {
      var A2 = trails[i2], B2 = trails[j2];
      if (A2.s !== B2.s && Math.abs(A2.s - B2.s) === 1 && Math.hypot(A2.hx - B2.hx, A2.hy - B2.hy) < 70 && Math.random() < .5)
        trailEdges.push({ a: { idx: i2, trail: true }, b: { idx: j2, trail: true }, f: Math.max(A2.f, B2.f) });
    }
  }

  /* ---------- 4. particles ---------- */
  function initParticles(S) {
    pts = S.pts.map(function (s, i) {
      return {
        u: s.u, v: s.v, imp: s.imp, lum: s.lum, edge: s.edge,
        x: 0, y: 0, ox: 0, oy: 0, vx: 0, vy: 0,
        fx: Math.random(), fy: Math.random(),               // normalized start, mapped after layout
        dvx: rnd(-14, 14), dvy: rnd(-14, 14),
        fs: 0, fd: 0, curve: rnd(-1, 1),
        ss: -1, sd: 0, sx: 0, sy: 0,
        size: 0.8 + s.imp * 1.1 + (s.lum * 0.5),
        tw: Math.random() < .14 ? rnd(1.2, 3.2) : 0, ph: rnd(0, TAU),
        hub: false, dep: rnd(.72, 1.32), zs: 1,
        fade: clamp((1 - s.v) / 0.25, 0, 1) * clamp(Math.min(s.u, 1 - s.u) / 0.14, 0, 1) * (s.v > 0.62 ? 0.8 : 1)
      };
    });
    // bright hub nodes: some on strong features, a few random
    var bySig = pts.slice().sort(function (a, b) { return b.imp - a.imp; });
    for (var i = 0; i < Math.round(pts.length * 0.03); i++) bySig[(Math.random() * Math.min(bySig.length, 200)) | 0].hub = true;
    for (i = 0; i < 6; i++) pts[(Math.random() * pts.length) | 0].hub = true;
    adj = pts.map(function () { return []; });
    edges.forEach(function (e, k) { adj[e.a].push(k); adj[e.b].push(k); });
  }

  function scheduleForm(t0, fromScatter) {
    pts.forEach(function (p) {
      // arrive roughly from the outside in, with jitter: silhouette first, features last
      var delay = (fromScatter ? 0.15 : 0.55) + Math.random() * 0.9 + (1 - p.edge) * 0.35;
      p.fs = t0 + delay; p.fd = rnd(1.5, 2.3);
      if (!fromScatter) { p.fx = p.fx * W; p.fy = p.fy * H; }
      p.curve = rnd(-1, 1);
    });
    formedAt = t0 + 0.55 + 0.9 + 0.35 + 2.3;
  }

  function scatter(cx, cy) {
    var t = now();
    pts.forEach(function (p) {
      var dx = p.x - cx, dy = p.y - cy, d = Math.hypot(dx, dy) || 1;
      var a = Math.atan2(dy, dx) + rnd(-.6, .6), f = rnd(140, 520) * (0.6 + 160 / (d + 120));
      p.ss = t; p.sd = rnd(.6, .95);
      p.sx = p.x; p.sy = p.y;
      p.fx = clamp(p.x + Math.cos(a) * f, -40, W + 40); p.fy = clamp(p.y + Math.sin(a) * f, -40, H + 40);
      p.dvx = p.dvy = 0;
    });
    scheduleForm(t + 1.0, true);
    pulses = [];
    revealDone = true;                               // variant B: no auto reveal after a scatter
  }

  function basePos(p, t) {
    if (p.ss >= 0 && t < p.ss + p.sd) {
      var e = easeOut(clamp((t - p.ss) / p.sd, 0, 1));
      return [p.sx + (p.fx - p.sx) * e, p.sy + (p.fy - p.sy) * e, 0];
    }
    if (t < p.fs) return [p.fx + p.dvx * (t - p.fs), p.fy + p.dvy * (t - p.fs), 0];
    var k = clamp((t - p.fs) / p.fd, 0, 1), e2 = easeIO(k);
    var dx = p.hx - p.fx, dy = p.hy - p.fy, arc = Math.sin(e2 * Math.PI) * p.curve * 0.22;
    return [p.fx + dx * e2 - dy * arc, p.fy + dy * e2 + dx * arc, k];
  }

  /* ---------- 5. drawing ---------- */
  function makeSprite(core, glow) {
    var s = document.createElement('canvas'), R = 32; s.width = s.height = R * 2;
    var g = s.getContext('2d'), gr = g.createRadialGradient(R, R, 0, R, R, R);
    gr.addColorStop(0, core); gr.addColorStop(0.12, core); gr.addColorStop(0.22, glow);
    gr.addColorStop(0.5, 'rgba(255,40,80,0.10)'); gr.addColorStop(1, 'rgba(255,40,80,0)');
    g.fillStyle = gr; g.fillRect(0, 0, R * 2, R * 2); return s;
  }
  var SPR = makeSprite('rgba(255,220,228,1)', 'rgba(255,77,109,0.55)');
  var SPR_HUB = makeSprite('rgba(255,245,247,1)', 'rgba(255,110,140,0.75)');

  var BUCKETS = 7, bodyFormed = null;
  function frame() {
    var t = REDUCED ? 999 : now();
    var dt = 1 / 60;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter';

    // camera fly-through: scale every point out from a focus between the eyes, which drifts to screen centre
    var zp = REDUCED ? 0 : zoom, ez = Math.pow(zp, 1.7), zs = Math.pow(ZMAX, ez);
    var zfx = box.x + box.w * 0.5, zfy = box.y + box.h * 0.31, zc = easeOut(clamp(zp * 1.5, 0, 1));
    var ztx = zfx + (W * 0.5 - zfx) * zc, zty = zfy + (H * 0.46 - zfy) * zc;
    var fade = 1 - clamp((zp - 0.42) / 0.5, 0, 1); fade = fade * fade * (3 - 2 * fade);
    var breathe = 1 + Math.sin(t * 0.9) * 0.006, bcx = box.x + box.w / 2, bcy = box.y + box.h * 0.4;
    var formSum = 0;

    // positions
    for (var i = 0; i < pts.length; i++) {
      var p = pts[i], b = REDUCED ? [p.hx, p.hy, 1] : basePos(p, t);
      p.k = b[2]; formSum += b[2];
      var x = b[0], y = b[1];
      if (p.k > 0.98 && !REDUCED) {                // breathing + tiny jitter once home
        x = bcx + (x - bcx) * breathe + Math.sin(t * 1.7 + p.ph) * 0.45;
        y = bcy + (y - bcy) * breathe + Math.cos(t * 1.3 + p.ph * 1.3) * 0.45;
      }
      if (!REDUCED) {
        // mouse push with a spring back
        if (mouse.on) {
          var dx = x + p.ox - mouse.x, dy = y + p.oy - mouse.y, d2 = dx * dx + dy * dy, R = 120;
          if (d2 < R * R) { var d = Math.sqrt(d2) || 1, f = (1 - d / R); f = f * f * 2600; p.vx += dx / d * f * dt; p.vy += dy / d * f * dt; }
        }
        p.vx += (-p.ox * 38 - p.vx * 7.5) * dt; p.vy += (-p.oy * 38 - p.vy * 7.5) * dt;
        p.ox += p.vx * dt; p.oy += p.vy * dt;
        x += p.ox; y += p.oy;
      }
      if (zp > 0) { var si = Math.pow(ZMAX, ez * p.dep); x = ztx + (x - zfx) * si; y = zty + (y - zfy) * si; p.zs = si; }
      else p.zs = 1;
      p.x = x; p.y = y;
    }
    var formed = pts.length ? formSum / pts.length : 1;

    // trails follow the formation
    for (i = 0; i < trails.length; i++) {
      var tr = trails[i], k2 = REDUCED ? 1 : easeIO(clamp((t - 1.6 - tr.f * 1.2) / 2.2, 0, 1));
      if (pts.length && pts[0].ss >= 0) k2 = formed;   // after a scatter they ride with the face
      tr.cx = tr.x + (tr.hx - tr.x) * k2 + (REDUCED ? 0 : Math.sin(t * .6 + i) * 1.5);
      tr.cy = tr.y + (tr.hy - tr.y) * k2 + (REDUCED ? 0 : Math.cos(t * .5 + i) * 1.5);
      tr.k = k2;
      if (zp > 0) { tr.cx = ztx + (tr.cx - zfx) * zs; tr.cy = zty + (tr.cy - zfy) * zs; }
    }

    // mesh lines, batched by alpha
    var paths = []; for (i = 0; i < BUCKETS; i++) paths.push([]);
    for (i = 0; i < edges.length; i++) {
      var e = edges[i], A = pts[e.a], B = pts[e.b];
      var kk = Math.min(A.k, B.k); if (kk < 0.55) continue;
      var lx = A.x - B.x, ly = A.y - B.y, len = Math.sqrt(lx * lx + ly * ly) / zs;
      var al = Math.pow((kk - 0.55) / 0.45, 2) * clamp(1 - len / 70, 0, 1) * (0.35 + 0.65 * Math.max(A.lum, B.lum)) * fade;
      al *= Math.min(A.fade, B.fade);
      if (al <= 0.01) continue;
      paths[Math.min(BUCKETS - 1, (al * BUCKETS) | 0)].push(A.x, A.y, B.x, B.y);
    }
    // while scattered: a regular particle network between close dots (grid, not O(n^2))
    if (formed < 0.98) {
      var net = 1 - formed, cell = 110, gw = Math.ceil(W / cell) + 2, map = {};
      for (i = 0; i < pts.length; i++) {
        p = pts[i]; if (p.k > 0.5) continue;
        var key = ((p.x / cell) | 0) + ((p.y / cell) | 0) * gw;
        (map[key] || (map[key] = [])).push(p);
      }
      for (var key2 in map) {
        var cellPts = map[key2], kx = key2 % gw, ky = (key2 / gw) | 0;
        var near = [];
        for (var oy = 0; oy <= 1; oy++) for (var ox = -1; ox <= 1; ox++) {
          if (oy === 0 && ox < 0) continue;
          var nb = map[(kx + ox) + (ky + oy) * gw]; if (nb) near.push(nb);
        }
        for (var a = 0; a < cellPts.length; a++) {
          var P1 = cellPts[a];
          for (var nI = 0; nI < near.length; nI++) {
            var arr = near[nI], start = arr === cellPts ? a + 1 : 0;
            for (var c = start; c < arr.length; c++) {
              var P2 = arr[c], qx = P1.x - P2.x, qy = P1.y - P2.y, l2 = qx * qx + qy * qy;
              if (l2 > cell * cell) continue;
              var al2 = (1 - Math.sqrt(l2) / cell) * 0.32 * net * fade;
              if (al2 > 0.01) paths[Math.min(BUCKETS - 1, (al2 * BUCKETS) | 0)].push(P1.x, P1.y, P2.x, P2.y);
            }
          }
        }
      }
    }
    // trail lines
    for (i = 0; i < trailEdges.length; i++) {
      var te = trailEdges[i];
      var pa = te.a.trail ? trails[te.a.idx] : pts[te.a.idx], pb = te.b.trail ? trails[te.b.idx] : pts[te.b.idx];
      var ax2 = te.a.trail ? pa.cx : pa.x, ay2 = te.a.trail ? pa.cy : pa.y, bx2 = te.b.trail ? pb.cx : pb.x, by2 = te.b.trail ? pb.cy : pb.y;
      var kt = Math.min(te.a.trail ? pa.k : 1, te.b.trail ? pb.k : 1);
      var al3 = 0.5 * (1 - te.f * 0.8) * kt * kt * fade * (phone ? 0.6 : 1);
      if (al3 > 0.01) paths[Math.min(BUCKETS - 1, (al3 * BUCKETS) | 0)].push(ax2, ay2, bx2, by2);
    }
    ctx.lineWidth = phone ? 0.55 : 0.7;
    for (i = 0; i < BUCKETS; i++) {
      var pl = paths[i]; if (!pl.length) continue;
      ctx.strokeStyle = 'rgba(255,58,88,' + ((i + 0.5) / BUCKETS * 0.62).toFixed(3) + ')';
      ctx.beginPath();
      for (var m = 0; m < pl.length; m += 4) { ctx.moveTo(pl[m], pl[m + 1]); ctx.lineTo(pl[m + 2], pl[m + 3]); }
      ctx.stroke();
    }

    // pulses travelling along the mesh
    if (!REDUCED && formed > 0.99 && zp < 0.02) {
      if (t > nextPulse && pulses.length < 7 && edges.length) {
        var startI = (Math.random() * pts.length) | 0;
        pulses.push({ node: startI, edge: -1, to: startI, k: 1, hops: 4 + (Math.random() * 6 | 0), speed: rnd(2.2, 3.6), prev: -1 });
        nextPulse = t + rnd(0.25, 0.7);
      }
      for (i = pulses.length - 1; i >= 0; i--) {
        var pu = pulses[i];
        if (pu.k >= 1) {
          if (pu.hops-- <= 0) { pulses.splice(i, 1); continue; }
          var list = adj[pu.to].filter(function (ei) { return ei !== pu.prev; });
          if (!list.length) { pulses.splice(i, 1); continue; }
          var ei = list[(Math.random() * list.length) | 0], ed = edges[ei];
          pu.node = pu.to; pu.to = ed.a === pu.node ? ed.b : ed.a; pu.prev = ei; pu.k = 0;
        }
        pu.k = Math.min(1, pu.k + dt * pu.speed);
        var n0 = pts[pu.node], n1 = pts[pu.to];
        var px2 = n0.x + (n1.x - n0.x) * pu.k, py2 = n0.y + (n1.y - n0.y) * pu.k;
        var grad = ctx.createLinearGradient(n0.x, n0.y, px2, py2);
        grad.addColorStop(0, 'rgba(255,120,150,0)'); grad.addColorStop(1, 'rgba(255,170,190,0.9)');
        ctx.strokeStyle = grad; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(n0.x, n0.y); ctx.lineTo(px2, py2); ctx.stroke();
        ctx.globalAlpha = 0.95; ctx.drawImage(SPR_HUB, px2 - 9, py2 - 9, 18, 18); ctx.globalAlpha = 1;
      }
    }

    // nodes
    var szK = phone ? 0.85 : 1;
    for (i = 0; i < pts.length; i++) {
      p = pts[i];
      var glow = 0.4 + 0.6 * p.lum;
      if (p.tw && !REDUCED) glow *= 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(t * p.tw + p.ph));
      glow *= p.fade;
      var sz = (p.hub ? 16 : 7 + p.size * 2.6) * szK;
      if (p.k < 1) { sz *= 0.8 + 0.2 * p.k; glow = glow * (0.55 + 0.45 * p.k); }
      if (p.zs > 1) {                               // closer dots grow into soft bokeh; skip the ones that left the frame
        sz *= Math.min(5, 1 + (p.zs - 1) * 0.075);
        if (p.x < -sz || p.y < -sz || p.x > W + sz || p.y > H + sz) continue;
      }
      ctx.globalAlpha = clamp((glow + (p.hub ? 0.15 : 0)) * fade, 0, 1);
      ctx.drawImage(p.hub ? SPR_HUB : SPR, p.x - sz / 2, p.y - sz / 2, sz, sz);
    }
    for (i = 0; i < trails.length; i++) {
      tr = trails[i]; if (tr.k < 0.05) continue;
      ctx.globalAlpha = 0.7 * (1 - tr.f * 0.8) * tr.k * fade;
      var s2 = (6 + (1 - tr.f) * 3) * Math.min(4, 1 + (zs - 1) * 0.075); ctx.drawImage(SPR, tr.cx - s2 / 2, tr.cy - s2 / 2, s2, s2);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';

    // variant B: the real photo fades in behind the mesh once the face is formed
    if (photo) {
      if (!REDUCED) {
        var since = t - formedAt;
        if (!revealDone && since > 0.3) {
          photoTarget = since < 2.6 ? 0.25 : 0;
          if (since > 2.6) revealDone = true;
        } else photoTarget = hoverFace && formed > 0.99 ? 0.3 : 0;
      }
      photoA += (photoTarget - photoA) * 0.035;
      // the photo carries an SVG filter + mask: keep it out of rendering while it is invisible,
      // and only move it with the camera when it can actually be seen
      var pa = photoA * fade, pv = pa > 0.004;
      if (photoVis !== pv) { photoVis = pv; photo.style.visibility = pv ? '' : 'hidden'; }
      if (pv) {
        photo.style.opacity = pa.toFixed(3);
        var pt = zp > 0 ? 'translate3d(' + (ztx - zfx).toFixed(1) + 'px,' + (zty - zfy).toFixed(1) + 'px,0) scale(' + zs.toFixed(3) + ')' : '';
        if (pt !== photoT) {
          photoT = pt;
          photo.style.transformOrigin = (zfx - box.x).toFixed(1) + 'px ' + (zfy - box.y).toFixed(1) + 'px';
          photo.style.transform = pt;
        }
      }
    }

    var isFormed = formed > 0.99;
    if (isFormed !== bodyFormed) { bodyFormed = isFormed; document.body.classList.toggle('formed', isFormed); }
  }
  // run only while the hero can be seen and the tab is visible
  var running = false, heroVisible = true;
  function loop() {
    if (!(heroVisible && !document.hidden) || zoom >= 0.999) { running = false; if (zoom >= 0.999) frame(); return; }
    frame(); requestAnimationFrame(loop);
  }
  function wake() { if (!running && heroVisible && !document.hidden && pts.length && !REDUCED) { running = true; requestAnimationFrame(loop); } }

  /* ---------- 6. events ---------- */
  function onMove(e) {
    var r = canvas.getBoundingClientRect();
    mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top; mouse.on = true;
    hoverFace = mouse.x > box.x + box.w * 0.2 && mouse.x < box.x + box.w * 0.8 && mouse.y > box.y && mouse.y < box.y + box.h * 0.7;
  }
  function start(S) {
    sampleData = S;
    edges = buildMesh(S);
    initParticles(S);
    layout();
    clockStart = performance.now();               // start the show once the mesh is ready
    scheduleForm(0, false);
    if (REDUCED) { frame(); return; }
    hero.addEventListener('pointermove', onMove);
    hero.addEventListener('pointerleave', function () { mouse.on = false; hoverFace = false; });
    hero.addEventListener('pointerdown', function (e) {
      if (e.target.closest('a,button')) return;
      var r = canvas.getBoundingClientRect(); scatter(e.clientX - r.left, e.clientY - r.top);
    });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (en) { heroVisible = en[en.length - 1].isIntersecting; wake(); }).observe(hero);
    }
    document.addEventListener('visibilitychange', wake);
    wake();
  }
  window.JaloyFace = {
    setZoom: function (z) {
      z = clamp(+z || 0, 0, 1);
      if (Math.abs(z - zoom) < 1e-4) return;
      zoom = z;
      if (REDUCED || !pts.length) return;
      if (running) return;
      if (zoom < 0.999) wake(); else frame();       // one last frame clears the canvas once flown through
    }
  };
  var resizeT;
  function relayout() {
    if (!pts.length) return;
    var r = hero.getBoundingClientRect();
    if (Math.abs(r.width - W) < 1 && Math.abs(r.height - H) < 1) return;
    var oldW = W, oldH = H; layout();
    pts.forEach(function (p) { p.fx *= W / oldW; p.fy *= H / oldH; });
    frame();                                       // repaint at once: resizing clears the canvas
  }
  if (window.ResizeObserver) new ResizeObserver(relayout).observe(hero);
  window.addEventListener('resize', function () { clearTimeout(resizeT); resizeT = setTimeout(relayout, 100); });

  var img = new Image();
  img.onload = function () {
    var target = window.innerWidth < 820 ? (LITE ? 420 : 560) : (LITE ? 640 : 900);
    start(samplePortrait(img, target));
  };
  img.src = window.PORTRAIT_SAMPLE;
})();
