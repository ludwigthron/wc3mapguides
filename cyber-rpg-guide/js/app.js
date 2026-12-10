/* Cyber RPG Guide — static single-page app (no build step). */
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const main = () => $('#app');
const cache = {};
async function load(n) {
  if (!cache[n]) cache[n] = fetch('data/' + n + '.json').then(r => r.json());
  return cache[n];
}
const idx = {};
async function DB() {
  const [items, units, abils, misc] = await Promise.all([load('items'), load('units'), load('abils'), load('misc')]);
  if (!idx.I) {
    idx.I = new Map(items.map(x => [x.id, x]));
    idx.U = new Map(units.map(x => [x.id, x]));
    idx.A = new Map(abils.map(x => [x.id, x]));
    idx.abUsers = new Map();
    for (const u of units) for (const a of u.ab) { if (!idx.abUsers.has(a)) idx.abUsers.set(a, []); idx.abUsers.get(a).push(u.id); }
    for (const i of items) for (const a of i.ab) { if (!idx.abUsers.has(a)) idx.abUsers.set(a, []); idx.abUsers.get(a).push(i.id); }
    idx.digiFrom = new Map(); idx.digiTo = new Map();
    for (const d of misc.digi) {
      (idx.digiFrom.get(d.frm) || idx.digiFrom.set(d.frm, []).get(d.frm)).push(d);
      (idx.digiTo.get(d.to) || idx.digiTo.set(d.to, []).get(d.to)).push(d);
    }
    idx.soldBy = new Map();
  }
  return { items, units, abils, misc };
}
/* ---------- text helpers ---------- */
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function wc3(s) {
  if (!s) return '';
  let out = '', open = 0;
  s = String(s).replace(/\r/g, '');
  const re = /\|c([0-9a-fA-F]{8})|\|r|\|n|\n|\|N|\|R/g;
  let last = 0, m;
  while ((m = re.exec(s))) {
    out += esc(s.slice(last, m.index)); last = re.lastIndex;
    if (m[1]) { out += `<span style="color:#${m[1].slice(2)}">`; open++; }
    else if (m[0] === '|r' || m[0] === '|R') { if (open) { out += '</span>'; open--; } }
    else out += '<br>';
  }
  out += esc(s.slice(last));
  while (open--) out += '</span>';
  return out;
}
const plain = s => String(s || '').replace(/\|c[0-9a-fA-F]{8}|\|r|\|R/g, '').replace(/\|n/gi, ' ');
const fmt = n => (n == null || isNaN(n)) ? '—' : Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 });
function icon(ic, cls = '') {
  const src = ic ? `icons/${ic}.webp` : 'img/noicon.svg';
  return `<img class="ic ${cls}" loading="lazy" src="${src}" alt="" onerror="this.src='img/noicon.svg'">`;
}
function link(kind, id, withIcon = true, cls = 'sm') {
  const map = { u: idx.U, i: idx.I, a: idx.A }[kind];
  const o = map && map.get(id);
  const route = { u: 'unit', i: 'item', a: 'ability' }[kind];
  if (!o) return `<code>${esc(id)}</code>`;
  return `<a class="nm" href="#/${route}/${id}">${withIcon ? icon(o.ic, cls) : ''}<span>${wc3(o.n)}</span></a>`;
}
function tokens(s) {
  return esc(s).replace(/\{([uia]):(\w{4})\}/g, (_, k, id) => link(k, id, true));
}
function chance(n) {
  if (!n) return '<span class="mut">varies</span>';
  const p = 100 / n;
  return `1 in ${fmt(n)} <span class="mut">(${p >= 1 ? p.toFixed(1) : p < 0.01 ? p.toFixed(4) : p.toFixed(2)}%)</span>`;
}
function setTitle(t) { document.title = (t ? plain(t) + ' · ' : '') + 'Cyber RPG Guide'; }
function qs() { const h = location.hash; const i = h.indexOf('?'); return new URLSearchParams(i >= 0 ? h.slice(i + 1) : ''); }
function setQs(p) { const h = location.hash.split('?')[0]; history.replaceState(null, '', h + '?' + p.toString()); }

