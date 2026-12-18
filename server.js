
'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const { solve, analyse } = require('./engine');

const PORT = Number(process.env.PORT || 3000);
const PUBLIC = path.join(__dirname, 'public');

function send(res, status, body, type = 'application/json') {
  res.writeHead(status, {
    'Content-Type': type,
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type'
  });

  res.end(
    type === 'application/json'
      ? JSON.stringify(body)
      : body
  );
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';

    req.on('data', chunk => {
      raw += chunk;

      if (raw.length > 2_000_000) {
        reject(new Error('Request body exceeds 2 MB'));
        req.destroy();
      }
    });

    req.on('end', () => {
      try {
        resolve(JSON.parse(raw || '{}'));
      } catch {
        reject(new Error('Request body must be valid JSON'));
      }
    });

    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {

  if (req.method === 'OPTIONS') {
    return send(res, 204, '');
  }

  const pathname = new URL(
    req.url,
    'http://localhost'
  ).pathname;

  // Health check
  if (
    req.method === 'GET' &&
    (pathname === '/health' || pathname === '/api/health')
  ) {
    return send(res, 200, {
      status: 'ok',
      service: 'PROOFIX AI Context War API',
      version: '1.0.0'
    });
  }

  // Main API and preview API
  if (
    req.method === 'POST' &&
    ['/api/context-war', '/api/analyze-preview'].includes(pathname)
  ) {
    try {
      const payload = await readBody(req);

      const result =
        pathname === '/api/analyze-preview'
          ? analyse(payload)
          : solve(payload);

      return send(res, 200, result);

    } catch (error) {
      return send(res, 400, {
        error: error.message || 'Invalid request'
      });
    }
  }

  // Only GET requests for website pages
  if (req.method !== 'GET') {
    return send(res, 405, {
      error: 'Method not allowed'
    });
  }

  const relative =
    pathname === '/'
      ? 'index.html'
      : pathname === '/docs'
        ? 'docs.html'
        : decodeURIComponent(pathname.slice(1));

  const file = path.resolve(PUBLIC, relative);

  // Security: prevent path traversal
  if (
    !file.startsWith(PUBLIC + path.sep) &&
    file !== path.join(PUBLIC, 'index.html')
  ) {
    return send(res, 403, 'Forbidden', 'text/plain');
  }

  fs.readFile(file, (err, data) => {

    if (err) {
      return send(res, 404, 'Not found', 'text/plain');
    }

    const ext = path.extname(file);

    const types = {
      '.html': 'text/html; charset=utf-8',
      '.css': 'text/css; charset=utf-8',
      '.js': 'text/javascript; charset=utf-8',
      '.json': 'application/json'
    };

    return send(
      res,
      200,
      data,
      types[ext] || 'application/octet-stream'
    );
  });
});

if (require.main === module) {
  server.listen(PORT, () => {
    console.log(`PROOFIX AI running on port ${PORT}`);
  });
}

module.exports = { server };
