import type { Colors } from '@/lib/theme';

// Runs inside the website's Ledger pages when the app shows them, so they match the app without
// touching the live site: the app's colors and fonts, no pinstripes, and each manager's own color.
// `managers` maps the initials in the site's avatars to [color, text color].
export function siteSetup(c: Colors, scheme: 'light' | 'dark', managers: Record<string, [string, string]>): string {
  const dark = scheme === 'dark';
  const base = dark ? '#1C1C1C' : '#111111';
  const edge = dark ? c.line : c.edge;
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

    .board.board .bh * { color: inherit; }
    .chips.chips a[aria-current="page"] { background: ${c.text}; border-color: ${c.text}; color: ${c.bg}; }
    .rcard, .rv, .pair, .lg, .meet, .vs-bars, .adv-card, .strip, .vs-strip div, .cs, .rv-stats { border-color: ${edge}; }
    .rc-list.rc-list { padding: 0; }
    .rc-list.rc-list li { padding: 9px 16px; }
    .rc-list li:nth-child(even), .meets .meet:nth-child(even), .pairs .pair:nth-child(even), .lg-cards .lg:nth-child(even) { background: ${dark ? '#222222' : c.alt}; }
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
        document.querySelectorAll('.ava:not([data-mc])').forEach(function (el) {
          var m = colorOf(el);
          el.setAttribute('data-mc', '');
          if (!m) return;
          el.style.background = m[0];
          el.style.color = m[1];
          var head = el.closest('.bh'), page = el.closest('.mp');
          if (head) { head.style.setProperty('--c', m[0]); head.style.color = m[1]; }
          if (page) page.style.setProperty('--mc', m[0]);
        });
        document.querySelectorAll('.rc-top, .dg-top, .rv-top, .vs-head').forEach(function (el) {
          var a = el.querySelectorAll('.ava'), x = colorOf(a[0]), y = colorOf(a[1]);
          var on = el.className.indexOf('vs-head') >= 0 ? root : el; // Versus: the charts below use them too
          if (x) on.style.setProperty('--a', x[0]);
          if (y) on.style.setProperty('--b', y[0]); else on.style.removeProperty('--b');
        });
      }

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