/* ---------- generic list with filters + paging ---------- */
function listView({ title, intro = '', rows, cols, filters = [], pageSize = 100, searchText, defaultSort }) {
  const q = qs();
  let page = 0, sortKey = q.get('s') || defaultSort || null, sortDir = q.get('d') === '1' ? -1 : 1;
  const el = main();
  el.innerHTML = `<h1>${title}</h1>${intro}<div class="filters"><input type="search" id="lq" placeholder="Filter by name / text…" value="${esc(q.get('q') || '')}">${filters.map(f => `<select data-k="${f.k}"><option value="">${f.label}: all</option>${f.opts.map(o => `<option ${q.get(f.k) === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`).join('')}<span id="lc" class="mut small"></span></div><div id="lt"></div><div class="pager"><button class="b" id="pp">‹ Prev</button><span id="pi" class="mut small"></span><button class="b" id="pn">Next ›</button></div>`;
  const inp = $('#lq', el), sels = [...el.querySelectorAll('select[data-k]')];
  function apply() {
    const term = inp.value.trim().toLowerCase();
    const p = new URLSearchParams(); if (term) p.set('q', term);
    const fv = {}; sels.forEach(s => { if (s.value) { fv[s.dataset.k] = s.value; p.set(s.dataset.k, s.value); } });
    if (sortKey) { p.set('s', sortKey); if (sortDir < 0) p.set('d', '1'); }
    setQs(p);
    let r = rows.filter(x => (!term || searchText(x).toLowerCase().includes(term)) && filters.every(f => !fv[f.k] || f.get(x) === fv[f.k]));
    if (sortKey) { const c = cols.find(c => c.k === sortKey); if (c && c.v) r = r.slice().sort((a, b) => { const A = c.v(a), B = c.v(b); return (A > B ? 1 : A < B ? -1 : 0) * sortDir; }); }
    const pages = Math.max(1, Math.ceil(r.length / pageSize)); if (page >= pages) page = pages - 1;
    const slice = r.slice(page * pageSize, page * pageSize + pageSize);
    $('#lc', el).textContent = `${r.length.toLocaleString()} results`;
    $('#pi', el).textContent = `Page ${page + 1} / ${pages}`;
    $('#pp', el).disabled = page === 0; $('#pn', el).disabled = page >= pages - 1;
    $('#lt', el).innerHTML = `<table><thead><tr>${cols.map(c => `<th data-k="${c.k}">${c.h}${sortKey === c.k ? (sortDir > 0 ? ' ▲' : ' ▼') : ''}</th>`).join('')}</tr></thead><tbody>${slice.map(x => `<tr>${cols.map(c => `<td>${c.r(x)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
    el.querySelectorAll('th[data-k]').forEach(th => th.onclick = () => { const k = th.dataset.k; if (!cols.find(c => c.k === k).v) return; sortDir = sortKey === k ? -sortDir : 1; sortKey = k; apply(); });
  }
  let t; inp.oninput = () => { clearTimeout(t); t = setTimeout(() => { page = 0; apply(); }, 150); };
  sels.forEach(s => s.onchange = () => { page = 0; apply(); });
  $('#pp', el).onclick = () => { page--; apply(); scrollTo(0, 0); };
  $('#pn', el).onclick = () => { page++; apply(); scrollTo(0, 0); };
  apply();
}
const uniq = a => [...new Set(a.filter(Boolean))].sort();

/* ---------- map ---------- */
const MAP = { x0: -29184, x1: 32256, y0: -32256, y1: 29184 };
function mapDots(points, cls = '', boss = false) {
  return points.map(([x, y, id]) => {
    const l = (x - MAP.x0) / (MAP.x1 - MAP.x0) * 100, t = (MAP.y1 - y) / (MAP.y1 - MAP.y0) * 100;
    return `<a class="dot ${boss ? 'b' : ''}" style="left:${l}%;top:${t}%" ${id ? `href="#/unit/${id}" title="${esc(plain(idx.U.get(id)?.n || id))}"` : ''}></a>`;
  }).join('');
}

/* ---------- pages ---------- */
const R = {};
R[''] = async () => {
  setTitle('');
  const { items, units, abils, misc } = await DB();
  const c = k => units.filter(u => u.c === k).length;
  main().innerHTML = `
  <div class="hero"><h1><span style="color:#ff0303">Cyber</span> RPG <span class="mut" style="font-size:18px">7.906 F16 · Reforged</span></h1>
  <p>An RPG set in a virtual world "where every possibility is data". Original map by <b>Rabbit</b> and <b>Soulsangdi</b>; translated and ported by <b>devoltz</b>.
  This site is a complete player guide plus a searchable database extracted directly from the map's object data and its (unprotected) script.</p>
  <div class="filters"><input type="search" id="hs" placeholder="Search items, heroes, monsters, skills…" style="flex:1;min-width:260px"><button class="b" id="hb">Search</button></div></div>
  <h2>Start here</h2>
  <div class="grid">
   ${GUIDES.slice(0, 6).map(g => `<a class="card" href="#/guide/${g.s}"><h3>${g.t}</h3><div class="mut small">${g.d}</div></a>`).join('')}
  </div>
  <h2>Database</h2>
  <div class="grid">
   <a class="card" href="#/items"><h3>Items</h3><div class="mut">${items.length.toLocaleString()} items with drop sources, recipes and rewards</div></a>
   <a class="card" href="#/units/hero"><h3>Heroes &amp; Job Classes</h3><div class="mut">${c('hero').toLocaleString()} heroes, with job-change requirements</div></a>
   <a class="card" href="#/units/monster"><h3>Monsters</h3><div class="mut">${c('monster').toLocaleString()} monsters with drops and spawn locations</div></a>
   <a class="card" href="#/bosses"><h3>Bosses</h3><div class="mut">Act bosses, Dimension raids, World &amp; Hell Mode bosses</div></a>
   <a class="card" href="#/units/pet"><h3>Pets &amp; Familiars</h3><div class="mut">${c('pet').toLocaleString()} pet / familiar units</div></a>
   <a class="card" href="#/recipes"><h3>Combine Recipes</h3><div class="mut">${misc.recipes.length.toLocaleString()} recipes (-combine)</div></a>
   <a class="card" href="#/digimon"><h3>Digimon Evolution</h3><div class="mut">${misc.digi.length} evolution steps</div></a>
   <a class="card" href="#/abilities"><h3>Abilities</h3><div class="mut">${abils.length.toLocaleString()} skills and auras</div></a>
   <a class="card" href="#/map"><h3>World Map</h3><div class="mut">Every placed monster and NPC</div></a>
   <a class="card" href="#/commands"><h3>Chat Commands</h3><div class="mut">Everything you can type in chat</div></a>
   <a class="card" href="#/texts"><h3>Text Archive</h3><div class="mut">Every NPC line, quest text and system message</div></a>
   <a class="card" href="#/changelog"><h3>Changelog</h3><div class="mut">Port release notes</div></a>
  </div>`;
  const go = () => location.hash = '#/search?q=' + encodeURIComponent($('#hs').value);
  $('#hb').onclick = go; $('#hs').onkeydown = e => { if (e.key === 'Enter') go(); };
};
R.guide = async (slug) => {
  const g = GUIDES.find(x => x.s === slug) || GUIDES[0];
  setTitle(g.t);
  await DB();
  const html = await fetch('guide/' + g.s + '.html').then(r => r.text());
  main().innerHTML = `<div class="flex"><article class="guide" style="flex:1;min-width:300px">${html}</article>
   <aside class="card toc" style="width:260px"><b>Guide</b>${GUIDES.map(x => `<div><a href="#/guide/${x.s}" ${x.s === g.s ? 'style="color:#fff;font-weight:700"' : ''}>${x.t}</a></div>`).join('')}</aside></div>`;
  main().querySelectorAll('[data-u],[data-i],[data-a]').forEach(e => {
    const k = e.dataset.u ? 'u' : e.dataset.i ? 'i' : 'a'; e.outerHTML = link(k, e.dataset[k]);
  });
  for (const e of main().querySelectorAll('[data-widget]')) await WIDGETS[e.dataset.widget](e);
};
R.items = async () => {
  setTitle('Items');
  const { items } = await DB();
  const rows = items.filter(x => x.n);
  listView({
    title: 'Items', rows, pageSize: 100,
    intro: `<p class="mut">All items in the map. Click an item to see where it drops, which recipe makes it and what it is used for. Grade and Type come from the in-game tooltip.</p>`,
    filters: [{ k: 'g', label: 'Grade', opts: uniq(rows.map(x => x.g)), get: x => x.g }, { k: 't', label: 'Type', opts: uniq(rows.map(x => x.t)), get: x => x.t },
      { k: 'h', label: 'Has source', opts: ['Drop', 'Recipe', 'Reward', 'Shop', 'None found'], get: x => x.src.some(s => s.t === 'drop') ? 'Drop' : x.mk.length ? 'Recipe' : x.src.length ? 'Reward' : x.so.length ? 'Shop' : 'None found' }],
    searchText: x => x.n + ' ' + x.id + ' ' + plain(x.tip),
    cols: [
      { k: 'n', h: 'Item', v: x => plain(x.n).toLowerCase(), r: x => `<a class="nm" href="#/item/${x.id}">${icon(x.ic)}<span>${wc3(x.n)}</span></a>` },
      { k: 'g', h: 'Grade', v: x => x.g, r: x => esc(x.g) }, { k: 't', h: 'Type', v: x => x.t, r: x => esc(x.t) },
      { k: 'e', h: 'Effect', r: x => `<span class="small">${wc3((x.tip.split(/\[ ?Item Effect ?\] ?: ?(?:\|r)?/)[1] || '').slice(0, 220))}</span>` },
      { k: 's', h: 'Sources', v: x => x.src.length + x.mk.length, r: x => `${x.src.some(s => s.t === 'drop') ? '<span class="pill">drop</span>' : ''}${x.mk.length ? '<span class="pill">recipe</span>' : ''}${x.src.some(s => s.t === 'reward') ? '<span class="pill">reward</span>' : ''}${x.so.length ? '<span class="pill">shop</span>' : ''}` },
    ]
  });
};
function srcBlock(s) {
  if (s.t === 'drop') {
    return `<div class="src drop"><b>Drop</b> from ${link('u', s.u)} — ${chance(s.n)} <span class="mut small">· ${esc(s.f)}</span>${s.c.length ? `<ul class="cond">${s.c.map(c => `<li>${tokens(c)}</li>`).join('')}</ul>` : ''}</div>`;
  }
  return `<div class="src"><b>${esc(s.f)}</b>${s.ch != null ? ` — ${(s.ch * 100).toFixed(s.ch < .01 ? 3 : 1)}% from its random pool` : ''}${s.c.length ? `<ul class="cond">${s.c.map(c => `<li>${tokens(c)}</li>`).join('')}</ul>` : ''}${s.ctx && s.ctx.length ? `<div class="small mut">Triggered when: ${s.ctx.map(tokens).join(' · ')}</div>` : ''}</div>`;
}
function recipeLine(r, misc) {
  return `<div class="src">${Object.entries(r.ing).map(([i, n]) => `${n > 1 ? n + '× ' : ''}${link('i', i)}`).join(' <span class="arrow">+</span> ')} <span class="arrow">→</span> ${link('i', r.result)}</div>`;
}
R.item = async (id) => {
  const { misc } = await DB(); const x = idx.I.get(id);
  if (!x) return main().innerHTML = '<h1>Not found</h1>';
  setTitle(x.n);
  const drops = x.src.filter(s => s.t === 'drop').sort((a, b) => (a.n || 1e9) - (b.n || 1e9));
  const rew = x.src.filter(s => s.t !== 'drop');
  main().innerHTML = `<div class="detail"><div>
   <h1 class="nm">${icon(x.ic, 'lg')} <span>${wc3(x.n)}</span></h1>
   <div>${x.g ? `<span class="pill">${esc(x.g)}</span>` : ''}${x.t ? `<span class="pill">${esc(x.t)}</span>` : ''}<span class="pill">ID ${x.id}</span></div>
   <div class="tip">${wc3(x.tip)}</div>${x.d ? `<div class="tip">${wc3(x.d)}</div>` : ''}
   <h2>How to obtain</h2>
   ${drops.length ? `<h3>Dropped by</h3>${drops.map(srcBlock).join('')}<p class="mut small">Base chances from the script. Luck, sponsor rank and drop-rate bonuses raise them; rare drops (1 in 500+) also have a pity counter.</p>` : ''}
   ${x.mk.length ? `<h3>Combine recipe</h3>${x.mk.map(k => recipeLine(misc.recipes[k])).join('')}<p class="mut small">Carry all ingredients and type <code>-combine</code>.</p>` : ''}
   ${rew.length ? `<h3>Rewards &amp; events</h3>${rew.map(srcBlock).join('')}` : ''}
   ${x.so.length ? `<h3>Sold by</h3>${x.so.map(u => link('u', u)).join('<br>')}` : ''}
   ${!drops.length && !x.mk.length && !rew.length && !x.so.length ? '<p class="mut">No source found in the script (may be a shop/system item, sponsor reward or unused).</p>' : ''}
   ${x.us.length ? `<h2>Used in recipes (${x.us.length})</h2>${x.us.map(k => recipeLine(misc.recipes[k])).join('')}` : ''}
  </div><aside><div class="card"><div class="kv"><b>Item ID</b><span>${x.id}</span><b>Class</b><span>${esc(x.cls)}</span><b>Gold value</b><span>${fmt(x.gold)}</span>${x.uses ? `<b>Charges</b><span>${x.uses}</span>` : ''}</div>
   ${x.ab.length ? `<h3>Abilities</h3>${x.ab.map(a => idx.A.get(a) ? `<div>${link('a', a)}</div>` : '').join('')}` : ''}</div></aside></div>`;
};
const CAT = { hero: 'Heroes', monster: 'Monsters', boss: 'Bosses', pet: 'Pets & Familiars', npc: 'NPCs & Shops', other: 'Other units (summons, dummies…)' };
R.units = async (cat = 'monster') => {
  setTitle(CAT[cat]);
  const { units, misc } = await DB();
  const rows = units.filter(u => u.c === cat);
  const tabs = `<div class="tabs">${Object.entries(CAT).map(([k, v]) => `<a href="#/units/${k}" class="${k === cat ? 'on' : ''}">${v}</a>`).join('')}</div>`;
  const cols = [{ k: 'n', h: 'Name', v: x => plain(x.n).toLowerCase(), r: x => `<a class="nm" href="#/unit/${x.id}">${icon(x.ic)}<span>${wc3(x.n)}</span></a>${x.pn ? ` <span class="mut small">${esc(x.pn)}</span>` : ''}` },
    { k: 'lv', h: 'Level', v: x => x.lv, r: x => fmt(x.lv) }, { k: 'hp', h: 'HP', v: x => x.hp, r: x => fmt(x.hp) }, { k: 'ar', h: 'Armor', v: x => x.ar, r: x => fmt(x.ar) },
    { k: 'dm', h: 'Damage', v: x => x.dm[1], r: x => fmt(x.dm[0]) + '–' + fmt(x.dm[1]) }];
  if (cat === 'hero' || cat === 'pet') cols.splice(1, 0, { k: 'cls', h: 'Class', v: x => x.cls, r: x => esc(x.cls) }), cols.push({ k: 'ob', h: 'Job change', v: x => x.ob.length, r: x => x.ob.length ? `<span class="pill">${x.ob.length} route${x.ob.length > 1 ? 's' : ''}</span>` : '' });
  if (cat === 'monster' || cat === 'boss') cols.push({ k: 'dr', h: 'Drops', v: x => x.dr.length, r: x => x.dr.length ? `<span class="pill">${x.dr.length}</span>` : '' }, { k: 'sw', h: 'Placed', v: x => x.sw.length, r: x => x.sw.length || '' });
  if (cat === 'npc') cols.push({ k: 'se', h: 'Sells', v: x => x.se.length, r: x => x.se.length ? `<span class="pill">${x.se.length} items</span>` : '' });
  listView({ title: CAT[cat], intro: tabs, rows, cols, pageSize: 100, defaultSort: cat === 'hero' ? 'cls' : 'lv',
    filters: (cat === 'hero' || cat === 'pet') ? [{ k: 'c', label: 'Class', opts: uniq(rows.map(x => x.cls)), get: x => x.cls }] : [],
    searchText: x => x.n + ' ' + x.id + ' ' + x.pn + ' ' + plain(x.tip) });
};
R.unit = async (id) => {
  const { misc } = await DB(); const x = idx.U.get(id);
  if (!x) return main().innerHTML = '<h1>Not found</h1>';
  setTitle(x.n);
  const drops = x.dr.slice().sort((a, b) => (a.n || 1e9) - (b.n || 1e9));
  const df = idx.digiFrom.get(id) || [], dt = idx.digiTo.get(id) || [];
  const isH = /^[A-Z]/.test(id);
  main().innerHTML = `<div class="detail"><div>
   <h1 class="nm">${icon(x.ic, 'lg')} <span>${wc3(x.n)}</span></h1>
   <div><span class="pill">${CAT[x.c] || x.c}</span>${x.cls ? `<span class="pill">${esc(x.cls)}</span>` : ''}${x.pn ? `<span class="pill">${esc(x.pn)}</span>` : ''}<span class="pill">ID ${x.id}</span></div>
   ${x.tip ? `<div class="tip">${wc3(x.tip)}</div>` : ''}
   ${x.ob.length ? `<h2>How to get this hero</h2>${x.ob.map(o => `<div class="src"><b>${esc(o.f)}</b><ul class="cond">${o.c.map(c => `<li>${tokens(c)}</li>`).join('')}</ul></div>`).join('')}<p class="mut small">Conditions are read straight from the script. "Trigger unit" is the NPC you talk to (attack) to change jobs; "Fame" is the wood resource.</p>` : ''}
   ${x.nx && x.nx.length ? `<h2>Next job changes</h2><div class="cls-row">${x.nx.map(i => `<span class="chip">${link('u', i)}</span>`).join('')}</div>` : ''}
   ${dt.length || df.length ? `<h2>Digimon evolution</h2>${dt.map(d => `<div class="src">${link('u', d.frm)} <span class="arrow">→</span> <b>this</b> <span class="mut small">(Digivice Lv ${d.lv}, mana/data threshold ${fmt(d.mana)})</span></div>`).join('')}${df.map(d => `<div class="src"><b>this</b> <span class="arrow">→</span> ${link('u', d.to)} <span class="mut small">(Digivice Lv ${d.lv}, mana/data threshold ${fmt(d.mana)})</span></div>`).join('')}<p class="mut small">Use <code>-digievolve</code>.</p>` : ''}
   ${drops.length ? `<h2>Drops (${drops.length})</h2><table><thead><tr><th>Item</th><th>Base chance</th><th>Conditions</th></tr></thead><tbody>${drops.map(d => `<tr><td>${link('i', d.i)}</td><td>${chance(d.n)}</td><td class="cond">${d.c.map(tokens).join('<br>')}</td></tr>`).join('')}</tbody></table>` : ''}
   ${x.se.length ? `<h2>Sells / makes</h2><div class="cls-row">${x.se.map(i => `<span class="chip">${link('i', i)}</span>`).join('')}</div>` : ''}
   ${x.su.length ? `<h2>Sells units</h2><div class="cls-row">${x.su.map(i => `<span class="chip">${link('u', i)}</span>`).join('')}</div>` : ''}
   ${x.ab.length ? `<h2>Abilities</h2>${x.ab.map(a => { const A = idx.A.get(a); return A ? `<div class="src">${link('a', a)}<div class="small">${wc3(A.ub || A.tip)}</div></div>` : ''; }).join('')}` : ''}
  </div><aside><div class="card"><div class="kv">
   <b>Level</b><span>${fmt(x.lv)}</span><b>HP</b><span>${fmt(x.hp)}</span><b>Mana</b><span>${fmt(x.mp)}</span><b>Armor</b><span>${fmt(x.ar)}</span>
   <b>Damage</b><span>${fmt(x.dm[0])}–${fmt(x.dm[1])}</span><b>Attack cooldown</b><span>${fmt(x.cd)} s</span><b>Range</b><span>${fmt(x.rg)}</span><b>Move speed</b><span>${fmt(x.sp)}</span>
   ${isH ? `<b>STR / AGI / INT</b><span>${fmt(x.at[0])} / ${fmt(x.at[1])} / ${fmt(x.at[2])}</span><b>Per level</b><span>${fmt(x.at[3])} / ${fmt(x.at[4])} / ${fmt(x.at[5])}</span><b>Primary</b><span>${esc(x.at[6])}</span><b>Class id</b><span>${x.pv}</span>` : ''}
   </div></div>
   ${x.sw.length ? `<div class="card" style="margin-top:12px"><b>Placed on the map (${x.sw.length})</b><div class="mapwrap small" style="margin-top:8px">${mapDots(x.sw.map(p => [p[0], p[1]]), '', x.c === 'boss')}</div><a class="small" href="#/map?u=${x.id}">Open on the big map</a></div>` : ''}
  </aside></div>`;
};
R.abilities = async () => {
  setTitle('Abilities');
  const { abils } = await DB();
  listView({ title: 'Abilities', rows: abils, pageSize: 100, intro: '<p class="mut">Every custom ability, aura and passive. Open one to see which heroes, monsters or items have it.</p>',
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
  const rows = misc.recipes.map((r, k) => ({ ...r, k }));
  listView({ title: 'Combine Recipes', rows, pageSize: 100,
    intro: '<p class="mut">Carry every ingredient (hero inventory or the equipped bag) and type <code>-combine</code>. Some combinations are hidden — the in-game recipes only list part of them; this list is taken from the script.</p>',
    searchText: x => plain(idx.I.get(x.result)?.n) + ' ' + Object.keys(x.ing).map(i => plain(idx.I.get(i)?.n)).join(' '),
    cols: [{ k: 'r', h: 'Result', v: x => plain(idx.I.get(x.result)?.n).toLowerCase(), r: x => link('i', x.result, true, '') },
      { k: 'i', h: 'Ingredients', r: x => Object.entries(x.ing).map(([i, n]) => `${n > 1 ? n + '× ' : ''}${link('i', i)}`).join('<br>') },
      { k: 'g', h: 'Result grade', v: x => idx.I.get(x.result)?.g || '', r: x => esc(idx.I.get(x.result)?.g || '') }] });
};
R.classes = async () => {
  setTitle('Job Classes');
  const { units } = await DB();
  const H = units.filter(u => u.c === 'hero');
  const by = {}; H.forEach(h => (by[h.cls || 'Other'] ||= []).push(h));
  const order = Object.keys(by).sort((a, b) => (by[a][0].pv - by[b][0].pv));
  main().innerHTML = `<h1>Job Classes</h1><p class="mut">Heroes grouped by class (the map's internal class id). Heroes with a <b>★</b> have a job-change route found in the script — open them for the exact requirements. See also the <a href="#/guide/classes">Job Change guide</a>.</p>
   ${order.map(c => `<h2>${esc(c)} <span class="mut small">(${by[c].length})</span></h2><div class="cls-row">${by[c].sort((a, b) => a.lv - b.lv || plain(a.n).localeCompare(plain(b.n))).map(h => `<a class="chip" href="#/unit/${h.id}">${icon(h.ic, 'sm')}${wc3(h.n)}${h.ob.length ? ' <span style="color:#ffcc4d">★</span>' : ''}</a>`).join('')}</div>`).join('')}`;
};
R.digimon = async () => {
  setTitle('Digimon Evolution');
  const { misc } = await DB();
  const lines = {}; misc.digi.forEach(d => (lines[d.line] ||= []).push(d));
  main().innerHTML = `<h1>Digimon Evolution</h1><p class="mut">Evolution steps registered by the script (<code>-digievolve</code>). Each step needs a Digivice of at least the listed level; the threshold is the hero's mana/Data value the script checks. Reborn lines need the Dimension Device Lv1 or higher.</p>
  ${Object.keys(lines).sort((a, b) => a - b).map(l => `<h2>Line ${l - 100} <span class="mut small">(class id ${l})</span></h2>${lines[l].map(d => `<div class="src">${link('u', d.frm)} <span class="arrow">→</span> ${link('u', d.to)} <span class="mut small">· Digivice Lv ${d.lv} · threshold ${fmt(d.mana)} · branch ${d.cls}</span></div>`).join('')}`).join('')}`;
};
R.bosses = async () => {
  setTitle('Bosses');
  const { misc, units } = await DB();
  const fameReq = r => r.fame ? `${fmt(r.fame)} Fame` : '—';
  main().innerHTML = `<h1>Bosses</h1>
  <p class="mut">Rewards of the Act bosses, raid bosses and World/Hell bosses are sent to your <b>start location (warehouse)</b>. Open a boss for its full drop table and location.</p>
  <h2>Act bosses</h2><table><thead><tr><th>Act</th><th>Normal Realm</th><th>Demigod Realm</th></tr></thead><tbody>
  ${misc.acts.map(a => `<tr><td>Act ${a.act}</td><td>${a.normal.map(i => link('u', i)).join('<br>')}</td><td>${a.demigod.map(i => link('u', i)).join('<br>')}</td></tr>`).join('')}</tbody></table>
  <h2>Dimension, World &amp; Hell Mode bosses</h2><p class="mut small">Your Fame must be at least the listed value or you get no reward ("Your Fame is too low to receive it").</p>
  <table><thead><tr><th>#</th><th>Boss</th><th>Fame needed for reward</th><th>Drops</th></tr></thead><tbody>
  ${misc.raids.map(r => `<tr><td>${r.k}</td><td>${r.ids.map(i => link('u', i)).join('<br>')}</td><td>${fameReq(r)}</td><td>${r.ids.map(i => (idx.U.get(i)?.dr.length || 0)).reduce((a, b) => a + b, 0) || ''}</td></tr>`).join('')}</tbody></table>
  <h2>All boss-type units</h2><div class="cls-row">${units.filter(u => u.c === 'boss').sort((a, b) => a.lv - b.lv).map(u => `<a class="chip" href="#/unit/${u.id}">${icon(u.ic, 'sm')}${wc3(u.n)}</a>`).join('')}</div>`;
};
R.map = async () => {
  setTitle('World Map');
  const { units } = await DB();
  const q = qs(); const sel = q.get('u');
  const placed = units.filter(u => u.sw.length && (u.c === 'monster' || u.c === 'boss' || u.c === 'npc'));
  main().innerHTML = `<h1>World Map</h1><div class="flex"><div class="mapwrap" id="mw" style="flex:1;min-width:300px"></div>
   <div class="card" style="width:330px"><input type="search" id="mf" placeholder="Find a monster / NPC…" style="width:100%"><div class="filters"><label><input type="checkbox" id="cm" checked> Monsters</label><label><input type="checkbox" id="cb" checked> Bosses</label><label><input type="checkbox" id="cn"> NPCs</label></div><div id="ml" style="max-height:640px;overflow:auto"></div></div></div>
   <p class="mut small">Positions of every unit pre-placed in the map (respawning monsters return to these spots). Yellow dots are bosses. Click a dot to open the unit.</p>`;
  function draw() {
    const t = $('#mf').value.toLowerCase();
    const show = placed.filter(u => (sel ? u.id === sel : true) && (!t || plain(u.n).toLowerCase().includes(t)) && ((u.c === 'monster' && $('#cm').checked) || (u.c === 'boss' && $('#cb').checked) || (u.c === 'npc' && $('#cn').checked) || sel));
    $('#mw').innerHTML = show.map(u => mapDots(u.sw.map(p => [p[0], p[1], u.id]), '', u.c === 'boss')).join('');
    $('#ml').innerHTML = show.slice(0, 300).map(u => `<div><a class="nm" href="#/map?u=${u.id}">${icon(u.ic, 'sm')}${wc3(u.n)}</a> <span class="mut small">×${u.sw.length}</span></div>`).join('') + (sel ? `<p><a href="#/map">Show all</a> · <a href="#/unit/${sel}">Open unit</a></p>` : '');
  }
  ['mf', 'cm', 'cb', 'cn'].forEach(i => $('#' + i).oninput = draw); draw();
};
R.commands = async () => {
  setTitle('Chat Commands');
  const html = await fetch('guide/commands.html').then(r => r.text());
  main().innerHTML = `<article class="guide">${html}</article>`;
};
R.texts = async () => {
  setTitle('Text Archive');
  const texts = await load('texts');
  const sp = uniq(texts.map(t => t[1]));
  listView({ title: 'Text Archive', rows: texts.map((t, k) => ({ t: t[0], s: t[1], k })), pageSize: 80,
    intro: '<p class="mut">Every English line from the map: NPC dialogue, quest hints, system messages, tooltips built by triggers and hidden-quest texts. Use it to search for anything the other pages do not cover.</p>',
    filters: [{ k: 'sp', label: 'Speaker', opts: sp, get: x => x.s }],
    searchText: x => plain(x.t),
    cols: [{ k: 's', h: 'Speaker', v: x => x.s, r: x => esc(x.s) }, { k: 't', h: 'Text', r: x => `<div class="small">${wc3(x.t)}</div>` }] });
};
R.changelog = async () => {
  setTitle('Changelog');
  const rel = await load('changelog');
  main().innerHTML = `<h1>Changelog</h1><p class="mut">Release notes of the English port (newest first). Notes are available up to 7.906 F13.</p>${rel.map(r => `<details ${r === rel[0] ? 'open' : ''} class="card" style="margin:10px 0"><summary><b>${esc(r.v)}</b> <span class="mut">${esc(r.d)}</span></summary><div class="guide">${r.h}</div></details>`).join('')}`;
};
R.search = async () => {
  const q = (qs().get('q') || '').trim().toLowerCase();
  setTitle('Search');
  const { items, units, abils } = await DB();
  const m = (s) => plain(s).toLowerCase().includes(q);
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
R.credits = async () => { location.hash = '#/guide/credits'; };

/* widgets usable inside guide pages: <div data-widget="name"></div> */
const WIDGETS = {
  async acts(el) { const { misc } = await DB(); el.innerHTML = `<table><thead><tr><th>Act</th><th>Normal Realm boss</th><th>Demigod Realm boss</th></tr></thead><tbody>${misc.acts.map(a => `<tr><td>${a.act}</td><td>${a.normal.map(i => link('u', i)).join('<br>')}</td><td>${a.demigod.map(i => link('u', i)).join('<br>')}</td></tr>`).join('')}</tbody></table>`; },
  async raids(el) { const { misc } = await DB(); el.innerHTML = `<table><thead><tr><th>#</th><th>Boss</th><th>Fame needed</th></tr></thead><tbody>${misc.raids.map(r => `<tr><td>${r.k}</td><td>${r.ids.map(i => link('u', i)).join('<br>')}</td><td>${r.fame ? fmt(r.fame) : '—'}</td></tr>`).join('')}</tbody></table>`; },
  async hidden(el) {
    const { units } = await DB();
    const hs = units.filter(u => u.ob.some(o => /hidden|quest/i.test(o.f)));
    el.innerHTML = `<div class="cls-row">${hs.map(u => `<a class="chip" href="#/unit/${u.id}">${icon(u.ic, 'sm')}${wc3(u.n)}</a>`).join('')}</div>`;
  },
  async hiddentexts(el) {
    const texts = await load('texts');
    const hs = texts.filter(t => /Hidden (Quest|Job)|secret|hidden temple|forbidden/i.test(plain(t[0])));
    el.innerHTML = hs.map(t => `<div class="txt small">${wc3(t[0])}</div>`).join('');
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
addEventListener('DOMContentLoaded', () => {
  $('#gs').onkeydown = e => { if (e.key === 'Enter') location.hash = '#/search?q=' + encodeURIComponent(e.target.value); };
  $('#gmenu').innerHTML = GUIDES.map(g => `<a href="#/guide/${g.s}">${g.t}</a>`).join('');
  route();
});
