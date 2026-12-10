const main = document.querySelector('main');
const formatter = new Intl.NumberFormat('en');
const number = (n) => formatter.format(n);
const enc = encodeURIComponent;
const escape = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
const arrow = '<span aria-hidden="true">↗</span>';
const phoneme = (glyph) => `<span class="ipa">${escape(glyph)}</span>`;
const sourceName = (id) => id.toUpperCase();
const plural = (count, label, pluralLabel = `${label}s`) => `${number(count)} ${count === 1 ? label : pluralLabel}`;
const pages = new Set(['home', 'inventories', 'segments', 'about']);
let currentRequest;
let meta;

function href(route, filters = {}) {
  const query = new URLSearchParams(Object.entries(filters).filter(([, value]) => value));
  return `#${route}${query.size ? `?${query}` : ''}`;
}

function go(route, filters) {
  const url = href(route, filters);
  if (location.hash !== url) location.hash = url;
}

async function api(path, signal) {
  const response = await fetch(`/api/${path}`, { signal });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'The database is unavailable.');
  return data;
}

async function getMeta(signal) {
  if (!meta) meta = await api('meta', signal);
  return meta;
}

const art = `<figure class="hero-art" aria-label="Illustration of a phonetic atlas notation sheet">
  <div class="art-head"><span><i></i> FIELD NOTES / 001</span><span>FIG. 01</span></div>
  <svg class="atlas-lines" viewBox="0 0 470 285" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs><pattern id="grid" width="25" height="25" patternUnits="userSpaceOnUse"><path d="M25 0H0V25" fill="none" stroke="#fff" stroke-opacity=".13" stroke-width="1"/></pattern></defs>
    <rect width="470" height="285" fill="url(#grid)"/>
    <g fill="none" stroke="#c7d2ff" stroke-opacity=".65">
      <circle cx="235" cy="141" r="107"/><ellipse cx="235" cy="141" rx="69" ry="107"/>
      <ellipse cx="235" cy="141" rx="107" ry="68"/><ellipse cx="235" cy="141" rx="107" ry="30"/>
      <path d="M235 19v244m-136-122h272" stroke-dasharray="3 4"/>
      <ellipse cx="235" cy="141" rx="175" ry="58" transform="rotate(-24 235 141)" stroke-opacity=".8"/>
      <path d="M34 39h18m-9-9v18m377 187h16m-8-8v16M35 225h14m-7-7v14m364-188h15m-7-7v14"/>
    </g>
    <g fill="#ffd266"><circle cx="161" cy="98" r="4"/><circle cx="297" cy="225" r="4"/><circle cx="404" cy="95" r="3"/></g>
  </svg>
  <div class="art-chip chip-a ipa">ə</div><div class="art-chip chip-b ipa">ŋ</div><div class="art-chip chip-c ipa">ʃ</div>
  <div class="art-chip chip-d ipa">ɑ</div><div class="art-chip chip-e ipa">ɲ</div><div class="art-chip chip-f ipa">ɸ</div>
  <figcaption><span>THE SHAPE OF SOUND</span><span>IPA / ATLAS</span></figcaption>
</figure>`;

function searchForm(route, query = '', source = '', sort = '', segment = '', kind = '') {
  const label = route === 'segments' ? 'Search by IPA symbol' : 'Search by language, ISO code, or Glottocode';
  const placeholder = route === 'segments' ? 'Search IPA symbols…' : 'Search a language or code…';
  return `<form class="search" data-route="${route}">
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/></svg>
    <input name="q" type="search" maxlength="100" aria-label="${label}" placeholder="${placeholder}" value="${escape(query)}">
    <input type="hidden" name="source" value="${escape(source)}">
    <input type="hidden" name="sort" value="${escape(sort)}">
    <input type="hidden" name="segment" value="${escape(segment)}">
    <input type="hidden" name="class" value="${escape(kind)}">
    <button class="button primary" type="submit">Search <span aria-hidden="true">→</span></button>
  </form>`;
}

function inventoryCard(item) {
  const label = item.iso || item.glottocode || `ID ${item.id}`;
  return `<a class="inventory-card" href="#inventory/${item.id}">
    <div class="card-top"><span class="tag">${escape(sourceName(item.source))}</span><span class="card-arrow">${arrow}</span></div>
    <h3>${escape(item.language)}</h3>
    ${item.dialect ? `<p>${escape(item.dialect)}</p>` : ''}
    <div class="phoneme-strip" aria-hidden="true">${item.preview.slice(0, 6).map(phoneme).join('')}</div>
    <div class="card-foot"><span>${escape(label)}</span><span><b>${number(item.size)}</b> segments</span></div>
  </a>`;
}

