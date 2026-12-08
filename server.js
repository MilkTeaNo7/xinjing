'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const HOST = '127.0.0.1';
const PORT = Number(process.env.PORT) || 5178;
const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, 'data');
const DB_PATH = process.env.XINJING_DB || path.join(DATA_DIR, 'xinjing.sqlite');
const MAX_BODY = 8 * 1024 * 1024;
const MAX_RECORDS = 200;
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8'
};

/* ---------------- SQLite ---------------- */

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

const db = new DatabaseSync(DB_PATH);
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA synchronous = NORMAL;
  CREATE TABLE IF NOT EXISTS records (
    id TEXT PRIMARY KEY,
    test_id TEXT NOT NULL,
    test_name TEXT,
    created_at TEXT NOT NULL,
    answers_json TEXT NOT NULL,
    result_json TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_records_created_at ON records(created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_records_test_id ON records(test_id);
`);

const insertRecord = db.prepare(`
  INSERT INTO records (id, test_id, test_name, created_at, answers_json, result_json)
  VALUES (?, ?, ?, ?, ?, ?)
  ON CONFLICT(id) DO UPDATE SET
    test_id = excluded.test_id,
    test_name = excluded.test_name,
    created_at = excluded.created_at,
    answers_json = excluded.answers_json,
    result_json = excluded.result_json
`);
const selectRecords = db.prepare(`
  SELECT id, test_id, test_name, created_at, answers_json, result_json
  FROM records
  ORDER BY created_at DESC
  LIMIT ?
`);
const countRecords = db.prepare('SELECT COUNT(*) AS total FROM records');
const deleteRecordById = db.prepare('DELETE FROM records WHERE id = ?');
const deleteAllRecords = db.prepare('DELETE FROM records');
const pruneRecords = db.prepare(`
  DELETE FROM records
  WHERE id NOT IN (
    SELECT id FROM records ORDER BY created_at DESC LIMIT ?
  )
`);

/* ---------------- Helpers ---------------- */

function writeJson(response, status, payload) {
  const body = JSON.stringify(payload);
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(body)
  });
  response.end(body);
}

function readJsonBody(request) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let tooLarge = false;
    request.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        tooLarge = true;
        return;
      }
      chunks.push(chunk);
    });
    request.on('end', () => {
      if (tooLarge) {
        reject(Object.assign(new Error('Request body is too large'), { status: 413 }));
        return;
      }
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw.trim()) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch (error) {
        reject(Object.assign(new Error('Invalid JSON body'), { status: 400 }));
      }
    });
    request.on('error', reject);
  });
}

function normalizeRecord(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = typeof raw.id === 'string' ? raw.id.trim() : '';
  const testId = typeof raw.testId === 'string' ? raw.testId.trim() : '';
  const createdAtRaw = typeof raw.createdAt === 'string' ? raw.createdAt : '';
  if (!/^[A-Za-z0-9_-]{1,120}$/.test(id)) return null;
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(testId)) return null;
  const time = Date.parse(createdAtRaw);
  if (Number.isNaN(time)) return null;
  if (!Array.isArray(raw.answers)) return null;
  if (!raw.result || typeof raw.result !== 'object' || Array.isArray(raw.result)) return null;

  let answersJson;
  let resultJson;
  try {
    answersJson = JSON.stringify(raw.answers);
    resultJson = JSON.stringify(raw.result);
  } catch (error) {
    return null;
  }
  if (!answersJson || !resultJson) return null;
  if (answersJson.length + resultJson.length > 1500000) return null;

  return {
    id,
    testId,
    testName: typeof raw.testName === 'string' ? raw.testName.slice(0, 200) : '',
    createdAt: new Date(time).toISOString(),
    answersJson,
    resultJson
  };
}

function rowToRecord(row) {
  return {
    id: row.id,
    testId: row.test_id,
    testName: row.test_name || '',
    createdAt: row.created_at,
    answers: JSON.parse(row.answers_json),
    result: JSON.parse(row.result_json)
  };
}

/* ---------------- API ---------------- */

async function handleRecordsApi(request, response) {
  if (request.method === 'GET') {
    const rows = selectRecords.all(MAX_RECORDS);
    const records = [];
    rows.forEach((row) => {
      try {
        records.push(rowToRecord(row));
      } catch (error) {
        console.error('Skipped a corrupt record row:', row.id, error.message);
      }
    });
    const total = Number(countRecords.get().total) || 0;
    writeJson(response, 200, { ok: true, total, records });
    return;
  }

  if (request.method === 'POST') {
    const body = await readJsonBody(request);
    const list = Array.isArray(body)
      ? body
      : Array.isArray(body.records)
        ? body.records
        : body.record
          ? [body.record]
          : [];
    const normalized = list.map(normalizeRecord).filter(Boolean);
    if (!normalized.length) {
      writeJson(response, 400, { ok: false, error: 'No valid records in request' });
      return;
    }

    db.exec('BEGIN IMMEDIATE');
    try {
      normalized.forEach((record) => {
        insertRecord.run(
          record.id,
          record.testId,
          record.testName,
          record.createdAt,
          record.answersJson,
          record.resultJson
        );
      });
      pruneRecords.run(MAX_RECORDS);
      db.exec('COMMIT');
    } catch (error) {
      try { db.exec('ROLLBACK'); } catch (rollbackError) { /* ignore */ }
      throw error;
    }
    writeJson(response, 200, { ok: true, saved: normalized.length });
    return;
  }

  if (request.method === 'DELETE') {
    const info = deleteAllRecords.run();
    writeJson(response, 200, { ok: true, deleted: Number(info.changes) || 0 });
    return;
  }

  response.setHeader('Allow', 'GET, POST, DELETE');
  writeJson(response, 405, { ok: false, error: 'Method not allowed' });
}

async function handleRecordItemApi(request, response, id) {
  if (request.method !== 'DELETE') {
    response.setHeader('Allow', 'DELETE');
    writeJson(response, 405, { ok: false, error: 'Method not allowed' });
    return;
  }
  const info = deleteRecordById.run(id);
  writeJson(response, 200, { ok: true, deleted: Number(info.changes) || 0 });
}

async function handleApi(request, response, pathname) {
  if (pathname === '/api/records') {
    await handleRecordsApi(request, response);
    return true;
  }
  const match = /^\/api\/records\/([^/]+)$/.exec(pathname);
  if (match) {
    let id;
    try {
      id = decodeURIComponent(match[1]);
    } catch (error) {
      writeJson(response, 400, { ok: false, error: 'Invalid record id' });
      return true;
    }
    await handleRecordItemApi(request, response, id);
    return true;
  }
  if (pathname.startsWith('/api/')) {
    writeJson(response, 404, { ok: false, error: 'Not found' });
    return true;
  }
  return false;
}

/* ---------------- Static files ---------------- */

function serveStatic(request, response, pathname) {
  const relative = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  // Never expose the database directory or the SQLite files through the static server.
  if (relative === 'data' || relative.startsWith('data/')) {
    response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end('Not found');
    return;
  }
  const filePath = path.resolve(ROOT, relative);

  // Never expose the database directory or any SQLite file, including
  // paths that only resolve into it after `..` normalization.
  const insideDataDir = filePath === DATA_DIR || filePath.startsWith(DATA_DIR + path.sep);
  if (insideDataDir || /\.(sqlite3?|db)(-wal|-shm)?$/i.test(filePath)) {
    response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end('Not found');
    return;
  }

  if (!filePath.startsWith(ROOT + path.sep) && filePath !== path.join(ROOT, 'index.html')) {
    response.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end('Forbidden');
    return;
  }

  fs.readFile(filePath, (error, data) => {
    if (error) {
      response.writeHead(error.code === 'ENOENT' ? 404 : 500, { 'Content-Type': 'text/plain; charset=utf-8' });
      response.end(error.code === 'ENOENT' ? 'Not found' : 'Server error');
      return;
    }
    const extension = path.extname(filePath).toLowerCase();
    response.writeHead(200, {
      'Content-Type': TYPES[extension] || 'application/octet-stream',
      'Cache-Control': 'no-store'
    });
    response.end(data);
  });
}

/* ---------------- Server ---------------- */

const server = http.createServer((request, response) => {
  let pathname;
  try {
    pathname = decodeURIComponent((request.url || '/').split('?')[0]);
  } catch (error) {
    response.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end('Bad request');
    return;
  }

  handleApi(request, response, pathname)
    .then((handled) => {
      if (!handled) serveStatic(request, response, pathname);
    })
    .catch((error) => {
      const status = error.status || 500;
      if (status >= 500) console.error('[api]', error);
      if (!response.headersSent) {
        writeJson(response, status, {
          ok: false,
          error: status >= 500 ? 'Internal server error' : error.message
        });
      } else {
        response.end();
      }
    });
});

server.listen(PORT, HOST, () => {
  console.log(`心镜 · InnerScope 已在 http://${HOST}:${PORT} 启动`);
  console.log(`SQLite: ${DB_PATH}`);
});

let shuttingDown = false;
function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  server.close(() => {
    try { db.close(); } catch (error) { /* ignore */ }
    process.exit(0);
  });
  setTimeout(() => process.exit(0), 2000).unref();
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);