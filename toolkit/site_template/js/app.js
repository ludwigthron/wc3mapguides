/* Cyber RPG Guide — static single-page app (no build step). Generated data lives in data/*.json. */
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const main = () => $('#app');
const BUILD = (/[?&]v=([^&]+)/.exec((document.currentScript || {}).src || '') || [])[1] || String(Date.now());
const DATA_FILES = ['items', 'units', 'abils', 'misc', 'boxes', 'gains', 'portals', 'towns', 'texts', 'changelog', 'build_info'];
const cache = {}, missing = new Set();
function showMissing() {
  let b = document.getElementById('missing');
  if (!b) { b = document.createElement('div'); b.id = 'missing'; b.className = 'warn'; b.style.margin = '10px auto'; b.style.maxWidth = '1400px'; document.querySelector('header').after(b); }
  b.innerHTML = `<b>Some data files could not be loaded:</b> ${[...missing].map(f => `<code>data/${f}.json</code>`).join(' ')}<br>The upload to GitHub is probably incomplete. Open the <a href="#/check">Site check</a> page for details.`;
}
function load(n) {
  if (!cache[n]) cache[n] = fetch('data/' + n + '.json?v=' + BUILD).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
    .catch(() => { missing.add(n); showMissing(); return n === 'misc' || n === 'build_info' ? {} : []; });
  return cache[n];
}
const idx = {};
async function DB() {
  const [items, units, abils, misc, boxes] = await Promise.all([load('items'), load('units'), load('abils'), load('misc'), load('boxes')]);
  if (!idx.I) {
    idx.I = new Map(items.map(x => [x.id, x]));
    idx.U = new Map(units.map(x => [x.id, x]));
    idx.A = new Map(abils.map(x => [x.id, x]));
    idx.B = new Map((boxes || []).map(x => [x.id, x]));
    idx.abUsers = new Map();
    const push = (m, k, v) => { if (!m.has(k)) m.set(k, []); m.get(k).push(v); };
    for (const u of units) for (const a of u.ab) push(idx.abUsers, a, u.id);
    for (const i of items) for (const a of i.ab) push(idx.abUsers, a, i.id);
    idx.digiFrom = new Map(); idx.digiTo = new Map();
    for (const d of misc.digi || []) { push(idx.digiFrom, d.frm, d); push(idx.digiTo, d.to, d); }
    idx.rew = new Map();
    for (const it of items) for (const s of it.src) if (s.t === 'reward') {
      const j = s.c.join(' ');
      if (!/Boss killed is|Killed unit ==/.test(j)) continue;
      for (const m of j.matchAll(/\{u:(\w{4})\}/g)) push(idx.rew, m[1], { i: it.id, ch: s.ch, f: s.f, c: s.c.filter(c => !/Boss killed is|Killed unit ==/.test(c)) });
    }
    idx.inBox = new Map();
    for (const b of boxes || []) for (const r of b.rolls) for (const o of r.out) for (const g of o.give) if (g.kind === 'item') push(idx.inBox, g.id, { box: b.id, p: o.p });
  }
  return { items, units, abils, misc, boxes };
}
/* ---------- text helpers ---------- */
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function wc3(s) {
  if (!s) return '';
  let out = '', open = 0, last = 0, m;
  s = String(s).replace(/\r/g, '');
  const re = /\|c([0-9a-fA-F]{8})|\|r|\|n|\n|\|N|\|R/g;
  while ((m = re.exec(s))) {
    out += esc(s.slice(last, m.index)); last = re.lastIndex;
    if (m[1]) { out += `<span style="color:#${m[1].slice(2)}">`; open++; }
    else if (m[0] === '|r' || m[0] === '|R') { if (open) { out += '</span>'; open--; } }
    else out += '<br>';
  }
  out += esc(s.slice(last));
  while (open-- > 0) out += '</span>';
  return out;
}
const plain = s => String(s || '').replace(/\|c[0-9a-fA-F]{8}|\|r|\|R/g, '').replace(/\|n/gi, ' ');
const fmt = n => (n == null || isNaN(n)) ? '—' : Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 });
const pct = p => p == null ? '<span class="mut">?</span>' : `<span class="pct">${p >= 0.995 ? 'Always' : (p * 100 >= 1 ? (p * 100).toFixed(p * 100 % 1 ? 1 : 0) : (p * 100).toFixed(2)) + '%'}</span>`;
function icon(ic, cls = '') {
  return `<img class="ic ${cls}" loading="lazy" src="${ic ? `icons/${ic}.webp` : 'img/noicon.svg'}" alt="" onerror="this.src='img/noicon.svg'">`;
}
function link(kind, id, withIcon = true, cls = 'sm') {
  const map = { u: idx.U, i: idx.I, a: idx.A }[kind];
  const o = map && map.get(id);
  const route = { u: 'unit', i: 'item', a: 'ability' }[kind];
  if (!o) return `<code>${esc(id)}</code>`;
  return `<a class="nm" href="#/${route}/${id}">${withIcon ? icon(o.ic, cls) : ''}<span>${wc3(o.n)}</span></a>`;
}
const tokens = s => esc(s).replace(/\{([uia]):(\w{4})\}/g, (_, k, id) => link(k, id, true));
function chance(n) {
  if (!n) return '<span class="mut">varies</span>';
  const p = 100 / n;
  return `1 in ${fmt(n)} <span class="mut">(${p >= 1 ? p.toFixed(1) : p < 0.01 ? p.toFixed(4) : p.toFixed(2)}%)</span>`;
}
const condList = c => c && c.length ? `<ul class="cond">${c.map(x => `<li>${tokens(x)}</li>`).join('')}</ul>` : '';
function setTitle(t) { document.title = (t ? plain(t) + ' · ' : '') + 'Cyber RPG Guide'; }
function qs() { const h = location.hash; const i = h.indexOf('?'); return new URLSearchParams(i >= 0 ? h.slice(i + 1) : ''); }
function setQs(p) { const h = location.hash.split('?')[0]; history.replaceState(null, '', h + (p.toString() ? '?' + p.toString() : '')); }
const uniq = a => [...new Set(a.filter(Boolean))].sort();