function home(data) {
  const metrics = [
    ['01', data.stats.inventories, 'Sound inventories'],
    ['02', data.stats.languages, 'ISO language codes'],
    ['03', data.stats.segments, 'Unique IPA segments'],
    ['04', data.stats.collections, 'Source collections'],
  ];
  return `<section class="wrap hero">
    <div class="hero-copy">
      <p class="eyebrow"><span class="square"></span> AN ATLAS OF SPEECH SOUNDS</p>
      <h1>How the world<br class="hero-break"> <em>sounds.</em></h1>
      <p class="intro">Explore the building blocks of spoken language. Browse phonological inventories, discover IPA sounds, and see how languages use them.</p>
      ${searchForm('inventories')}
      <div class="quick"><span>TRY A LANGUAGE</span><a href="#inventories?q=English">English</a><a href="#inventories?q=Japanese">Japanese</a><a href="#inventories?q=Swahili">Swahili</a></div>
    </div>
    ${art}
  </section>
  <section class="metrics" aria-label="Atlas in numbers"><dl class="wrap metric-grid">${metrics.map(([index, value, label]) =>
    `<div><span class="metric-index" aria-hidden="true">/${index}</span><dt>${label}</dt><dd>${number(value)}</dd></div>`).join('')}</dl></section>
  <section class="wrap featured">
    <div class="section-heading"><div><p class="eyebrow"><span class="square"></span> THE COLLECTION</p><h2>Featured inventories</h2><p>Get to know a language through its sound system.</p></div>
    <a href="#inventories" class="button outline">View all inventories <span aria-hidden="true">→</span></a></div>
    <div class="inventory-grid">${data.featured.map(inventoryCard).join('')}</div>
  </section>
  <section class="wrap home-segments"><div><p class="eyebrow"><span class="square"></span> THE SOUND INDEX</p><h2>Start with a sound.</h2><p>Find an IPA segment and see which inventories record it.</p></div><a href="#segments" class="button primary">Explore segments <span aria-hidden="true">→</span></a></section>`;
}

function heading(label, title, description) {
  return `<section class="page-head"><p class="eyebrow"><span class="square"></span> ${label}</p><h1>${title}</h1><p class="intro">${description}</p></section>`;
}

function pagination(route, filters, data) {
  const last = Math.ceil(data.total / data.limit);
  if (last <= 1 && data.page === 1) return '';
  const link = (label, page) => `<a class="button outline" href="${href(route, { ...filters, page })}">${label}</a>`;
  return `<nav class="pagination" aria-label="Pagination">
    ${data.page > 1 ? link('← Previous', Math.min(data.page - 1, last || 1)) : ''}
    <span>Page ${number(data.page)} of ${number(last || 1)}</span>
    ${data.page < last ? link('Next →', data.page + 1) : ''}
  </nav>`;
}

const option = (value, label, selected) => `<option value="${escape(value)}"${value === selected ? ' selected' : ''}>${escape(label)}</option>`;
const empty = (route, noun) => `<div class="message"><h2>No ${noun} found</h2><p>Try a different search or clear your filters.</p><a class="button outline" href="#${route}">Clear filters</a></div>`;

async function inventoryList(params, signal) {
  const filters = { q: params.get('q') || '', source: params.get('source') || '', sort: params.get('sort') || '',
    segment: params.get('segment') || '', page: params.get('page') || '' };
  const query = new URLSearchParams(Object.entries(filters).filter(([, value]) => value));
  const [data, { sources }, segment] = await Promise.all([
    api(`inventories?${query}`, signal),
    getMeta(signal),
    filters.segment ? api(`segments/${enc(filters.segment)}`, signal) : null,
  ]);
  const filterLink = (name) => href('inventories', { ...filters, page: '', [name]: '' });
  return `<div class="wrap content-page">
    ${heading('THE COLLECTION', 'Inventories', 'Browse the sounds recorded for a language or variety. Each inventory reflects a specific source.')}
    ${searchForm('inventories', filters.q, filters.source, filters.sort, filters.segment)}
    ${segment ? `<div class="segment-filter">Contains ${phoneme(segment.glyph)} <a href="${filterLink('segment')}" aria-label="Remove segment filter">×</a></div>` : ''}
    <div class="toolbar"><p role="status">${plural(data.total, 'inventory', 'inventories')}</p>
    <div class="selects">
      <label>Source <select name="source" data-filter="inventories">${option('', 'All collections', filters.source)}${sources.map(({ id }) => option(id, sourceName(id), filters.source)).join('')}</select></label>
      <label>Sort <select name="sort" data-filter="inventories">${option('', 'Language A–Z', filters.sort)}${option('largest', 'Most segments', filters.sort)}${option('smallest', 'Fewest segments', filters.sort)}</select></label>
    </div></div>
    ${data.items.length ? `<div class="inventory-grid">${data.items.map(inventoryCard).join('')}</div>` : empty('inventories', 'inventories')}
    ${pagination('inventories', filters, data)}
  </div>`;
}

