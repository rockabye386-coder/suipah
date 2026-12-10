import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createApp } from '../server.js';

let server, base;
before(async () => {
  server = createApp();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  if (server?.listening) await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
});

async function get(path, status = 200) {
  const response = await fetch(base + path);
  assert.equal(response.status, status);
  return response.json();
}

test('serves the app shell and a real PHOIBLE snapshot', async () => {
  const root = await fetch(base);
  assert.equal(root.status, 200);
  assert.match(await root.text(), /<title>KoiLloyds \[by John Larkas\]<\/title>/);
  assert.deepEqual(await get('/api/health'), { status: 'ok' });
  const meta = await get('/api/meta');
  assert.deepEqual(meta.stats, { inventories: 3020, languages: 2099, segments: 3175, collections: 10 });
  assert.equal(meta.sources.reduce((total, source) => total + source.count, 0), meta.stats.inventories);
});

test('finds inventories by accented name, Glottocode, and ISO code; filters by source', async () => {
  assert.ok((await get('/api/inventories?q=TUPARI')).items.some((item) => item.language === 'Tuparí'));
  const { items } = await get('/api/inventories?q=stan1293&source=ea');
  assert.ok(items.some((item) => item.language === 'English' && item.source === 'ea'));
  const iso = await get('/api/inventories?q=eng&source=spa');
  assert.ok(iso.items.some((item) => item.id === 160 && item.iso === 'eng'));
});

test('paginates a stable size sort', async () => {
  const [first, second] = await Promise.all([
    get('/api/inventories?sort=largest&limit=4'),
    get('/api/inventories?sort=largest&limit=4&page=2'),
  ]);
  assert.equal(first.items.length, 4);
  assert.equal(second.items.length, 4);
  assert.equal(first.total, second.total);
  const rows = [...first.items, ...second.items];
  assert.equal(new Set(rows.map(({ id }) => id)).size, rows.length);
  assert.ok(rows.every((item, index) => index === 0 || rows[index - 1].size >= item.size));
});

test('joins inventory observations to segment features and finds inventories with the segment', async () => {
  const inventory = await get('/api/inventories/160');
  assert.equal(inventory.language, 'English');
  assert.equal(new Set(inventory.observations.map(({ id }) => id)).size, inventory.size);
  const sound = inventory.observations.find(({ glyph }) => glyph === 'm');
  assert.equal(sound.class, 'consonant');
  const segment = await get(`/api/segments/${encodeURIComponent(sound.id)}`);
  assert.equal(segment.features.nasal, '+');
  const matching = await get(`/api/inventories?q=stan1293&segment=${encodeURIComponent(segment.id)}`);
  assert.ok(matching.items.some(({ id }) => id === 160));
  assert.equal((await get(`/api/inventories?segment=${encodeURIComponent(segment.id)}`)).total, segment.frequency);
});

test('matches equivalent Unicode IPA forms and supports segment class filters', async () => {
  const { items } = await get(`/api/segments?class=vowel&q=${encodeURIComponent('ã')}`);
  assert.ok(items.some(({ id }) => id === '0061+0303'));
  assert.ok(items.every((item) => item.class === 'vowel'));
  const detail = await get('/api/segments/0061%2B0303');
  assert.equal(detail.glyph.normalize('NFC'), 'ã');
  assert.ok(detail.examples.length > 0);
});

test('returns empty results and controlled errors for invalid requests', async () => {
  assert.equal((await get('/api/inventories?q=qqqqqqqqqq')).total, 0);
  await get('/api/inventories?page=0', 400);
  await get('/api/inventories?source=unknown', 400);
  await get('/api/inventories?sort=unknown', 400);
  await get('/api/inventories/999999', 404);
  await get('/api/segments/bad-id', 400);
  await get('/api/segments/FFFF', 404);
  const response = await fetch(base + '/api/inventories', { method: 'POST' });
  assert.equal(response.status, 405);
  assert.equal(response.headers.get('allow'), 'GET, HEAD');
});
