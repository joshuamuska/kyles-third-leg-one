import type { Colors } from '@/lib/theme';

// Runs inside the website's Ledger pages when the app shows them, so they match the app without
// touching the live site: the app's colors and fonts, no pinstripes, and each manager's own color.
// `managers` maps the initials in the site's avatars to [color, text color, picture URL or ''].
export function siteSetup(c: Colors, scheme: 'light' | 'dark', managers: Record<string, [string, string, string]>): string {
  const dark = scheme === 'dark';
  const base = c.turf;
  const edge = c.edge;
  const vars = Object.entries({
    bg: c.bg,
    surface: c.surface,
    text: c.text,
    muted: c.muted,
    line: c.line,
    row: c.row,
    turf: c.turf,
    'turf-deep': c.turf,
    'on-turf': c.onTurf,
    gold: dark ? '#8E8E8E' : '#8A8A8A',
    'gold-text': c.text,
    'gold-soft': c.row,
    champ: c.champ,
    field: c.surface,
    up: c.up,
    shadow: 'none',
    btn: dark ? '#3A3A3A' : '#111111',
  })
    .map(([k, v]) => `--${k}:${v}`)
    .join(';');
  const mix = (v: string) => `color-mix(in srgb, var(${v}, #444) 55%, ${base})`;
  const css = `
    body > header, body > footer, #foot { display: none !important; }
    main { padding-top: 6px; }
    a.back { display: none !important; } /* the app's header has the back button */
    :root:root:root { ${vars} }

    .ava.ava { border-color: rgba(255,255,255,.28); }
    .cs .who .ava.ava { border-color: ${c.gold}; }
    svg text { font-family: Inter, system-ui, sans-serif; }
    .rc-top.rc-top, .dg-top.dg-top { background: linear-gradient(105deg, ${mix('--a')}, ${base} 75%); }
    .rc-top.rc-top::after, .dg-top.dg-top::after { background: var(--a, ${c.muted}); }
    .rc-v .tie.tie { background: rgba(255,255,255,.2); }
    .rv-top.rv-top, .vs-head.vs-head { background: linear-gradient(90deg, ${mix('--a')}, ${base} 46%, ${base} 54%, ${mix('--b')}); }
    .rv-top.rv-top::after, .vs-head.vs-head::after { background: linear-gradient(90deg, var(--a, #444) 50%, var(--b, #444) 50%); }
    .vb .tr.tr i, .vs-key.vs-key span::before { background: var(--a, ${c.text}); }
    .vb .sd.b .tr.tr i, .vs-key.vs-key span + span::before { background: var(--b, ${c.muted}); }

    .duo { display: grid; gap: 0; }
    .duo-h, .duo-r, .duo-t { display: grid; grid-template-columns: minmax(0, 1fr) 38px minmax(0, 1fr); align-items: center; gap: 6px; }
    .duo-h { padding: 0 0 8px; font: 700 1.02rem/1.25 "Bricolage Grotesque", system-ui, sans-serif; letter-spacing: -.025em; }
    .duo-h > :last-child, .duo-t > :last-child { text-align: right; }
    .duo-bar { height: 4px; border-radius: 2px; background: linear-gradient(90deg, var(--a, ${c.muted}) calc(50% - 1px), transparent 0 calc(50% + 1px), var(--b, ${c.line}) 0); }
    .duo-r { padding: 8px 0; border-top: 1px solid ${c.line}; }
    .duo-bar + .duo-r { border-top: 0; }
    .duo-p { display: flex; align-items: center; gap: 7px; min-width: 0; cursor: pointer; -webkit-tap-highlight-color: transparent; }
    .duo-p:active { opacity: .55; }
    .duo-p.r { flex-direction: row-reverse; text-align: right; }
    .duo-p .pimg.pimg { flex: none; width: 30px; height: 30px; }
    .duo-p > div { min-width: 0; flex: 1; }
    .duo-p b, .duo-p i { display: block; font-style: normal; }
    .duo-p b { font-size: .82rem; line-height: 1.25; font-weight: 600; overflow-wrap: anywhere; }
    .duo-p i { font-size: .95rem; line-height: 1.3; font-weight: 500; color: ${c.muted}; font-variant-numeric: tabular-nums; }
    .duo-p.w i { font-weight: 700; color: ${c.text}; }
    .duo-s { justify-self: stretch; text-align: center; font-size: .66rem; font-weight: 700; line-height: 1; padding: 6px 0; border-radius: 6px; background: ${c.row}; color: ${c.text}; }
    .duo-t { padding: 10px 0; border-top: 1px solid ${c.line}; font: 700 1.2rem/1.2 "Bricolage Grotesque", system-ui, sans-serif; letter-spacing: -.025em; color: ${c.muted}; }
    .duo-t .w { color: ${c.text}; }
    .duo-t span { font: 700 .66rem/1 Inter, system-ui, sans-serif; letter-spacing: 0; text-align: center; color: ${c.muted}; }
    .duo-k { padding: 14px 0 6px; border-top: 1px solid ${c.line}; font-size: .75rem; font-weight: 700; color: ${c.muted}; }
    .kicker.kicker { letter-spacing: 0; text-transform: none; }
    .duo-k + .duo-r { border-top: 0; }

    .board.board .bh * { color: inherit; }
    .board.board .bh { padding: 12px 10px 13px; }
    .board.board .bc { padding: 9px 9px 10px; }
    .chips.chips a[aria-current="page"] { background: ${c.text}; border-color: ${c.text}; color: ${c.bg}; }
    .rcard, .rv, .pair, .lg, .meet, .vs-bars, .adv-card, .strip, .vs-strip div, .cs, .rv-stats { border-color: ${edge}; }
    .rc-list.rc-list { padding: 0; }
    .rc-list.rc-list li { padding: 9px 16px; }
    /* Nothing gets cut off with "...": long names wrap, and a record's details sit under the team name. */
    .rc-list .nm small.nm-2, .bk-n.bk-n small, .pl-n.pl-n small, .plyr.plyr > .nm { white-space: normal; overflow: visible; line-height: 1.3; overflow-wrap: anywhere; }
    .rc-list .nm-2 span { display: block; }
    .rc-list li:nth-child(even), .meets .meet:nth-child(even), .pairs .pair:nth-child(even), .lg-cards .lg:nth-child(even) { background: ${c.alt}; }
  `;

  return `
    (function boot() {
      if (!document.documentElement) {
        new MutationObserver(function (_, o) { if (document.documentElement) { o.disconnect(); boot(); } }).observe(document, { childList: true });
        return;
      }
      var root = document.documentElement;
      var MANAGERS = ${JSON.stringify(managers)};
      root.setAttribute('data-theme', ${JSON.stringify(scheme)});
      var l = document.createElement('link');
      l.rel = 'stylesheet';
      l.href = 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Bricolage+Grotesque:wght@500;600;700&display=swap';
      var s = document.createElement('style');
      s.textContent = ${JSON.stringify(css)};
      (document.head || root).appendChild(l);
      (document.head || root).appendChild(s);

      // The site's own rules: swap its two fonts for the app's, and drop the pinstripe layer.
      function restyle(rules) {
        for (var i = 0; i < rules.length; i++) {
          var r = rules[i], st = r.style;
          if (r.cssRules && r.cssRules.length) restyle(r.cssRules);
          if (!st) continue;
          var f = st.fontFamily || '';
          if (/Big Shoulders|Barlow Condensed/.test(f)) {
            st.fontFamily = '"Bricolage Grotesque", system-ui, sans-serif';
            st.letterSpacing = '-.025em';
            if (/Big Shoulders/.test(f)) {
              // It's much wider than the site's headline font.
              if (st.fontSize) st.fontSize = 'calc((' + st.fontSize + ') * 0.72)';
              if (parseFloat(st.lineHeight) < 1.18) st.lineHeight = '1.18';
              if (parseInt(st.fontWeight, 10) > 700) st.fontWeight = '700';
            }
          } else if (/Barlow/.test(f)) st.fontFamily = 'Inter, system-ui, sans-serif';
          // Read the shorthand: with a var() in it, the browser leaves backgroundImage empty.
          var b = st.background || st.backgroundImage || '';
          if (b.trim().indexOf('repeating-linear-gradient') === 0) {
            b = b.trim();
            var d = 0, j = b.indexOf('(');
            for (; j < b.length; j++) { if (b[j] === '(') d++; else if (b[j] === ')' && !--d) break; }
            st.background = b.slice(j + 1).replace(/^\\s*,\\s*/, '') || 'none';
          }
        }
      }

      // Avatars and the cards around them take the manager's color.
      function colorOf(el) { var m = el && el.firstElementChild && MANAGERS[el.firstElementChild.textContent.trim()]; return m || null; }
      function paint() {
        trim();
        document.querySelectorAll('.ava:not([data-mc])').forEach(function (el) {
          var m = colorOf(el);
          el.setAttribute('data-mc', '');
          if (!m) return;
          el.style.background = m[0];
          el.style.color = m[1];
          if (m[2] && !el.querySelector('img[data-pic]')) {
            var pic = document.createElement('img');
            pic.setAttribute('data-pic', '');
            pic.alt = '';
            pic.style.cssText = 'object-position:center;background:' + m[0];
            pic.onerror = function () { this.remove(); };
            pic.src = m[2];
            el.appendChild(pic);
          }
          var head = el.closest('.bh'), page = el.closest('.mp');
          if (head) { head.style.setProperty('--c', m[0]); head.style.color = m[1]; }
          if (page) page.style.setProperty('--mc', m[0]);
        });
        // "Team · 48-38 · 6 seasons" becomes two lines.
        document.querySelectorAll('.rc-list .nm small:not(.nm-2)').forEach(function (s) {
          var t = s.textContent, cut = t.indexOf(' \u00b7 ');
          s.className = 'nm-2';
          if (cut < 0) return;
          s.textContent = '';
          [t.slice(0, cut), t.slice(cut + 3)].forEach(function (line) {
            var x = document.createElement('span');
            x.textContent = line;
            s.appendChild(x);
          });
        });
        document.querySelectorAll('.lineups:not([data-duo])').forEach(faceOff);
        document.querySelectorAll('.rc-top, .dg-top, .rv-top, .vs-head').forEach(function (el) {
          var a = el.querySelectorAll('.ava'), x = colorOf(a[0]), y = colorOf(a[1]);
          var on = el.className.indexOf('vs-head') >= 0 ? root : el; // Versus: the charts below use them too
          if (x) on.style.setProperty('--a', x[0]);
          if (y) on.style.setProperty('--b', y[0]); else on.style.removeProperty('--b');
        });
      }

      // A game's lineups: the site lists one team under the other. Here they face each other, slot by slot.
      function el(cls, kids) {
        var d = document.createElement('div');
        d.className = cls;
        (kids || []).forEach(function (k) { d.appendChild(typeof k === 'string' ? document.createTextNode(k) : k); });
        return d;
      }
      function short(n) {
        if (n.slice(-5) === ' D/ST') return n.slice(0, -5); // the middle column says DEF
        var w = n.split(' ');
        return w.length > 1 ? w[0][0] + '. ' + w.slice(1).join(' ') : n;
      }
      function read(team) {
        var t = { name: team.querySelector('h4').textContent, on: [], bench: [], total: 0 };
        team.querySelectorAll('tr').forEach(function (tr) {
          var td = tr.children, pts = parseFloat(td[2].textContent);
          if (tr.className === 'tot') { t.total = pts; return; }
          var nm = td[1].querySelector('.nm');
          (tr.className === 'bn' ? t.bench : t.on).push({ slot: td[0].textContent.replace('D/ST', 'DEF'), name: nm.getAttribute('title') || nm.textContent, img: td[1].querySelector('.pimg'), pts: pts });
        });
        return t;
      }
      function cell(p, right, won) {
        if (!p) return el('');
        var b = document.createElement('b'), i = document.createElement('i');
        b.textContent = short(p.name);
        i.textContent = p.pts.toFixed(1);
        var d = el('duo-p' + (right ? ' r' : '') + (won ? ' w' : ''), [p.img, el('', [b, i])]);
        d.setAttribute('role', 'button');
        d.setAttribute('aria-label', p.name + ', ' + p.pts.toFixed(1) + ' points');
        d.setAttribute('data-player', p.name);
        return d;
      }
      function rows(x, y, compare) {
        var out = [];
        for (var i = 0; i < Math.max(x.length, y.length); i++) {
          var p = x[i], q = y[i];
          out.push(el('duo-r', [
            cell(p, false, !compare || (p && (!q || p.pts > q.pts))),
            el('duo-s', [compare ? (p || q).slot : 'BN']),
            cell(q, true, !compare || (q && (!p || q.pts > p.pts))),
          ]));
        }
        return out;
      }
      function faceOff(box) {
        box.setAttribute('data-duo', '');
        if (box.children.length !== 2) return;
        var x = read(box.children[0]), y = read(box.children[1]);
        var mid = document.createElement('span');
        mid.textContent = 'TOTAL';
        var d = el('duo', [el('duo-h', [el('', [x.name]), el(''), el('', [y.name])]), el('duo-bar')]
          .concat(rows(x.on, y.on, true))
          .concat([el('duo-t', [el(x.total >= y.total ? 'w' : '', [x.total.toFixed(1)]), mid, el(y.total >= x.total ? 'w' : '', [y.total.toFixed(1)])])])
          .concat(x.bench.length || y.bench.length ? [el('duo-k', ['Bench'])] : [])
          .concat(rows(x.bench, y.bench, false)));
        box.replaceChildren(d);
        box.style.gridTemplateColumns = 'minmax(0, 1fr)';
      }
      // The site explains itself more than the app does: drop its long captions and shorten the rest.
      function trim() {
        // The app's own header already names the page.
        document.querySelectorAll('.kicker:not([data-t])').forEach(function (e) {
          e.setAttribute('data-t', '');
          var h = e.nextElementSibling;
          if (e.textContent.trim() !== 'The Ledger') return;
          e.style.display = 'none';
          if (h && h.tagName === 'H2') h.style.display = 'none';
        });
        document.querySelectorAll('.lede:not([data-t]), .note:not([data-t]), .adv-card p:not([data-t])').forEach(function (e) {
          e.setAttribute('data-t', '');
          var t = e.textContent.trim();
          if (e.closest('.empty') || e.classList.contains('warn')) return;
          if (e.closest('.adv-card')) {
            // "Josh outscored Brett in 8 of 15 weeks. Josh has won..." keeps its first sentence.
            var one = /^(.+? weeks\\.) /.exec(t);
            if (one) e.textContent = one[1];
            return;
          }
          if (/^Records and seasons run from/.test(t)) e.textContent = 'Points stats start in 2026.';
          else if (/^Game-by-game results/.test(t)) e.textContent = 'Final places only.';
          else if (t.length > 45 && !e.querySelector('a')) e.style.display = 'none';
        });
      }
      // Which page a link belongs to. Links within one page (another season or week, series or career)
      // switch in place. Any other link opens as its own screen, so the back button returns here.
      function pageOf(hash) {
        var p = hash.replace(/^#\\/?/, '').split('/');
        if (p[0] === 'ledger') return p[1] && p[1] !== 'versus' ? 'ledger/' + p[1] : ['ledger/versus', p[2] || '', p[3] || ''].join('/');
        return p[0] === 'articles' && p[2] ? 'article' : p[0];
      }
      document.addEventListener('click', function (e) {
        var a = e.target.closest('a[href^="#/"]');
        if (!a || !window.ReactNativeWebView) return;
        var to = a.getAttribute('href');
        if (pageOf(to) === pageOf(location.hash)) return;
        e.preventDefault();
        window.ReactNativeWebView.postMessage(JSON.stringify({ open: to.slice(2) }));
      });
      // Tapping a player anywhere on the page opens his page in the app.
      document.addEventListener('click', function (e) {
        var p = e.target.closest('[data-player], .plyr, .board .bc, .dp');
        if (!p || e.target.closest('a, summary, button') || !window.ReactNativeWebView) return;
        var nm = p.querySelector('.nm, .pn, .dp-p b'), img = p.querySelector('img');
        var id = img && /full.([0-9]+)[.]png/.exec(img.src);
        window.ReactNativeWebView.postMessage(JSON.stringify({ player: p.getAttribute('data-player') || (nm && (nm.getAttribute('title') || nm.textContent)) || '', id: id ? Number(id[1]) : null }));
      });

      function start() {
        document.head.appendChild(s); // after the site's own styles, so these win
        for (var i = 0; i < document.styleSheets.length; i++) {
          if (document.styleSheets[i].ownerNode === s) continue;
          try { restyle(document.styleSheets[i].cssRules); } catch (e) {}
        }
        paint();
        new MutationObserver(paint).observe(document.body, { childList: true, subtree: true });
      }
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
      else start();
    })(); true;`;
}