async function segmentList(params, signal) {
  const filters = { q: params.get('q') || '', class: params.get('class') || '', page: params.get('page') || '' };
  const query = new URLSearchParams(Object.entries(filters).filter(([, value]) => value));
  const data = await api(`segments?${query}`, signal);
  return `<div class="wrap content-page">
    ${heading('THE SOUND INDEX', 'Segments', 'Explore sounds in the International Phonetic Alphabet, ordered by how many inventories record them.')}
    ${searchForm('segments', filters.q, '', '', '', filters.class)}
    <div class="toolbar"><p role="status">${plural(data.total, 'segment')}</p><div class="pills" aria-label="Filter by segment class">
      ${[['', 'All sounds'], ['consonant', 'Consonants'], ['vowel', 'Vowels'], ['tone', 'Tones']].map(([kind, label]) =>
        `<a class="pill" ${kind === filters.class ? 'aria-current="true"' : ''} href="${href('segments', { q: filters.q, class: kind })}">${label}</a>`).join('')}
    </div></div>
    ${data.items.length ? `<div class="segment-grid">${data.items.map((s) =>
      `<a class="sound-card" href="#segment/${enc(s.id)}"><span class="tag">${escape(s.class)}</span>${phoneme(s.glyph)}<small>${plural(s.frequency, 'inventory', 'inventories')}</small></a>`).join('')}</div>` : empty('segments', 'segments')}
    ${pagination('segments', filters, data)}
  </div>`;
}

async function inventoryDetail(id, signal) {
  const item = await api(`inventories/${enc(id)}`, signal);
  return `<div class="wrap content-page"><a class="back" href="#inventories">← All inventories</a>
    ${heading(`INVENTORY / ${item.id}`, escape(item.language), escape(item.dialect || `Sound inventory from the ${sourceName(item.source)} collection.`))}
    <dl class="facts"><div><dt>Collection</dt><dd>${escape(sourceName(item.source))}</dd></div><div><dt>ISO 639-3</dt><dd>${escape(item.iso || '—')}</dd></div><div><dt>Glottocode</dt><dd>${item.glottocode ? `<a href="https://glottolog.org/resource/languoid/id/${enc(item.glottocode)}">${escape(item.glottocode)}</a>` : '—'}</dd></div><div><dt>Unique segments</dt><dd>${number(item.size)}</dd></div></dl>
    ${[['consonant', 'Consonants'], ['vowel', 'Vowels'], ['tone', 'Tones']].map(([kind, label]) => {
      const segments = item.observations.filter((s) => s.class === kind);
      if (!segments.length) return '';
      return `<section class="detail-group"><h2>${label} <small>${new Set(segments.map((s) => s.id)).size}</small></h2><div class="observation-grid">
        ${segments.map((s) => `<a href="#segment/${enc(s.id)}" class="observation" aria-label="${escape(s.glyph)}, view segment${s.marginal ? ', marginal' : ''}">${phoneme(s.glyph)}
          ${s.marginal ? '<span class="marginal">Marginal</span>' : ''}
          ${s.allophones && s.allophones !== s.glyph ? `<small>Allophones: ${phoneme(s.allophones)}</small>` : ''}</a>`).join('')}</div></section>`;
    }).join('')}
    <p class="data-note">See the original bibliography and citation on <a href="https://phoible.org/inventories/view/${item.id}">PHOIBLE ${arrow}</a>.</p>
  </div>`;
}

async function segmentDetail(id, signal) {
  const item = await api(`segments/${enc(id)}`, signal);
  return `<div class="wrap content-page"><a class="back" href="#segments">← All segments</a>
    ${heading(`IPA SEGMENT / ${escape(item.class.toUpperCase())}`, phoneme(item.glyph),
      `Recorded in ${plural(item.frequency, 'inventory', 'inventories')} in PHOIBLE 2.0.`)}
    <section class="detail-group"><h2>Distinctive features</h2><p class="data-note">Feature values follow the PHOIBLE data: + is positive, − is negative, and 0 is unspecified.</p>
    <dl class="features">${Object.entries(item.features).map(([key, value]) =>
      `<div><dt>${escape(key.replace(/([a-z])([A-Z])/g, '$1 $2'))}</dt><dd>${escape(value === '-' ? '−' : value)}</dd></div>`).join('')}</dl></section>
    <section class="detail-group"><div class="section-heading"><h2>Inventories with ${phoneme(item.glyph)}</h2><a class="button outline" href="${href('inventories', { segment: item.id })}">View all <span aria-hidden="true">→</span></a></div>
    <ul class="examples">${item.examples.map((e) => `<li><a href="#inventory/${e.id}">${escape(e.language)}${e.dialect ? ` <small>· ${escape(e.dialect)}</small>` : ''}<span>${escape(sourceName(e.source))} ${arrow}</span></a></li>`).join('')}</ul></section>
  </div>`;
}

