import fs from 'node:fs';

/**
 * Japan: same concept as USA page 3 (face C)
 * - compact metric cards (historyHTML size)
 * - checkbox "für Differenz wählen" under each
 * - one diff-panel below (first − second)
 * Does NOT modify USA code paths.
 */
let html = fs.readFileSync('index.html', 'utf8');

// Strip any previous country-yield inject blocks
function stripOld(h) {
  const markers = [
    '<script>\n/* Country yields',
    '<script>\n/* Country yields 3M',
    'function paintCountryYields',
    'function ensureCountryYieldPanels',
    'function paintJpnYields'
  ];
  for (const m of markers) {
    let idx = h.indexOf(m);
    if (m.startsWith('function')) {
      // find enclosing script if function is inside our inject
      const scriptStart = h.lastIndexOf('<script>', idx);
      if (scriptStart >= 0 && idx - scriptStart < 80) idx = scriptStart;
      else if (idx < 0) continue;
      else continue; // don't strip random functions from main app
    }
    if (idx < 0) continue;
    if (!h.slice(idx, idx + 40).includes('Country yields') && !h.slice(idx, idx + 40).includes('paintJpnYields')) {
      continue;
    }
    const end = h.indexOf('</script>', idx);
    if (end > idx) {
      h = h.slice(0, idx) + h.slice(end + '</script>'.length);
      console.log('stripped old inject at', m.slice(0, 30));
    }
  }
  // also remove leftover panels created by old class names in static html (none expected)
  return h;
}

html = stripOld(html);

// Ensure diff-pick CSS exists (same as USA page 3) without touching USA logic
if (!html.includes('.diff-pick{') && html.includes('</style>')) {
  const css =
    '.diff-pick{display:inline-flex;align-items:center;gap:6px;margin-top:6px;font-size:11px;color:var(--muted);cursor:pointer;user-select:none}' +
    '.diff-pick input{width:14px;height:14px;accent-color:var(--accent)}' +
    '.diff-panel{grid-column:1/-1;border:1px dashed var(--line);border-radius:10px;padding:10px;background:var(--metric)}' +
    '.diff-hint{font-size:11px;color:var(--muted);margin-top:4px}';
  html = html.replace('</style>', css + '</style>');
  console.log('diff-pick css ensured');
}

const block = `
<script>
/* Japan yields — UI clone of USA page 3 (face C). USA untouched. */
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

  function jpnSpark(key) {
    // Same path as USA page 3: historyHTML('JPN', key)
    if (typeof historyHTML === 'function') {
      try {
        return historyHTML('JPN', key);
      } catch (e) {}
    }
    var arr = jpnHist(key);
    if (!arr.length) return '<div class="sparkempty">Verlauf nicht verfügbar</div>';
    if (typeof renderLineChart === 'function') {
      var pts = arr
        .map(function (x) {
          return { period: String(x.period), value: Number(x.value) };
        })
        .filter(function (x) {
          return Number.isFinite(x.value);
        });
      if (!pts.length) return '<div class="sparkempty">Keine gültigen Werte</div>';
      return (
        '<div class="yield-chart-wrap" role="button" tabindex="0" data-chart="JPN|' +
        key +
        '|JPN ' +
        key +
        '">' +
        renderLineChart(pts, { w: 220, h: 58 }) +
        '</div>'
      );
    }
    return '<div class="sparkempty">' + arr.length + ' Punkte</div>';
  }

  function paintJpnDiff() {
    var host = document.getElementById('jpnDiffChart');
    var title = document.getElementById('jpnDiffTitle');
    var valEl = document.getElementById('jpnDiffValue');
    var dateEl = document.getElementById('jpnDiffDate');
    var hint = document.getElementById('jpnDiffHint');
    if (!host) return;
    var boxes = [].slice.call(document.querySelectorAll('.jpn-diff-cb'));
    var checked = boxes.filter(function (b) {
      return b.checked;
    }).map(function (b) {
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
      var box = boxes.find(function (b) {
        return b.getAttribute('data-key') === drop;
      });
      if (box) box.checked = false;
    }
    // max 2 checked
    if (checked.length > 2) {
      boxes.forEach(function (b) {
        if (_jpnDiffOrder.indexOf(b.getAttribute('data-key')) < 0) b.checked = false;
      });
      checked = _jpnDiffOrder.slice();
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
    var labA = labels[aKey] || aKey;
    var labB = labels[bKey] || bKey;
    if (title) title.textContent = 'Differenz · ' + labA + ' − ' + labB;
    if (!diff.length) {
      if (valEl) valEl.textContent = '—';
      if (dateEl) dateEl.textContent = 'Keine gemeinsamen Datenpunkte';
      if (hint)
        hint.textContent =
          'Historie baut sich mit den täglichen Updates auf (außer 10Y/FRED).';
      host.innerHTML = '<div class="sparkempty">Keine gemeinsamen Punkte</div>';
      return;
    }
    var last = diff[diff.length - 1];
    if (valEl) valEl.textContent = Number(last.value).toFixed(3) + ' pp';
    if (dateEl)
      dateEl.textContent = 'Stand ' + last.period + ' · ' + diff.length + ' Punkte';
    if (hint)
      hint.textContent = 'Erste Auswahl − zweite Auswahl (wie USA Seite 3)';
    if (typeof historyHTML === 'function' && typeof renderLineChart === 'function') {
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
    } else if (typeof renderLineChart === 'function') {
      host.innerHTML = renderLineChart(diff, { w: 220, h: 58 });
    } else {
      host.innerHTML = '<div class="sparkempty">' + diff.length + ' Punkte</div>';
    }
  }

  function paintJpnYields() {
    var card = jpnCard();
    if (!card) return;
    var metrics = card.querySelector('.metrics');
    if (!metrics) return;

    // remove bloated old panel if still in DOM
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
      var date =
        'TradingView/FRED · Stand ' + (last ? last.period : '—');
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
        jpnSpark(leg.key) +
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

    // restore checks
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
console.log('Japan yields UI injected (USA page-3 clone, compact metrics + diff-panel)');
