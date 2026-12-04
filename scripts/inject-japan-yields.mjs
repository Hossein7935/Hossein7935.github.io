import fs from 'node:fs';

/**
 * Japan: same visual language as other metric cards (line spark 220×58)
 * + USA page-3 style diff checkboxes. Does not modify USA code.
 */
let html = fs.readFileSync('index.html', 'utf8');

// Strip previous injects
for (const marker of ['/* Country yields', '/* Japan yields', 'function paintJpnYields']) {
  let idx = html.indexOf(marker);
  if (idx < 0) continue;
  const scriptStart = html.lastIndexOf('<script>', idx);
  if (scriptStart < 0 || idx - scriptStart > 120) continue;
  const end = html.indexOf('</script>', scriptStart);
  if (end > scriptStart) {
    html = html.slice(0, scriptStart) + html.slice(end + '</script>'.length);
    console.log('stripped', marker);
  }
}

if (!html.includes('.diff-pick{') && html.includes('</style>')) {
  const css =
    '.diff-pick{display:inline-flex;align-items:center;gap:6px;margin-top:6px;font-size:11px;color:var(--muted);cursor:pointer;user-select:none}' +
    '.diff-pick input{width:14px;height:14px;accent-color:var(--accent)}' +
    '.diff-panel{grid-column:1/-1;border:1px dashed var(--line);border-radius:10px;padding:10px;background:var(--metric)}' +
    '.diff-hint{font-size:11px;color:var(--muted);margin-top:4px}';
  html = html.replace('</style>', css + '</style>');
}