function about(data) {
  return `<div class="wrap content-page prose">
    ${heading('ABOUT THE ATLAS', 'KoiLloyds', 'By John Larkas · An independent atlas inspired by PHOIBLE.')}
    <section><h2>What’s in the atlas?</h2><p>KoiLloyds brings together ${number(data.stats.inventories)} inventories of speech sounds. An inventory records the sounds described by one source for a particular language or variety, so a language can have more than one inventory.</p>
    <p>Search for a language by name or code, or start from an IPA symbol to see its distinctive features and the inventories that record it. A missing symbol only tells you what the selected source recorded.</p></section>
    <section><h2>Data and attribution</h2><p>The database is adapted from <a href="https://phoible.org/">PHOIBLE 2.0</a> by Steven Moran and Daniel McCloy (eds.), 2019. KoiLloyds reformats the released CSV into SQLite and derives counts from its records. The data is available under <a href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</a>.</p>
    <p>For research, cite the <a href="https://doi.org/10.5281/zenodo.2626687">PHOIBLE release</a> and the original source listed on each inventory’s PHOIBLE page.</p></section>
  </div>`;
}

const routeType = (name) => name === 'inventory' ? 'inventories' : name === 'segment' ? 'segments' : name;
function routeState() {
  const raw = location.hash.slice(1);
  const split = raw.indexOf('?');
  const path = split < 0 ? raw : raw.slice(0, split);
  const parts = (path || 'home').split('/');
  return { name: parts[0], parts, params: new URLSearchParams(split < 0 ? '' : raw.slice(split + 1)) };
}

async function render({ focus = false } = {}) {
  currentRequest?.abort();
  const request = new AbortController();
  currentRequest = request;
  const { signal } = request;
  const { name, parts, params } = routeState();
  const nav = routeType(name);
  document.querySelectorAll('[data-nav]').forEach((a) => {
    if (a.dataset.nav === nav) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  main.setAttribute('aria-busy', 'true');
  main.innerHTML = '<div class="wrap loading" role="status">Loading the atlas…</div>';
  try {
    let view;
    if (parts.length === 1 && pages.has(name)) {
      if (name === 'home') view = home(await getMeta(signal));
      if (name === 'about') view = about(await getMeta(signal));
      if (name === 'inventories') view = await inventoryList(params, signal);
      if (name === 'segments') view = await segmentList(params, signal);
    } else if (parts.length === 2 && parts[1]) {
      if (name === 'inventory') view = await inventoryDetail(decodeURIComponent(parts[1]), signal);
      if (name === 'segment') view = await segmentDetail(decodeURIComponent(parts[1]), signal);
    }
    if (signal.aborted) return;
    main.innerHTML = view ?? '<div class="wrap message"><h1>Page not found</h1><a href="#home">Return to overview</a></div>';
    const title = main.querySelector('h1')?.textContent;
    document.title = name === 'home' ? 'KoiLloyds [by John Larkas]' : `${title} · KoiLloyds`;
  } catch (error) {
    if (signal.aborted) return;
    main.innerHTML = `<div class="wrap message" role="alert"><h1>We couldn’t load this page</h1><p>${escape(error.message)}</p><button class="button primary" type="button" data-retry>Try again</button> <a href="#home">Back to overview</a></div>`;
    document.title = 'KoiLloyds [by John Larkas]';
  } finally {
    if (!signal.aborted) {
      main.removeAttribute('aria-busy');
      if (focus) {
        main.focus({ preventScroll: true });
        window.scrollTo(0, 0);
      }
    }
  }
}

document.querySelector('.skip').addEventListener('click', (event) => {
  event.preventDefault();
  main.focus();
});
main.addEventListener('submit', (event) => {
  const route = event.target.dataset.route;
  if (!route) return;
  event.preventDefault();
  const values = Object.fromEntries(new FormData(event.target));
  go(route, { ...values, q: values.q.trim() });
});
main.addEventListener('change', (event) => {
  const { name, value, dataset } = event.target;
  if (dataset.filter) go(dataset.filter, { ...Object.fromEntries(routeState().params), [name]: value, page: '' });
});
main.addEventListener('click', (event) => {
  if (event.target.closest('[data-retry]')) render({ focus: true });
});
window.addEventListener('hashchange', () => render({ focus: true }));
render();
