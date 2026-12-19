/* new-year.js — общий новогодний модуль для статических сайтов (MultiTool).
   Подключение: <script src="new-year.js" defer data-newyear="1"></script>
   Отключение: ?newyear=0 | ?newyear=off | localStorage['ny-off'] = '1'
   Автономно: без внешних зависимостей, CDN, картинок и шрифтов. */
(function () {
  'use strict';

  try {
    /* ── 0. Не работаем во фреймах ─────────────────────────────────── */
    if (window.top !== window.self) return;

    /* ── 1. Флаги отключения ───────────────────────────────────────── */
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

    /* Защита от повторного подключения скрипта */
    if (document.querySelector('.ny-snow, .ny-garland, .ny-tree, .ny-badge')) return;

    var NS = 'http://www.w3.org/2000/svg';

    /* ── 2. Reduced motion ─────────────────────────────────────────── */
    var reduced = false;
    var mqReduce = null;
    try {
      if (window.matchMedia) {
        mqReduce = window.matchMedia('(prefers-reduced-motion: reduce)');
        reduced = !!mqReduce.matches;
      }
    } catch (e) { reduced = false; }

    /* ── Утилиты DOM/SVG ───────────────────────────────────────────── */
    function svgEl(tag, attrs) {
      var el = document.createElementNS(NS, tag);
      if (attrs) {
        for (var k in attrs) {
          if (Object.prototype.hasOwnProperty.call(attrs, k)) el.setAttribute(k, attrs[k]);
        }
      }
      return el;
    }

    /* ── 3. Подключение CSS относительно currentScript ─────────────── */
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

    /* ── Определение темы по яркости фона ──────────────────────────── */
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

    /* ── Ссылки на созданные элементы ──────────────────────────────── */
    var snowCanvas = null;
    var snowApi = null;
    var garlandEl = null;
    var treeEl = null;

    /* ── 4. Снегопад ───────────────────────────────────────────────── */
    function initSnow() {
      if (reduced) return;
      if (!document.body) return;
      var canvas = document.createElement('canvas');
      canvas.className = 'ny-snow';
      canvas.setAttribute('aria-hidden', 'true');
      document.body.appendChild(canvas);
      snowCanvas = canvas;
      var ctx = null;
      try { ctx = canvas.getContext ? canvas.getContext('2d') : null; } catch (e) { ctx = null; }
      if (!ctx) return;

      var W = 0, H = 0, dpr = 1;
      var flakes = [];
      var raf = 0;
      var running = false;
      var lastTs = 0;
      var elapsed = 0;
      var colorDark = [232, 243, 255];
      var colorLight = [36, 92, 186];
      var light = false;

      function rnd(a, b) { return a + Math.random() * (b - a); }
      function countForWidth(w) {
        var n = Math.round(w / 12);
        if (n < 70) n = 70;
        if (n > 110) n = 110;
        return n;
      }
      function newFlake(initial) {
        var depth = Math.random();
        return {
          x: rnd(-10, W + 10),
          y: initial ? rnd(-H, H) : rnd(-30, -4),
          r: 0.8 + depth * 2.0,
          vy: 14 + depth * 44 + rnd(0, 10),
          amp: 8 + rnd(0, 26),
          freq: rnd(0.35, 0.95),
          phase: rnd(0, Math.PI * 2),
          alpha: 0.35 + depth * 0.5 + rnd(0, 0.12)
        };
      }
      function makeFlakes() {
        var n = countForWidth(W);
        flakes = [];
        for (var i = 0; i < n; i++) flakes.push(newFlake(true));
      }
      function resize() {
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        if (dpr < 1) dpr = 1;
        W = window.innerWidth || document.documentElement.clientWidth || 800;
        H = window.innerHeight || document.documentElement.clientHeight || 600;
        canvas.width = Math.max(1, Math.round(W * dpr));
        canvas.height = Math.max(1, Math.round(H * dpr));
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        makeFlakes();
      }
      function draw(t) {
        ctx.clearRect(0, 0, W, H);
        var col = light ? colorLight : colorDark;
        var r0 = col[0], g0 = col[1], b0 = col[2];
        for (var i = 0; i < flakes.length; i++) {
          var f = flakes[i];
          var px = f.x + Math.sin(t * f.freq + f.phase) * f.amp;
          ctx.beginPath();
          ctx.fillStyle = 'rgba(' + r0 + ',' + g0 + ',' + b0 + ',' + f.alpha.toFixed(3) + ')';
          ctx.arc(px, f.y, f.r, 0, 6.2832, false);
          ctx.fill();
        }
      }
      function step(ts) {
        if (!running) return;
        if (!lastTs) lastTs = ts;
        var dt = (ts - lastTs) / 1000;
        lastTs = ts;
        if (dt < 0) dt = 0;
        if (dt > 0.05) dt = 0.05;
        elapsed += dt;
        for (var i = 0; i < flakes.length; i++) {
          var f = flakes[i];
          f.y += f.vy * dt;
          if (f.y > H + 8) {
            f.y = -8;
            f.x = rnd(-10, W + 10);
          }
        }
        draw(elapsed);
        raf = window.requestAnimationFrame(step);
      }
      function start() {
        if (running) return;
        if (document.hidden) return;
        running = true;
        lastTs = 0;
        raf = window.requestAnimationFrame(step);
      }
      function stop() {
        running = false;
        if (raf) {
          try { window.cancelAnimationFrame(raf); } catch (e) {}
          raf = 0;
        }
      }
      function refreshTheme() {
        try { light = isLightTheme(); } catch (e) {}
      }

      resize();
      refreshTheme();
      draw(0);

      if (!document.hidden) start();

      document.addEventListener('visibilitychange', function () {
        if (document.hidden) stop(); else start();
      });

      var rzTimer = 0;
      window.addEventListener('resize', function () {
        if (rzTimer) clearTimeout(rzTimer);
        rzTimer = setTimeout(function () {
          rzTimer = 0;
          try {
            resize();
            refreshTheme();
            draw(elapsed);
          } catch (e) {}
        }, 140);
      });

      try {
        if (window.MutationObserver) {
          var mo = new window.MutationObserver(function () { refreshTheme(); });
          var opts = { attributes: true, attributeFilter: ['data-theme', 'class', 'style'] };
          if (document.documentElement) mo.observe(document.documentElement, opts);
          if (document.body) mo.observe(document.body, opts);
        }
      } catch (e) {}

      snowApi = { stop: stop, start: start };
    }

    /* ── 5. Гирлянда ───────────────────────────────────────────────── */
    var GARLAND_COLORS = 6;
    var garlandCtx = null;

    function buildGarland() {
      var wrap = document.createElement('div');
      wrap.className = 'ny-garland' + (reduced ? ' ny-static' : '');
      wrap.setAttribute('aria-hidden', 'true');

      var svg = svgEl('svg', { focusable: 'false', viewBox: '0 0 760 44' });
      var wire = svgEl('path', { 'class': 'ny-wire', fill: 'none', d: 'M 6 4 Q 380 50 754 4' });
      svg.appendChild(wire);

      var g = svgEl('g', {});
      svg.appendChild(g);

      var bulbs = [];
      var COUNT = 8;
      for (var i = 0; i < COUNT; i++) {
        var c = svgEl('circle', {
          'class': 'ny-bulb ny-c' + ((i % GARLAND_COLORS) + 1) + ' ny-d' + (i + 1),
          cx: '0', cy: '0', r: '5.4'
        });
        bulbs.push(c);
        g.appendChild(c);
      }

      function pointAt(t, W) {
        var mt = 1 - t;
        return [
          mt * mt * 6 + 2 * mt * t * (W / 2) + t * t * (W - 6),
          mt * mt * 4 + 2 * mt * t * 50 + t * t * 4
        ];
      }

      function layout() {
        var W = wrap.clientWidth || 760;
        if (W < 40) W = 760;
        svg.setAttribute('viewBox', '0 0 ' + W + ' 44');
        wire.setAttribute('d', 'M 6 4 Q ' + (W / 2) + ' 50 ' + (W - 6) + ' 4');
        for (var i = 0; i < bulbs.length; i++) {
          var p = pointAt((i + 0.5) / bulbs.length, W);
          bulbs[i].setAttribute('cx', p[0].toFixed(2));
          bulbs[i].setAttribute('cy', (p[1] + 2.5).toFixed(2));
        }
      }

      wrap.appendChild(svg);
      garlandCtx = { layout: layout };
      return wrap;
    }

    /* ── 6. Ёлка ───────────────────────────────────────────────────── */
    function buildTree() {
      var wrap = document.createElement('div');
      wrap.className = 'ny-tree' + (reduced ? ' ny-static' : '');
      wrap.setAttribute('aria-hidden', 'true');

      var svg = svgEl('svg', { focusable: 'false', viewBox: '0 0 64 86' });

      /* три яруса */
      svg.appendChild(svgEl('polygon', { points: '32,14 13,37 51,37', fill: '#28b463', stroke: 'rgba(0,0,0,0.10)', 'stroke-width': '0.6' }));
      svg.appendChild(svgEl('polygon', { points: '32,29 8,57 56,57', fill: '#1f9d55', stroke: 'rgba(0,0,0,0.10)', 'stroke-width': '0.6' }));
      svg.appendChild(svgEl('polygon', { points: '32,45 4,77 60,77', fill: '#28b463', stroke: 'rgba(0,0,0,0.10)', 'stroke-width': '0.6' }));

      /* ствол */
      svg.appendChild(svgEl('rect', { x: '28.5', y: '75', width: '7', height: '10', rx: '1.5', fill: '#8a5a2b' }));

      /* звезда */
      svg.appendChild(svgEl('polygon', {
        'class': 'ny-star',
        points: '32,2.5 33.7,6.65 38.18,6.99 34.76,9.9 35.82,14.26 32,11.9 28.18,14.26 29.24,9.9 25.82,6.99 30.3,6.65'
      }));

      /* шарики */
      var balls = [
        [24.5, 40, 2.6, '#ff3b30'],
        [39.5, 41, 2.4, '#ffcc00'],
        [33.5, 49, 2.2, '#0a84ff'],
        [20.5, 60, 2.6, '#0a84ff'],
        [40.5, 58, 2.4, '#ff9500'],
        [32, 64, 2.8, '#af52de'],
        [16.5, 72, 2.4, '#ffcc00'],
        [47, 71.5, 2.4, '#34c759']
      ];
      for (var i = 0; i < balls.length; i++) {
        svg.appendChild(svgEl('circle', {
          cx: String(balls[i][0]),
          cy: String(balls[i][1]),
          r: String(balls[i][2]),
          fill: balls[i][3]
        }));
      }

      wrap.appendChild(svg);
      return wrap;
    }

    /* ── 7. Праздничная плашка ─────────────────────────────────────── */
    function buildBadge() {
      var b = document.createElement('div');
      b.className = 'ny-badge';
      b.setAttribute('aria-hidden', 'true');

      var spark = svgEl('svg', { 'class': 'ny-spark', focusable: 'false', viewBox: '0 0 16 16' });
      spark.appendChild(svgEl('path', { d: 'M8 0.6 L9.7 6.3 L15.4 8 L9.7 9.7 L8 15.4 L6.3 9.7 L0.6 8 L6.3 6.3 Z' }));
      b.appendChild(spark);

      var span = document.createElement('span');
      span.textContent = 'С Новым годом!';
      b.appendChild(span);
      return b;
    }

    /* ── Реакция на смену reduced-motion ───────────────────────────── */
    function applyReduced(val) {
      reduced = !!val;
      if (garlandEl) {
        if (reduced) garlandEl.classList.add('ny-static');
        else garlandEl.classList.remove('ny-static');
      }
      if (treeEl) {
        if (reduced) treeEl.classList.add('ny-static');
        else treeEl.classList.remove('ny-static');
      }
      if (snowApi) {
        if (reduced) snowApi.stop();
        else snowApi.start();
      }
      if (snowCanvas) snowCanvas.style.display = reduced ? 'none' : '';
    }

    try {
      if (mqReduce) {
        if (mqReduce.addEventListener) mqReduce.addEventListener('change', function (ev) { applyReduced(ev.matches); });
        else if (mqReduce.addListener) mqReduce.addListener(function (ev) { applyReduced(ev.matches); });
      }
    } catch (e) {}

    /* ── 8. Инициализация ──────────────────────────────────────────── */
    function init() {
      try {
        if (!document.body) return;
        if (document.querySelector('.ny-snow, .ny-garland, .ny-tree, .ny-badge')) return;

        loadCss();

        initSnow();

        garlandEl = buildGarland();
        document.body.appendChild(garlandEl);
        if (garlandCtx) garlandCtx.layout();

        treeEl = buildTree();
        document.body.appendChild(treeEl);

        document.body.appendChild(buildBadge());

        var gTimer = 0;
        window.addEventListener('resize', function () {
          if (gTimer) clearTimeout(gTimer);
          gTimer = setTimeout(function () {
            gTimer = 0;
            try { if (garlandCtx) garlandCtx.layout(); } catch (e) {}
          }, 140);
        });
      } catch (e) {}
    }

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', function () { try { init(); } catch (e) {} });
    } else {
      init();
    }
  } catch (e) {
    /* Любая ошибка модуля не должна ломать сайт */
  }
})();
