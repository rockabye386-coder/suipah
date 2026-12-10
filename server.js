import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const jsonType = 'application/json; charset=utf-8';
const staticFiles = new Map(Object.entries({
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/app.js': ['app.js', 'text/javascript; charset=utf-8'],
  '/styles.css': ['styles.css', 'text/css; charset=utf-8'],
  '/assets/mark.svg': ['assets/mark.svg', 'image/svg+xml'],
  '/assets/inter.woff2': ['assets/inter.woff2', 'font/woff2'],
  '/assets/space-grotesk.woff2': ['assets/space-grotesk.woff2', 'font/woff2'],
  '/assets/inter-OFL.txt': ['assets/inter-OFL.txt', 'text/plain; charset=utf-8'],
  '/assets/space-grotesk-OFL.txt': ['assets/space-grotesk-OFL.txt', 'text/plain; charset=utf-8'],
}));

const INVENTORY_FIELDS = 'id, language, dialect, glottocode, iso, source, size';
const INVENTORY_CARD = `${INVENTORY_FIELDS},
  (SELECT json_group_array(glyph) FROM (
    SELECT s.glyph FROM observations o JOIN segments s ON s.id = o.segment_id
    WHERE o.inventory_id = i.id GROUP BY s.id
    ORDER BY CASE s.glyph WHEN 'p' THEN 0 WHEN 't' THEN 1 WHEN 'k' THEN 2
      WHEN 'm' THEN 3 WHEN 'n' THEN 4 WHEN 'a' THEN 5 WHEN 'i' THEN 6 ELSE 7 END, s.id
    LIMIT 7
  )) AS preview`;
const SORTS = new Map([
  ['language', 'language COLLATE NOCASE, id'],
  ['largest', 'size DESC, language COLLATE NOCASE, id'],
  ['smallest', 'size ASC, language COLLATE NOCASE, id'],
]);

class RequestError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

function textParam(params, name, max = 100) {
  const value = (params.get(name) ?? '').trim();
  if (value.length > max) throw new RequestError(`${name} is too long.`);
  return value;
}

function numberParam(params, name, fallback, max) {
  const value = params.get(name);
  if (value === null) return fallback;
  if (!/^[1-9][0-9]*$/.test(value) || Number(value) > max) {
    throw new RequestError(`${name} must be an integer from 1 to ${max}.`);
  }
  return Number(value);
}

function paging(params, defaultLimit) {
  const page = numberParam(params, 'page', 1, 10000);
  const limit = numberParam(params, 'limit', defaultLimit, 60);
  return { page, limit, offset: (page - 1) * limit };
}

const card = (row) => ({ ...row, preview: JSON.parse(row.preview) });
const fold = (value) => value.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
const requireRow = (row, label) => {
  if (!row) throw new RequestError(`${label} not found.`, 404);
  return row;
};

