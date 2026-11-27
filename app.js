/* Seizure Watch dashboard: static page, data in data/. Uses d3 v7. */
(() => {
'use strict';
const DAY = 864e5, fmt = d3.format(',');
const $ = id => document.getElementById(id);
const ms = s => Date.parse(s + 'T00:00:00Z'), iso = t => new Date(t).toISOString().slice(0, 10);
const has = v => v != null && v !== '';
const isWeb = u => /^https?:\/\//.test(u || '');
const high = a => a.filter(r => r.band === 'High').length;
const add = (parent, tag, text, cls) => {
  const n = document.createElement(tag);
  if (text != null) n.textContent = text;
  if (cls) n.className = cls;
  parent.append(n);
  return n;
};
const button = (parent, text, fn) => {
  const b = add(parent, 'button', text);
  b.type = 'button';
  b.onclick = fn;
  return b;
};

const DEFAULTS = { period: '30', category: '', country: '' };
let params = { ...DEFAULTS };
let rows = [], world = null;

const base = (a, p) => a.filter(r => (!p.category || r.category === p.category) && (!p.country || r.country === p.country));
const view = p => {
  const asof = d3.max(rows, r => r.date);
  if (p.period === 'all') return { asof, cur: base(rows, p), prev: null };
  const n = +p.period, a = iso(ms(asof) - n * DAY), b = iso(ms(asof) - 2 * n * DAY);
  return {
    asof,
    cur: base(rows.filter(r => r.date > a), p),
    prev: base(rows.filter(r => r.date > b && r.date <= a), p)
  };
};

function setParams(change) {
  params = { ...params, ...change };
  render();
}

/* ---------- headline, cards, notes ---------- */
function headline(v) {
  const p = params;
  const span = p.period === 'all' ? 'All collected data' : 'Last ' + p.period + ' days';
  const what = [p.category, p.country].filter(Boolean).join(', ');
  $('takeaway').textContent = `${span}${what ? ' (' + what + ')' : ''}: ${fmt(v.cur.length)} seizure events, of which ${fmt(high(v.cur))} rank High risk. Data to ${v.asof} (last day may be incomplete).`;
  $('cEvents').textContent = fmt(v.cur.length);
  $('cHigh').textContent = fmt(high(v.cur));
  $('cCont').textContent = fmt(v.cur.filter(r => +r.container === 1).length);
  $('cIns').textContent = fmt(v.cur.filter(r => +r.insider === 1).length);
  const delta = (id, now, prev) => {
    if (prev == null) { $(id).textContent = 'All collected data'; return; }
    const d = now - prev;
    $(id).textContent = (d > 0 ? '▲ ' : d < 0 ? '▼ ' : '') + fmt(Math.abs(d)) + ' vs previous period (' + fmt(prev) + ')';
  };
  delta('dEvents', v.cur.length, v.prev && v.prev.length);
  delta('dHigh', high(v.cur), v.prev && high(v.prev));
}

function notes() {
  const pub = rows.filter(r => r.band_published === 'High').length;
  const flagged = rows.filter(r => +r.repeat_published === 1).length;
  const real = rows.filter(r => +r.repeat_real === 1).length;
  $('fix').textContent = `Across all data in this snapshot the main page rates ${fmt(pub)} events High. A bug adds the “Repeat vessel or container” flag to ${fmt(flagged)} events; only ${fmt(real)} truly repeat. Without the false flag, ${fmt(high(rows))} are High.`;
  const big = rows.filter(r => r.lang !== 'en' && +r.kg >= 10000);
  const share = Math.round(100 * d3.sum(big, r => +r.kg) / d3.sum(rows, r => +r.kg || 0));
  $('weight').textContent = `In all data, ${fmt(big.length)} non-English events of 10 tonnes or more make up ${share}% of all recorded weight. Some are decimal errors: a French report of 33,400 kg (that is, 33.4 kg) in a car floor was counted as 33.4 tonnes. Totals are left out until the number reading is fixed.`;
}

/* ---------- weekly charts ---------- */
function weekly() {
  const m = d3.rollup(base(rows, params).filter(r => r.date >= '2026-09-21'),
    a => ({ events: a.length, high: high(a) }),
    r => { const t = ms(r.date); return iso(t - ((new Date(t).getUTCDay() + 6) % 7) * DAY); });
  return Array.from(m, ([week, v]) => ({ week, ...v })).sort((a, b) => d3.ascending(a.week, b.week));
}

function chart(id, key, color, data) {
  const el = $(id);
  el.replaceChildren();
  if (!data.length) { el.textContent = 'No events in this view'; return; }
  const w = el.clientWidth || 320, h = 170, m = { t: 8, r: 4, b: 22, l: 40 };
  const x = d3.scaleBand().domain(data.map(r => r.week)).range([m.l, w - m.r]).padding(0.2);
  const y = d3.scaleLinear().domain([0, d3.max(data, r => r[key]) || 1]).nice().range([h - m.b, m.t]);
  const svg = d3.select(el).append('svg').attr('width', w).attr('height', h).attr('role', 'img')
    .attr('aria-label', key === 'high' ? 'High-risk events per week' : 'Events per week');
  const day = s => d3.utcFormat('%-d %b')(new Date(s + 'T00:00:00Z'));
  svg.append('g').attr('transform', `translate(${m.l},0)`)
    .call(d3.axisLeft(y).ticks(4).tickSize(-(w - m.l - m.r)))
    .call(g => {
      g.select('.domain').remove();
      g.selectAll('line').style('stroke', 'var(--line)');
      g.selectAll('text').style('fill', 'var(--muted)');
    });
  const step = Math.ceil(data.length / Math.max(2, Math.floor((w - m.l) / 60)));
  svg.append('g').attr('transform', `translate(0,${h - m.b})`)
    .call(d3.axisBottom(x).tickValues(x.domain().filter((_, i) => i % step === 0)).tickFormat(day).tickSize(0))
    .call(g => {
      g.select('.domain').style('stroke', 'var(--muted)');
      g.selectAll('text').style('fill', 'var(--muted)');
    });
  const tip = d3.select(el).append('div').attr('class', 'tip').style('display', 'none');
  svg.selectAll('rect.b').data(data).join('rect').attr('class', 'b')
    .attr('x', r => x(r.week)).attr('width', x.bandwidth())
    .attr('y', r => y(r[key])).attr('height', r => y(0) - y(r[key])).style('fill', color)
    .on('pointerenter click', (e, r) => {
      tip.style('display', 'block').text(`Week of ${day(r.week)}: ${fmt(r[key])}`)
        .style('left', Math.max(0, Math.min(x(r.week) - 40, w - 160)) + 'px');
    })
    .on('pointerleave', () => tip.style('display', 'none'));
}

/* ---------- countries and tables ---------- */
function countries() {
  const cur = view({ ...params, country: '' }).cur.filter(r => r.country);
  const data = Array.from(d3.rollup(cur, a => ({ events: a.length, high: high(a) }), r => r.country),
    ([country, v]) => ({ country, ...v })).sort((a, b) => b.events - a.events).slice(0, 10);
  const el = $('countries');
  el.replaceChildren();
  if (!data.length) { el.textContent = 'No events in this view.'; return; }
  const max = data[0].events;
  data.forEach(r => {
    const b = button(el, null, () => setParams({ country: params.country === r.country ? '' : r.country }));
    b.className = 'row';
    add(b, 'span', r.country);
    add(add(b, 'span'), 'span', null, 'fill').style.width = (100 * r.events / max) + '%';
    add(b, 'span', fmt(r.events), 'r');
    add(b, 'span', fmt(r.high), 'r');
  });
}

function table(id, data, cols, empty) {
  const tb = $(id);
  tb.replaceChildren();
  if (!data.length) {
    const td = tb.insertRow().insertCell();
    td.colSpan = cols.length;
    td.textContent = empty;
    return;
  }
  data.forEach(r => {
    const tr = tb.insertRow();
    cols.forEach(c => {
      const td = tr.insertCell();
      const text = r[c] == null ? '' : String(r[c]);
      if (c === 'headline' && isWeb(r.link)) {
        const a = add(td, 'a', text || 'Open article');
        a.href = r.link; a.target = '_blank'; a.rel = 'noopener';
      } else td.textContent = text;
    });
  });
}

function tables(v) {
  let movers = [];
  if (v.prev) {
    const k = r => r.country + ' · ' + r.category;
    const count = a => d3.rollup(a.filter(r => r.country), x => x.length, k);
    const now = count(v.cur), before = count(v.prev);
    movers = Array.from(now, ([key, n]) => ({ key, before: before.get(key) || 0, now: n, change: n - (before.get(key) || 0) }))
      .filter(r => r.change > 0).sort((a, b) => b.change - a.change).slice(0, 8);
  }
  table('movers', movers, ['key', 'before', 'now', 'change'], v.prev ? 'Nothing rising in this view.' : 'Choose 7 or 30 days to compare.');

  const cases = v.cur.filter(r => r.band === 'High')
    .sort((a, b) => (+b.score) - (+a.score) || d3.descending(a.date, b.date)).slice(0, 15)
    .map(r => ({ ...r, country: r.country || 'Not named' }));
  table('cases', cases, ['id', 'score', 'headline', 'country', 'date', 'flags'], 'No High-risk events in this view.');

  const full = v.cur.filter(r => r.origin && r.destination && r.origin !== r.destination);
  const corridors = Array.from(d3.rollup(full, a => ({ events: a.length, high: high(a) }), r => r.origin + ' → ' + r.destination),
    ([route, c]) => ({ route, ...c })).sort((a, b) => b.events - a.events).slice(0, 10);
  table('corridors', corridors, ['route', 'events', 'high'], 'No full routes in this view.');

  const c = v.cur;
  const q = (measure, f) => ({ measure, pct: Math.round(100 * c.filter(f).length / c.length) });
  const quality = c.length ? [
    q('Seizure country', r => r.country), q('Weight', r => has(r.kg)), q('Concealment', r => +r.concealment === 1),
    q('Transport mode', r => r.transport !== 'Unknown'), q('Origin', r => r.origin), q('Destination', r => r.destination)
  ] : [];
  table('quality', quality, ['measure', 'pct'], 'No events in this view.');
}

/* ---------- map ---------- */
let selected = null, saved = null, savedW = 0, zoomer = null, svgSel = null;

const legsOf = r => {
  const o = has(r.olat) ? [r.oname, +r.olon, +r.olat] : null;
  const s = has(r.slat) ? [r.sname, +r.slon, +r.slat] : null;
  const d = has(r.dlat) ? [r.dname, +r.dlon, +r.dlat] : null;
  return (s ? [[o, s], [s, d]] : [[o, d]])
    .filter(([a, b]) => a && b && a[0] !== b[0])
    .map(([a, b]) => [a[0] + ' → ' + b[0], a, b]);
};

const placesOf = cur => Array.from(d3.group(cur.filter(r => has(r.slat)), r => r.sname),
  ([name, a]) => ({ name, events: a.length, high: high(a), lat: +a[0].slat, lon: +a[0].slon, approx: d3.min(a, r => +r.sapprox) }))
  .sort((a, b) => b.events - a.events);

const routesOf = cur => {
  const m = new Map();
  cur.forEach(r => legsOf(r).forEach(([k, a, b]) => {
    let g = m.get(k);
    if (!g) { g = { leg: k, flon: a[1], flat: a[2], tlon: b[1], tlat: b[2], events: 0, high: 0 }; m.set(k, g); }
    g.events++;
    if (r.band === 'High') g.high++;
  }));
  return Array.from(m.values()).sort((a, b) => a.events - b.events);
};

const segDist = (x, y, a, b) => {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy);
};

/* Finger-friendly tap test: on a circle first, then near a line, then near a circle. */
const hitTest = (x, y, t, pts, legs) => {
  const near = pts.map(p => ({ p, d: Math.hypot(x - t.applyX(p.xy[0]), y - t.applyY(p.xy[1])) })).sort((a, b) => a.d - b.d);
  const on = near.find(n => n.d <= n.p.r + 6);
  if (on) return { type: 'place', key: on.p.name, others: [] };
  const hit = legs.map(l => {
    const s = l.line.map(q => t.apply(q));
    let d = Infinity;
    for (let i = 1; i < s.length; i++) d = Math.min(d, segDist(x, y, s[i - 1], s[i]));
    return { l, d };
  }).filter(n => n.d <= 16).sort((a, b) => a.d - b.d);
  if (hit.length) return { type: 'leg', key: hit[0].l.leg, others: hit.slice(0, 6).map(n => n.l.leg) };
  if (near.length && near[0].d <= near[0].p.r + 16) return { type: 'place', key: near[0].p.name, others: [] };
  return null;
};

function renderPop(pop, lines, dots, cur) {
  const isPlace = !!selected && selected.type === 'place';
  const list = selected ? cur.filter(r => isPlace ? r.sname === selected.key : legsOf(r).some(l => l[0] === selected.key)) : [];
  list.sort((a, b) => (b.band === 'High') - (a.band === 'High') || d3.descending(a.date, b.date));
  lines.classed('sel', l => list.length > 0 && !isPlace && l.leg === selected.key);
  dots.classed('sel', p => list.length > 0 && isPlace && p.name === selected.key);
  pop.replaceChildren();
  pop.hidden = !list.length;
  if (pop.hidden) return;

  button(add(pop, 'div', null, 'bar'), '✕ Close', () => { selected = null; renderPop(pop, lines, dots, cur); });
  add(pop, 'h3', selected.key);
  add(pop, 'div', `${fmt(list.length)} events, ${fmt(high(list))} High risk`);
  const country = isPlace ? list[0].country : '';
  if (country && country !== params.country) button(add(pop, 'div', null, 'bar'), 'Filter to ' + country, () => setParams({ country }));
  const ul = add(pop, 'ul');
  list.slice(0, 50).forEach(r => {
    const li = add(ul, 'li');
    const text = r.headline || 'Open article';
    if (isWeb(r.link)) {
      const a = add(li, 'a', text);
      a.href = r.link; a.target = '_blank'; a.rel = 'noopener';
    } else add(li, 'span', text);
    add(li, 'div', r.date + ' · ' + r.item + (r.band === 'High' ? ' · High risk' : ''), 'small');
  });
  add(pop, 'div', list.length > 50 ? 'Showing the first 50, High risk first, then newest.' : 'High risk first, then newest.', 'small');
  const others = (selected.others || []).filter(k => k !== selected.key);
  if (others.length) {
    add(pop, 'div', 'Other lines where you tapped:', 'small');
    const box = add(pop, 'div', null, 'bar');
    others.forEach(k => button(box, k, () => { selected = { ...selected, key: k }; renderPop(pop, lines, dots, cur); }));
  }
}

function map(v) {
  const el = $('map');
  const placed = v.cur.filter(r => has(r.slat)).length;
  $('mapNote').textContent = `${fmt(placed)} events in this view are on the map and ${fmt(v.cur.length - placed)} name no place.`;
  if (!world) return;
  el.replaceChildren();
  const w = el.clientWidth || 340, h = Math.max(240, Math.round(w * 0.55));
  const proj = d3.geoEqualEarth().fitExtent([[4, 4], [w - 4, h - 4]],
    { type: 'MultiPoint', coordinates: [[-170, 0], [180, 0], [0, 76], [0, -56], [-130, 66], [150, -48]] });
  const path = d3.geoPath(proj);
  const svg = d3.select(el).append('svg').attr('width', w).attr('height', h).attr('role', 'img')
    .attr('aria-label', 'World map of seizure places and routes');
  const g = svg.append('g');
  g.selectAll('path.land').data(world.features).join('path').attr('class', 'land').attr('d', path);

  const places = placesOf(v.cur);
  const only = $('highOnly').checked;
  const legs = routesOf(v.cur).filter(l => !only || l.high > 0).map(l => {
    const a = proj([l.flon, l.flat]), b = proj([l.tlon, l.tlat]), dx = b[0] - a[0], dy = b[1] - a[1];
    const side = dx >= 0 ? 1 : -1;
    const c = [(a[0] + b[0]) / 2 + side * dy * 0.2, (a[1] + b[1]) / 2 - side * dx * 0.2];
    const at = t => [0, 1].map(i => (1 - t) * (1 - t) * a[i] + 2 * (1 - t) * t * c[i] + t * t * b[i]);
    const p = at(0.7), q = at(0.72);
    return { ...l, d: 'M' + a + 'Q' + c + ' ' + b, p, line: d3.range(33).map(i => at(i / 32)), ang: Math.atan2(q[1] - p[1], q[0] - p[0]) * 180 / Math.PI };
  });
  const lines = g.selectAll('path.leg').data(legs).join('path').attr('class', 'leg').attr('d', l => l.d)
    .style('stroke-width', l => 1.6 + Math.log2(l.events) * 0.8);
  const arrows = g.selectAll('path.arrow').data(legs).join('path').attr('class', 'arrow').attr('d', 'M5,0L-4,-4L-4,4Z');
  const radius = d3.scaleSqrt().domain([1, d3.max(places, p => p.events) || 1]).range([8, w < 500 ? 16 : 28]);
  const pts = places.map(p => ({ ...p, xy: proj([p.lon, p.lat]), r: radius(p.events) }));
  const dots = g.selectAll('circle.dot').data(pts).join('circle').attr('class', 'dot')
    .attr('cx', p => p.xy[0]).attr('cy', p => p.xy[1]).classed('approx', p => p.approx === 1);
  const counts = svg.append('g'), labels = svg.append('g');

  const apply = t => {
    g.attr('transform', t);
    dots.attr('r', p => p.r / t.k);
    arrows.attr('transform', l => `translate(${l.p}) rotate(${l.ang}) scale(${1.3 / t.k})`);
    const boxes = [];
    const free = (x, y, hw) => !boxes.some(b => Math.abs(b[0] - x) < b[2] + hw + 3 && Math.abs(b[1] - y) < 16);
    counts.selectAll('text').data(pts.filter(p => {
      if (p.r < 11) return false;
      const x = t.applyX(p.xy[0]), y = t.applyY(p.xy[1]), hw = 13;
      if (!free(x, y, hw)) return false;
      boxes.push([x, y, hw]);
      return true;
    }), p => p.name).join('text').attr('class', 'count')
      .attr('x', p => t.applyX(p.xy[0])).attr('y', p => t.applyY(p.xy[1]) + 3.5)
      .text(p => p.events > 999 ? d3.format('.2s')(p.events) : p.events);
    const show = [], max = Math.round((w < 500 ? 7 : 18) * Math.sqrt(t.k));
    for (const p of pts) {
      if (show.length >= max) break;
      const x = t.applyX(p.xy[0]), y = t.applyY(p.xy[1]) - p.r - 4, hw = p.name.length * 4.1;
      if (x < hw || x > w - hw || y < 12 || y > h) continue;
      if (!free(x, y - 4, hw)) continue;
      boxes.push([x, y - 4, hw]);
      show.push({ name: p.name, x, y });
    }
    labels.selectAll('text').data(show).join('text').attr('class', 'label')
      .attr('x', s => s.x).attr('y', s => s.y).text(s => s.name);
  };

  zoomer = d3.zoom().scaleExtent([1, 30]).extent([[0, 0], [w, h]]).translateExtent([[0, 0], [w, h]])
    .filter(e => e.type === 'wheel' ? e.ctrlKey || e.metaKey : !e.button)
    .on('zoom', e => { saved = e.transform; apply(e.transform); });
  svgSel = svg;
  const start = saved && savedW === w ? saved : d3.zoomIdentity;
  savedW = w;
  svg.call(zoomer);
  svg.call(zoomer.transform, start);

  const pop = add(el, 'div', null, 'pop');
  pop.hidden = true;
  pop.style.width = Math.min(400, w - 16) + 'px';
  pop.style.maxHeight = (h - 16) + 'px';

  let down = null;
  const fingers = new Set();
  const test = e => {
    const xy = d3.pointer(e, svg.node());
    return { x: xy[0], found: hitTest(xy[0], xy[1], d3.zoomTransform(svg.node()), pts, legs) };
  };
  svg.on('pointerdown.pick', e => {
    if (e.isPrimary) fingers.clear();
    fingers.add(e.pointerId);
    down = e.isPrimary ? { x: e.clientX, y: e.clientY, t: Date.now() } : null;
  }).on('pointerup.pick', e => {
    const tap = down && fingers.size === 1 && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 12 && Date.now() - down.t < 800;
    fingers.delete(e.pointerId);
    down = null;
    if (!tap) return;
    const r = test(e);
    selected = r.found;
    pop.style.left = r.x > w / 2 ? '8px' : 'auto';
    pop.style.right = r.x > w / 2 ? 'auto' : '8px';
    renderPop(pop, lines, dots, v.cur);
    /* The panel can open under the finger: ignore the click that follows this same tap. */
    pop.style.pointerEvents = 'none';
    setTimeout(() => { pop.style.pointerEvents = ''; }, 400);
  }).on('pointercancel.pick', () => { fingers.clear(); down = null; })
    .on('pointermove.pick', e => {
      if (e.pointerType === 'mouse' && !e.buttons) svg.style('cursor', test(e).found ? 'pointer' : 'grab');
    });
  renderPop(pop, lines, dots, v.cur);
}

/* ---------- wiring ---------- */
function charts() {
  const data = weekly();
  chart('wEvents', 'events', 'var(--accent)', data);
  chart('wHigh', 'high', 'var(--high)', data);
}

function render() {
  const v = view(params);
  $('period').value = params.period;
  $('category').value = params.category;
  const chip = $('chip');
  chip.replaceChildren();
  if (params.country) button(chip, params.country + ' ✕', () => setParams({ country: '' }));
  headline(v);
  map(v);
  charts();
  countries();
  tables(v);
}

$('period').onchange = e => setParams({ period: e.target.value });
$('category').onchange = e => setParams({ category: e.target.value });
$('reset').onclick = () => { selected = null; saved = null; $('highOnly').checked = true; setParams(DEFAULTS); };
$('highOnly').onchange = () => map(view(params));
const zoomBy = k => { if (zoomer && svgSel) svgSel.call(zoomer.scaleBy, k); };
$('zin').onclick = () => zoomBy(1.8);
$('zout').onclick = () => zoomBy(1 / 1.8);
$('zall').onclick = () => { if (zoomer && svgSel) svgSel.call(zoomer.transform, d3.zoomIdentity); };

let width = window.innerWidth, timer = null;
window.addEventListener('resize', () => {
  clearTimeout(timer);
  timer = setTimeout(() => {
    if (!rows.length || window.innerWidth === width) return;
    width = window.innerWidth;
    const v = view(params);
    map(v);
    charts();
  }, 200);
});

d3.csv('data/seizures.csv').then(data => {
  if (!data.length) throw new Error('empty');
  rows = data;
  Array.from(new Set(rows.map(r => r.category))).sort().forEach(c => $('category').append(new Option(c, c)));
  notes();
  render();
  d3.json('data/world.json').then(w => { world = w; map(view(params)); })
    .catch(() => { $('map').textContent = 'The map failed to load. Reload the page to try again.'; });
}).catch(err => {
  console.error(err);
  $('takeaway').textContent = 'The data failed to load. Reload the page to try again.';
  $('map').textContent = '';
});
})();