const block = `
<script>
/* Japan yields — line charts like y2/y10 cards + page3 diff */
(function () {
  var JPN_LEGS = [
    { key: 'y3m', label: '3M · Japan Government' },
    { key: 'y1y', label: '1Y · Japan Government' },
    { key: 'y2y', label: '2Y · Japan Government' },
    { key: 'y5y', label: '5Y · Japan Government' },
    { key: 'y10y', label: '10Y · Japan Government' },
    { key: 'y30y', label: '30Y · Japan Government' }
  ];
  var _jpnDiffOrder = [];

  function jpnCard() {
    var cards = document.querySelectorAll('section.country');
    for (var i = 0; i < cards.length; i++) {
      var code = cards[i].querySelector('.code');
      if (code && String(code.textContent || '').trim() === 'JPN') return cards[i];
    }
    return null;
  }

  function jpnHist(key) {
    var k = 'JPN-' + key;
    try {
      if (typeof histories !== 'undefined' && histories && histories[k]) return histories[k];
    } catch (e) {}
    return [];
  }

  function jpnLast(key) {
    var a = jpnHist(key);
    return a.length ? a[a.length - 1] : null;
  }

  /** Same line spark as historyHTML for y2/y10 — NOT the bar fallback */
  function jpnSpark(key, label) {
    var arr = jpnHist(key);
    if (!arr.length) return '<div class="sparkempty">Verlauf nicht verfügbar</div>';
    var pts = arr
      .map(function (x) {
        return { period: String(x.period), value: Number(x.value) };
      })
      .filter(function (x) {
        return Number.isFinite(x.value);
      });
    if (!pts.length) return '<div class="sparkempty">Keine gültigen Werte</div>';
    // Match other cards: show a reasonable window (~3y daily ≈ 780 pts)
    if (pts.length > 900) pts = pts.slice(-900);
    if (typeof renderLineChart !== 'function') {
      return '<div class="sparkempty">' + pts.length + ' Punkte</div>';
    }
    var chart = renderLineChart(pts, { w: 220, h: 58 });
    return (
      '<div class="yield-chart-wrap" role="button" tabindex="0" data-chart="JPN|' +
      key +
      '|' +
      (label || key) +
      '" title="Chart vergrößern">' +
      chart +
      '</div>'
    );
  }

  function paintJpnDiff() {
    var host = document.getElementById('jpnDiffChart');
    var title = document.getElementById('jpnDiffTitle');
    var valEl = document.getElementById('jpnDiffValue');
    var dateEl = document.getElementById('jpnDiffDate');
    var hint = document.getElementById('jpnDiffHint');
    if (!host) return;
    var boxes = [].slice.call(document.querySelectorAll('.jpn-diff-cb'));
    var checked = boxes
      .filter(function (b) {
        return b.checked;
      })
      .map(function (b) {
        return b.getAttribute('data-key');
      });
    _jpnDiffOrder = _jpnDiffOrder.filter(function (k) {
      return checked.indexOf(k) >= 0;
    });
    for (var i = 0; i < checked.length; i++) {
      if (_jpnDiffOrder.indexOf(checked[i]) < 0) _jpnDiffOrder.push(checked[i]);
    }
    while (_jpnDiffOrder.length > 2) {
      var drop = _jpnDiffOrder.shift();
      boxes.forEach(function (b) {
        if (b.getAttribute('data-key') === drop) b.checked = false;
      });
    }
    var labels = {};
    JPN_LEGS.forEach(function (l) {
      labels[l.key] = l.label.split('·')[0].trim();
    });
    if (_jpnDiffOrder.length < 2) {
      if (title) title.textContent = 'Differenz · 2 Serien wählen';
      if (valEl) valEl.textContent = '—';
      if (dateEl)
        dateEl.textContent =
          'Kästchen bei zwei Charts anhaken (Reihenfolge: erste − zweite)';
      if (hint)
        hint.textContent =
          _jpnDiffOrder.length === 1
            ? 'Noch eine zweite Serie wählen'
            : 'Noch keine Auswahl';
      host.innerHTML = '';
      return;
    }
    var aKey = _jpnDiffOrder[0];
    var bKey = _jpnDiffOrder[1];
    var a = jpnHist(aKey);
    var b = jpnHist(bKey);
    var mb = new Map();
    b.forEach(function (p) {
      mb.set(String(p.period).slice(0, 10), Number(p.value));
    });
    var diff = [];
    a.forEach(function (p) {
      var d = String(p.period).slice(0, 10);
      if (!mb.has(d)) return;
      diff.push({
        period: d,
        value: Math.round((Number(p.value) - mb.get(d)) * 10000) / 10000
      });
    });
    if (diff.length > 900) diff = diff.slice(-900);
    var labA = labels[aKey] || aKey;
    var labB = labels[bKey] || bKey;
    if (title) title.textContent = 'Differenz · ' + labA + ' − ' + labB;
    if (!diff.length) {
      if (valEl) valEl.textContent = '—';
      if (dateEl) dateEl.textContent = 'Keine gemeinsamen Datenpunkte';
      if (hint) hint.textContent = 'Gemeinsame Handelstage fehlen';
      host.innerHTML = '<div class="sparkempty">Keine gemeinsamen Punkte</div>';
      return;
    }
    var last = diff[diff.length - 1];
    if (valEl) valEl.textContent = Number(last.value).toFixed(3) + ' pp';
    if (dateEl)
      dateEl.textContent = 'Stand ' + last.period + ' · ' + diff.length + ' Punkte';
    if (hint) hint.textContent = 'Erste Auswahl − zweite Auswahl';
    if (typeof renderLineChart === 'function') {
      host.innerHTML =
        '<div class="yield-chart-wrap" role="button" tabindex="0" data-chart="JPN|diff-' +
        aKey +
        '-' +
        bKey +
        '|' +
        labA +
        '−' +
        labB +
        '">' +
        renderLineChart(diff, { w: 220, h: 58 }) +
        '</div>';
    }
  }

  function paintJpnYields() {
    var card = jpnCard();
    if (!card) return;
    var metrics = card.querySelector('.metrics');
    if (!metrics) return;
    var old = card.querySelector('.country-yield-panel');
    if (old) old.remove();

    var face = card.querySelector('.jpn-face-yields');
    if (!face) {
      face = document.createElement('div');
      face.className = 'jpn-face-yields metrics';
      face.style.cssText = 'display:contents';
      metrics.appendChild(face);
    }

    var html = '';
    for (var i = 0; i < JPN_LEGS.length; i++) {
      var leg = JPN_LEGS[i];
      var last = jpnLast(leg.key);
      var val = '—';
      try {
        if (last && typeof fmt === 'function') val = fmt(last.value);
        else if (last) val = Number(last.value).toFixed(3) + '%';
      } catch (e) {
        if (last) val = String(last.value);
      }
      var n = jpnHist(leg.key).length;
      var date =
        (leg.key === 'y3m' ? 'FRED/TV · ' : 'MOF Japan · ') +
        'Stand ' +
        (last ? last.period : '—') +
        (n ? ' · ' + n + ' Punkte' : '');
      html +=
        '<div class="metric has-chart" data-jpn-key="' +
        leg.key +
        '">' +
        '<div class="name">' +
        leg.label +
        '</div>' +
        '<div class="value">' +
        val +
        '</div>' +
        '<div class="date">' +
        date +
        '</div>' +
        jpnSpark(leg.key, leg.label) +
        '<label class="diff-pick"><input type="checkbox" class="jpn-diff-cb" data-key="' +
        leg.key +
        '"> für Differenz wählen</label>' +
        '</div>';
    }
    html +=
      '<div class="metric has-chart diff-panel" id="jpnDiffPanel">' +
      '<div class="name" id="jpnDiffTitle">Differenz · 2 Serien wählen</div>' +
      '<div class="value" id="jpnDiffValue">—</div>' +
      '<div class="date" id="jpnDiffDate">Kästchen bei zwei Charts anhaken (Reihenfolge: erste − zweite)</div>' +
      '<div id="jpnDiffChart"></div>' +
      '<div class="diff-hint" id="jpnDiffHint">Noch keine Auswahl</div>' +
      '</div>';

    face.innerHTML = html;
    var boxes = face.querySelectorAll('.jpn-diff-cb');
    for (var j = 0; j < boxes.length; j++) {
      var k = boxes[j].getAttribute('data-key');
      if (_jpnDiffOrder.indexOf(k) >= 0) boxes[j].checked = true;
      boxes[j].addEventListener('change', function () {
        paintJpnDiff();
      });
    }
    paintJpnDiff();
  }

  function hook() {
    if (typeof render === 'function' && !render.__jpnYieldHook) {
      var orig = render;
      var wrapped = function () {
        var r = orig.apply(this, arguments);
        try {
          setTimeout(paintJpnYields, 40);
        } catch (e) {}
        return r;
      };
      wrapped.__jpnYieldHook = true;
      try {
        render = wrapped;
      } catch (e) {
        window.render = wrapped;
      }
    }
    setTimeout(paintJpnYields, 300);
    setTimeout(paintJpnYields, 1200);
    setTimeout(paintJpnYields, 3000);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', hook);
  } else {
    hook();
  }
})();
</script>
`;

if (html.includes('</body>')) {
  html = html.replace('</body>', block + '\n</body>');
} else {
  html += block;
}
fs.writeFileSync('index.html', html);
console.log('Japan yields: MOF history + standard line sparks');