/* ---------- generic list with filters + paging ---------- */
function listView({ title, intro = '', rows, cols, filters = [], pageSize = 100, searchText, defaultSort, el = main(), keepQs = true }) {
  const q = qs();
  let page = 0, sortKey = q.get('s') || defaultSort || null, sortDir = q.get('d') === '1' ? -1 : 1;
  el.innerHTML = `${title ? `<h1>${title}</h1>` : ''}${intro}<div class="filters"><input type="search" class="lq" placeholder="Filter…" value="${esc(q.get('q') || '')}">${filters.map(f => `<select data-k="${f.k}"><option value="">${f.label}: all</option>${f.opts.map(o => `<option ${q.get(f.k) === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`).join('')}<span class="lc mut small"></span></div><div class="lt"></div><div class="pager"><button class="b pp">‹ Prev</button><span class="pi mut small"></span><button class="b pn">Next ›</button></div>`;
  const inp = $('.lq', el), sels = [...el.querySelectorAll('select[data-k]')];
  function apply() {
    const term = inp.value.trim().toLowerCase();
    const fv = {}; sels.forEach(s => { if (s.value) fv[s.dataset.k] = s.value; });
    if (keepQs) {
      const p = new URLSearchParams(); if (term) p.set('q', term);
      Object.entries(fv).forEach(([k, v]) => p.set(k, v));
      if (sortKey) { p.set('s', sortKey); if (sortDir < 0) p.set('d', '1'); }
      setQs(p);
    }
    let r = rows.filter(x => (!term || searchText(x).toLowerCase().includes(term)) && filters.every(f => !fv[f.k] || f.get(x) === fv[f.k]));
    if (sortKey) { const c = cols.find(c => c.k === sortKey); if (c && c.v) r = r.slice().sort((a, b) => { const A = c.v(a), B = c.v(b); return (A > B ? 1 : A < B ? -1 : 0) * sortDir; }); }
    const pages = Math.max(1, Math.ceil(r.length / pageSize)); if (page >= pages) page = pages - 1;
    const slice = r.slice(page * pageSize, page * pageSize + pageSize);
    $('.lc', el).textContent = `${r.length.toLocaleString()} results`;
    $('.pi', el).textContent = `Page ${page + 1} / ${pages}`;
    $('.pp', el).disabled = page === 0; $('.pn', el).disabled = page >= pages - 1;
    $('.lt', el).innerHTML = `<table><thead><tr>${cols.map(c => `<th data-k="${c.k}">${c.h}${sortKey === c.k ? (sortDir > 0 ? ' ▲' : ' ▼') : ''}</th>`).join('')}</tr></thead><tbody>${slice.map(x => `<tr>${cols.map(c => `<td>${c.r(x)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
    el.querySelectorAll('th[data-k]').forEach(th => th.onclick = () => { const k = th.dataset.k; if (!cols.find(c => c.k === k).v) return; sortDir = sortKey === k ? -sortDir : 1; sortKey = k; apply(); });
  }
  let t; inp.oninput = () => { clearTimeout(t); t = setTimeout(() => { page = 0; apply(); }, 150); };
  sels.forEach(s => s.onchange = () => { page = 0; apply(); });
  $('.pp', el).onclick = () => { page--; apply(); scrollTo(0, 0); };
  $('.pn', el).onclick = () => { page++; apply(); scrollTo(0, 0); };
  apply();
}

/* ---------- map ---------- */
let MAP = { x0: -29184, x1: 32256, y0: -32256, y1: 29184 };
function mapDots(points, cls = '') {
  return points.map(([x, y, id, title]) => {
    const l = (x - MAP.x0) / (MAP.x1 - MAP.x0) * 100, t = (MAP.y1 - y) / (MAP.y1 - MAP.y0) * 100;
    const tt = title || (id ? plain(idx.U.get(id)?.n || id) : '');
    return `<a class="dot ${cls}" style="left:${l}%;top:${t}%" ${id ? `href="#/unit/${id}"` : ''} title="${esc(tt)}"></a>`;
  }).join('');
}

/* ---------- boxes ---------- */
function giveHtml(g) {
  if (g.kind === 'item') return link('i', g.id);
  const lab = { goldbar: 'Gold Bar', season: 'Season Point', class: 'Class point', gold: 'Gold', fame: 'Fame' }[g.kind] || g.kind;
  return `<b>${esc(g.amount)}</b> ${lab}${/^1$/.test(g.amount) || g.kind === 'gold' || g.kind === 'fame' ? '' : 's'}`;
}
function boxContents(b) {
  return b.rolls.map((r, k) => `<div class="roll"><div class="roll-h">${b.rolls.length > 1 ? `Roll ${k + 1} of ${b.rolls.length} (independent)` : 'On use, you get one of'}</div>
    ${r.out.map(o => `<div class="src box">${pct(o.p)} ${o.give.map(giveHtml).join(' <span class="arrow">+</span> ')}${condList(o.c)}</div>`).join('')}
    ${r.none > 0.001 ? `<div class="src">${pct(r.none)} <span class="mut">nothing</span></div>` : ''}</div>`).join('');
}
function boxSources(b) {
  if (!b.src.length) return '<p class="mut">No drop source found in the script.</p>';
  return b.src.map(s => `<div class="src drop">${s.i ? 'Inside ' + link('i', s.i) : s.u.length ? s.u.map(u => link('u', u)).join(' / ') : `<b>${esc(s.f)}</b>`} — ${pct(s.p)}${s.fame ? ` <span class="pill">needs ${fmt(s.fame)} Fame</span>` : ''} <span class="mut small">· ${esc(s.f)}</span>${condList(s.c)}</div>`).join('');
}

/* ---------- pages ---------- */
const R = {};
R[''] = async () => {
  setTitle('');
  const { items, units, abils, misc, boxes } = await DB();
  const c = k => units.filter(u => u.c === k).length;
  main().innerHTML = `
  <div class="hero"><h1><span style="color:#ff0303">Cyber</span> RPG <span class="mut" style="font-size:18px">7.906 F16 · Reforged</span></h1>
  <p>An RPG set in a virtual world "where every possibility is data". Original map by <b>Rabbit</b> and <b>Soulsangdi</b>; translated and ported by <b>devoltz</b>.
  This site is a player guide plus a searchable database extracted directly from the map's object data and its script.</p>
  <div class="filters"><input type="search" id="hs" placeholder="Search items, heroes, monsters, skills…" style="flex:1;min-width:260px"><button class="b" id="hb">Search</button></div></div>
  <h2>Start here</h2>
  <div class="grid">${GUIDES.slice(0, 6).map(g => `<a class="card" href="#/guide/${g.s}"><h3>${g.t}</h3><div class="mut small">${g.d}</div></a>`).join('')}</div>
  <h2>Database</h2>
  <div class="grid">
   <a class="card" href="#/items"><h3>Items</h3><div class="mut">${items.length.toLocaleString()} items with drop sources, recipes and rewards</div></a>
   <a class="card" href="#/boxes"><h3>Boxes</h3><div class="mut">${(boxes || []).length} Box of Time, Jewel Box and other boxes: contents and who drops them</div></a>
   <a class="card" href="#/classes"><h3>Heroes &amp; Job Classes</h3><div class="mut">${c('hero').toLocaleString()} heroes, with job-change requirements</div></a>
   <a class="card" href="#/units/monster"><h3>Monsters</h3><div class="mut">${c('monster').toLocaleString()} monsters with drops and locations</div></a>
   <a class="card" href="#/bosses"><h3>Bosses</h3><div class="mut">Act bosses, Dimension raids, World &amp; Hell Mode bosses</div></a>
   <a class="card" href="#/droptable"><h3>Drop Table by Area</h3><div class="mut">Every monster's drops, grouped by where it lives</div></a>
   <a class="card" href="#/farm/fame"><h3>Farming</h3><div class="mut">Fame, class points, base stats, Gold Bars and Season Points sources</div></a>
   <a class="card" href="#/portals"><h3>Portals &amp; Dungeons</h3><div class="mut">Every entrance and what it needs</div></a>
   <a class="card" href="#/shops"><h3>Shops by Town</h3><div class="mut">What each shop sells, gold and Fame prices</div></a>
   <a class="card" href="#/units/pet"><h3>Pets &amp; Familiars</h3><div class="mut">${c('pet').toLocaleString()} pet / familiar units</div></a>
   <a class="card" href="#/recipes"><h3>Combine Recipes</h3><div class="mut">${(misc.recipes || []).length.toLocaleString()} recipes (-combine)</div></a>
   <a class="card" href="#/digimon"><h3>Digimon Evolution</h3><div class="mut">${(misc.digi || []).length} evolution steps</div></a>
   <a class="card" href="#/abilities"><h3>Abilities</h3><div class="mut">${abils.length.toLocaleString()} skills and auras</div></a>
   <a class="card" href="#/map"><h3>World Map</h3><div class="mut">Monsters, NPCs, towns and portals</div></a>
   <a class="card" href="#/commands"><h3>Chat Commands</h3><div class="mut">Everything you can type in chat</div></a>
   <a class="card" href="#/texts"><h3>Text Archive</h3><div class="mut">Every NPC line, quest text and system message</div></a>
  </div>`;
  const go = () => location.hash = '#/search?q=' + encodeURIComponent($('#hs').value);
  $('#hb').onclick = go; $('#hs').onkeydown = e => { if (e.key === 'Enter') go(); };
};
R.guide = async (slug) => {
  const g = GUIDES.find(x => x.s === slug) || GUIDES[0];
  setTitle(g.t);
  await DB();
  const html = await fetch('guide/' + g.s + '.html').then(r => r.ok ? r.text() : '<h1>Missing page</h1>');
  main().innerHTML = `<div class="flex"><article class="guide" style="flex:1;min-width:300px">${html}</article>
   <aside class="card toc" style="width:260px"><b>Guide</b>${GUIDES.map(x => `<div><a href="#/guide/${x.s}" ${x.s === g.s ? 'style="color:#fff;font-weight:700"' : ''}>${x.t}</a></div>`).join('')}</aside></div>`;
  main().querySelectorAll('[data-u],[data-i],[data-a]').forEach(e => {
    const k = e.dataset.u ? 'u' : e.dataset.i ? 'i' : 'a'; e.outerHTML = link(k, e.dataset[k]);
  });
  for (const e of main().querySelectorAll('[data-widget]')) if (WIDGETS[e.dataset.widget]) await WIDGETS[e.dataset.widget](e);
};
R.items = async () => {
  setTitle('Items');
  const { items } = await DB();
  const rows = items.filter(x => x.n);
  const srcKind = x => x.src.some(s => s.t === 'drop') ? 'Drop' : x.mk.length ? 'Recipe' : idx.inBox.has(x.id) ? 'Box' : x.src.length ? 'Reward' : x.so.length ? 'Shop' : 'None found';
  listView({
    title: 'Items', rows,
    intro: `<p class="mut">All items in the map. Open an item to see where it drops, which box contains it, which recipe makes it and what it is used for.</p>`,
    filters: [{ k: 'g', label: 'Grade', opts: uniq(rows.map(x => x.g)), get: x => x.g }, { k: 't', label: 'Type', opts: uniq(rows.map(x => x.t)), get: x => x.t },
      { k: 'h', label: 'Main source', opts: ['Drop', 'Recipe', 'Box', 'Reward', 'Shop', 'None found'], get: srcKind }],
    searchText: x => x.n + ' ' + x.id + ' ' + plain(x.tip),
    cols: [
      { k: 'n', h: 'Item', v: x => plain(x.n).toLowerCase(), r: x => `<a class="nm" href="#/item/${x.id}">${icon(x.ic)}<span>${wc3(x.n)}</span></a>` },
      { k: 'g', h: 'Grade', v: x => x.g, r: x => esc(x.g) }, { k: 't', h: 'Type', v: x => x.t, r: x => esc(x.t) },
      { k: 'e', h: 'Effect', r: x => `<span class="small">${wc3((x.tip.split(/\[ ?Item Effect ?\] ?: ?(?:\|r)?/)[1] || '').slice(0, 220))}</span>` },
      { k: 's', h: 'Sources', v: x => x.src.length + x.mk.length, r: x => `${x.src.some(s => s.t === 'drop') ? '<span class="pill">drop</span>' : ''}${idx.inBox.has(x.id) ? '<span class="pill">box</span>' : ''}${x.mk.length ? '<span class="pill">recipe</span>' : ''}${x.src.some(s => s.t === 'reward') ? '<span class="pill">reward</span>' : ''}${x.so.length ? '<span class="pill">shop</span>' : ''}` },
    ]
  });
};
function srcBlock(s) {
  if (s.t === 'drop') return `<div class="src drop"><b>Drop</b> from ${link('u', s.u)} — ${chance(s.n)} <span class="mut small">· ${esc(s.f)}</span>${condList(s.c)}</div>`;
  return `<div class="src"><b>${esc(s.f)}</b>${s.ch != null ? ` — ${pct(s.ch)}` : ''}${condList(s.c)}</div>`;
}
const recipeLine = r => `<div class="src">${Object.entries(r.ing).map(([i, n]) => `${n > 1 ? n + '× ' : ''}${link('i', i)}`).join(' <span class="arrow">+</span> ')} <span class="arrow">→</span> ${link('i', r.result)}</div>`;
R.item = async (id) => {
  const { misc } = await DB(); const x = idx.I.get(id);
  if (!x) return main().innerHTML = '<h1>Not found</h1>';
  setTitle(x.n);
  const drops = x.src.filter(s => s.t === 'drop').sort((a, b) => (a.n || 1e9) - (b.n || 1e9));
  const rew = x.src.filter(s => s.t !== 'drop' && !/Using an item/.test(s.f));
  const box = idx.B.get(id), inBox = idx.inBox.get(id) || [];
  main().innerHTML = `<div class="detail"><div>
   <h1 class="nm">${icon(x.ic, 'lg')} <span>${wc3(x.n)}</span></h1>
   <div>${x.g ? `<span class="pill">${esc(x.g)}</span>` : ''}${x.t ? `<span class="pill">${esc(x.t)}</span>` : ''}<span class="pill">ID ${x.id}</span></div>
   <div class="tip">${wc3(x.tip)}</div>${x.d ? `<div class="tip">${wc3(x.d)}</div>` : ''}
   ${box ? `<h2>Contents (on use)</h2>${boxContents(box)}` : ''}
   <h2>How to obtain</h2>
   ${box && box.src.length ? `<h3>Boss rewards</h3>${boxSources(box)}` : ''}
   ${drops.length ? `<h3>Dropped by</h3>${drops.map(srcBlock).join('')}<p class="mut small">Base chances from the script. Luck, sponsor rank and drop-rate bonuses raise them; rare drops (1 in 500+) also have a pity counter.</p>` : ''}
   ${inBox.length ? `<h3>Found in boxes</h3>${inBox.map(b => `<div class="src box">${link('i', b.box)} — ${pct(b.p)}</div>`).join('')}` : ''}
   ${x.mk.length ? `<h3>Combine recipe</h3>${x.mk.map(k => recipeLine(misc.recipes[k])).join('')}<p class="mut small">Carry all ingredients and type <code>-combine</code>.</p>` : ''}
   ${!box && rew.length ? `<h3>Rewards &amp; events</h3>${rew.map(srcBlock).join('')}` : ''}
   ${x.so.length ? `<h3>Sold by</h3>${x.so.map(u => `<div>${link('u', u)} <span class="mut small">${esc(idx.U.get(u)?.wh || '')}</span></div>`).join('')}` : ''}
   ${!drops.length && !x.mk.length && !rew.length && !x.so.length && !inBox.length && !(box && box.src.length) ? '<p class="mut">No source found in the script (may be a system item, sponsor reward or unused).</p>' : ''}
   ${x.us.length ? `<h2>Used in recipes (${x.us.length})</h2>${x.us.map(k => recipeLine(misc.recipes[k])).join('')}` : ''}
  </div><aside><div class="card"><div class="kv"><b>Item ID</b><span>${x.id}</span><b>Class</b><span>${esc(x.cls)}</span><b>Gold price</b><span>${fmt(x.gold)}</span>${x.fc ? `<b>Fame price</b><span>${fmt(x.fc)}</span>` : ''}${x.uses ? `<b>Charges</b><span>${x.uses}</span>` : ''}</div>
   ${x.ab.length ? `<h3>Abilities</h3>${x.ab.map(a => idx.A.get(a) ? `<div>${link('a', a)}</div>` : '').join('')}` : ''}</div></aside></div>`;
};
R.boxes = async () => {
  setTitle('Boxes');
  const { boxes } = await DB();
  const kind = b => /Box of Time/i.test(plain(idx.I.get(b.id)?.n)) ? 'Box of Time' : /Jewel Box/i.test(plain(idx.I.get(b.id)?.n)) ? 'Jewel Box' : 'Other';
  const tab = qs().get('k') || 'Box of Time';
  const list = boxes.filter(b => kind(b) === tab).sort((a, b) => plain(idx.I.get(a.id)?.n).localeCompare(plain(idx.I.get(b.id)?.n)));
  main().innerHTML = `<h1>Boxes</h1>
   <p class="mut">Contents are read from each item's "on use" code; chances are per use. Who drops each box comes from the boss reward code. See the <a href="#/guide/boxes">Box guide</a> for how World / Hell Mode rewards work.</p>
   <div class="tabs">${['Box of Time', 'Jewel Box', 'Other'].map(k => `<a href="#/boxes?k=${encodeURIComponent(k)}" class="${k === tab ? 'on' : ''}">${k} (${boxes.filter(b => kind(b) === k).length})</a>`).join('')}</div>
   <div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(420px,1fr))">${list.map(b => `<div class="card"><h3>${link('i', b.id, true, '')}</h3>
     <div class="res-h">Dropped by</div>${boxSources(b)}<div class="res-h">Contents</div>${boxContents(b)}</div>`).join('')}</div>`;
};
const CAT = { hero: 'Heroes', monster: 'Monsters', boss: 'Bosses', pet: 'Pets & Familiars', npc: 'NPCs & Shops', other: 'Other units (summons, dummies…)' };
R.units = async (cat = 'monster') => {
  setTitle(CAT[cat]);
  const { units } = await DB();
  const rows = units.filter(u => u.c === cat);
  const tabs = `<div class="tabs">${Object.entries(CAT).map(([k, v]) => `<a href="#/units/${k}" class="${k === cat ? 'on' : ''}">${v}</a>`).join('')}</div>`;
  const cols = [{ k: 'n', h: 'Name', v: x => plain(x.n).toLowerCase(), r: x => `<a class="nm" href="#/unit/${x.id}">${icon(x.ic)}<span>${wc3(x.n)}</span></a>${x.pn ? ` <span class="mut small">${esc(x.pn)}</span>` : ''}` },
    { k: 'lv', h: 'Level', v: x => x.lv, r: x => fmt(x.lv) }, { k: 'hp', h: 'HP', v: x => x.hp, r: x => fmt(x.hp) }, { k: 'ar', h: 'Armor', v: x => x.ar, r: x => fmt(x.ar) },
    { k: 'dm', h: 'Damage', v: x => x.dm[1], r: x => fmt(x.dm[0]) + '–' + fmt(x.dm[1]) }];
  if (cat === 'hero' || cat === 'pet') cols.splice(1, 0, { k: 'cls', h: 'Class', v: x => x.cls, r: x => esc(x.cls) }), cols.push({ k: 'ob', h: 'Job change', v: x => x.ob.length, r: x => x.ob.length ? `<span class="pill">${x.ob.length} route${x.ob.length > 1 ? 's' : ''}</span>` : '' });
  if (cat === 'monster' || cat === 'boss' || cat === 'npc') cols.push({ k: 'wh', h: 'Where', v: x => x.wh || '', r: x => `<span class="small">${esc(x.wh || '')}</span>` });
  if (cat === 'monster' || cat === 'boss') cols.push({ k: 'dr', h: 'Drops', v: x => x.dr.length, r: x => x.dr.length ? `<span class="pill">${x.dr.length}</span>` : '' });
  if (cat === 'npc') cols.push({ k: 'se', h: 'Sells', v: x => x.se.length, r: x => x.se.length ? `<span class="pill">${x.se.length} items</span>` : '' });
  listView({ title: CAT[cat], intro: tabs, rows, cols, defaultSort: cat === 'hero' ? 'cls' : 'lv',
    filters: (cat === 'hero' || cat === 'pet') ? [{ k: 'c', label: 'Class', opts: uniq(rows.map(x => x.cls)), get: x => x.cls }] : [],
    searchText: x => x.n + ' ' + x.id + ' ' + x.pn + ' ' + (x.wh || '') + ' ' + plain(x.tip) });
};
R.unit = async (id) => {
  await DB(); const x = idx.U.get(id);
  if (!x) return main().innerHTML = '<h1>Not found</h1>';
  setTitle(x.n);
  const gains = await load('gains');
  const drops = x.dr.slice().sort((a, b) => (a.n || 1e9) - (b.n || 1e9));
  const df = idx.digiFrom.get(id) || [], dt = idx.digiTo.get(id) || [];
  const myGains = gains.filter(g => g.s && g.s[1] === id);
  const isH = /^[A-Z]/.test(id);
  main().innerHTML = `<div class="detail"><div>
   <h1 class="nm">${icon(x.ic, 'lg')} <span>${wc3(x.n)}</span></h1>
   <div><span class="pill">${CAT[x.c] || x.c}</span>${x.cls ? `<span class="pill">${esc(x.cls)}</span>` : ''}${x.pn ? `<span class="pill">${esc(x.pn)}</span>` : ''}${x.wh ? `<span class="pill">at ${esc(x.wh)}</span>` : ''}<span class="pill">ID ${x.id}</span></div>
   ${x.tip ? `<div class="tip">${wc3(x.tip)}</div>` : ''}
   ${x.ob.length ? `<h2>How to get this hero</h2>${x.ob.map(o => `<div class="src"><b>${esc(o.f)}</b>${condList(o.c)}</div>`).join('')}<p class="mut small">Conditions are read from the script. "Fame" is the wood resource.</p>` : ''}
   ${x.nx && x.nx.length ? `<h2>Next job changes</h2><div class="cls-row">${x.nx.map(i => `<span class="chip">${link('u', i)}</span>`).join('')}</div>` : ''}
   ${dt.length || df.length ? `<h2>Digimon evolution</h2>${dt.map(d => `<div class="src">${link('u', d.frm)} <span class="arrow">→</span> <b>this</b> <span class="mut small">(Digivice Lv ${d.lv}, threshold ${fmt(d.mana)})</span></div>`).join('')}${df.map(d => `<div class="src"><b>this</b> <span class="arrow">→</span> ${link('u', d.to)} <span class="mut small">(Digivice Lv ${d.lv}, threshold ${fmt(d.mana)})</span></div>`).join('')}<p class="mut small">Use <code>-digievolve</code>.</p>` : ''}
   ${drops.length ? `<h2>Drops (${drops.length})</h2><table><thead><tr><th>Item</th><th>Base chance</th><th>Conditions</th></tr></thead><tbody>${drops.map(d => `<tr><td>${link('i', d.i)}</td><td>${chance(d.n)}</td><td class="cond">${d.c.map(tokens).join('<br>')}</td></tr>`).join('')}</tbody></table>` : ''}
   ${(idx.rew.get(id) || []).length ? `<h2>Boss rewards</h2><p class="mut small">Rolled for each player hero in the boss zone; sent to your storage zone.</p><table><thead><tr><th>Item</th><th>Chance</th><th>Needs</th></tr></thead><tbody>${idx.rew.get(id).map(r => `<tr><td>${link('i', r.i)}${idx.B.has(r.i) ? ' <a class="pill" href="#/item/' + r.i + '">box contents</a>' : ''}</td><td>${pct(r.ch)}</td><td class="cond">${r.c.map(tokens).join('<br>')}</td></tr>`).join('')}</tbody></table>` : ''}
   ${myGains.length ? `<h2>Killing it gives</h2>${myGains.map(g => `<div class="src">${pct(g.p)} <b>${esc(g.a)}</b> ${esc(g.cat === 'Base stat' ? 'base ' + g.st : g.r)}${g.lo != null || g.hi != null ? ` <span class="pill">works ${g.lo != null ? 'from ' + fmt(g.lo) : ''} ${g.hi != null ? 'up to ' + fmt(g.hi) : ''}</span>` : ''}${condList(g.c.filter(c => !c.includes(id)))}</div>`).join('')}` : ''}
   ${x.se.length ? `<h2>Sells / makes</h2><div class="cls-row">${x.se.map(i => `<span class="chip">${link('i', i)}${idx.I.get(i) ? ` <span class="mut small">${fmt(idx.I.get(i).gold)}g${idx.I.get(i).fc ? ' · ' + fmt(idx.I.get(i).fc) + ' Fame' : ''}</span>` : ''}</span>`).join('')}</div>` : ''}
   ${x.su.length ? `<h2>Sells units</h2><div class="cls-row">${x.su.map(i => `<span class="chip">${link('u', i)}</span>`).join('')}</div>` : ''}
   ${x.ab.length ? `<h2>Abilities</h2>${x.ab.map(a => { const A = idx.A.get(a); return A ? `<div class="src">${link('a', a)}<div class="small">${wc3(A.ub || A.tip)}</div></div>` : ''; }).join('')}` : ''}
  </div><aside><div class="card"><div class="kv">
   <b>Level</b><span>${fmt(x.lv)}</span><b>HP</b><span>${fmt(x.hp)}</span><b>Mana</b><span>${fmt(x.mp)}</span><b>Armor</b><span>${fmt(x.ar)}</span>
   <b>Damage</b><span>${fmt(x.dm[0])}–${fmt(x.dm[1])}</span><b>Attack cooldown</b><span>${fmt(x.cd)} s</span><b>Range</b><span>${fmt(x.rg)}</span><b>Move speed</b><span>${fmt(x.sp)}</span>
   ${isH ? `<b>STR / AGI / INT</b><span>${fmt(x.at[0])} / ${fmt(x.at[1])} / ${fmt(x.at[2])}</span><b>Per level</b><span>${fmt(x.at[3])} / ${fmt(x.at[4])} / ${fmt(x.at[5])}</span><b>Primary</b><span>${esc(x.at[6])}</span><b>Class id</b><span>${x.pv}</span>` : ''}
   </div></div>
   ${x.sw.length ? `<div class="card" style="margin-top:12px"><b>Placed on the map (${x.sw.length})</b><div class="mapwrap small" style="margin-top:8px">${mapDots(x.sw.map(p => [p[0], p[1]]), x.c === 'boss' ? 'b' : '')}</div><a class="small" href="#/map?u=${x.id}">Open on the big map</a></div>` : ''}
  </aside></div>`;
};
R.abilities = async () => {
  setTitle('Abilities');
  const { abils } = await DB();
  listView({ title: 'Abilities', rows: abils, intro: '<p class="mut">Every custom ability, aura and passive. Open one to see which heroes, monsters or items have it.</p>',
    searchText: x => x.n + ' ' + x.id + ' ' + plain(x.ub),
    cols: [{ k: 'n', h: 'Ability', v: x => plain(x.n).toLowerCase(), r: x => `<a class="nm" href="#/ability/${x.id}">${icon(x.ic)}<span>${wc3(x.n)}</span></a>` },
      { k: 'lv', h: 'Levels', v: x => x.lv, r: x => x.lv }, { k: 'cd', h: 'Cooldown', v: x => x.cd, r: x => x.cd ? fmt(x.cd) + ' s' : '' },
      { k: 'ub', h: 'Description', r: x => `<span class="small">${wc3((x.ub || x.tip).slice(0, 260))}</span>` }] });
};
R.ability = async (id) => {
  await DB(); const x = idx.A.get(id);
  if (!x) return main().innerHTML = '<h1>Not found</h1>';
  setTitle(x.n);
  const users = idx.abUsers.get(id) || [];
  main().innerHTML = `<h1 class="nm">${icon(x.ic, 'lg')} <span>${wc3(x.n)}</span></h1><div><span class="pill">ID ${x.id}</span><span class="pill">base ${esc(x.code)}</span><span class="pill">${x.lv} level(s)</span>${x.cd ? `<span class="pill">cooldown ${fmt(x.cd)} s</span>` : ''}${x.mp ? `<span class="pill">mana ${fmt(x.mp)}</span>` : ''}</div>
   ${x.tip ? `<div class="tip">${wc3(x.tip)}</div>` : ''}<div class="tip">${wc3(x.ub)}</div>${x.ul ? `<h3>Last level</h3><div class="tip">${wc3(x.ul)}</div>` : ''}
   ${users.length ? `<h2>Used by</h2><div class="cls-row">${users.map(u => `<span class="chip">${link(idx.U.has(u) ? 'u' : 'i', u)}</span>`).join('')}</div>` : ''}`;
};
R.recipes = async () => {
  setTitle('Combine Recipes');
  const { misc } = await DB();
  listView({ title: 'Combine Recipes', rows: misc.recipes.map((r, k) => ({ ...r, k })),
    intro: '<p class="mut">Carry every ingredient and type <code>-combine</code>. Hidden combinations are included — this list is taken from the script, not the in-game recipe items.</p>',
    searchText: x => plain(idx.I.get(x.result)?.n) + ' ' + Object.keys(x.ing).map(i => plain(idx.I.get(i)?.n)).join(' '),
    cols: [{ k: 'r', h: 'Result', v: x => plain(idx.I.get(x.result)?.n).toLowerCase(), r: x => link('i', x.result, true, '') },
      { k: 'i', h: 'Ingredients', r: x => Object.entries(x.ing).map(([i, n]) => `${n > 1 ? n + '× ' : ''}${link('i', i)}`).join('<br>') },
      { k: 'g', h: 'Result grade', v: x => idx.I.get(x.result)?.g || '', r: x => esc(idx.I.get(x.result)?.g || '') }] });
};
R.classes = async () => {
  setTitle('Job Classes');
  const { units } = await DB();
  const by = {}; units.filter(u => u.c === 'hero').forEach(h => (by[h.cls || 'Other'] ||= []).push(h));
  const order = Object.keys(by).sort((a, b) => by[a][0].pv - by[b][0].pv);
  main().innerHTML = `<h1>Job Classes</h1><p class="mut">Heroes grouped by class. <b>★</b> = a job-change route was found in the script; open the hero for the requirements. See also the <a href="#/guide/classes">Job Change guide</a>.</p>
   ${order.map(c => `<h2>${esc(c)} <span class="mut small">(${by[c].length})</span></h2><div class="cls-row">${by[c].sort((a, b) => a.lv - b.lv || plain(a.n).localeCompare(plain(b.n))).map(h => `<a class="chip" href="#/unit/${h.id}">${icon(h.ic, 'sm')}${wc3(h.n)}${h.ob.length ? ' <span style="color:#ffcc4d">★</span>' : ''}</a>`).join('')}</div>`).join('')}`;
};
R.digimon = async () => {
  setTitle('Digimon Evolution');
  const { misc } = await DB();
  const lines = {}; (misc.digi || []).forEach(d => (lines[d.line] ||= []).push(d));
  main().innerHTML = `<h1>Digimon Evolution</h1><p class="mut">Evolution steps registered by the script (<code>-digievolve</code>). Each step needs a Digivice of at least the listed level; the threshold is the hero's mana/Data value the script checks.</p>
  ${Object.keys(lines).sort((a, b) => a - b).map(l => `<h2>Line ${l - 100}</h2>${lines[l].map(d => `<div class="src">${link('u', d.frm)} <span class="arrow">→</span> ${link('u', d.to)} <span class="mut small">· Digivice Lv ${d.lv} · threshold ${fmt(d.mana)}</span></div>`).join('')}`).join('')}`;
};
R.bosses = async () => {
  setTitle('Bosses');
  const { misc, units } = await DB();
  main().innerHTML = `<h1>Bosses</h1>
  <p class="mut">Rewards of Act bosses, raid bosses and World/Hell bosses are sent to your <b>start location (storage zone)</b>. Open a boss for its full drop table and location. World-boss boxes are listed on the <a href="#/boxes">Boxes</a> page.</p>
  <h2>Act bosses</h2><div data-widget="acts"></div>
  <h2>Dimension, World &amp; Hell Mode bosses</h2><p class="mut small">Your Fame must be at least the listed value or you get no reward.</p><div data-widget="raids"></div>
  <h2>All boss-type units</h2><div class="cls-row">${units.filter(u => u.c === 'boss').sort((a, b) => a.lv - b.lv).map(u => `<a class="chip" href="#/unit/${u.id}">${icon(u.ic, 'sm')}${wc3(u.n)}</a>`).join('')}</div>`;
  for (const e of main().querySelectorAll('[data-widget]')) await WIDGETS[e.dataset.widget](e);
};
R.droptable = async () => {
  setTitle('Drop Table by Area');
  const { units } = await DB();
  const mons = units.filter(u => (u.c === 'monster' || u.c === 'boss') && u.dr.length);
  const area = u => (u.wh || 'Not pre-placed (spawned by triggers)').replace(/^(just |far )?(north|south|east|west|north-east|north-west|south-east|south-west) of |^in /, '');
  const groups = {}; mons.forEach(u => (groups[area(u)] ||= []).push(u));
  const order = Object.keys(groups).sort((a, b) => Math.min(...groups[a].map(u => u.lv)) - Math.min(...groups[b].map(u => u.lv)));
  main().innerHTML = `<h1>Drop Table by Area</h1><p class="mut">Monsters with drops, grouped by the nearest town and sorted by level (easiest areas first). Chances are base chances.</p>
   <div class="filters"><input type="search" id="dq" placeholder="Filter monster or item…" style="min-width:280px"></div><div id="dt"></div>`;
  function draw() {
    const t = $('#dq').value.toLowerCase();
    $('#dt').innerHTML = order.map(a => {
      const list = groups[a].filter(u => !t || plain(u.n).toLowerCase().includes(t) || u.dr.some(d => plain(idx.I.get(d.i)?.n).toLowerCase().includes(t))).sort((x, y) => x.lv - y.lv);
      if (!list.length) return '';
      return `<details class="card" style="margin:10px 0" ${t ? 'open' : ''}><summary><b>${esc(a)}</b> <span class="mut small">${list.length} monsters · Lv ${fmt(list[0].lv)}–${fmt(list[list.length - 1].lv)}</span></summary>
        <table><thead><tr><th>Monster</th><th>Where</th><th>Drops</th></tr></thead><tbody>${list.map(u => `<tr><td>${link('u', u.id)} <span class="mut small">Lv ${fmt(u.lv)}</span></td><td class="small">${esc(u.wh || '')}</td><td class="small">${u.dr.slice().sort((a, b) => (a.n || 1e9) - (b.n || 1e9)).map(d => `${link('i', d.i)} ${chance(d.n)}${d.c.length ? ` <span class="mut">(${d.c.map(tokens).join('; ')})</span>` : ''}`).join('<br>')}</td></tr>`).join('')}</tbody></table></details>`;
    }).join('');
  }
  let tm; $('#dq').oninput = () => { clearTimeout(tm); tm = setTimeout(draw, 200); }; draw();
};
R.shops = async () => {
  setTitle('Shops by Town');
  const { units } = await DB();
  const shops = units.filter(u => u.se.length || u.su.length);
  const area = u => (u.wh || 'Not pre-placed').replace(/^(just |far )?[a-z-]+ of |^in /, '');
  const groups = {}; shops.forEach(u => (groups[area(u)] ||= []).push(u));
  main().innerHTML = `<h1>Shops by Town</h1><p class="mut">Every shop / NPC that sells items or units, grouped by the nearest town. Prices are gold; a Fame price means the item also costs Fame.</p>
   ${Object.keys(groups).sort().map(a => `<h2>${esc(a)}</h2>${groups[a].map(u => `<details class="card" style="margin:8px 0"><summary>${link('u', u.id)} <span class="mut small">${esc(u.wh || '')} · ${u.se.length} items</span></summary>
     <table><tbody>${u.se.map(i => { const it = idx.I.get(i); return `<tr><td>${link('i', i)}</td><td>${it ? fmt(it.gold) + ' gold' : ''}</td><td>${it && it.fc ? fmt(it.fc) + ' Fame' : ''}</td><td class="small mut">${it ? esc(it.g) : ''}</td></tr>`; }).join('')}
     ${u.su.map(i => `<tr><td>${link('u', i)}</td><td colspan="3" class="mut small">unit</td></tr>`).join('')}</tbody></table></details>`).join('')}`).join('')}`;
};
const FARM = { fame: ['Fame', g => g.cat === 'Fame'], class: ['Class Points', g => g.cat === 'Class points'], stats: ['Base Stats', g => g.cat === 'Base stat'], goldbars: ['Gold Bars', g => g.cat === 'Gold Bars'], season: ['Season Points', g => g.cat === 'Season Points'] };
R.farm = async (k = 'fame') => {
  const [title, pred] = FARM[k] || FARM.fame;
  setTitle(title + ' sources');
  await DB(); const gains = (await load('gains')).filter(pred);
  const subj = g => g.s ? link(g.s[0], g.s[1]) : `<span class="mut">${esc(g.f)}</span>`;
  const tabs = `<div class="tabs">${Object.entries(FARM).map(([kk, v]) => `<a href="#/farm/${kk}" class="${kk === k ? 'on' : ''}">${v[0]}</a>`).join('')}</div>`;
  listView({
    title: title + ' sources', rows: gains, pageSize: 150, defaultSort: 'hi',
    intro: tabs + `<p class="mut">Every place the script raises ${title}. <b>Works from / Up to</b> are the values of the same resource the code checks — the source only pays out while you are in that range. See the <a href="#/guide/farming">farming guide</a>.</p>`,
    filters: [{ k: 'ev', label: 'How', opts: uniq(gains.flatMap(g => g.ev)), get: g => g.ev.join(', ') }, ...(k === 'class' ? [{ k: 'r', label: 'Class', opts: uniq(gains.map(g => g.r)), get: g => g.r }] : [])],
    searchText: g => [g.r, g.f, g.wh, g.s ? plain((g.s[0] === 'u' ? idx.U : idx.I).get(g.s[1])?.n) : '', ...g.c].join(' '),
    cols: [
      { k: 'lo', h: 'Works from', v: g => g.lo ?? 0, r: g => g.lo != null && g.lo === g.hi ? `exactly ${fmt(g.lo)}` : g.lo != null ? fmt(g.lo) : '0' },
      { k: 'hi', h: 'Up to', v: g => g.hi ?? 9e15, r: g => g.lo != null && g.lo === g.hi ? '' : g.hi != null ? fmt(g.hi) : '<span class="mut">no limit</span>' },
      { k: 'how', h: 'How', v: g => g.ev.join(), r: g => `<span class="small">${esc(g.ev.join(' / ') || 'Script')}</span><br>${subj(g)}` },
      { k: 'a', h: 'Gives', v: g => parseFloat(g.a) || 0, r: g => `<b>${esc(g.a)}</b> ${k === 'stats' ? esc(g.st) : ''}${k === 'class' ? `<div class="mut small">${esc(g.r)}</div>` : ''}` },
      { k: 'p', h: 'Chance', v: g => g.p, r: g => pct(g.p) },
      { k: 'c', h: 'Other needs', r: g => condList(g.c.filter(c => !(g.s && c.includes(g.s[1])))) },
      { k: 'wh', h: 'Where', v: g => g.wh, r: g => `<span class="small">${esc(g.wh)}</span>` },
    ]
  });
};
R.portals = async () => {
  setTitle('Portals & Dungeons');
  await DB(); const P = await load('portals');
  const card = p => `<div class="card" style="margin:10px 0"><h3 style="margin:0">${esc(p.n)}</h3><div class="mut small">${esc(p.at)}</div>
    ${p.req.length ? `<div class="res-h">Always required</div>${condList(p.req)}` : ''}
    ${p.routes.map(r => `<div class="src">${r.c.length ? condList(r.c) : '<span class="mut small">No requirement</span>'} <span class="arrow">→</span> ${esc(r.to)}${r.inside.length ? `<div class="small">Inside: ${r.inside.map(u => link('u', u)).join(', ')}</div>` : ''}</div>`).join('')}
    ${p.msgs.length ? `<details><summary class="small">What the game says when you can't enter</summary>${p.msgs.map(m => `<div class="tip small">${wc3(m.t)}${m.c.length ? `<div class="mut">when: ${m.c.map(tokens).join(' · ')}</div>` : ''}</div>`).join('')}</details>` : ''}</div>`;
  const gated = P.filter(p => !p.simple), simple = P.filter(p => p.simple);
  main().innerHTML = `<h1>Portals &amp; Dungeons</h1><p class="mut">Every walk-in entrance in the map. "Normal Realm / Demigod Realm" lines show requirements that differ per realm; "Carrying" means the item must be in your hero's inventory. See the <a href="#/guide/portals">portal guide</a>.</p>
   <div class="filters"><input type="search" id="pq" placeholder="Filter portals, items, places…" style="min-width:280px"></div>
   <div id="pl"></div><h2>Simple exits and passages (${simple.length})</h2><details><summary>Show</summary><div class="grid">${simple.map(p => `<div class="card small"><b>${esc(p.n)}</b><div class="mut">${esc(p.at)} → ${esc(p.routes[0]?.to || '')}</div></div>`).join('')}</div></details>`;
  const draw = () => { const t = $('#pq').value.toLowerCase(); $('#pl').innerHTML = gated.filter(p => !t || JSON.stringify(p).toLowerCase().includes(t) || p.routes.some(r => r.c.some(c => (c.match(/\{[ui]:\w{4}\}/g) || []).some(tk => plain((tk[1] === 'u' ? idx.U : idx.I).get(tk.slice(3, 7))?.n).toLowerCase().includes(t))))).map(card).join(''); };
  $('#pq').oninput = draw; draw();
};
R.nosource = async () => {
  setTitle('No Known Source');
  const { items, units, boxes } = await DB();
  const heroes = units.filter(u => u.c === 'hero' && !u.ob.length && u.id !== 'H07E');
  const its = items.filter(i => !i.src.length && !i.mk.length && !i.so.length && !idx.inBox.has(i.id) && !idx.B.has(i.id) && /\[/.test(i.tip));
  main().innerHTML = `<h1>No Known Source</h1><div class="warn">These exist in the map's data, but the toolkit found no drop, recipe, shop, box, quest or job change that gives them. Most are reachable some other way (skins, saves from older versions, sponsor/event rewards, admin tools) or are unused leftovers. Treat this as "not found automatically", not "impossible".</div>
   <h2>Heroes without a found route (${heroes.length})</h2><div class="cls-row">${heroes.map(u => `<a class="chip" href="#/unit/${u.id}">${icon(u.ic, 'sm')}${wc3(u.n)}</a>`).join('')}</div>
   <h2>Items without a found source (${its.length})</h2><div class="cls-row">${its.map(i => `<a class="chip" href="#/item/${i.id}">${icon(i.ic, 'sm')}${wc3(i.n)}</a>`).join('')}</div>`;
};
R.map = async () => {
  setTitle('World Map');
  const { units } = await DB();
  const towns = await load('towns'), portals = await load('portals');
  const sel = qs().get('u');
  const placed = units.filter(u => u.sw.length && (u.c === 'monster' || u.c === 'boss' || u.c === 'npc'));
  main().innerHTML = `<h1>World Map</h1><div class="flex"><div class="mapwrap" id="mw" style="flex:1;min-width:300px"></div>
   <div class="card" style="width:330px"><input type="search" id="mf" placeholder="Find a monster / NPC…" style="width:100%"><div class="filters"><label><input type="checkbox" id="cm" checked> Monsters</label><label><input type="checkbox" id="cb" checked> Bosses</label><label><input type="checkbox" id="cn"> NPCs</label><label><input type="checkbox" id="ct" checked> Towns</label><label><input type="checkbox" id="cp"> Portals</label></div><div id="ml" style="max-height:640px;overflow:auto"></div></div></div>
   <p class="mut small">Blue = towns, yellow = bosses, pink = monsters/NPCs, green = portal entrances. Click a dot to open it.</p>`;
  function draw() {
    const t = $('#mf').value.toLowerCase();
    const show = placed.filter(u => (sel ? u.id === sel : true) && (!t || plain(u.n).toLowerCase().includes(t)) && ((u.c === 'monster' && $('#cm').checked) || (u.c === 'boss' && $('#cb').checked) || (u.c === 'npc' && $('#cn').checked) || sel));
    $('#mw').innerHTML = show.map(u => mapDots(u.sw.map(p => [p[0], p[1], u.id]), u.c === 'boss' ? 'b' : '')).join('')
      + ($('#cp').checked ? mapDots(portals.filter(p => p.xy && !p.simple).map(p => [p.xy[0], p.xy[1], null, p.n]), 'p') : '')
      + ($('#ct').checked ? mapDots(towns.map(tw => [tw.x, tw.y, null, tw.name]), 't') : '');
    $('#ml').innerHTML = show.slice(0, 300).map(u => `<div><a class="nm" href="#/map?u=${u.id}">${icon(u.ic, 'sm')}${wc3(u.n)}</a> <span class="mut small">×${u.sw.length}</span></div>`).join('') + (sel ? `<p><a href="#/map">Show all</a> · <a href="#/unit/${sel}">Open unit</a></p>` : '');
  }
  ['mf', 'cm', 'cb', 'cn', 'ct', 'cp'].forEach(i => $('#' + i).oninput = draw); draw();
};
R.commands = async () => {
  setTitle('Chat Commands');
  main().innerHTML = `<article class="guide">${await fetch('guide/commands.html').then(r => r.text())}</article>`;
};
R.texts = async () => {
  setTitle('Text Archive');
  const texts = await load('texts');
  listView({ title: 'Text Archive', rows: texts.map((t, k) => ({ t: t[0], s: t[1], k })), pageSize: 80,
    intro: '<p class="mut">Every English line used by the map script: NPC dialogue, quest hints, system messages and hidden-quest texts.</p>',
    filters: [{ k: 'sp', label: 'Speaker', opts: uniq(texts.map(t => t[1])), get: x => x.s }],
    searchText: x => plain(x.t),
    cols: [{ k: 's', h: 'Speaker', v: x => x.s, r: x => esc(x.s) }, { k: 't', h: 'Text', r: x => `<div class="small">${wc3(x.t)}</div>` }] });
};
R.changelog = async () => {
  setTitle('Changelog');
  const rel = await load('changelog');
  main().innerHTML = `<h1>Changelog</h1><p class="mut">Release notes of the English port (newest first). Notes are available up to 7.906 F13.</p>${rel.map((r, k) => `<details ${k === 0 ? 'open' : ''} class="card" style="margin:10px 0"><summary><b>${esc(r.v)}</b> <span class="mut">${esc(r.d)}</span></summary><div class="guide">${r.h}</div></details>`).join('')}`;
};
R.check = async () => {
  setTitle('Site check');
  main().innerHTML = '<h1>Site check</h1><p class="mut">Checking files…</p>';
  const head = async u => { try { const r = await fetch(u + (u.includes('?') ? '&' : '?') + 'v=' + BUILD, { cache: 'no-store' }); return r.ok; } catch { return false; } };
  const rows = [];
  for (const f of DATA_FILES) rows.push([`data/${f}.json`, await head(`data/${f}.json`)]);
  for (const f of ['css/style.css', 'js/app.js', 'js/guides.js', 'img/minimap.webp', 'img/noicon.svg']) rows.push([f, await head(f)]);
  for (const g of GUIDES) rows.push([`guide/${g.s}.html`, await head(`guide/${g.s}.html`)]);
  let iconOk = 0, iconBad = [], icons = [];
  try { icons = Object.values(await (await fetch('data/iconmap.json?v=' + BUILD)).json()); } catch { }
  const sample = icons.filter((_, i) => i % Math.max(1, Math.floor(icons.length / 60)) === 0).slice(0, 60);
  for (const ic of sample) (await head(`icons/${ic}.webp`)) ? iconOk++ : iconBad.push(ic);
  const info = await fetch('data/build_info.json?v=' + BUILD, { cache: 'no-store' }).then(r => r.json()).catch(() => null);
  const bad = rows.filter(r => !r[1]);
  main().innerHTML = `<h1>Site check</h1>
   <div class="${bad.length || iconBad.length ? 'warn' : 'note'}">${bad.length || iconBad.length ? `<b>${bad.length} file(s) missing${iconBad.length ? ` and ${iconBad.length} of ${sample.length} sampled icons missing` : ''}.</b> Upload the missing files (see the guide README) and reload.` : '<b>All checked files are present.</b> If something still looks old, hard-refresh with Ctrl+F5.'}</div>
   <div class="kv" style="max-width:600px;margin:12px 0"><b>Data version</b><span>${info ? esc(info.version) + ' (script ' + esc(info.dev_version) + ')' : '<span style="color:#ff6b6b">build_info.json missing</span>'}</span><b>Built</b><span>${info ? esc(info.built) : '—'}</span><b>Toolkit</b><span>${info ? esc(info.toolkit) : '—'}</span><b>Page code</b><span>${esc(BUILD)}</span><b>Icons sampled</b><span>${iconOk} / ${sample.length} found</span></div>
   <table><thead><tr><th>File</th><th>Status</th></tr></thead><tbody>${rows.map(r => `<tr><td><code>${r[0]}</code></td><td>${r[1] ? '<span style="color:#56e39f">OK</span>' : '<b style="color:#ff6b6b">MISSING</b>'}</td></tr>`).join('')}
   ${iconBad.slice(0, 20).map(i => `<tr><td><code>icons/${i}.webp</code></td><td><b style="color:#ff6b6b">MISSING</b></td></tr>`).join('')}</tbody></table>`;
};
R.search = async () => {
  const q = (qs().get('q') || '').trim().toLowerCase();
  setTitle('Search');
  const { items, units, abils } = await DB();
  const m = s => plain(s).toLowerCase().includes(q);
  const I = q ? items.filter(x => m(x.n)).slice(0, 60) : [], U = q ? units.filter(x => m(x.n) || m(x.pn)).slice(0, 60) : [], A = q ? abils.filter(x => m(x.n)).slice(0, 60) : [];
  const G = q ? GUIDES.filter(g => (g.t + ' ' + g.d).toLowerCase().includes(q)) : [];
  main().innerHTML = `<h1>Search</h1><div class="filters"><input type="search" id="sq" value="${esc(q)}" style="flex:1"><button class="b" id="sb">Search</button></div>
   ${G.length ? `<div class="res-h">Guide</div>${G.map(g => `<div><a href="#/guide/${g.s}">${g.t}</a></div>`).join('')}` : ''}
   <div class="res-h">Items (${I.length})</div><div class="cls-row">${I.map(x => `<span class="chip">${link('i', x.id)}</span>`).join('')}</div>
   <div class="res-h">Units (${U.length})</div><div class="cls-row">${U.map(x => `<span class="chip">${link('u', x.id)} <span class="mut small">${CAT[x.c] || ''}</span></span>`).join('')}</div>
   <div class="res-h">Abilities (${A.length})</div><div class="cls-row">${A.map(x => `<span class="chip">${link('a', x.id)}</span>`).join('')}</div>
   <p><a href="#/texts?q=${encodeURIComponent(q)}">Search “${esc(q)}” in the Text Archive →</a></p>`;
  const go = () => location.hash = '#/search?q=' + encodeURIComponent($('#sq').value);
  $('#sb').onclick = go; $('#sq').onkeydown = e => { if (e.key === 'Enter') go(); };
};

/* widgets usable inside guide pages: <div data-widget="name"></div> */
const WIDGETS = {
  async acts(el) { const { misc } = await DB(); el.innerHTML = `<table><thead><tr><th>Act</th><th>Normal Realm boss</th><th>Demigod Realm boss</th></tr></thead><tbody>${(misc.acts || []).map(a => `<tr><td>${a.act}</td><td>${a.normal.map(i => link('u', i)).join('<br>')}</td><td>${a.demigod.map(i => link('u', i)).join('<br>')}</td></tr>`).join('')}</tbody></table>`; },
  async raids(el) { const { misc } = await DB(); el.innerHTML = `<table><thead><tr><th>#</th><th>Boss</th><th>Fame needed</th></tr></thead><tbody>${(misc.raids || []).map(r => `<tr><td>${r.k}</td><td>${r.ids.map(i => link('u', i)).join('<br>')}</td><td>${r.fame ? fmt(r.fame) : '—'}</td></tr>`).join('')}</tbody></table>`; },
  async hidden(el) {
    const { units } = await DB();
    el.innerHTML = `<div class="cls-row">${units.filter(u => u.ob.some(o => /hidden|quest/i.test(o.f))).map(u => `<a class="chip" href="#/unit/${u.id}">${icon(u.ic, 'sm')}${wc3(u.n)}</a>`).join('')}</div>`;
  },
  async hiddentexts(el) {
    const texts = await load('texts');
    el.innerHTML = texts.filter(t => /Hidden (Quest|Job)|secret|hidden temple|forbidden/i.test(plain(t[0]))).map(t => `<div class="txt small">${wc3(t[0])}</div>`).join('');
  },
  async boxsummary(el) {
    const { boxes } = await DB();
    const rows = boxes.filter(b => /Box of Time|Jewel Box/.test(plain(idx.I.get(b.id)?.n)));
    el.innerHTML = `<table><thead><tr><th>Box</th><th>Dropped by</th><th>Possible contents</th></tr></thead><tbody>${rows.map(b => `<tr><td>${link('i', b.id)}</td><td class="small">${b.src.map(s => `${s.i ? 'in ' + link('i', s.i) : s.u.map(u => link('u', u)).join(' / ')} ${pct(s.p)}${s.fame ? ` <span class="mut">(${fmt(s.fame)} Fame)</span>` : ''}`).join('<br>')}</td><td class="small">${b.rolls.flatMap(r => r.out.map(o => `${pct(o.p)} ${o.give.map(giveHtml).join(' + ')}`)).join('<br>')}</td></tr>`).join('')}</tbody></table>`;
  },
};

/* ---------- router ---------- */
async function route() {
  const h = location.hash.replace(/^#\/?/, '').split('?')[0];
  const [p, a] = h.split('/');
  document.querySelectorAll('nav.main a').forEach(x => x.classList.toggle('on', x.getAttribute('href') === '#/' + h));
  main().innerHTML = '<div class="loading">Loading…</div>';
  try { await (R[p] || R[''])(a ? decodeURIComponent(a) : undefined); }
  catch (e) { console.error(e); main().innerHTML = `<h1>Error</h1><pre>${esc(e.stack || e)}</pre>`; }
  if (!location.hash.includes('?')) scrollTo(0, 0);
}
addEventListener('hashchange', route);
addEventListener('DOMContentLoaded', async () => {
  $('#gs').onkeydown = e => { if (e.key === 'Enter') location.hash = '#/search?q=' + encodeURIComponent(e.target.value); };
  $('#gmenu').innerHTML = GUIDES.map(g => `<a href="#/guide/${g.s}">${g.t}</a>`).join('');
  const misc = await load('misc'); if (misc && misc.bounds) { const [x0, x1, y0, y1] = misc.bounds; MAP = { x0, x1, y0, y1 }; }
  route();
});
