/* new-year.js — общий новогодний модуль v2 (MultiTool).
   Стиль QKC: строгий монохром, тонкая линия, типографика.
   Подключение: <script src="new-year.js" defer data-newyear="1"></script>
   Отключение: ?newyear=0 | ?newyear=off | localStorage['ny-off'] = '1'
   Автономно: без внешних зависимостей, CDN, картинок и шрифтов. */
(function () {
  'use strict';

  try {
    if (window.top !== window.self) return;

    /* ── 0. Флаги отключения ─────────────────────────────────────── */
    function getParam(name) {
      var q = window.location && window.location.search;
      if (!q) return null;
      q = String(q).replace(/^\?/, '');
      if (!q) return null;
      var parts = q.split('&');
      for (var i = 0; i < parts.length; i++) {
        var p = parts[i];
        if (!p) continue;
        var eq = p.indexOf('=');
        var k = eq >= 0 ? p.slice(0, eq) : p;
        var v = eq >= 0 ? p.slice(eq + 1) : '';
        try { k = decodeURIComponent(k.replace(/\+/g, ' ')); } catch (e) {}
        try { v = decodeURIComponent(v.replace(/\+/g, ' ')); } catch (e) {}
        if (k === name) return v;
      }
      return null;
    }

    var nyParam = getParam('newyear');
    if (nyParam !== null) {
      var pv = String(nyParam).toLowerCase();
      if (pv === '0' || pv === 'off') return;
    }
    try {
      if (window.localStorage && window.localStorage.getItem('ny-off') === '1') return;
    } catch (e) {}

    if (document.querySelector('.ny-snow, .ny-garland, .ny-frost, .ny-plate')) return;

    var NS = 'http://www.w3.org/2000/svg';
    var SPRITE = 128;

    /* ── 1. Reduced motion ───────────────────────────────────────── */
    var reduced = false;
    var mqReduce = null;
    try {
      if (window.matchMedia) {
        mqReduce = window.matchMedia('(prefers-reduced-motion: reduce)');
        reduced = !!mqReduce.matches;
      }
    } catch (e) { reduced = false; }

    /* ── Утилиты ─────────────────────────────────────────────────── */
    function svgEl(tag, attrs) {
      var el = document.createElementNS(NS, tag);
      if (attrs) {
        for (var k in attrs) {
          if (Object.prototype.hasOwnProperty.call(attrs, k)) el.setAttribute(k, attrs[k]);
        }
      }
      return el;
    }
    function fmt(n) { return (Math.round(n * 10) / 10).toString(); }
    function hashStr(s) {
      var h = 0x811c9dc5;
      for (var i = 0; i < s.length; i++) {
        h ^= s.charCodeAt(i);
        h = Math.imul(h, 0x01000193);
      }
      return h >>> 0;
    }
    function mulberry32(a) {
      return function () {
        a |= 0; a = (a + 0x6D2B79F5) | 0;
        var t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    }

    /* ── 2. Подключение CSS относительно currentScript ───────────── */
    function cssHref() {
      var src = '';
      try {
        if (document.currentScript && document.currentScript.src) src = document.currentScript.src;
      } catch (e) {}
      if (!src) {
        try {
          var list = document.querySelectorAll('script[src]');
          for (var i = list.length - 1; i >= 0; i--) {
            if (list[i].getAttribute('data-newyear') !== null) { src = list[i].src || ''; break; }
          }
        } catch (e) {}
      }
      if (!src) return 'new-year.css';
      src = String(src);
      var hashAt = src.indexOf('#');
      if (hashAt >= 0) src = src.slice(0, hashAt);
      var qAt = src.indexOf('?');
      var query = qAt >= 0 ? src.slice(qAt) : '';
      if (qAt >= 0) src = src.slice(0, qAt);
      var slash = src.lastIndexOf('/');
      var base = slash >= 0 ? src.slice(0, slash + 1) : '';
      return base + 'new-year.css' + query;
    }
    function loadCss() {
      if (document.getElementById('ny-style')) return;
      var link = document.createElement('link');
      link.id = 'ny-style';
      link.rel = 'stylesheet';
      link.href = cssHref();
      (document.head || document.documentElement).appendChild(link);
    }

    /* ── 3. Определение темы по яркости фона ─────────────────────── */
    function parseRgb(str) {
      if (!str) return null;
      var m = /rgba?\(\s*([0-9.]+)\s*,\s*([0-9.]+)\s*,\s*([0-9.]+)(?:\s*,\s*([0-9.]+%?))?\s*\)/.exec(str);
      if (!m) return null;
      var a = 1;
      if (m[4] !== undefined) {
        a = m[4].charAt(m[4].length - 1) === '%' ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
      }
      if (isNaN(a)) a = 1;
      return [parseFloat(m[1]), parseFloat(m[2]), parseFloat(m[3]), a];
    }
    function isLightTheme() {
      var nodes = [document.body, document.documentElement];
      for (var i = 0; i < nodes.length; i++) {
        var el = nodes[i];
        if (!el) continue;
        var c = null;
        try { c = parseRgb(window.getComputedStyle(el).backgroundColor); } catch (e) { c = null; }
        if (c && c[3] > 0.05) {
          var lum = (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255;
          return lum > 0.6;
        }
      }
      return false;
    }

    var light = false;
    var snowApi = null;
    var garlandEl = null;
    var garlandLayout = null;
    var frostEl = null;
    var plateEl = null;

    /* ── 4. Спрайты кристаллических снежинок ─────────────────────── */
    function spriteRnd(seed) {
      var s = seed | 0;
      return function () {
        s = (s * 1664525 + 1013904223) | 0;
        return (s >>> 0) / 4294967296;
      };
    }
    function sLine(g, x1, y1, x2, y2) {
      g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
    }
    function sHex(cx, cy, r) {
      var pts = [];
      for (var i = 0; i < 6; i++) {
        var a = i * Math.PI / 3;
        pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
      }
      return pts;
    }
    function sPoly(g, pts, close) {
      g.beginPath();
      g.moveTo(pts[0][0], pts[0][1]);
      for (var i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
      if (close) g.closePath();
      g.stroke();
    }

    function drawCrystalSprite(g, kind, S) {
      var c = S / 2;
      var R = S * 0.41;
      var i, j, s, a, ux, uy, t, bx, by, bl, a2, vx, vy, rr, mx, my;
      g.lineCap = 'round';
      g.lineJoin = 'round';
      g.lineWidth = S * 0.0115;

      if (kind === 0) {
        /* 6-лучевой дендрит с боковыми веточками */
        var ts = [0.34, 0.54, 0.74];
        for (i = 0; i < 6; i++) {
          a = i * Math.PI / 3; ux = Math.cos(a); uy = Math.sin(a);
          sLine(g, c, c, c + ux * R, c + uy * R);
          for (j = 0; j < 3; j++) {
            t = ts[j];
            bx = c + ux * R * t; by = c + uy * R * t;
            bl = R * (0.30 - j * 0.05);
            for (s = -1; s <= 1; s += 2) {
              a2 = a + s * Math.PI / 3;
              sLine(g, bx, by, bx + Math.cos(a2) * bl, by + Math.sin(a2) * bl);
              mx = bx + Math.cos(a2) * bl * 0.55;
              my = by + Math.sin(a2) * bl * 0.55;
              sLine(g, mx, my, mx + Math.cos(a2 - s * Math.PI / 4) * bl * 0.3, my + Math.sin(a2 - s * Math.PI / 4) * bl * 0.3);
            }
          }
        }
        sPoly(g, sHex(c, c, R * 0.16), true);
      } else if (kind === 1) {
        /* гексагональная пластинка со спицами */
        sPoly(g, sHex(c, c, R), true);
        sPoly(g, sHex(c, c, R * 0.56), true);
        sPoly(g, sHex(c, c, R * 0.2), true);
        for (i = 0; i < 6; i++) {
          a = i * Math.PI / 3;
          sLine(g, c, c, c + Math.cos(a) * R, c + Math.sin(a) * R);
          vx = c + Math.cos(a) * R; vy = c + Math.sin(a) * R;
          sLine(g, vx, vy, vx + Math.cos(a + 0.9) * R * 0.12, vy + Math.sin(a + 0.9) * R * 0.12);
          sLine(g, vx, vy, vx + Math.cos(a - 0.9) * R * 0.12, vy + Math.sin(a - 0.9) * R * 0.12);
          var nx = c + Math.cos(a + Math.PI / 6) * R * 0.78;
          var ny = c + Math.sin(a + Math.PI / 6) * R * 0.78;
          g.beginPath(); g.arc(nx, ny, R * 0.035, 0, 6.2832); g.stroke();
        }
      } else if (kind === 2) {
        /* звёздчатый кристалл: лучи с V-ответвлениями */
        for (i = 0; i < 6; i++) {
          a = i * Math.PI / 3; ux = Math.cos(a); uy = Math.sin(a);
          sLine(g, c, c, c + ux * R, c + uy * R);
          t = 0.62; bx = c + ux * R * t; by = c + uy * R * t; bl = R * 0.34;
          for (s = -1; s <= 1; s += 2) {
            a2 = a + s * 0.62;
            sLine(g, bx, by, bx + Math.cos(a2) * bl, by + Math.sin(a2) * bl);
          }
          var a3 = a + Math.PI / 6;
          sLine(g, c + Math.cos(a3) * R * 0.28, c + Math.sin(a3) * R * 0.28,
                c + Math.cos(a3) * R * 0.52, c + Math.sin(a3) * R * 0.52);
        }
        sPoly(g, sHex(c, c, R * 0.3), true);
        sPoly(g, sHex(c, c, R * 0.1), true);
      } else if (kind === 3) {
        /* «папоротник»: частые короткие веточки */
        for (i = 0; i < 6; i++) {
          a = i * Math.PI / 3; ux = Math.cos(a); uy = Math.sin(a);
          sLine(g, c, c, c + ux * R, c + uy * R);
          for (j = 1; j <= 7; j++) {
            t = j / 8.2;
            bx = c + ux * R * t; by = c + uy * R * t;
            bl = R * 0.27 * (1 - t * 0.72);
            for (s = -1; s <= 1; s += 2) {
              a2 = a + s * Math.PI / 3.4;
              sLine(g, bx, by, bx + Math.cos(a2) * bl, by + Math.sin(a2) * bl);
            }
          }
        }
      } else {
        /* гранёная звезда: 12 лучей разной длины */
        for (i = 0; i < 12; i++) {
          a = i * Math.PI / 6;
          rr = (i % 2) ? R * 0.58 : R;
          sLine(g, c + Math.cos(a) * R * 0.12, c + Math.sin(a) * R * 0.12,
                c + Math.cos(a) * rr, c + Math.sin(a) * rr);
          if (!(i % 2)) {
            t = 0.66;
            bx = c + Math.cos(a) * rr * t; by = c + Math.sin(a) * rr * t;
            bl = R * 0.22;
            for (s = -1; s <= 1; s += 2) {
              a2 = a + s * 0.55;
              sLine(g, bx, by, bx + Math.cos(a2) * bl, by + Math.sin(a2) * bl);
            }
          }
        }
        sPoly(g, sHex(c, c, R * 0.34), true);
      }
    }

    function makeSprites(isLight) {
      var ink = isLight ? 'rgb(36,52,90)' : 'rgb(232,243,255)';
      var arr = [];
      for (var k = 0; k < 5; k++) {
        var cv = document.createElement('canvas');
        cv.width = SPRITE;
        cv.height = SPRITE;
        var g = null;
        try { g = cv.getContext('2d'); } catch (e) { g = null; }
        if (!g) continue;
        g.strokeStyle = ink;
        drawCrystalSprite(g, k, SPRITE);
        arr.push(cv);
      }
      return arr;
    }

    /* ── 5. Снегопад ─────────────────────────────────────────────── */
    var SNOW_LAYERS = [
      { sizeMin: 9, sizeMax: 15, vyMin: 11, vyMax: 20, aMin: 0.20, aMax: 0.29, rotMax: 0.25, ampMin: 5, ampMax: 12, fMin: 0.25, fMax: 0.5, spr: [1, 4] },
      { sizeMin: 17, sizeMax: 27, vyMin: 23, vyMax: 38, aMin: 0.32, aMax: 0.42, rotMax: 0.9, ampMin: 9, ampMax: 22, fMin: 0.3, fMax: 0.7, spr: [0, 2, 4] },
      { sizeMin: 34, sizeMax: 56, vyMin: 40, vyMax: 62, aMin: 0.46, aMax: 0.58, rotMax: 1.8, ampMin: 14, ampMax: 34, fMin: 0.22, fMax: 0.6, spr: [0, 2, 3] }
    ];

    function initSnow(isLight) {
      if (!document.body) return null;
      var canvas = document.createElement('canvas');
      canvas.className = 'ny-snow';
      canvas.setAttribute('aria-hidden', 'true');
      document.body.appendChild(canvas);
      var ctx = null;
      try { ctx = canvas.getContext ? canvas.getContext('2d') : null; } catch (e) { ctx = null; }
      if (!ctx) return null;

      var W = 0, H = 0, dpr = 1;
      var flakes = [];
      var sprites = makeSprites(!!isLight);
      var inkLight = !!isLight;
      var inkColor = inkLight ? 'rgb(36,52,90)' : 'rgb(232,243,255)';
      var running = false, raf = 0, lastTs = 0, t = 0;
      var sampleT = 0, sampleFrames = 0, lowFx = false;

      function rnd(a, b) { return a + Math.random() * (b - a); }

      function newCrystal(layer) {
        var cfg = SNOW_LAYERS[layer];
        return {
          dot: false,
          spr: cfg.spr[(Math.random() * cfg.spr.length) | 0],
          size: rnd(cfg.sizeMin, cfg.sizeMax),
          x: rnd(-30, W + 30),
          y: rnd(-H, H),
          vy: rnd(cfg.vyMin, cfg.vyMax),
          vx: rnd(-3, 3),
          rot: rnd(0, 6.2832),
          vr: rnd(-cfg.rotMax, cfg.rotMax) * 0.017453,
          amp: rnd(cfg.ampMin, cfg.ampMax),
          freq: rnd(cfg.fMin, cfg.fMax),
          phase: rnd(0, 6.2832),
          alpha: rnd(cfg.aMin, cfg.aMax)
        };
      }
      function newDot() {
        return {
          dot: true,
          r: rnd(0.7, 1.6),
          x: rnd(-20, W + 20),
          y: rnd(-H, H),
          vy: rnd(7, 16),
          vx: rnd(-2, 2),
          amp: rnd(2, 8),
          freq: rnd(0.2, 0.5),
          phase: rnd(0, 6.2832),
          alpha: rnd(0.20, 0.30)
        };
      }
      function buildFlakes() {
        var area = Math.max(1, W * H);
        var cN = Math.round(area / 40000);
        if (cN < 12) cN = 12;
        if (cN > 48) cN = 48;
        var dN = Math.round(area / 40000);
        if (dN < 14) dN = 14;
        if (dN > 40) dN = 40;
        var nFar = Math.round(cN * 0.34);
        var nNear = Math.max(3, Math.round(cN * 0.26));
        var nMid = cN - nFar - nNear;
        if (nMid < 2) nMid = 2;
        if (lowFx) { nFar = 0; dN = 0; nMid = Math.max(2, Math.ceil(nMid / 2)); }
        flakes = [];
        var i;
        for (i = 0; i < dN; i++) flakes.push(newDot());
        for (i = 0; i < nFar; i++) flakes.push(newCrystal(0));
        for (i = 0; i < nMid; i++) flakes.push(newCrystal(1));
        for (i = 0; i < nNear; i++) flakes.push(newCrystal(2));
      }
      function resize() {
        dpr = window.devicePixelRatio || 1;
        if (dpr > 2) dpr = 2;
        if (dpr < 1) dpr = 1;
        W = window.innerWidth || (document.documentElement && document.documentElement.clientWidth) || 800;
        H = window.innerHeight || (document.documentElement && document.documentElement.clientHeight) || 600;
        canvas.width = Math.max(1, Math.round(W * dpr));
        canvas.height = Math.max(1, Math.round(H * dpr));
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        buildFlakes();
      }
      function draw() {
        ctx.clearRect(0, 0, W, H);
        var sn = sprites.length;
        if (!sn) return;
        var mul = inkLight ? 0.55 : 1;
        for (var i = 0; i < flakes.length; i++) {
          var f = flakes[i];
          var a = f.alpha * mul;
          if (a <= 0.005) continue;
          var px = f.x + Math.sin(t * f.freq + f.phase) * f.amp;
          ctx.globalAlpha = a;
          if (f.dot) {
            ctx.fillStyle = inkColor;
            ctx.beginPath();
            ctx.arc(px, f.y, f.r, 0, 6.2832);
            ctx.fill();
          } else {
            var sp = sprites[f.spr % sn];
            if (!sp) continue;
            ctx.save();
            ctx.translate(px, f.y);
            ctx.rotate(f.rot);
            ctx.drawImage(sp, -f.size / 2, -f.size / 2, f.size, f.size);
            ctx.restore();
          }
        }
        ctx.globalAlpha = 1;
      }
      function step(ts) {
        if (!running) return;
        if (!lastTs) lastTs = ts;
        var dtRaw = (ts - lastTs) / 1000;
        lastTs = ts;
        var dt = dtRaw;
        if (dt < 0) dt = 0;
        if (dt > 0.05) dt = 0.05;
        t += dt;

        var ms = dtRaw * 1000;
        if (ms > 0 && ms < 500) {
          sampleT += ms;
          sampleFrames++;
          if (sampleT >= 2000) {
            if (sampleT / sampleFrames > 33 && !lowFx) {
              lowFx = true;
              buildFlakes();
            }
            sampleT = 0;
            sampleFrames = 0;
          }
        }

        for (var i = 0; i < flakes.length; i++) {
          var f = flakes[i];
          f.y += f.vy * dt;
          f.x += f.vx * dt;
          if (!f.dot) f.rot += f.vr * dt;
          if (f.y > H + 60) {
            f.y = -60;
            f.x = rnd(-20, W + 20);
          }
          if (f.x < -70) f.x = W + 60;
          else if (f.x > W + 70) f.x = -60;
        }
        draw();
        raf = window.requestAnimationFrame(step);
      }
      function start() {
        if (running || reduced || document.hidden) return;
        running = true;
        lastTs = 0;
        sampleT = 0;
        sampleFrames = 0;
        raf = window.requestAnimationFrame(step);
      }
      function stop() {
        running = false;
        if (raf) {
          try { window.cancelAnimationFrame(raf); } catch (e) {}
          raf = 0;
        }
      }
      function setTheme(isLightNew) {
        if (!!isLightNew === inkLight) return;
        inkLight = !!isLightNew;
        inkColor = inkLight ? 'rgb(36,52,90)' : 'rgb(232,243,255)';
        sprites = makeSprites(inkLight);
        if (!running) draw();
      }
      function setReduced(v) {
        if (v) { stop(); draw(); } else start();
      }

      resize();
      if (reduced) draw(); else start();

      document.addEventListener('visibilitychange', function () {
        try { if (document.hidden) stop(); else start(); } catch (e) {}
      });

      var rzTimer = 0;
      window.addEventListener('resize', function () {
        if (rzTimer) clearTimeout(rzTimer);
        rzTimer = setTimeout(function () {
          rzTimer = 0;
          try {
            resize();
            if (!running) draw();
          } catch (e) {}
        }, 160);
      });

      return { setTheme: setTheme, setReduced: setReduced };
    }

    /* ── 6. Морозная филигрань ───────────────────────────────────── */
    function buildFrostArt(svg, seed) {
      var rnd = mulberry32(seed);
      var g = svgEl('g', { fill: 'none', stroke: 'currentColor', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
      svg.appendChild(g);
      var sparkCount = 0;

      function addPath(d, w, spark) {
        var p = svgEl('path', { d: d, 'stroke-width': w.toFixed(2) });
        if (spark) {
          p.setAttribute('class', 'ny-spark');
          p.setAttribute('style', 'animation-delay:-' + (0.2 + rnd() * 4.2).toFixed(2) + 's;animation-duration:' + (3.4 + rnd() * 1.4).toFixed(2) + 's');
        }
        g.appendChild(p);
      }

      function starPath(x, y, r, rot) {
        var d = '';
        for (var i = 0; i < 6; i++) {
          var a = rot + i * Math.PI / 3;
          var ex = x + Math.cos(a) * r, ey = y + Math.sin(a) * r;
          d += 'M' + fmt(x) + ' ' + fmt(y) + 'L' + fmt(ex) + ' ' + fmt(ey);
          var bx = x + Math.cos(a) * r * 0.55, by = y + Math.sin(a) * r * 0.55;
          for (var s = -1; s <= 1; s += 2) {
            var a2 = a + s * Math.PI / 3;
            d += 'M' + fmt(bx) + ' ' + fmt(by) + 'L' + fmt(bx + Math.cos(a2) * r * 0.3) + ' ' + fmt(by + Math.sin(a2) * r * 0.3);
          }
        }
        return d;
      }

      function hookPath(x, y, a, r) {
        var d = 'M' + fmt(x) + ' ' + fmt(y);
        var px = x, py = y, ang = a, rr = r;
        for (var i = 0; i < 4; i++) {
          var cx = px + Math.cos(ang) * rr * 1.35;
          var cy = py + Math.sin(ang) * rr * 1.35;
          var nx = cx + Math.cos(ang + 0.85) * rr * 1.1;
          var ny = cy + Math.sin(ang + 0.85) * rr * 1.1;
          d += 'Q' + fmt(cx) + ' ' + fmt(cy) + ' ' + fmt(nx) + ' ' + fmt(ny);
          px = nx; py = ny; ang += 0.95; rr *= 0.72;
        }
        return d;
      }

      function branch(x, y, a, len, depth, w) {
        var bend = (rnd() - 0.5) * 0.5;
        var ex = x + Math.cos(a) * len;
        var ey = y + Math.sin(a) * len;
        var cxp = (x + ex) / 2 - Math.sin(a) * len * bend * 0.45;
        var cyp = (y + ey) / 2 + Math.cos(a) * len * bend * 0.45;
        addPath('M' + fmt(x) + ' ' + fmt(y) + 'Q' + fmt(cxp) + ' ' + fmt(cyp) + ' ' + fmt(ex) + ' ' + fmt(ey), w, false);

        if (depth <= 0) {
          var roll = rnd();
          if (roll < 0.55) {
            var spark = sparkCount < 9 && rnd() < 0.4;
            if (spark) sparkCount++;
            addPath(starPath(ex, ey, 2.2 + rnd() * 3.0, rnd() * 1.05), Math.max(0.5, w * 0.8), spark);
          } else if (roll < 0.8) {
            addPath(hookPath(ex, ey, a, 2.6 + rnd() * 3.2), Math.max(0.5, w * 0.85), false);
          }
          return;
        }

        var kids = rnd() < 0.72 ? 2 : 1;
        for (var i = 0; i < kids; i++) {
          var tt = 0.38 + (i + rnd() * 0.55) * (0.52 / kids);
          if (tt > 0.95) tt = 0.95;
          var mt = 1 - tt;
          var bx = mt * mt * x + 2 * mt * tt * cxp + tt * tt * ex;
          var by = mt * mt * y + 2 * mt * tt * cyp + tt * tt * ey;
          var side = rnd() < 0.5 ? -1 : 1;
          var ang2 = a + side * (0.72 + rnd() * 0.5);
          var len2 = len * (0.48 + rnd() * 0.2) * (1 - tt * 0.4);
          branch(bx, by, ang2, len2, depth - 1, Math.max(0.55, w * 0.8));
        }
        if (rnd() < 0.35) {
          var t2 = 0.55 + rnd() * 0.3;
          var mt2 = 1 - t2;
          var px2 = mt2 * mt2 * x + 2 * mt2 * t2 * cxp + t2 * t2 * ex;
          var py2 = mt2 * mt2 * y + 2 * mt2 * t2 * cyp + t2 * t2 * ey;
          branch(px2, py2, a + (rnd() - 0.5) * 0.5, len * 0.3, depth - 2, Math.max(0.55, w * 0.72));
        }
      }

      branch(0, 0, 0.62 + rnd() * 0.2, 205 + rnd() * 40, 4, 1.0);
      branch(0, 0, 0.03 + rnd() * 0.1, 250 + rnd() * 35, 3, 0.95);
      branch(0, 0, Math.PI / 2 - (0.03 + rnd() * 0.1), 250 + rnd() * 35, 3, 0.95);
      branch(0, 34 + rnd() * 36, 0.32 + rnd() * 0.22, 110 + rnd() * 40, 3, 0.8);
      branch(34 + rnd() * 36, 0, 1.0 + rnd() * 0.2, 110 + rnd() * 40, 3, 0.8);
      for (var k = 0; k < 3; k++) {
        branch(110 + k * 48 + rnd() * 22, 0, 0.28 + rnd() * 0.3, 34 + rnd() * 34, 1, 0.7);
        branch(0, 110 + k * 48 + rnd() * 22, Math.PI / 2 - (0.28 + rnd() * 0.3), 34 + rnd() * 34, 1, 0.7);
      }
    }

    function buildFrost(isLight) {
      var host = 'ny';
      try { host = String(window.location.hostname || '') + String(window.location.pathname || ''); } catch (e) {}
      var baseSeed = hashStr(host + '|ny2');

      var wrap = document.createElement('div');
      wrap.className = 'ny-frost' + (isLight ? ' ny-light' : '') + (reduced ? ' ny-static' : '');
      wrap.setAttribute('aria-hidden', 'true');

      var variants = ['bl', 'br', 'tl'];
      for (var v = 0; v < variants.length; v++) {
        var svg = svgEl('svg', {
          'class': 'ny-frost-art ny-frost-art--' + variants[v],
          focusable: 'false',
          viewBox: '0 0 300 300',
          'aria-hidden': 'true'
        });
        buildFrostArt(svg, (baseSeed ^ Math.imul(v + 1, 0x9e3779b1)) >>> 0);
        wrap.appendChild(svg);
      }
      return wrap;
    }

    /* ── 7. Гирлянда-нить ────────────────────────────────────────── */
    function buildGarland(isLight) {
      var wrap = document.createElement('div');
      wrap.className = 'ny-garland' + (isLight ? ' ny-light' : '') + (reduced ? ' ny-static' : '');
      wrap.setAttribute('aria-hidden', 'true');
      var svg = svgEl('svg', { focusable: 'false' });
      wrap.appendChild(svg);

      var KINDS = ['flake', 'star8', 'diamond', 'ring', 'flake', 'star8', 'diamond', 'ring'];
      var SWAY_DUR = [5.4, 6.1, 5.7, 6.5, 5.2, 6.3, 5.9, 6.7];

      function flakeD() {
        var R = 9.4, d = '';
        for (var i = 0; i < 6; i++) {
          var a = i * Math.PI / 3, ux = Math.cos(a), uy = Math.sin(a);
          d += 'M0 0L' + fmt(ux * R) + ' ' + fmt(uy * R);
          for (var j = 0; j < 3; j++) {
            var tt = j === 0 ? 0.36 : (j === 1 ? 0.56 : 0.78);
            var bx = ux * R * tt, by = uy * R * tt;
            var bl = R * (0.26 - j * 0.045);
            for (var s = -1; s <= 1; s += 2) {
              var a2 = a + s * Math.PI / 3;
              d += 'M' + fmt(bx) + ' ' + fmt(by) + 'L' + fmt(bx + Math.cos(a2) * bl) + ' ' + fmt(by + Math.sin(a2) * bl);
            }
          }
        }
        return d;
      }
      function star8Pts() {
        var pts = [];
        for (var i = 0; i < 16; i++) {
          var a = -Math.PI / 2 + i * Math.PI / 8;
          var r = (i % 2) ? 4.2 : 10.4;
          pts.push(fmt(Math.cos(a) * r) + ',' + fmt(Math.sin(a) * r));
        }
        return pts.join(' ');
      }
      function buildOrnament(kind, idx) {
        var art = svgEl('g', { 'class': 'ny-orn', fill: 'none', stroke: 'currentColor', 'stroke-width': '1', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
        if (kind === 'star8') {
          art.setAttribute('class', 'ny-orn ny-flick');
          art.setAttribute('style', 'animation-delay:-' + (1.1 + idx * 0.7).toFixed(2) + 's;animation-duration:' + (4.4 + idx * 0.35).toFixed(2) + 's');
        }
        if (kind === 'flake') {
          art.appendChild(svgEl('path', { d: flakeD() }));
          art.appendChild(svgEl('circle', { cx: '0', cy: '0', r: '1.4' }));
        } else if (kind === 'star8') {
          art.appendChild(svgEl('polygon', { points: star8Pts() }));
          art.appendChild(svgEl('circle', { cx: '0', cy: '0', r: '1.0' }));
        } else if (kind === 'diamond') {
          art.appendChild(svgEl('path', { d: 'M0 -9L6.2 0L0 9L-6.2 0ZM0 -4.5L3.1 0L0 4.5L-3.1 0ZM0 -9V9' }));
        } else {
          art.appendChild(svgEl('circle', { cx: '0', cy: '0', r: '6.4' }));
          art.appendChild(svgEl('circle', { cx: '0', cy: '0', r: '2.2' }));
          art.appendChild(svgEl('path', { d: 'M-9.2 0H-6.4M6.4 0H9.2M0 -9.2V-6.4M0 6.4V9.2' }));
        }
        return art;
      }

      function layout() {
        var W = wrap.clientWidth || 760;
        if (W < 60) W = 760;
        while (svg.firstChild) svg.removeChild(svg.firstChild);
        svg.setAttribute('viewBox', '0 0 ' + W + ' 60');
        svg.appendChild(svgEl('path', {
          'class': 'ny-wire',
          fill: 'none',
          stroke: 'currentColor',
          'stroke-width': '1',
          'stroke-linecap': 'round',
          d: 'M 5 6 Q ' + fmt(W / 2) + ' 56 ' + fmt(W - 5) + ' 6'
        }));
        var N = KINDS.length;
        for (var i = 0; i < N; i++) {
          var tt = (i + 0.5) / N;
          var mt = 1 - tt;
          var px = mt * mt * 5 + 2 * mt * tt * (W / 2) + tt * tt * (W - 5);
          var py = mt * mt * 6 + 2 * mt * tt * 56 + tt * tt * 6;
          var hang = svgEl('g', { transform: 'translate(' + fmt(px) + ' ' + fmt(py) + ')' });
          var sway = svgEl('g', { 'class': 'ny-sway' });
          sway.setAttribute('style', 'animation-duration:' + SWAY_DUR[i] + 's;animation-delay:-' + (0.35 + i * 0.62).toFixed(2) + 's');
          var tail = 6 + (i % 3) * 2.5;
          sway.appendChild(svgEl('line', {
            'class': 'ny-thread',
            x1: '0', y1: '0', x2: '0', y2: fmt(tail),
            stroke: 'currentColor', 'stroke-width': '0.9', 'stroke-linecap': 'round'
          }));
          var art = buildOrnament(KINDS[i], i);
          art.setAttribute('transform', 'translate(0 ' + fmt(tail + 11) + ')');
          sway.appendChild(art);
          hang.appendChild(sway);
          svg.appendChild(hang);
        }
      }

      return { el: wrap, layout: layout };
    }

    /* ── 8. Типографская плашка ──────────────────────────────────── */
    function buildPlate(isLight) {
      var el = document.createElement('div');
      el.className = 'ny-plate' + (isLight ? ' ny-light' : '');
      el.setAttribute('aria-hidden', 'true');

      var icon = svgEl('svg', {
        'class': 'ny-plate-icon', focusable: 'false', viewBox: '0 0 16 16',
        fill: 'none', stroke: 'currentColor', 'stroke-width': '1', 'stroke-linecap': 'round'
      });
      var d = '';
      for (var i = 0; i < 6; i++) {
        var a = i * Math.PI / 3 - Math.PI / 2;
        var ux = Math.cos(a), uy = Math.sin(a);
        d += 'M8 8L' + (8 + ux * 6.2).toFixed(2) + ' ' + (8 + uy * 6.2).toFixed(2);
        for (var s = -1; s <= 1; s += 2) {
          var a2 = a + s * Math.PI / 3;
          var bx = 8 + ux * 6.2 * 0.62, by = 8 + uy * 6.2 * 0.62;
          d += 'M' + bx.toFixed(2) + ' ' + by.toFixed(2) + 'L' + (bx + Math.cos(a2) * 1.9).toFixed(2) + ' ' + (by + Math.sin(a2) * 1.9).toFixed(2);
        }
      }
      icon.appendChild(svgEl('path', { d: d }));
      icon.appendChild(svgEl('circle', { cx: '8', cy: '8', r: '0.9' }));
      el.appendChild(icon);

      var span = document.createElement('span');
      span.className = 'ny-plate-text';
      var now = new Date();
      var year = now.getFullYear();
      if (now.getMonth() === 11) year += 1;
      span.textContent = 'С НОВЫМ ГОДОМ · ' + year;
      el.appendChild(span);
      return el;
    }

    /* ── 9. Тема и reduced-motion ────────────────────────────────── */
    function toggleLight(el, on) {
      if (!el) return;
      if (on) el.classList.add('ny-light');
      else el.classList.remove('ny-light');
    }
    function refreshTheme() {
      var nl = isLightTheme();
      if (nl === light) return;
      light = nl;
      toggleLight(garlandEl, light);
      toggleLight(frostEl, light);
      toggleLight(plateEl, light);
      if (snowApi) snowApi.setTheme(light);
    }
    function applyReduced(val) {
      reduced = !!val;
      var arr = [garlandEl, frostEl, plateEl];
      for (var i = 0; i < arr.length; i++) {
        if (!arr[i]) continue;
        if (reduced) arr[i].classList.add('ny-static');
        else arr[i].classList.remove('ny-static');
      }
      if (snowApi) snowApi.setReduced(reduced);
    }

    var moTimer = 0;
    function scheduleTheme() {
      if (moTimer) return;
      moTimer = setTimeout(function () {
        moTimer = 0;
        try { refreshTheme(); } catch (e) {}
      }, 120);
    }

    /* ── 10. Инициализация ───────────────────────────────────────── */
    function init() {
      try {
        if (!document.body) return;
        if (document.querySelector('.ny-snow, .ny-garland, .ny-frost, .ny-plate')) return;

        loadCss();
        light = isLightTheme();

        snowApi = initSnow(light);

        var g = buildGarland(light);
        garlandEl = g.el;
        garlandLayout = g.layout;
        document.body.appendChild(garlandEl);
        garlandLayout();

        frostEl = buildFrost(light);
        document.body.appendChild(frostEl);

        plateEl = buildPlate(light);
        document.body.appendChild(plateEl);

        var gTimer = 0;
        window.addEventListener('resize', function () {
          if (gTimer) clearTimeout(gTimer);
          gTimer = setTimeout(function () {
            gTimer = 0;
            try { if (garlandLayout) garlandLayout(); } catch (e) {}
          }, 150);
        });

        try {
          if (window.MutationObserver) {
            var mo = new window.MutationObserver(function () { scheduleTheme(); });
            var opts = { attributes: true, attributeFilter: ['data-theme', 'class', 'style'] };
            if (document.documentElement) mo.observe(document.documentElement, opts);
            if (document.body) mo.observe(document.body, opts);
          }
        } catch (e) {}

        try {
          if (mqReduce) {
            var onChange = function (ev) { try { applyReduced(ev && ev.matches); } catch (e) {} };
            if (mqReduce.addEventListener) mqReduce.addEventListener('change', onChange);
            else if (mqReduce.addListener) mqReduce.addListener(onChange);
          }
        } catch (e) {}
      } catch (e) {}
    }

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', function () { try { init(); } catch (e) {} });
    } else {
      init();
    }
  } catch (e) {
    /* Ошибка модуля не должна ломать сайт */
  }
})();