export function createApp(databasePath = new URL('./data/koilloyds.sqlite', import.meta.url)) {
  const assets = new Map([...staticFiles].map(([url, [file, type]]) => [
    url, { type, body: readFileSync(new URL(`./public/${file}`, import.meta.url)) },
  ]));
  const db = new DatabaseSync(databasePath, { readOnly: true });
  if (db.prepare('PRAGMA user_version').get().user_version !== 1) {
    db.close();
    throw new Error('Unsupported database version; run npm run build.');
  }

  const stats = db.prepare(`SELECT
    (SELECT count(*) FROM inventories) AS inventories,
    (SELECT count(DISTINCT iso) FROM inventories) AS languages,
    (SELECT count(*) FROM segments) AS segments,
    (SELECT count(DISTINCT source) FROM inventories) AS collections`).get();
  const sources = db.prepare('SELECT source AS id, count(*) AS count FROM inventories GROUP BY source ORDER BY source').all();
  const featured = db.prepare(`SELECT ${INVENTORY_CARD} FROM inventories i
    WHERE id IN (160, 197, 145, 164, 2108, 43)
    ORDER BY CASE id WHEN 160 THEN 0 WHEN 197 THEN 1 WHEN 145 THEN 2 WHEN 164 THEN 3 WHEN 2108 THEN 4 ELSE 5 END`).all().map(card);
  const inventoryById = db.prepare(`SELECT ${INVENTORY_FIELDS} FROM inventories WHERE id = ?`);
  const inventoryObservations = db.prepare(`SELECT s.id, s.glyph, s.class, o.allophones, o.marginal
    FROM observations o JOIN segments s ON s.id = o.segment_id WHERE o.inventory_id = ?
    ORDER BY s.class, s.glyph, s.id, o.rowid`);
  const segmentById = db.prepare('SELECT id, glyph, class, frequency, features FROM segments WHERE id = ?');
  const segmentExamples = db.prepare(`SELECT ${INVENTORY_FIELDS} FROM inventories i
    WHERE id IN (SELECT inventory_id FROM observations WHERE segment_id = ?)
    ORDER BY ${SORTS.get('language')} LIMIT 9`);

  function inventories(params) {
    const { page, limit, offset } = paging(params, 12);
    const q = fold(textParam(params, 'q'));
    const source = textParam(params, 'source', 12);
    const segment = textParam(params, 'segment');
    const sort = textParam(params, 'sort', 12) || 'language';
    const order = SORTS.get(sort);
    if (!order) throw new RequestError('Unknown inventory sort.');
    if (source && !sources.some(({ id }) => id === source)) throw new RequestError('Unknown source collection.');
    const filters = [], values = [];
    if (q) {
      filters.push('instr(search, ?) > 0');
      values.push(q);
    }
    if (source) {
      filters.push('source = ?');
      values.push(source);
    }
    if (segment) {
      filters.push('id IN (SELECT inventory_id FROM observations WHERE segment_id = ?)');
      values.push(segment);
    }
    const where = filters.length ? `WHERE ${filters.join(' AND ')}` : '';
    const { total } = db.prepare(`SELECT count(*) AS total FROM inventories ${where}`).get(...values);
    const rows = db.prepare(`SELECT ${INVENTORY_CARD} FROM inventories i ${where}
      ORDER BY ${order} LIMIT ? OFFSET ?`).all(...values, limit, offset);
    return { items: rows.map(card), total, page, limit };
  }

  function segments(params) {
    const { page, limit, offset } = paging(params, 48);
    const q = textParam(params, 'q').normalize('NFC');
    const kind = textParam(params, 'class', 12);
    if (kind && !['consonant', 'vowel', 'tone'].includes(kind)) throw new RequestError('Unknown segment class.');
    const filters = [], values = [];
    if (q) {
      filters.push('instr(nfc(glyph), ?) > 0');
      values.push(q);
    }
    if (kind) {
      filters.push('class = ?');
      values.push(kind);
    }
    const where = filters.length ? `WHERE ${filters.join(' AND ')}` : '';
    const { total } = db.prepare(`SELECT count(*) AS total FROM segments ${where}`).get(...values);
    const items = db.prepare(`SELECT id, glyph, class, frequency FROM segments ${where}
      ORDER BY frequency DESC, glyph, id LIMIT ? OFFSET ?`).all(...values, limit, offset);
    return { items, total, page, limit };
  }

  db.function('nfc', { deterministic: true }, (glyph) => glyph.normalize('NFC'));

  function api(path, params) {
    if (path === '/api/health') {
      db.prepare('SELECT 1 FROM inventories LIMIT 1').get();
      return { status: 'ok' };
    }
    if (path === '/api/meta') return { dataset: 'PHOIBLE 2.0', stats, sources, featured };
    if (path === '/api/inventories') return inventories(params);
    if (path === '/api/segments') return segments(params);
    const inventoryId = /^\/api\/inventories\/([1-9][0-9]{0,8})$/.exec(path)?.[1];
    if (inventoryId) {
      const inventory = requireRow(inventoryById.get(Number(inventoryId)), 'Inventory');
      return { ...inventory, observations: inventoryObservations.all(inventory.id) };
    }
    const encodedId = /^\/api\/segments\/([^/]+)$/.exec(path)?.[1];
    if (encodedId) {
      let id;
      try {
        id = decodeURIComponent(encodedId);
      } catch {
        throw new RequestError('Invalid segment ID.');
      }
      if (!/^[A-F0-9]{4,6}(\+[A-F0-9]{4,6})*$/.test(id) || id.length > 100) {
        throw new RequestError('Invalid segment ID.');
      }
      const row = requireRow(segmentById.get(id), 'Segment');
      return { ...row, features: JSON.parse(row.features), examples: segmentExamples.all(id) };
    }
    throw new RequestError('Endpoint not found.', 404);
  }

  const server = createServer((req, res) => {
    const send = (status, type, body, cache = 'no-store') => {
      res.writeHead(status, {
        'Content-Type': type,
        'Content-Length': Buffer.byteLength(body),
        'Cache-Control': cache,
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'strict-origin-when-cross-origin',
        'Content-Security-Policy': "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
      });
      res.end(req.method === 'HEAD' ? undefined : body);
    };
    try {
      if (!['GET', 'HEAD'].includes(req.method)) {
        res.setHeader('Allow', 'GET, HEAD');
        throw new RequestError('Method not allowed.', 405);
      }
      const { pathname, searchParams } = new URL(req.url, 'http://localhost');
      if (pathname.startsWith('/api/')) {
        send(200, jsonType, JSON.stringify(api(pathname, searchParams)));
        return;
      }
      const asset = assets.get(pathname);
      if (!asset) throw new RequestError('Page not found.', 404);
      send(200, asset.type, asset.body, 'no-cache');
    } catch (error) {
      if (!(error instanceof RequestError)) console.error(error);
      const status = error instanceof RequestError ? error.status : 500;
      send(status, jsonType, JSON.stringify({ error: status === 500 ? 'Internal server error.' : error.message }));
    }
  });
  server.on('close', () => db.close());
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT || 3000);
  const host = process.env.HOST || '0.0.0.0';
  createApp(process.env.KOILLOYDS_DB).listen(port, host, () => {
    console.log(`KoiLloyds listening on ${host}:${port}`);
  });
}
